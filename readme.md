# Inferray API — Benchmark & Audit README

**Target:** `https://api.inferray.com/v1` · host `api.inferray.com` · IP `34.120.84.64`
**Benchmark run:** 2026-12-19T15:12:27.087Z
**Findings report:** 2026-12-19T15:32:16.068Z
**Source files:** benchmark run log (JSON) + findings report (JSON)

This README is written **only from Inferray's own recorded behavior and Inferray's own published price list**. No external catalogue or third-party price comparison is included. Every number below comes from the two source JSON files.

---

## 1. Configuration used

| Setting | Value |
|---|---|
| Runs per model | 3 |
| `maxTokens` | 300 |
| Prompt | *"In exactly three short sentences, explain what an API gateway does."* |
| Rate burst | 12 concurrent |
| Timeout | 120,000 ms |
| Media tests | enabled |
| Rate tests | enabled |
| Save images | false |
| Models in `/v1/models` | 348 |
| Reported platform latency | avg 465.2 ms · min 393.7 · max 666.8 · p50 420.3 |

**Network path recorded:** DNS 452.5 ms · TCP 27.5 ms · TLS 58.8 ms · TLSv1.3.
**Total benchmark spend:** `$0.263386` — of which `$0.212428` (≈81%) was 3 image-generation calls.

---

## 2. What was tested

1. Non-streaming inference — 10 models × 3 runs
2. Streaming inference — same 10 models × 3 runs (TTFT, total, chunks, tok/s, in-stream usage)
3. Rate limiting — 12 concurrent requests on `deepseek-v4.1-flash` + recovery probe
4. Image generation — 3 media models
5. Billed-cost reconciliation against **Inferray's own `/v1/models` listed price**
6. Stream vs non-stream prompt-token parity — `deepseek-v4.1-flash`, `deepseek-v4-pro`
7. Reasoning-token behavior — `max_tokens` 300 vs 2000, `reasoning_effort` none/low, `reasoning.enabled=false`
8. Catalogue inspection — `/v1/models` contents and ID style
9. Gateway-overhead probes — `models.list`, `models.retrieve`, 401 edge, `max_tokens=1` completion

---

## 3. Results

### 3.1 Non-streaming inference (3 runs each)

| Model | Provider | OK | Avg ms | Min–Max ms | Prompt tok | Compl tok | Avg cost USD |
|---|---|---|---|---|---|---|---|
| deepseek-v4.1-flash | DeepSeek | 3/3 | 2297.1 | 2047.6–2498.1 | 475.7 | 85.3 | 0.000122 |
| gemini-3.8-flash | Google | 3/3 | 4429.8 | 4222.6–4585.7 | 14 | 296 | 0.002241 |
| gpt-6-luna | OpenAI | 3/3 | 2395.8 | 2022.3–2782.6 | 19 | 59.7 | 0.000031 |
| claude-haiku-5-5 | Anthropic | 3/3 | 1850.3 | 1763.4–1946.7 | 28 | 102 | 0.000054 |
| glm-5.3-flash | Z.ai | 3/3 | 1938.1 | 1867.9–2048.3 | 25 | 262.7 | 0.000135 |
| claude-sonnet-5-5 | Anthropic | 3/3 | 2087.1 | 2035.8–2180 | 28 | 101 | 0.001066 |
| deepseek-v4-pro | DeepSeek | 3/3 | 2862.9 | 2766.5–2984.9 | 96 | 103.3 | 0.000268 |
| kimi-k2.6 | Moonshot AI | 3/3 | 5083.4 | 4906.7–5240.9 | 20 | 280.3 | 0.00113 |
| claude-opus-5-5 | Anthropic | 3/3 | 1979.1 | 1817.9–2178.9 | 28 | 94.7 | 0.002005 |
| gpt-5.6-sol | OpenAI | 3/3 | 2465.5 | 2134.5–2761.5 | 19 | 41.7 | 0.001345 |

All 10 models returned `ok: 3/3`.

### 3.2 Streaming (3 runs each)

