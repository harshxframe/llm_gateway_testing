# Inferray API Benchmark & Audit — README

**Target:** `https://api.inferray.com/v1` (host `api.inferray.com`, IP `34.120.84.64`)
**Benchmark run:** 2026-12-19T15:12:27.087Z
**Findings report:** 2026-12-19T15:32:16.068Z
**Source files:** benchmark run log (JSON) + findings report (JSON)

This README summarizes only what is in those two files. No external data, no claims beyond the recorded results.

---

## 1. Scope & configuration

| Setting | Value |
|---|---|
| Runs per model | 3 |
| `maxTokens` | 300 |
| Prompt | *"In exactly three short sentences, explain what an API gateway does."* |
| Rate burst | 12 concurrent |
| Timeout | 120,000 ms |
| Media tests | enabled (`skipMedia: false`) |
| Rate tests | enabled (`skipRate: false`) |
| Save images | false |
| Platform catalog | 348 models |
| Platform latency | avg 465.2 ms · min 393.7 · max 666.8 · p50 420.3 |

**Network path recorded:** DNS 452.5 ms · TCP 27.5 ms · TLS 58.8 ms · TLSv1.3.
**Total recorded spend for the benchmark run:** `$0.263386` (≈81% of it, `$0.212428`, came from the 3 image-generation calls).

---

## 2. What was tested

1. **Non-streaming inference** — 10 models × 3 runs.
2. **Streaming inference** — same 10 models × 3 runs; TTFT, total time, chunks, tokens/sec, in-stream usage.
3. **Rate limiting** — 12 concurrent requests against `deepseek-v4.1-flash`, plus a recovery probe after the advertised retry delay.
4. **Image generation** — 3 media models.
5. **Pricing reconciliation** — Inferray `/v1/models` list price vs Korexbase catalogue price per model.
6. **Streaming vs non-streaming prompt-token parity** — repeated checks on `deepseek-v4.1-flash` and `deepseek-v4-pro`.
7. **Reasoning-token behavior and controls** — `max_tokens` 300 vs 2000, `reasoning_effort` none/low, `reasoning.enabled=false`.
8. **Catalogue gap scan** — lookups for `gpt-6-luna-pro`, `gpt-5-4-image-2`, Qwen, Kimi, image models; ID-style check.
9. **Gateway-overhead probes** — `models.list`, `models.retrieve`, invalid-key 401, `max_tokens=1` completion.

---

## 3. Results

### 3.1 Non-streaming inference (3 runs each)

| Model | Provider | OK | Avg ms | Min–Max ms | Prompt tok | Compl tok | Avg cost USD | vs list |
|---|---|---|---|---|---|---|---|---|
| deepseek-v4.1-flash | DeepSeek | 3/3 | 2297.1 | 2047.6–2498.1 | 475.7 | 85.3 | 0.000122 | **+121.2%** |
| gemini-3.8-flash | Google | 3/3 | 4429.8 | 4222.6–4585.7 | 14 | 296 | 0.002241 | **+81.8%** |
| gpt-6-luna | OpenAI | 3/3 | 2395.8 | 2022.3–2782.6 | 19 | 59.7 | 0.000031 | −1.3% |
| claude-haiku-5-5 | Anthropic | 3/3 | 1850.3 | 1763.4–1946.7 | 28 | 102 | 0.000054 | −0.2% |
| glm-5.3-flash | Z.ai | 3/3 | 1938.1 | 1867.9–2048.3 | 25 | 262.7 | 0.000135 | **+35.6%** |
| claude-sonnet-5-5 | Anthropic | 3/3 | 2087.1 | 2035.8–2180 | 28 | 101 | 0.001066 | 0% |
| deepseek-v4-pro | DeepSeek | 3/3 | 2862.9 | 2766.5–2984.9 | 96 | 103.3 | 0.000268 | 0% |
| kimi-k2.6 | Moonshot AI | 3/3 | 5083.4 | 4906.7–5240.9 | 20 | 280.3 | 0.00113 | **+16.6%** |
| claude-opus-5-5 | Anthropic | 3/3 | 1979.1 | 1817.9–2178.9 | 28 | 94.7 | 0.002005 | 0% |
| gpt-5.6-sol | OpenAI | 3/3 | 2465.5 | 2134.5–2761.5 | 19 | 41.7 | 0.001345 | **+47.9%** |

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
| Succeeded (HTTP 200) | 5 |
| HTTP 429 | 7 |
| Other errors | 0 |
| `Retry-After` | 2 s |
| Wall time | 1423.4 ms |
| OK p50 / p95 | 1300.3 / 1423.2 ms |
| Recovered | **yes (after 2 s)** |

