#!/usr/bin/env node
/**
 * Inferray issue verification — targeted tests for the doubts found in the benchmark report.
 * Produces console tables + an evidence file (inferray-issues-<time>.md) you can send to Inferray.
 *
 * Run all:      node issues.js
 * Pick tests:   TESTS=1,2 node issues.js        (see list below)
 * Repeats:      N=5 node issues.js
 * Image check:  RUN_IMAGE=1 node issues.js      (adds test 6, costs ~$0.035)
 *
 *  0  Price audit          Inferray's listed price vs your catalogue (free, no inference)
 *  1  Token mismatch       DeepSeek V4.1 Flash: prompt tokens non-stream vs stream
 *  2  Cost vs list         does the charged cost match catalogue / Inferray price / neither?
 *  3  Reasoning limit      Kimi / Gemini / GLM with max_tokens 300 vs 2000 vs reasoning off
 *  4  Catalogue gaps       models missing from Inferray (gpt-6-luna-pro, gpt-5-4-image-2, Qwen)
 *  5  Platform latency     isolate gateway overhead (401 edge, retrieve, 1-token request)
 *  6  Image cost           (optional) reconcile image billing
 */
import OpenAI from 'openai';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
(function loadEnv() {
  const file = path.join(__dirname, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m || line.trim().startsWith('#')) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
})();

const API_KEY = process.env.INFERRAY_API_KEY;
if (!API_KEY) { console.error('Missing INFERRAY_API_KEY (.env)'); process.exit(1); }
const BASE_URL = process.env.INFERRAY_BASE_URL || 'https://api.inferray.com/v1';
const N = Number(process.env.N || 5);
const PROMPT = 'In exactly three short sentences, explain what an API gateway does.';
const TESTS = (process.env.TESTS || '0,1,2,3,4,5').split(',').map((s) => s.trim());
if (process.env.RUN_IMAGE === '1' && !TESTS.includes('6')) TESTS.push('6');

const client = new OpenAI({ baseURL: BASE_URL, apiKey: API_KEY, maxRetries: 0, timeout: 120000 });

// Prices from your Korexbase catalogue (USD per 1M tokens, OpenRouter base price)
const CATALOG = {
  'deepseek-v4.1-flash': { in: 0.049, out: 0.375 },
  'deepseek-v4-pro': { in: 0.66, out: 1.98 },
  'gemini-3.8-flash': { in: 0.825, out: 4.125 },
  'gpt-5.6-sol': { in: 4, out: 20 },
  'glm-5.3-flash': { in: 0.041191, out: 0.375 },
  'kimi-k2.6': { in: 0.65, out: 3.41 },
  'claude-haiku-5-5': { in: 0.1, out: 0.5 },
  'claude-sonnet-5-5': { in: 2, out: 10 },
  'gpt-6-luna': { in: 0.1, out: 0.5 },
};

// ---------- helpers ----------
const now = () => performance.now();
const clean = (a) => a.filter((x) => typeof x === 'number' && Number.isFinite(x));
const mean = (a) => { a = clean(a); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; };
const median = (a) => { a = clean(a).sort((x, y) => x - y); return a.length ? a[Math.floor((a.length - 1) / 2)] : null; };
const r = (x, d = 1) => (x == null ? null : Math.round(x * 10 ** d) / 10 ** d);
const usd = (x) => (x == null ? null : Number(x.toFixed(6)));
const snip = (s, n = 70) => (s ? String(s).replace(/\s+/g, ' ').slice(0, n) : '');
const near = (a, b, tol = 0.03) => a != null && b != null && b !== 0 && Math.abs(a - b) / Math.abs(b) < tol;
const rid = (h) => (!h ? '' : typeof h.get === 'function' ? h.get('x-request-id') || '' : h['x-request-id'] || '');
const say = (s) => process.stdout.write(`  ${s}\n`);

