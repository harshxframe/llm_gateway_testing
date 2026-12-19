#!/usr/bin/env node
/**
 * Inferray benchmark — OpenAI SDK (same as Inferray docs).
 *
 * Tests: inference, streaming (TTFT), total latency, platform latency,
 *        rate limit, media generation. Logs: response, latency, tokens, cost, network.
 *
 * Setup:  npm install
 *         cp .env.example .env   -> paste INFERRAY_API_KEY
 * Run:    node index.js
 */
import OpenAI from 'openai';
import dns from 'node:dns/promises';
import net from 'node:net';
import tls from 'node:tls';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ---------- .env loader ----------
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

// ---------- config ----------
const API_KEY = process.env.INFERRAY_API_KEY;
if (!API_KEY) {
  console.error('Missing INFERRAY_API_KEY. Put it in .env (see .env.example).');
  process.exit(1);
}
const BASE_URL = process.env.INFERRAY_BASE_URL || 'https://api.inferray.com/v1';

const CFG = {
  models: (process.env.MODELS || '').split(',').map((s) => s.trim()).filter(Boolean), // optional: only these model keys
  imageModels: (process.env.IMAGE_MODELS || '').split(',').map((s) => s.trim()).filter(Boolean),
  runs: Number(process.env.RUNS || 3),
  maxTokens: Number(process.env.MAX_TOKENS || 300),
  prompt: process.env.PROMPT || 'In exactly three short sentences, explain what an API gateway does.',
  rateBurst: Number(process.env.RATE_BURST || 12),
  rateModel: process.env.RATE_MODEL || '',
  imagePrompt: process.env.IMAGE_PROMPT || 'a quartz crystal on a workbench, studio lighting',
  imageSize: process.env.IMAGE_SIZE || '',
  saveImages: process.env.SAVE_IMAGES === '1',
  skipMedia: process.env.SKIP_MEDIA === '1',
  skipRate: process.env.SKIP_RATE === '1',
  timeoutMs: Number(process.env.TIMEOUT_MS || 120000),
};

// Same as the docs quickstart. maxRetries: 0 so 429s are measured, not hidden by SDK retries.
const client = new OpenAI({ baseURL: BASE_URL, apiKey: API_KEY, maxRetries: 0, timeout: CFG.timeoutMs });

// ---------- models under test (hardcoded) ----------
// M(name, provider, type, openRouterSlug, inputCost, outputCost, imageOutputCost) -> USD per 1M tokens
const M = (name, provider, type, openRouterSlug, inputCost, outputCost, imageOutputCost = null) => ({
  name, provider, type, openRouterSlug, availabilityStatus: 'active', inputCost, outputCost, imageOutputCost,
});
const aiModels = {
  'deepseek-v4-1-flash': M('DeepSeek V4.1 Flash', 'DeepSeek', 'text', 'deepseek/deepseek-v4.1-flash', 0.049, 0.375),
  'gemini-3-8-flash': M('Gemini 3.8 Flash', 'Google', 'text', 'google/gemini-3.8-flash', 0.825, 4.125),
  'gpt-6-luna': M('GPT-6 Luna', 'OpenAI', 'text', 'openai/gpt-6-luna', 0.1, 0.5),
  'claude-haiku-5-5': M('Claude Haiku 5.5', 'Anthropic', 'text', 'anthropic/claude-haiku-5.5', 0.1, 0.5),
  'glm-5-3-flash': M('GLM 5.3 Flash', 'Z.ai', 'text', 'z-ai/glm-5.3-flash', 0.041191, 0.375),
  'claude-sonnet-5-5': M('Claude Sonnet 5.5', 'Anthropic', 'text', 'anthropic/claude-sonnet-5.5', 2, 10),
  'gpt-6-luna-pro': M('GPT-6 Luna Pro', 'OpenAI', 'text', 'openai/gpt-6-luna-pro', 0.1, 0.5),
  'deepseek-v4-pro': M('DeepSeek V4 Pro', 'DeepSeek', 'text', 'deepseek/deepseek-v4-pro-0813', 0.66, 1.98),
  'kimi-k2-6': M('Kimi K2.6', 'Moonshot AI', 'text', 'moonshotai/kimi-k2.6', 0.65, 3.41),
  'claude-opus-5-5': M('Claude Opus 5.5', 'Anthropic', 'text', 'anthropic/claude-opus-5.5', 4, 20),
  'gpt-5-6-sol': M('GPT-5.6 Sol', 'OpenAI', 'text', 'openai/gpt-5.6-sol', 4, 20),
  'gemini-3-1-flash-lite-image': M('Nano Banana 2 Lite', 'Google', 'image', 'google/gemini-3.1-flash-lite-image', 0.25, 1.5, 30),
  'gemini-nano-banana-2-1': M('Nano Banana 2.1', 'Google', 'image', 'google/gemini-nano-banana-2.1', 1.5, 7.5, 30),
  'gemini-3-pro-image': M('Nano Banana Pro', 'Google', 'image', 'google/gemini-3-pro-image', 2, 12, 120),
  'gpt-5-4-image-2': M('GPT-5.4 Image 2', 'OpenAI', 'image', 'openai/gpt-5.4-image-2', 8, 15, 30),
};