| Model | OK | TTFT avg (min–max) ms | Total avg ms | Chunks | tok/s | Cost USD |
|---|---|---|---|---|---|---|
| deepseek-v4.1-flash | 3/3 | 1428.3 (983.9–1983.2) | 1742.7 | 10.3 | 193.2 | 0.000039 |
| gemini-3.8-flash | 3/3 | 3831.5 (3323.5–4718.6) | 4253.2 | 5.3 | 4039.2 | 0.002241 |
| gpt-6-luna | 3/3 | 1876 (1777.5–1993.5) | 2220.5 | 60.7 | 257.2 | 0.000035 |
| claude-haiku-5-5 | 3/3 | 1754.8 (1395.4–2253) | 2348.8 | 31.3 | 174.5 | 0.000055 |
| glm-5.3-flash | 3/3 | 1556.1 (1300.7–1963.5) | 3741.2 | 89.3 | 117.3 | 0.000132 |
| claude-sonnet-5-5 | 3/3 | 1440.7 (1293–1698) | 2169 | 27.3 | 142.9 | 0.001056 |
| deepseek-v4-pro | 3/3 | 2061.4 (1696–2624.3) | 3278.8 | 122.7 | 100 | 0.000302 |
| kimi-k2.6 | 3/3 | 2176.8 (1623–3085.5) | 4633.5 | 286.3 | 115.6 | 0.001139 |
| claude-opus-5-5 | 3/3 | 1191.6 (1068.8–1369.4) | 2019.2 | 23.3 | 118.7 | 0.002059 |
| gpt-5.6-sol | 3/3 | 2027.7 (1793.4–2356.2) | 2458.4 | 34.7 | 121.6 | 0.001525 |

All streaming rows reported `usageInStream: true` and `ok: 3/3`.

### 3.3 Rate limiting

| Metric | Value |
|---|---|
| Model | deepseek-v4.1-flash |
| Burst | 12 |
| HTTP 200 | 5 |
| HTTP 429 | 7 |
| Other errors | 0 |
| `Retry-After` | 2 s |
| Wall time | 1423.4 ms |
| OK p50 / p95 | 1300.3 / 1423.2 ms |
| Recovery probe | HTTP 200 in 1282.4 ms |
| Recovered | **yes (after 2 s)** |

Recorded 429 body: *"Your organization can have 5 requests in progress at a time. Wait for one to finish, then retry."* — i.e., Inferray enforces a **5 in-progress** cap at this tier.

### 3.4 Image generation

| Model (name) | Status | Latency ms | Image KB | In tok | Out tok | Cost USD |
|---|---|---|---|---|---|---|
| gemini-3.1-flash-lite-image (Nano Banana 2 Lite) | 200 | 4977.3 | 703 | 19 | 1542 | 0.034238 |
| gemini-nano-banana-2.1 (Nano Banana 2.1) | 200 | 13129.2 | 799 | 19 | 2073 | 0.040776 |
| gemini-3-pro-image (Nano Banana Pro) | 200 | 11735.9 | 826 | 19 | 1368 | 0.137414 |

Prompt used: *"a quartz crystal on a workbench, studio lighting"*. All 3 returned `ok: true`.

### 3.5 Gateway-overhead probes

| Probe | Runs | Median ms | Min ms |
|---|---|---|---|
| `models.list` (348-model payload) | 5 | 410.9 | 401.9 |
| `models.retrieve` (single model) | 5 | 334.1 | 321.3 |
| invalid key → 401 (edge only) | 3 | 613.8 | 513.2 |
| claude-haiku-5-5, `max_tokens=1` | 5 | 1475.1 | 1432.9 |

Report note: the gap between the edge number and the 1-token completion is **gateway plus provider time**; it cannot be split further without server-side timing.

---

## 4. Inferray's own published price list (from `/v1/models`)

Per 1M tokens, as Inferray itself lists them:

| Model | In (USD/1M) | Out (USD/1M) |
|---|---|---|
| deepseek-v4.1-flash | 0.15 | 0.6 |
| deepseek-v4-pro | 0.66 | 1.98 |
| gemini-3.8-flash | 1.5 | 7.5 |
| gpt-5.6-sol | 5 | 30 |
| glm-5.3-flash | 0.15 | 0.5 |
| kimi-k2.6 | 0.95 | 4 |
| claude-haiku-5-5 | 0.1 | 0.5 |
| claude-sonnet-5-5 | 2 | 10 |
| gpt-6-luna | 0.1 | 0.5 |

(`claude-opus-5-5` was benchmarked but is not in the price-reconciliation table of the report; only its recorded charge `$0.002005` is available.)

---

## 5. Findings (Inferray-only view)

### 5.1 Billed cost reconciles with Inferray's own listed price — CONFIRMED
Charged amounts match Inferray's own `/v1/models` listed price on every row checked. Representative reconciliation:

| Model | Run | Prompt tok | Compl tok | Reasoning tok | Charged USD | Expected at Inferray list USD | Verdict |
|---|---|---|---|---|---|---|---|
| deepseek-v4.1-flash | 1 | 43 | 154 | 101 | 0.000099 | 0.000099 | matches Inferray listed price |
| deepseek-v4.1-flash | 2 | 17 | 63 | 0 | 0.00004 | 0.00004 | matches Inferray listed price |
| gemini-3.8-flash | 1 | 14 | 296 | 285 | 0.002241 | 0.002241 | matches Inferray listed price |
| gpt-5.6-sol | 1 | 19 | 47 | 13 | 0.001505 | 0.001505 | matches Inferray listed price |
| glm-5.3-flash | 1 | 25 | 276 | 211 | 0.000142 | 0.000142 | matches Inferray listed price |
| kimi-k2.6 | 1 | 20 | 300 | 299 | 0.001219 | 0.001219 | matches Inferray listed price |
| claude-haiku-5-5 | 1 | 28 | 106 | 0 | 0.000056 | 0.000056 | matches Inferray listed price |
| deepseek-v4-pro | 1 | 96 | 60 | 15 | 0.000182 | 0.000182 | matches Inferray listed price |