function pack(o) {
  const u = o.usage || {};
  return {
    ok: true, status: o.status, rid: o.rid, ms: r(o.ms), content: o.content || '', reasoning: o.reasoning || '', finish: o.finish,
    usage: o.usage,
    prompt: u.prompt_tokens, completion: u.completion_tokens, total: u.total_tokens,
    cached: u.prompt_tokens_details?.cached_tokens, cacheWrite: u.prompt_tokens_details?.cache_write_tokens,
    reasoningTok: u.completion_tokens_details?.reasoning_tokens,
    cost: typeof u.cost === 'number' ? u.cost : null, costDetails: u.cost_details || null,
  };
}

async function run(model, { stream = false, prompt = PROMPT, maxTokens = 300, extra = {} } = {}) {
  let tokenKey = 'max_tokens';
  for (let attempt = 0; attempt < 2; attempt++) {
    const t0 = now();
    try {
      const params = { model, messages: [{ role: 'user', content: prompt }], ...extra };
      if (maxTokens != null) params[tokenKey] = maxTokens;
      if (!stream) {
        const { data, response } = await client.chat.completions.create(params).withResponse();
        const ch = data.choices?.[0];
        return pack({ status: response.status, rid: rid(response.headers), ms: now() - t0, usage: data.usage, content: ch?.message?.content,
          reasoning: ch?.message?.reasoning_content || ch?.message?.reasoning, finish: ch?.finish_reason });
      }
      const { data: s, response } = await client.chat.completions.create({ ...params, stream: true, stream_options: { include_usage: true } }).withResponse();
      let usage = null, content = '', reasoning = '', finish = null;
      for await (const c of s) {
        if (c.usage) usage = c.usage;
        const ch = c.choices?.[0];
        if (ch?.finish_reason) finish = ch.finish_reason;
        if (typeof ch?.delta?.content === 'string') content += ch.delta.content;
        const rs = ch?.delta?.reasoning_content || ch?.delta?.reasoning;
        if (rs) reasoning += rs;
      }
      return pack({ status: response.status, rid: rid(response.headers), ms: now() - t0, usage, content, reasoning, finish });
    } catch (e) {
      if (e?.status === 400 && attempt === 0 && /max_completion_tokens/i.test(e.message || '')) { tokenKey = 'max_completion_tokens'; continue; }
      return { ok: false, status: e?.status ?? 0, error: e?.error?.message || e?.message || String(e), rid: rid(e?.headers), ms: r(now() - t0) };
    }
  }
}

// ---------- evidence ----------
const FINDINGS = [];
const finding = (f) => { FINDINGS.push(f); return f; };
let LIVE = new Map(); // Inferray /v1/models by id

async function loadModels() {
  const page = await client.models.list();
  LIVE = new Map((page.data || []).map((m) => [m.id, m]));
  return page.data || [];
}

// ---------- 0: price audit ----------
async function t0() {
  const rows = Object.entries(CATALOG).map(([id, c]) => {
    const p = LIVE.get(id)?.pricing;
    const pct = (a, b) => (a != null && b ? r(((a - b) / b) * 100) : null);
    return {
      model: id, catalogueIn: c.in, inferrayIn: p?.input ?? null, inDiffPct: pct(p?.input, c.in),
      catalogueOut: c.out, inferrayOut: p?.output ?? null, outDiffPct: pct(p?.output, c.out),
      match: p ? (near(p.input, c.in, 0.02) && near(p.output, c.out, 0.02) ? 'yes' : 'NO') : 'not in /v1/models',
    };
  });
  console.table(rows);
  const bad = rows.filter((x) => x.match === 'NO').map((x) => x.model);
  const checked = rows.filter((x) => x.match !== 'not in /v1/models');
  const status = !checked.length ? 'INCONCLUSIVE' : bad.length ? 'CONFIRMED' : 'NOT REPRODUCED';
  finding({
    id: 0, title: 'Inferray listed prices vs Korexbase catalogue',
    status,
    summary: !checked.length ? '/v1/models returned no pricing for these models, so the price lists could not be compared.'
      : bad.length ? `Inferray's own published price (GET /v1/models) differs from our catalogue for: ${bad.join(', ')}. This alone could explain higher charges.`
      : `Inferray listed prices match the catalogue for the ${checked.length} models that expose pricing, so any extra charge on them is not a price-list difference.`,
    rows,
    ask: 'Which price list should we treat as authoritative per model, and does /v1/models pricing always equal the billed rate?',
  });
}