Recorded 429 body: *"Your organization can have 5 requests in progress at a time. Wait for one to finish, then retry."*
The follow-up `rate-limit-recovery` probe returned HTTP 200 in 1282.4 ms.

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

The report notes the gap between the edge number and the 1-token completion is **gateway plus provider time**, and cannot be split further without server-side timing.

---

## 4. Findings (as recorded)

| # | Finding | Status |
|---|---|---|
| 0 | Inferray listed prices vs Korexbase catalogue | **CONFIRMED** |
| 1 | Prompt tokens differ between non-streaming and streaming (`deepseek-v4.1-flash`) | **NOT REPRODUCED** |
| 2 | Charged cost above the catalogue price | **CONFIRMED** |
| 3 | Reasoning models consume a small token limit → empty/cut-off replies | **CONFIRMED** |
| 4 | Catalogue gaps | **CONFIRMED** |
| 5 | Gateway overhead cannot be separated from provider time | **INFO** |

### Finding 0 — Listed price vs catalogue price (CONFIRMED)
Inferray's `/v1/models` price differs from the Korexbase catalogue on 5 of 9 models checked:

| Model | Cat. in | Inf. in | Δ in | Cat. out | Inf. out | Δ out | Match |
|---|---|---|---|---|---|---|---|
| deepseek-v4.1-flash | 0.049 | 0.15 | +206.1% | 0.375 | 0.6 | +60% | NO |
| deepseek-v4-pro | 0.66 | 0.66 | 0% | 1.98 | 1.98 | 0% | yes |
| gemini-3.8-flash | 0.825 | 1.5 | +81.8% | 4.125 | 7.5 | +81.8% | NO |
| gpt-5.6-sol | 4 | 5 | +25% | 20 | 30 | +50% | NO |
| glm-5.3-flash | 0.041191 | 0.15 | +264.2% | 0.375 | 0.5 | +33.3% | NO |
| kimi-k2.6 | 0.65 | 0.95 | +46.2% | 3.41 | 4 | +17.3% | NO |
| claude-haiku-5-5 | 0.1 | 0.1 | 0% | 0.5 | 0.5 | 0% | yes |
| claude-sonnet-5-5 | 2 | 2 | 0% | 10 | 10 | 0% | yes |
| gpt-6-luna | 0.1 | 0.1 | 0% | 0.5 | 0.5 | 0% | yes |

**Open ask:** *Which price list should be treated as authoritative per model, and does `/v1/models` pricing always equal the billed rate?*

### Finding 1 — Stream vs non-stream prompt-token parity (NOT REPRODUCED)
Repeated tests reported **no divergence**:

- `deepseek-v4.1-flash`, 3-sentence prompt: non-stream `17,17,17,17,17`; stream `17,17,17,17,17` (mean 17, cached 0, cost mean $0.000039).
- `deepseek-v4.1-flash`, `"hi"`: non-stream `5,5,5,5,5`; stream `5,5,5,5,5` (mean 5).
- `deepseek-v4-pro`, 3-sentence prompt: non-stream `96×5`; stream `96×5` (mean 96).

**Open ask (historical):** *Why did the earlier run show ~17 vs a different value? Is anything injected on one path, and is it billed?* In this run the two paths matched.

### Finding 2 — Charged cost above catalogue (CONFIRMED)
Charges match **Inferray's listed price**, which is above the Korexbase catalogue on the 5 flagged models. Representative rows:

| Model | Run | Prompt | Compl | Reasoning | Charged USD | Exp. catalogue USD | Exp. Inferray USD | Verdict |
|---|---|---|---|---|---|---|---|---|
| deepseek-v4.1-flash | 1 | 43 | 154 | 101 | 0.000099 | 0.00006 | 0.000099 | matches Inferray listed price |
| deepseek-v4.1-flash | 2 | 17 | 63 | 0 | 0.00004 | 0.000024 | 0.00004 | matches Inferray listed price |
| gemini-3.8-flash | 1 | 14 | 296 | 285 | 0.002241 | 0.001233 | 0.002241 | matches Inferray listed price |
| gpt-5.6-sol | 1 | 19 | 47 | 13 | 0.001505 | 0.001016 | 0.001505 | matches Inferray listed price |
| glm-5.3-flash | 1 | 25 | 276 | 211 | 0.000142 | 0.000105 | 0.000142 | matches Inferray listed price |
| kimi-k2.6 | 1 | 20 | 300 | 299 | 0.001219 | 0.001036 | 0.001219 | matches Inferray listed price |
| claude-haiku-5-5 | 1 | 28 | 106 | 0 | 0.000056 | 0.000056 | 0.000056 | matches catalogue |
| deepseek-v4-pro | 1 | 96 | 60 | 15 | 0.000182 | 0.000182 | 0.000182 | matches catalogue |

The data indicates reasoning tokens are counted inside `completion_tokens` (e.g., gemini-3.8-flash: 296 completion, 285 reasoning, 58 content chars).

**Open asks:**
1. *For reasoning models, are reasoning tokens included in `usage.completion_tokens`?* (observed pattern suggests yes)
2. *Can `usage` report reasoning tokens explicitly so cost can be reproduced from token counts?*
3. *Why does the billed cost differ from the catalogue per-token price on the flagged models?*

### Finding 3 — Reasoning models + small `max_tokens` (CONFIRMED)
2 of 3 tested reasoning models returned an empty or cut-off reply at `max_tokens=300` (`kimi-k2.6`, `gemini-3.8-flash`); 7 other cases returned complete replies. `gemini-3.8-flash` **rejected** `reasoning_effort: none` with HTTP 400.

Key rows:

| Model | Case | HTTP | Finish | Content chars | Compl tok | Reasoning tok | Cost USD | Note |
|---|---|---|---|---|---|---|---|---|
| kimi-k2.6 | max_tokens 300 | 200 | length | 250 | 300 | 256 | 0.001203 | CUT OFF |
| kimi-k2.6 | max_tokens 2000 | 200 | stop | 257 | 373 | 325 | 0.001495 | |
| kimi-k2.6 | 300 + effort none | 200 | stop | 343 | 57 | 1 | 0.000247 | reasoning disabled |
| kimi-k2.6 | 300 + effort low | 200 | length | 0 | 300 | 299 | 0.001219 | **EMPTY REPLY** |
| kimi-k2.6 | 300 + `reasoning.enabled=false` | 200 | length | 0 | 300 | 299 | 0.001203 | **EMPTY REPLY** |
| gemini-3.8-flash | max_tokens 300 | 200 | length | 58 | 296 | 284 | 0.002241 | CUT OFF |
| gemini-3.8-flash | max_tokens 2000 | 200 | stop | 237 | 525 | 484 | 0.003959 | |
| gemini-3.8-flash | 300 + effort none | **400** | — | — | — | — | — | rejected |
| gemini-3.8-flash | 300 + effort low | 200 | length | 54 | 296 | 285 | 0.002241 | CUT OFF |
| gemini-3.8-flash | 300 + `reasoning.enabled=false` | 200 | length | 37 | 296 | 288 | 0.002241 | CUT OFF |
| glm-5.3-flash | max_tokens 300 | 200 | stop | 333 | 231 | 172 | 0.000119 | |
| glm-5.3-flash | 300 + effort none | 200 | stop | 322 | 276 | 217 | 0.000142 | |
| glm-5.3-flash | 300 + effort low | 200 | stop | 365 | 65 | 0 | 0.000036 | reasoning off |

**Open asks:** *Which parameter turns reasoning off or down per model through Inferray (`reasoning_effort`, `reasoning.enabled`, other)? Can `/v1/models` expose which models always reason, and can reasoning text be returned so it can be shown or hidden?*

### Finding 4 — Catalogue gaps (CONFIRMED)
- `gpt-6-luna-pro` — **not found** under the tested keys; candidates returned: `gpt-6-luna`, `gpt-5.6-luna`, `gpt-6-luna-decisions`.
- `gpt-5-4-image-2` — **not found**; candidates: `gpt-image-2.5-sunburst`, `gpt-image-2.5-flare`, `gpt-image-2`, `gpt-image-2.6-flare`, `gpt-image-2.6-sunburst`.
- Qwen: **38 models** present (e.g., `qwen3.8-max`, `qwen-flash`, `qwen-max`, `qwen-plus`, image and TTS variants).
- Kimi: **12 models** present (e.g., `kimi-k3`, `kimi-k2.6`, `kimi-k3.1-pro`).
- Image models (`/v1/images/generations`): **38** present (e.g., `gemini-3-pro-image`, `gemini-nano-banana-2.1`, `gpt-image-2`, `flux-2-klein-4b`).
- **ID style mismatch:** Inferray uses dots (`deepseek-v4.1-flash`) where Korexbase keys use dashes.