**Observation:** there is **no internal billing discrepancy** — what Inferray charges is what Inferray lists. Cost can be reproduced from token counts once reasoning tokens are accounted for (see §5.3).
**Open ask:** *For reasoning models, are reasoning tokens included in `usage.completion_tokens`? Can `usage` report reasoning tokens explicitly so cost can be reproduced from token counts?*

### 5.2 Stream vs non-stream prompt-token parity — NOT REPRODUCED
On repeated checks, streaming and non-streaming report **identical prompt tokens** for the same messages:

- `deepseek-v4.1-flash`, 3-sentence prompt — non-stream `17,17,17,17,17` vs stream `17,17,17,17,17` (mean 17, cached 0, cost mean $0.000039)
- `deepseek-v4.1-flash`, `"hi"` — non-stream `5,5,5,5,5` vs stream `5,5,5,5,5` (mean 5, cost mean $0.000007–0.000008)
- `deepseek-v4-pro`, 3-sentence prompt — non-stream `96×5` vs stream `96×5` (mean 96, cost mean $0.000308–0.000316)

**Conclusion in report:** the suspected divergence was **not reproduced**. Both paths look identical now.
**Open ask (historical):** *why an earlier run showed a divergence — is anything injected on one path, and is it billed?*

### 5.3 Reasoning models + small `max_tokens` — CONFIRMED problem
At `max_tokens=300`, **2 of 3 reasoning models** returned empty or cut-off replies (`kimi-k2.6`, `gemini-3.8-flash`); 7 other cases returned complete replies. `gemini-3.8-flash` **rejected** `reasoning_effort: none` with HTTP 400.

| Model | Case | HTTP | Finish | Content chars | Compl tok | Reasoning tok | Cost USD | Note |
|---|---|---|---|---|---|---|---|---|
| kimi-k2.6 | max_tokens 300 | 200 | length | 250 | 300 | 256 | 0.001203 | **CUT OFF** |
| kimi-k2.6 | max_tokens 2000 | 200 | stop | 257 | 373 | 325 | 0.001495 | ok |
| kimi-k2.6 | 300 + effort none | 200 | stop | 343 | 57 | 1 | 0.000247 | reasoning off |
| kimi-k2.6 | 300 + effort low | 200 | length | 0 | 300 | 299 | 0.001219 | **EMPTY REPLY** |
| kimi-k2.6 | 300 + `reasoning.enabled=false` | 200 | length | 0 | 300 | 299 | 0.001203 | **EMPTY REPLY** |
| gemini-3.8-flash | max_tokens 300 | 200 | length | 58 | 296 | 284 | 0.002241 | **CUT OFF** |
| gemini-3.8-flash | max_tokens 2000 | 200 | stop | 237 | 525 | 484 | 0.003959 | ok |
| gemini-3.8-flash | 300 + effort none | **400** | — | — | — | — | — | **rejected** |
| gemini-3.8-flash | 300 + effort low | 200 | length | 54 | 296 | 285 | 0.002241 | **CUT OFF** |
| gemini-3.8-flash | 300 + `reasoning.enabled=false` | 200 | length | 37 | 296 | 288 | 0.002241 | **CUT OFF** |
| glm-5.3-flash | max_tokens 300 | 200 | stop | 333 | 231 | 172 | 0.000119 | ok |
| glm-5.3-flash | max_tokens 2000 | 200 | stop | 354 | 280 | 216 | 0.000144 | ok |
| glm-5.3-flash | 300 + effort none | 200 | stop | 322 | 276 | 217 | 0.000142 | ok |
| glm-5.3-flash | 300 + effort low | 200 | stop | 365 | 65 | 0 | 0.000036 | reasoning off — works |
| glm-5.3-flash | 300 + `reasoning.enabled=false` | 200 | stop | 366 | 270 | 204 | 0.000139 | ok |

**Pattern observed:** reasoning tokens are counted inside `completion_tokens` (e.g., gemini-3.8-flash: 296 completion / 285 reasoning / 58 content chars). At 300 tokens the reasoning budget alone consumes the cap.
**Open asks:**
1. *Which parameter turns reasoning off or down per model through Inferray — `reasoning_effort`, `reasoning.enabled`, or other?*
2. *Can `/v1/models` expose which models always reason?*
3. *Can reasoning text be returned so it can be shown or hidden?*