// ---------- 1: prompt token mismatch ----------
async function t1() {
  const M1 = process.env.T1_MODEL || 'deepseek-v4.1-flash';
  const combos = [
    { model: M1, label: '3-sentence prompt', prompt: PROMPT },
    { model: M1, label: '"hi"', prompt: 'hi' },
    { model: 'deepseek-v4-pro', label: '3-sentence prompt', prompt: PROMPT },
  ];
  const raw = [], rids = [];
  for (const c of combos) {
    for (let i = 0; i < N; i++) {
      for (const stream of i % 2 ? [true, false] : [false, true]) { // alternate order to rule out ordering/caching effects
        const x = await run(c.model, { stream, prompt: c.prompt });
        raw.push({ ...c, mode: stream ? 'stream' : 'non-stream', x });
        if (x.rid) rids.push(`${c.model} / ${c.label} / ${stream ? 'stream' : 'non-stream'}: ${x.rid}`);
        say(`${c.model} ${c.label} ${stream ? 'stream    ' : 'non-stream'} ${x.ok ? `prompt_tokens=${x.prompt} cost=$${usd(x.cost)}` : 'FAIL ' + snip(x.error)}`);
      }
    }
  }
  const groups = new Map();
  for (const g of raw) { const k = `${g.model}|${g.label}|${g.mode}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(g); }
  const rows = [...groups.entries()].map(([k, gs]) => {
    const [model, label, mode] = k.split('|');
    const ok = gs.filter((g) => g.x.ok);
    return {
      model, prompt: label, mode, runs: `${ok.length}/${gs.length}`,
      promptTokens: ok.map((g) => g.x.prompt).join(','), promptMean: r(mean(ok.map((g) => g.x.prompt))),
      cachedMean: r(mean(ok.map((g) => g.x.cached ?? 0))), cacheWriteMean: r(mean(ok.map((g) => g.x.cacheWrite ?? 0))),
      costMeanUsd: usd(mean(ok.map((g) => g.x.cost))),
    };
  });
  console.table(rows);
  const get = (model, label, mode) => rows.find((x) => x.model === model && x.prompt === label && x.mode === mode)?.promptMean;
  const ns = get(M1, '3-sentence prompt', 'non-stream'), st = get(M1, '3-sentence prompt', 'stream');
  const hiNs = get(M1, '"hi"', 'non-stream'), hiSt = get(M1, '"hi"', 'stream');
  const ratio = ns && st ? r(ns / st) : null;
  const confirmed = ratio != null && ratio > 3;
  finding({
    id: 1, title: `${M1}: prompt tokens differ between non-streaming and streaming`,
    status: ratio == null ? 'INCONCLUSIVE' : confirmed ? 'CONFIRMED' : 'NOT REPRODUCED',
    summary: ratio == null ? 'Not enough successful runs.' :
      `Identical request: non-stream averaged ${ns} prompt tokens vs ${st} when streamed (${ratio}x). For the prompt "hi": non-stream ${hiNs ?? '?'} vs stream ${hiSt ?? '?'}. ` +
      (confirmed ? 'A near-constant extra amount on a tiny prompt points to a fixed overhead (system prompt, template or cache write) added only on the non-streaming path, and it is billed.' : 'Both paths report similar prompt tokens now.'),
    rows, rids,
    ask: `Why does ${M1} report ~${ns} prompt tokens on non-streaming requests but ~${st} on streaming for the same messages? Is something injected into the prompt on one path, and are we billed for it?`,
  });
}

// ---------- 2: charged cost vs list ----------
async function t2() {
  const models = ['deepseek-v4.1-flash', 'gemini-3.8-flash', 'gpt-5.6-sol', 'glm-5.3-flash', 'kimi-k2.6', 'claude-haiku-5-5', 'deepseek-v4-pro'];
  const rows = [], rids = [];
  for (const id of models) {
    for (let i = 0; i < 2; i++) {
      const x = await run(id, { stream: false });
      if (!x.ok) { rows.push({ model: id, run: i + 1, verdict: `FAIL ${snip(x.error, 50)}` }); continue; }
      if (x.rid) rids.push(`${id}: ${x.rid}`);
      const cat = CATALOG[id], inf = LIVE.get(id)?.pricing;
      const p = x.prompt ?? 0, c = x.completion ?? 0, rs = x.reasoningTok ?? 0, cached = x.cached ?? 0;
      const expCat = cat ? (p * cat.in + c * cat.out) / 1e6 : null;
      const expInf = inf ? ((p - cached) * inf.input + cached * (inf.cached_input ?? inf.input) + c * inf.output) / 1e6 : null;
      const expInfReason = inf ? ((p - cached) * inf.input + cached * (inf.cached_input ?? inf.input) + (c + rs) * inf.output) / 1e6 : null;
      const outCost = x.costDetails?.output_cost;
      const verdict = near(x.cost, expCat) ? 'matches catalogue'
        : near(x.cost, expInf) ? 'matches Inferray listed price'
        : rs && near(x.cost, expInfReason) ? 'matches only if reasoning tokens are billed ON TOP of completion_tokens'
        : 'matches nothing: ask Inferray';
      rows.push({
        model: id, run: i + 1, promptTok: p, complTok: c, reasoningTok: rs, finish: x.finish,
        chargedUsd: usd(x.cost), expCatalogueUsd: usd(expCat), expInferrayListedUsd: usd(expInf),
        impliedOutPer1M: outCost != null && c ? r((outCost / c) * 1e6, 3) : null, catalogueOutPer1M: cat?.out, verdict,
      });
      say(`${id} #${i + 1} charged=$${usd(x.cost)} catalogue=$${usd(expCat)} -> ${verdict}`);
    }
  }
  console.table(rows);
  const odd = rows.filter((x) => x.verdict && !/^matches (catalogue|Inferray listed)/.test(x.verdict) && !/^FAIL/.test(x.verdict));
  const diffPrice = rows.filter((x) => x.verdict === 'matches Inferray listed price' && CATALOG[x.model]);
  finding({
    id: 2, title: 'Charged cost above the catalogue price',
    status: rows.some((x) => x.verdict && x.verdict !== 'matches catalogue' && !/^FAIL/.test(x.verdict)) ? 'CONFIRMED' : 'NOT REPRODUCED',
    summary: odd.length
      ? `Charged cost matches neither our catalogue nor Inferray's listed price for: ${[...new Set(odd.map((x) => x.model))].join(', ')}. Compare reasoningTok and impliedOutPer1M columns: extra billing on hidden reasoning tokens is the likely cause.`
      : diffPrice.length ? `Cost follows Inferray's listed price, which differs from our catalogue for: ${[...new Set(diffPrice.map((x) => x.model))].join(', ')}.` : 'Charged cost matched the catalogue in every run.',
    rows, rids,
    ask: 'For reasoning models, are reasoning tokens included in usage.completion_tokens? If not, can usage report them so cost can be reproduced from token counts? Why does the billed cost differ from the listed per-token price on the flagged models?',
  });
}