// ---------- helpers ----------
const now = () => performance.now();
const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const round = (x, d = 1) => (num(x) === null ? null : Math.round(x * 10 ** d) / 10 ** d);
const diff = (a, b) => (a == null || b == null ? null : round(a - b));
const clean = (a) => a.filter((x) => num(x) !== null);
const avg = (a) => { a = clean(a); return a.length ? round(a.reduce((s, x) => s + x, 0) / a.length) : null; };
const min = (a) => { a = clean(a); return a.length ? round(Math.min(...a)) : null; };
const max = (a) => { a = clean(a); return a.length ? round(Math.max(...a)) : null; };
const pct = (a, p) => {
  a = clean(a).sort((x, y) => x - y);
  return a.length ? round(a[Math.min(a.length - 1, Math.ceil((p / 100) * a.length) - 1)]) : null;
};
const sum = (a) => clean(a).reduce((s, x) => s + x, 0);
const usd = (x) => (num(x) === null ? null : Number(x.toFixed(6)));
const snip = (s, n = 60) => (s ? String(s).replace(/\s+/g, ' ').slice(0, n) : '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const hdr = (h, k) => (!h ? null : typeof h.get === 'function' ? h.get(k) : h[k] ?? null);
function interestingHeaders(h) {
  const out = {};
  const entries = h && typeof h.entries === 'function' ? [...h.entries()] : Object.entries(h || {});
  for (const [k, v] of entries) if (/request-id|latency|timing|duration|provider|retry-after|ratelimit|cf-ray|^server$/i.test(k)) out[k] = v;
  return out;
}

const LOGS = []; // one row per request, for the report
function log(test, model, s) {
  LOGS.push({
    time: new Date().toISOString(),
    test,
    model,
    status: s.status,
    ok: s.ok,
    latencyMs: s.timing.total,
    ttftMs: s.timing.ttft,
    promptTokens: s.promptTokens,
    completionTokens: s.completionTokens,
    totalTokens: s.totalTokens,
    costUsd: usd(s.cost),
    requestId: s.requestId,
    network: `headers=${s.timing.headers ?? '-'}ms ttft=${s.timing.ttft ?? '-'}ms total=${s.timing.total ?? '-'}ms`,
    response: snip(s.error ? `ERROR: ${s.error}` : s.text, 120),
  });
}

// ---------- SDK call wrappers ----------
function build({ ok, status, error, text, usage, headers, t0, tHeaders, tFirst, tEnd, chunks }) {
  return {
    ok,
    status,
    error: error ? String(error) : null,
    text: text || '',
    promptTokens: usage?.prompt_tokens ?? usage?.input_tokens,
    completionTokens: usage?.completion_tokens ?? usage?.output_tokens,
    totalTokens: usage?.total_tokens ?? (usage ? (usage.prompt_tokens || 0) + (usage.completion_tokens || 0) : undefined),
    cost: num(usage?.cost),
    requestId: hdr(headers, 'x-request-id') || hdr(headers, 'request-id') || hdr(headers, 'cf-ray') || '',
    retryAfter: hdr(headers, 'retry-after'),
    headers: interestingHeaders(headers),
    chunks: chunks ?? null,
    usageSeen: usage != null,
    timing: { headers: diff(tHeaders, t0), ttft: tFirst != null ? diff(tFirst, t0) : null, total: diff(tEnd, t0) },
  };
}
const failure = (e, t0) =>
  build({ ok: false, status: e?.status ?? 0, error: e?.error?.message || e?.message || String(e), headers: e?.headers, t0, tEnd: now() });

async function chat(model, { stream = false, prompt = CFG.prompt, maxTokens = CFG.maxTokens } = {}) {
  let tokenKey = 'max_tokens';
  for (let attempt = 0; attempt < 2; attempt++) {
    const t0 = now();
    try {
      const params = { model, messages: [{ role: 'user', content: prompt }], [tokenKey]: maxTokens };
      if (!stream) {
        const { data, response } = await client.chat.completions.create(params).withResponse();
        const tEnd = now();
        return build({
          ok: true, status: response.status, text: data.choices?.[0]?.message?.content, usage: data.usage,
          headers: response.headers, t0, tHeaders: tEnd, tEnd,
        });
      }
      const { data: s, response } = await client.chat.completions
        .create({ ...params, stream: true, stream_options: { include_usage: true } })
        .withResponse();
      const tHeaders = now();
      let text = '', usage = null, tFirst = null, chunks = 0;
      for await (const chunk of s) {
        chunks++;
        if (chunk.usage) usage = chunk.usage;
        const d = chunk.choices?.[0]?.delta;
        const piece = d?.content || d?.reasoning_content || d?.reasoning;
        if (piece && tFirst == null) tFirst = now();
        if (typeof d?.content === 'string') text += d.content;
      }
      return build({ ok: true, status: response.status, text, usage, headers: response.headers, t0, tHeaders, tFirst, tEnd: now(), chunks });
    } catch (e) {
      // some newer models want max_completion_tokens instead of max_tokens
      if (e?.status === 400 && attempt === 0 && /max_completion_tokens/i.test(e.message || '')) { tokenKey = 'max_completion_tokens'; continue; }
      return failure(e, t0);
    }
  }
}

// ---------- model resolution ----------
// Inferray id = model key above, else the OpenRouter slug tail; must exist in GET /v1/models.
function resolveModels(catalog) {
  const ids = new Set(catalog.map((m) => m.id));
  const resolve = ([key, m]) => {
    const slug = m.openRouterSlug || '';
    const tail = slug.split('/').pop();
    const cands = [key, tail, tail.replace(/\./g, '-'), slug].filter(Boolean);
    const id = ids.size ? cands.find((c) => ids.has(c)) || null : key;
    return { key, id, name: m.name, provider: m.provider, inPrice: m.inputCost, outPrice: m.outputCost };
  };
  const pick = (type, only) =>
    Object.entries(aiModels)
      .filter(([k, m]) => m.type === type && m.availabilityStatus === 'active' && (!only.length || only.includes(k)))
      .map(resolve);
  return { text: pick('text', CFG.models), image: pick('image', CFG.imageModels) };
}

// ---------- network probe (DNS / TCP / TLS) ----------
// The SDK hides connection setup, so measure it once directly against the API host.
async function networkProbe() {
  const u = new URL(BASE_URL);
  if (u.protocol !== 'https:') return { host: u.hostname, note: 'not https, skipped' };
  const port = Number(u.port || 443);
  try {
    const t0 = now();
    const { address } = await dns.lookup(u.hostname);
    const t1 = now();
    return await new Promise((resolve) => {
      const raw = net.connect(port, address, () => {
        const t2 = now();
        const s = tls.connect({ socket: raw, servername: u.hostname }, () => {
          const t3 = now();
          const info = { host: u.hostname, ip: address, dnsMs: diff(t1, t0), tcpMs: diff(t2, t1), tlsMs: diff(t3, t2), tlsVersion: s.getProtocol() };
          s.end();
          resolve(info);
        });
        s.on('error', (e) => resolve({ host: u.hostname, ip: address, error: e.message }));
      });
      raw.setTimeout(10000, () => raw.destroy(new Error('connect timeout')));
      raw.on('error', (e) => resolve({ host: u.hostname, ip: address, error: e.message }));
    });
  } catch (e) {
    return { host: u.hostname, error: e.message };
  }
}

// ---------- tests ----------
async function platformBaseline() {
  // client.models.list() = auth + gateway round trip with NO model inference -> "platform latency"
  const times = [];
  let catalog = [];
  for (let i = 0; i < 6; i++) {
    const t0 = now();
    const page = await client.models.list();
    const t = now() - t0;
    if (i === 0) { catalog = page.data || []; continue; } // first call = cold connection, not counted
    times.push(t);
  }
  return { catalog, times };
}

async function inferenceTest(models) {
  const rows = [];
  for (const m of models) {
    const rs = [];
    for (let i = 0; i < CFG.runs; i++) {
      const s = await chat(m.id, { stream: false });
      log('inference', m.id, s);
      rs.push(s);
      process.stdout.write(`  inference  ${m.id.padEnd(32)} #${i + 1} ${s.ok ? `${s.timing.total}ms` : `FAIL ${snip(s.error, 70)}`}\n`);
    }
    const okRuns = rs.filter((r) => r.ok);
    // expected cost from the hardcoded prices vs what Inferray actually charged
    const lists = okRuns
      .map((r) => (r.promptTokens != null && r.completionTokens != null && m.inPrice != null ? (r.promptTokens * m.inPrice + r.completionTokens * m.outPrice) / 1e6 : null))
      .filter((x) => x !== null);
    const listCost = lists.length ? sum(lists) / lists.length : null;
    const charged = okRuns.length ? sum(okRuns.map((r) => r.cost)) / okRuns.length : null;
    rows.push({
      model: m.id,
      provider: m.provider,
      ok: `${okRuns.length}/${rs.length}`,
      avgMs: avg(okRuns.map((r) => r.timing.total)),
      minMs: min(okRuns.map((r) => r.timing.total)),
      maxMs: max(okRuns.map((r) => r.timing.total)),
      p95Ms: pct(okRuns.map((r) => r.timing.total), 95),
      promptTok: avg(okRuns.map((r) => r.promptTokens)),
      complTok: avg(okRuns.map((r) => r.completionTokens)),
      totalTok: avg(okRuns.map((r) => r.totalTokens)),
      avgCostUsd: usd(charged),
      listCostUsd: usd(listCost),
      costVsListPct: charged != null && listCost ? round(((charged - listCost) / listCost) * 100) : null,
      response: snip(okRuns[0] ? okRuns[0].text : rs[0] && rs[0].error, 50),
    });
  }
  return rows;
}

async function streamingTest(models) {
  const rows = [];
  const hdrs = [];
  for (const m of models) {
    const rs = [];
    for (let i = 0; i < CFG.runs; i++) {
      const s = await chat(m.id, { stream: true });
      log('streaming', m.id, s);
      rs.push(s);
      process.stdout.write(`  streaming  ${m.id.padEnd(32)} #${i + 1} ${s.ok ? `ttft ${s.timing.ttft}ms / total ${s.timing.total}ms` : `FAIL ${snip(s.error, 70)}`}\n`);
    }
    const okRuns = rs.filter((r) => r.ok);
    const tps = okRuns.map((r) => {
      const genMs = r.timing.total - (r.timing.ttft || 0);
      return r.completionTokens && genMs > 0 ? (r.completionTokens / genMs) * 1000 : null;
    });
    rows.push({
      model: m.id,
      ok: `${okRuns.length}/${rs.length}`,
      ttftAvgMs: avg(okRuns.map((r) => r.timing.ttft)),
      ttftMinMs: min(okRuns.map((r) => r.timing.ttft)),
      ttftMaxMs: max(okRuns.map((r) => r.timing.ttft)),
      totalAvgMs: avg(okRuns.map((r) => r.timing.total)),
      chunks: avg(okRuns.map((r) => r.chunks)),
      tokPerSec: avg(tps),
      usageInStream: okRuns.length ? okRuns.every((r) => r.usageSeen) : false,
      avgCostUsd: okRuns.length ? usd(sum(okRuns.map((r) => r.cost)) / okRuns.length) : null,
    });
    const first = rs[0];
    hdrs.push({
      model: m.id,
      headersMs: first.timing.headers,
      requestId: first.requestId,
      extraHeaders: JSON.stringify(first.headers).slice(0, 90),
    });
  }
  return { rows, hdrs };
}

async function rateLimitTest(models) {
  const target = CFG.rateModel || (models.slice().sort((a, b) => (a.outPrice ?? 1e9) - (b.outPrice ?? 1e9))[0] || {}).id;
  if (!target) return null;
  console.log(`  rate-limit burst: ${CFG.rateBurst} parallel requests on ${target}`);
  const t0 = now();
  const rs = await Promise.all(
    Array.from({ length: CFG.rateBurst }, () => chat(target, { prompt: 'Reply with the single word: ok', maxTokens: 16 }))
  );
  const wall = round(now() - t0);
  rs.forEach((s) => log('rate-limit', target, s));
  const ok = rs.filter((r) => r.ok).length;
  const limited = rs.filter((r) => r.status === 429);
  const other = rs.filter((r) => !r.ok && r.status !== 429);
  const retryAfter = limited.map((r) => Number(r.retryAfter)).filter(Number.isFinite);

  let recovered = 'n/a';
  if (limited.length) {
    const wait = Math.min(Math.max(...retryAfter, 1), 30);
    await sleep(wait * 1000);
    const again = await chat(target, { prompt: 'Reply with the single word: ok', maxTokens: 16 });
    log('rate-limit-recovery', target, again);
    recovered = again.ok ? `yes (after ${wait}s)` : `no (HTTP ${again.status})`;
  }
  return {
    model: target,
    burst: CFG.rateBurst,
    ok,
    http429: limited.length,
    otherErrors: other.length,
    firstOtherError: other[0] ? snip(`HTTP ${other[0].status} ${other[0].error}`, 70) : '',
    retryAfterSec: retryAfter.length ? [...new Set(retryAfter)].join(',') : '',
    wallMs: wall,
    okP50Ms: pct(rs.filter((r) => r.ok).map((r) => r.timing.total), 50),
    okP95Ms: pct(rs.filter((r) => r.ok).map((r) => r.timing.total), 95),
    totalCostUsd: usd(sum(rs.map((r) => r.cost))),
    recovered,
  };
}

async function mediaTest(m) {
  const t0 = now();
  let s, bytes = null;
  try {
    const params = { model: m.id, prompt: CFG.imagePrompt, n: 1 };
    if (CFG.imageSize) params.size = CFG.imageSize;
    const { data, response } = await client.images.generate(params, { timeout: 240000 }).withResponse();
    const tEnd = now();
    const item = data.data?.[0];
    bytes = item?.b64_json ? Math.round(item.b64_json.length * 0.75) : null;
    s = build({
      ok: !!item, status: response.status, error: item ? null : 'no image in response',
      text: item ? `image ${bytes ? Math.round(bytes / 1024) + 'KB' : item.url || ''}` : '',
      usage: data.usage, headers: response.headers, t0, tHeaders: tEnd, tEnd,
    });
    if (item && CFG.saveImages && item.b64_json) {
      const dir = path.join(__dirname, 'output');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, `${m.id.replace(/[^\w.-]/g, '_')}.png`), Buffer.from(item.b64_json, 'base64'));
    }
  } catch (e) {
    s = failure(e, t0);
  }
  log('media', m.id, s);
  process.stdout.write(`  media      ${m.id.padEnd(32)} ${s.ok ? `${s.timing.total}ms` : `FAIL ${snip(s.error, 70)}`}\n`);
  return {
    model: m.id, name: m.name, ok: s.ok, status: s.status,
    latencyMs: s.timing.total, imageKB: bytes ? Math.round(bytes / 1024) : null,
    inputTok: s.promptTokens ?? null, outputTok: s.completionTokens ?? null, costUsd: usd(s.cost),
    error: s.error ? snip(s.error, 80) : '',
  };
}