### 5.4 Catalogue inspection — CONFIRMED observations
`/v1/models` returns **348 models**. Under the tested keys:

- **`gpt-6-luna-pro`** — not found; candidates returned: `gpt-6-luna`, `gpt-5.6-luna`, `gpt-6-luna-decisions`
- **`gpt-5-4-image-2`** — not found; candidates returned: `gpt-image-2.5-sunburst`, `gpt-image-2.5-flare`, `gpt-image-2`, `gpt-image-2.6-flare`, `gpt-image-2.6-sunburst`
- **Qwen** — 38 models present (e.g., `qwen3.8-max`, `qwen-flash`, `qwen-max`, `qwen-plus`, `qwen-image-3.0-pro`, TTS variants)
- **Kimi** — 12 models present (e.g., `kimi-k3`, `kimi-k2.6`, `kimi-k3.1-pro`, `kimi-k3.1-pro-prime`)
- **Image models** (`/v1/images/generations`) — 38 present (e.g., `gemini-3-pro-image`, `gemini-nano-banana-2.1`, `gpt-image-2`, `flux-2-klein-4b`, `flux-3-klein`)
- **ID style:** Inferray uses dotted IDs (e.g., `deepseek-v4.1-flash`), not dashed.

**Open asks:** *Are `gpt-6-luna-pro` and `gpt-5-4-image-2` available under other IDs or planned? Is there a stable alias list (OpenRouter-style slugs) for reliable mapping?*

### 5.5 Gateway overhead — INFO (cannot split)
Recorded probe medians: edge-only 401 = 613.8 ms, single-model retrieve = 334.1 ms, full model list = 410.9 ms, 1-token completion = 1475.1 ms. The report states the gap is **gateway + provider**, and cannot be separated further without server-side timing.

**Open ask:** *Can responses include a server-timing-style header (gateway time vs provider time, and which upstream provider served the request)?*

---

## 6. Consolidated asks to Inferray

1. Are reasoning tokens included in `usage.completion_tokens`? Can `usage` report them separately?
2. Which parameter disables/lowers reasoning per model — `reasoning_effort`, `reasoning.enabled`, other? Can `/v1/models` flag always-reasoning models? Can reasoning text be returned?
3. Are `gpt-6-luna-pro` and `gpt-5-4-image-2` available under other IDs or planned? Is there a stable alias list?
4. Can responses include a server-timing-style header (gateway vs provider time, upstream provider identity)?
5. Historical: why did an earlier run show a stream-vs-non-stream prompt-token divergence (not reproduced here)?

---

## 7. Conclusion

- **Reliability is high on the tested path:** all 10 inference models returned `ok: 3/3`, all streaming calls `ok: 3/3` with `usageInStream: true`, all 3 image calls succeeded, and rate-limit recovery succeeded after the advertised 2 s delay.
- **Rate limiting is strict but well-behaved:** 12 concurrent → 5 allowed, 7 `429`s with `Retry-After: 2`; documented in-progress cap is 5.
- **Billing is internally consistent:** charged cost matches Inferray's own `/v1/models` listed price on every reconciliation row. No unexplained overcharge appears in the data.
- **Reasoning models are the main functional risk at small `max_tokens`:** `kimi-k2.6` and `gemini-3.8-flash` produced cut-off or empty replies at 300 tokens; `kimi-k2.6` produced empty replies under `reasoning_effort: low` and `reasoning.enabled=false`; `gemini-3.8-flash` rejected `reasoning_effort: none`. `glm-5.3-flash` was the only reasoning model that returned complete replies at 300 across all cases.
- **Stream and non-stream prompt tokens now match** on the models checked — the earlier suspected divergence did not reproduce.
- **Catalogue coverage:** 348 models including 38 Qwen, 12 Kimi, and 38 image models; `gpt-6-luna-pro` and `gpt-5-4-image-2` were not found under the tested keys; IDs use dots.
- **Gateway overhead remains unquantified** beyond the probe medians; the report explicitly says it cannot be split from provider time without server-side timing.
- **Spend profile:** `$0.263386` total — ~81% (`$0.212428`) was 3 image calls; the rest across non-streaming, streaming, and rate-limit inference.

---

## 8. Limitations (as stated in the report)

- Gateway vs provider time cannot be separated.
- Reasoning-token accounting is inferred from the data, not vendor-confirmed.
- "Not found" in the catalogue means not found under the tested keys — not proof of non-availability.
- Single prompt (`max_tokens=300`, 3 sentences), 3 runs per model; nothing here generalizes beyond the recorded runs.

---

## 9. Reference data

Request IDs for every inference, streaming, rate-limit, and media call are in the two source JSON files (the findings report carries `rids` arrays per finding; the benchmark log carries one `requestId` per call). Not reproduced here.

---