// ---------- 3: reasoning models vs token limit ----------
async function t3() {
  const models = ['kimi-k2.6', 'gemini-3.8-flash', 'glm-5.3-flash'];
  const cases = [
    { label: 'max_tokens 300', maxTokens: 300 },
    { label: 'max_tokens 2000', maxTokens: 2000 },
    { label: '300 + reasoning_effort none', maxTokens: 300, extra: { reasoning_effort: 'none' } },
    { label: '300 + reasoning_effort low', maxTokens: 300, extra: { reasoning_effort: 'low' } },
    { label: '300 + reasoning.enabled=false', maxTokens: 300, extra: { reasoning: { enabled: false } } },
  ];
  const rows = [], rids = [];
  for (const m of models) {
    for (const c of cases) {
      const x = await run(m, { maxTokens: c.maxTokens, extra: c.extra });
      if (x.rid) rids.push(`${m} / ${c.label}: ${x.rid}`);
      rows.push({
        model: m, case: c.label, ok: x.ok, http: x.status, finish: x.finish ?? '', contentChars: x.ok ? x.content.length : null,
        complTok: x.completion ?? null, reasoningTok: x.reasoningTok ?? null, reasoningVisible: x.ok ? !!x.reasoning : null,
        ms: x.ms, costUsd: usd(x.cost), note: x.ok ? (x.content.length === 0 ? 'EMPTY REPLY' : x.finish === 'length' ? 'CUT OFF' : '') : snip(x.error, 80),
      });
      say(`${m} | ${c.label} -> ${x.ok ? `chars=${x.content.length} finish=${x.finish} reasoning=${x.reasoningTok ?? '-'}` : 'ERR ' + snip(x.error, 60)}`);
    }
  }
  console.table(rows);
  const base = rows.filter((x) => x.case === 'max_tokens 300' && (x.note === 'EMPTY REPLY' || x.note === 'CUT OFF'));
  const fixed = rows.filter((x) => x.case !== 'max_tokens 300' && x.ok && !x.note && x.contentChars > 0);
  const rejected = rows.filter((x) => !x.ok && x.case.includes('reasoning'));
  finding({
    id: 3, title: 'Reasoning models use up a small token limit (empty or cut-off replies)',
    status: base.length ? 'CONFIRMED' : 'NOT REPRODUCED',
    summary: `${base.length} of ${models.length} models returned an empty or cut-off reply at max_tokens=300 (${base.map((x) => x.model).join(', ') || 'none'}). ` +
      `${fixed.length} other case(s) returned a complete reply. ` + (rejected.length ? `The API rejected reasoning controls for: ${[...new Set(rejected.map((x) => x.model + ' / ' + x.case))].join('; ')}.` : 'No reasoning control was rejected.'),
    rows, rids,
    ask: 'Which parameter turns reasoning off or down per model through Inferray (reasoning_effort, reasoning.enabled, other)? Can /v1/models expose which models always reason, and can the reasoning text be returned so it can be shown or hidden?',
  });
}