**Open asks:** *Are GPT-6 Luna Pro and GPT-5.4 Image 2 available under other IDs or planned? Is there a stable alias list (OpenRouter-style slugs) so IDs can be mapped reliably?*

### Finding 5 — Gateway overhead (INFO)
Recorded probe medians (see §3.5): edge-only 401 = 613.8 ms, single-model retrieve = 334.1 ms, full model list = 410.9 ms, 1-token completion = 1475.1 ms. The report states the gap is **gateway + provider** and cannot be separated without server-side timing.

**Open ask:** *Can responses include a server-timing-style header (gateway time vs provider time, and which upstream provider served the request)?*

---

## 5. Consolidated vendor questions

1. **Pricing authority:** which price list is authoritative per model, and does `/v1/models` always equal the billed rate?
2. **Streaming prompt tokens:** explain the earlier observed divergence (not reproduced in this run).
3. **Reasoning tokens:** are they included in `usage.completion_tokens`; can `usage` report them separately; why does billed cost differ from the catalogue rate on flagged models?
4. **Reasoning controls:** which parameter disables/lowers reasoning per model; can `/v1/models` flag always-reasoning models; can reasoning text be returned?
5. **Catalogue:** availability/aliases for `gpt-6-luna-pro` and `gpt-5-4-image-2`; stable alias list; ID style (dots vs dashes).
6. **Timing headers:** server-timing-style breakdown of gateway vs provider time and upstream provider identity.

---

## 6. Conclusion

- **Reliability of the tested path is high:** every inference and streaming call across all 10 models returned `ok: 3/3`, all 3 image calls succeeded, and the rate-limit recovery probe succeeded after the advertised 2 s delay.
- **Rate limiting is strict but well-behaved:** 12 concurrent requests → 5 allowed, 7 `429`s with `Retry-After: 2`, and recovery confirmed. The documented cap is *5 requests in progress at a time*.
- **The main confirmed cost issue is a price-list mismatch, not an unexplained overcharge:** charged amounts equal Inferray's listed prices; where those listed prices exceed the Korexbase catalogue (5 of 9 models checked, up to +264% input on `glm-5.3-flash`), the charge exceeds catalogue expectations.
- **Reasoning models are the main functional risk at small `max_tokens`:** 2 of 3 reasoning models produced cut-off or empty replies at `max_tokens=300`; `kimi-k2.6` produced empty replies with `reasoning_effort: low` and `reasoning.enabled=false`; `gemini-3.8-flash` rejected `reasoning_effort: none`. `glm-5.3-flash` was the only reasoning model that returned complete replies at 300 across all cases.
- **The suspected streaming token divergence did not reproduce:** streaming and non-streaming now report identical prompt tokens on the checked models.
- **Catalogue coverage has gaps and an ID-style mismatch** (`gpt-6-luna-pro`, `gpt-5-4-image-2` not found; dots vs dashes).
- **Gateway overhead remains unquantified** beyond the recorded probe medians; the report explicitly says it cannot be split from provider time without server-side timing.
- **Spend profile:** the benchmark's `$0.263386` total was ~81% image generation (`$0.212428` for 3 images), with the remainder across non-streaming, streaming, and rate-limit inference.

---

## 7. Limitations (as stated in the report)

- Gateway vs provider time cannot be separated (Finding 5).
- Price authority between Inferray listing and Korexbase catalogue is unresolved (Findings 0, 2).
- Reasoning-token accounting is inferred from the data but not vendor-confirmed (Finding 2 ask).
- Catalogue absence is "not found under our keys," not proof of non-availability (Finding 4).
- Single prompt (`maxTokens=300`, 3 sentences) and 3 runs per model; this README does not generalize beyond the recorded runs.

---

## 8. Reference data

Request IDs for all inference, streaming, rate-limit, and media calls are recorded in the two source JSON files (e.g., the findings report contains `rids` arrays per finding for Findings 1, 2, and 3; the benchmark log contains one `requestId` per call). This README does not reproduce the full ID list.