// ---------- main ----------
(async () => {
  console.log(`\nInferray benchmark | ${new Date().toISOString()} | base ${BASE_URL} | runs=${CFG.runs}\n`);

  console.log('[1/5] Platform baseline (models.list, no inference) + network probe');
  const network = await networkProbe();
  const base = await platformBaseline();
  const platform = {
    models_in_catalog: base.catalog.length,
    platformAvgMs: avg(base.times),
    platformMinMs: min(base.times),
    platformMaxMs: max(base.times),
    platformP50Ms: pct(base.times, 50),
  };

  const resolved = resolveModels(base.catalog);
  const models = resolved.text.filter((m) => m.id);
  const imageModels = resolved.image.filter((m) => m.id);
  const notFound = [...resolved.text, ...resolved.image].filter((m) => !m.id).map((m) => ({ key: m.key, name: m.name, provider: m.provider }));
  if (!models.length) { console.error('No hardcoded text models found in Inferray /v1/models. Check the keys.'); console.table(notFound); process.exit(1); }
  console.log(`Text models (${models.length}): ${models.map((m) => m.id).join(', ')}`);
  console.log(`Image models (${imageModels.length}): ${imageModels.map((m) => m.id).join(', ') || '-'}`);
  if (notFound.length) console.log(`Not in Inferray catalog (skipped): ${notFound.map((m) => m.key).join(', ')}`);
  console.log('');

  console.log('[2/5] Inference test (non-streaming)');
  const inference = await inferenceTest(models);

  console.log('\n[3/5] Streaming test (TTFT)');
  const streaming = await streamingTest(models);

  let rate = null;
  if (!CFG.skipRate) { console.log('\n[4/5] Rate limit test'); rate = await rateLimitTest(models); } else console.log('\n[4/5] Rate limit test skipped');

  let media = null;
  if (!CFG.skipMedia) {
    console.log('\n[5/5] Media generation test');
    media = [];
    for (const m of imageModels) media.push(await mediaTest(m)); // sequential: new accounts allow 1 image at a time
  } else console.log('\n[5/5] Media generation test skipped');

  // ---------- report ----------
  const totalCost = usd(sum(LOGS.map((l) => l.costUsd)));
  const line = (t) => console.log(`\n===== ${t} =====`);

  line('PLATFORM LATENCY (gateway round trip, no model inference)');
  console.table([platform]);

  line('NETWORK DETAILS (DNS / TCP / TLS to API host)');
  console.table([network]);

  line('INFERENCE TEST: total latency, tokens, cost (avg over runs)');
  console.table(inference);

  line('STREAMING TEST: time to first token, throughput');
  console.table(streaming.rows);

  line('RESPONSE HEADERS (first streaming request per model)');
  console.table(streaming.hdrs);

  if (rate) { line('RATE LIMIT TEST'); console.table([rate]); }
  if (media && media.length) { line('MEDIA GENERATION TEST'); console.table(media); }
  if (notFound.length) { line('MODELS NOT FOUND ON INFERRAY (skipped)'); console.table(notFound); }

  line('REQUEST LOGS');
  console.table(LOGS.map((l) => ({ ...l, time: l.time.slice(11, 19) })));

  console.log(`\nTotal requests: ${LOGS.length} | failed: ${LOGS.filter((l) => !l.ok).length} | total cost: $${totalCost}`);

  const outFile = path.join(__dirname, `benchmark-results-${Date.now()}.json`);
  fs.writeFileSync(outFile, JSON.stringify({ at: new Date().toISOString(), config: CFG, platform, network, inference, streaming, rate, media, totalCostUsd: totalCost, logs: LOGS }, null, 2));
  console.log(`Saved: ${outFile}\n`);
})().catch((e) => {
  console.error('Benchmark crashed:', e);
  process.exit(1);
});