// ---------- 4: catalogue gaps ----------
async function t4() {
  const all = [...LIVE.values()];
  const find = (re, extra) => all.filter((m) => re.test(`${m.id} ${m.name || ''}`) && (!extra || extra(m))).map((m) => m.id);
  const wanted = [
    { wanted: 'gpt-6-luna-pro', candidates: find(/luna/i) },
    { wanted: 'gpt-5-4-image-2', candidates: find(/image/i, (m) => /gpt|openai/i.test(`${m.id} ${m.owned_by}`)) },
    { wanted: 'Qwen (any)', candidates: find(/qwen/i) },
    { wanted: 'Kimi', candidates: find(/kimi/i) },
    { wanted: 'image models (/v1/images/generations)', candidates: all.filter((m) => (m.endpoints || []).includes('/v1/images/generations')).map((m) => m.id) },
  ].map((x) => ({ wanted: x.wanted, found: x.candidates.length, candidates: x.candidates.slice(0, 12).join(', ') }));
  console.table(wanted);
  const missing = ['gpt-6-luna-pro', 'gpt-5-4-image-2'].filter((id) => !LIVE.has(id));
  finding({
    id: 4, title: 'Catalogue gaps',
    status: missing.length ? 'CONFIRMED' : 'NOT REPRODUCED',
    summary: `Not in Inferray /v1/models under our keys: ${missing.join(', ') || 'none'}. Qwen models found: ${wanted[2].found}. Model IDs also use dots (deepseek-v4.1-flash) where our keys use dashes.`,
    rows: wanted,
    ask: 'Are GPT-6 Luna Pro and GPT-5.4 Image 2 available under other IDs or planned? Do you have a stable alias list (OpenRouter-style slugs) so we can map IDs reliably?',
  });
}

// ---------- 5: platform latency isolation ----------
async function t5() {
  const time = async (fn) => { const t0 = now(); try { await fn(); return { ms: now() - t0, ok: true }; } catch (e) { return { ms: now() - t0, ok: false, status: e?.status }; } };
  const bad = new OpenAI({ baseURL: BASE_URL, apiKey: 'inferray_invalid_key_latency_probe', maxRetries: 0, timeout: 30000 });
  const probe = [];
  await time(() => client.models.list()); // warm connection
  const list = [], one = [], edge = [], tiny = [];
  for (let i = 0; i < N; i++) list.push((await time(() => client.models.list())).ms);
  for (let i = 0; i < N; i++) one.push((await time(() => client.models.retrieve('claude-haiku-5-5'))).ms);
  const edgeRuns = [];
  for (let i = 0; i < 3; i++) edgeRuns.push(await time(() => bad.models.list())); // 3 only: repeated bad keys get throttled
  for (const e of edgeRuns) edge.push(e.ms);
  for (let i = 0; i < N; i++) { const x = await run('claude-haiku-5-5', { maxTokens: 1 }); if (x.ok) tiny.push(x.ms); }
  const rows = [
    { probe: 'models.list (348 models payload)', runs: list.length, medianMs: r(median(list)), minMs: r(Math.min(...list)) },
    { probe: 'models.retrieve (single model)', runs: one.length, medianMs: r(median(one)), minMs: r(Math.min(...one)) },
    { probe: 'invalid key -> 401 (edge only)', runs: edge.length, medianMs: r(median(edge)), minMs: r(Math.min(...edge)) },
    { probe: 'claude-haiku-5-5, max_tokens=1 (floor with model)', runs: tiny.length, medianMs: r(median(tiny)), minMs: tiny.length ? r(Math.min(...tiny)) : null },
  ];
  console.table(rows);
  finding({
    id: 5, title: 'Gateway overhead cannot be separated from provider time',
    status: 'INFO',
    summary: `Edge-only (401) median ${rows[2].medianMs} ms, single-model lookup ${rows[1].medianMs} ms, full model list ${rows[0].medianMs} ms, 1-token completion ${rows[3].medianMs} ms. ` +
      'The gap between the edge number and the 1-token completion is gateway plus provider time; this test cannot split it further without server-side timing.',
    rows,
    ask: 'Can responses include a server-timing style header (gateway time vs provider time, and which upstream provider served the request)? That would let us report latency honestly to Korexbase developers.',
  });
}

// ---------- 6: image cost (optional) ----------
async function t6() {
  const model = process.env.T6_MODEL || 'gemini-3.1-flash-lite-image';
  say(`generating 1 image on ${model}`);
  let rows = [], ridv = '';
  try {
    const { data, response } = await client.images.generate({ model, prompt: 'a quartz crystal on a workbench, studio lighting', n: 1 }).withResponse();
    const u = data.usage || {};
    ridv = rid(response.headers);
    rows = [{ model, inputTok: u.input_tokens, outputTok: u.output_tokens, imageTok: u.output_tokens_details?.image_tokens ?? null, textTok: u.output_tokens_details?.text_tokens ?? null,
      chargedUsd: usd(u.cost), costDetails: JSON.stringify(u.cost_details || {}), impliedPer1MOutput: u.output_tokens && u.cost ? r((u.cost / u.output_tokens) * 1e6, 2) : null, catalogueImageOutPer1M: 30, catalogueTextOutPer1M: 1.5 }];
  } catch (e) { rows = [{ model, error: snip(e?.message, 100) }]; }
  console.table(rows);
  finding({
    id: 6, title: 'Image cost does not reconcile with output tokens x catalogue price',
    status: 'INFO', summary: 'Per-image charge compared with output tokens and the catalogue image-token price.', rows, rids: ridv ? [`${model}: ${ridv}`] : [],
    ask: 'How is image generation billed for Gemini image models (per image, per image token, plus text/thinking tokens)? Which usage fields add up to the charged cost?',
  });
}

// ---------- report ----------
const mdTable = (rows) => {
  if (!rows?.length) return '';
  const keys = Object.keys(rows[0]);
  const cell = (v) => String(v ?? '').replace(/\|/g, '/');
  return [`| ${keys.join(' | ')} |`, `| ${keys.map(() => '---').join(' | ')} |`, ...rows.map((x) => `| ${keys.map((k) => cell(x[k])).join(' | ')} |`)].join('\n');
};

function writeEvidence() {
  const lines = [
    '# Inferray issue verification (evidence for Inferray)', '',
    `Run: ${new Date().toISOString()} | Endpoint: ${BASE_URL} | SDK: openai (Node.js) | Repeats per case: ${N}`,
    'All requests used a real API key; request IDs are listed so each case can be found in Inferray logs.', '',
    '## Summary', '', '| # | Issue | Result |', '| --- | --- | --- |', ...FINDINGS.map((f) => `| ${f.id} | ${f.title} | ${f.status} |`), '',
  ];
  for (const f of FINDINGS) {
    lines.push(`## ${f.id}. ${f.title}`, '', `**Result:** ${f.status}`, '', f.summary, '');
    if (f.rows?.length) lines.push(mdTable(f.rows), '');
    lines.push(`**Question for Inferray:** ${f.ask}`, '');
    if (f.rids?.length) lines.push('**Request IDs:**', ...f.rids.slice(0, 40).map((x) => `- ${x}`), '');
  }
  const file = path.join(__dirname, `inferray-issues-${Date.now()}.md`);
  fs.writeFileSync(file, lines.join('\n'));
  fs.writeFileSync(file.replace(/\.md$/, '.json'), JSON.stringify({ at: new Date().toISOString(), baseUrl: BASE_URL, findings: FINDINGS }, null, 2));
  return file;
}

(async () => {
  console.log(`\nInferray issue verification | ${new Date().toISOString()} | ${BASE_URL} | N=${N}\n`);
  await loadModels();
  const all = { 0: ['Price audit (free)', t0], 1: ['Prompt token mismatch', t1], 2: ['Charged cost vs list price', t2], 3: ['Reasoning models vs token limit', t3], 4: ['Catalogue gaps', t4], 5: ['Platform latency isolation', t5], 6: ['Image cost reconcile', t6] };
  for (const k of TESTS) {
    if (!all[k]) continue;
    console.log(`\n===== TEST ${k}: ${all[k][0]} =====`);
    try { await all[k][1](); } catch (e) { console.error(`Test ${k} crashed:`, e?.message || e); finding({ id: Number(k), title: all[k][0], status: 'ERROR', summary: String(e?.message || e), rows: [], ask: '' }); }
  }
  console.log('\n===== FINDINGS =====');
  console.table(FINDINGS.map((f) => ({ '#': f.id, issue: f.title, result: f.status, detail: snip(f.summary, 110) })));
  const file = writeEvidence();
  console.log(`\nEvidence for Inferray: ${file}\nRaw data: ${file.replace(/\.md$/, '.json')}\n`);
})().catch((e) => { console.error('Crashed:', e); process.exit(1); });