# Inferray issue verification (evidence for Inferray)

Run: 2026-12-19T15:32:16.066Z | Endpoint: https://api.inferray.com/v1 | SDK: openai (Node.js) | Repeats per case: 5
All requests used a real API key; request IDs are listed so each case can be found in Inferray logs.

## Summary

| # | Issue | Result |
| --- | --- | --- |
| 0 | Inferray listed prices vs Korexbase catalogue | CONFIRMED |
| 1 | deepseek-v4.1-flash: prompt tokens differ between non-streaming and streaming | NOT REPRODUCED |
| 2 | Charged cost above the catalogue price | CONFIRMED |
| 3 | Reasoning models use up a small token limit (empty or cut-off replies) | CONFIRMED |
| 4 | Catalogue gaps | CONFIRMED |
| 5 | Gateway overhead cannot be separated from provider time | INFO |

## 0. Inferray listed prices vs Korexbase catalogue

**Result:** CONFIRMED

Inferray's own published price (GET /v1/models) differs from our catalogue for: deepseek-v4.1-flash, gemini-3.8-flash, gpt-5.6-sol, glm-5.3-flash, kimi-k2.6. This alone could explain higher charges.

| model | catalogueIn | inferrayIn | inDiffPct | catalogueOut | inferrayOut | outDiffPct | match |
| --- | --- | --- | --- | --- | --- | --- | --- |
| deepseek-v4.1-flash | 0.049 | 0.15 | 206.1 | 0.375 | 0.6 | 60 | NO |
| deepseek-v4-pro | 0.66 | 0.66 | 0 | 1.98 | 1.98 | 0 | yes |
| gemini-3.8-flash | 0.825 | 1.5 | 81.8 | 4.125 | 7.5 | 81.8 | NO |
| gpt-5.6-sol | 4 | 5 | 25 | 20 | 30 | 50 | NO |
| glm-5.3-flash | 0.041191 | 0.15 | 264.2 | 0.375 | 0.5 | 33.3 | NO |
| kimi-k2.6 | 0.65 | 0.95 | 46.2 | 3.41 | 4 | 17.3 | NO |
| claude-haiku-5-5 | 0.1 | 0.1 | 0 | 0.5 | 0.5 | 0 | yes |
| claude-sonnet-5-5 | 2 | 2 | 0 | 10 | 10 | 0 | yes |
| gpt-6-luna | 0.1 | 0.1 | 0 | 0.5 | 0.5 | 0 | yes |

**Question for Inferray:** Which price list should we treat as authoritative per model, and does /v1/models pricing always equal the billed rate?

## 1. deepseek-v4.1-flash: prompt tokens differ between non-streaming and streaming

**Result:** NOT REPRODUCED

Identical request: non-stream averaged 17 prompt tokens vs 17 when streamed (1x). For the prompt "hi": non-stream 5 vs stream 5. Both paths report similar prompt tokens now.

| model | prompt | mode | runs | promptTokens | promptMean | cachedMean | cacheWriteMean | costMeanUsd |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| deepseek-v4.1-flash | 3-sentence prompt | non-stream | 5/5 | 17,17,17,17,17 | 17 | 0 | 0 | 0.000039 |
| deepseek-v4.1-flash | 3-sentence prompt | stream | 5/5 | 17,17,17,17,17 | 17 | 0 | 0 | 0.000039 |
| deepseek-v4.1-flash | "hi" | non-stream | 5/5 | 5,5,5,5,5 | 5 | 0 | 0 | 0.000007 |
| deepseek-v4.1-flash | "hi" | stream | 5/5 | 5,5,5,5,5 | 5 | 0 | 0 | 0.000008 |
| deepseek-v4-pro | 3-sentence prompt | non-stream | 5/5 | 96,96,96,96,96 | 96 | 0 | 0 | 0.000316 |
| deepseek-v4-pro | 3-sentence prompt | stream | 5/5 | 96,96,96,96,96 | 96 | 0 | 0 | 0.000308 |

**Question for Inferray:** Why does deepseek-v4.1-flash report ~17 prompt tokens on non-streaming requests but ~17 on streaming for the same messages? Is something injected into the prompt on one path, and are we billed for it?

**Request IDs:**
- deepseek-v4.1-flash / 3-sentence prompt / non-stream: 2ee4c3e9-0591-41e0-b05a-f581d0e2cff3
- deepseek-v4.1-flash / 3-sentence prompt / stream: 6e095614-664e-444e-8883-c08b4d289c3a
- deepseek-v4.1-flash / 3-sentence prompt / stream: b7f27915-7e1a-4415-a745-1da05ef3ccbf
- deepseek-v4.1-flash / 3-sentence prompt / non-stream: 5e585cfb-87c8-4a42-9070-768b74f585bc
- deepseek-v4.1-flash / 3-sentence prompt / non-stream: 6fa2955e-f959-4b30-9846-12798182539b
- deepseek-v4.1-flash / 3-sentence prompt / stream: d3da1085-b42c-4dae-a502-39da90b40586
- deepseek-v4.1-flash / 3-sentence prompt / stream: 2456ec22-eb12-4c69-892b-30ca64b54a40
- deepseek-v4.1-flash / 3-sentence prompt / non-stream: afa8119c-d4c0-4fb7-b9bd-0e7ec3dc092b
- deepseek-v4.1-flash / 3-sentence prompt / non-stream: 602fa458-c845-4ad2-a60e-f948f33a29ed
- deepseek-v4.1-flash / 3-sentence prompt / stream: 15d3f556-4fbd-4cc0-9cd5-027975901330
- deepseek-v4.1-flash / "hi" / non-stream: 4f8d4ad3-e713-4880-9323-9ff3527ca3df
- deepseek-v4.1-flash / "hi" / stream: ca9cfff9-e9b5-4fa9-b810-eea45e4b7270
- deepseek-v4.1-flash / "hi" / stream: a53dff40-ddcb-43d9-ab61-09fba6e56cbd
- deepseek-v4.1-flash / "hi" / non-stream: 434c22aa-7082-4b59-9f12-aca14dc26f4b
- deepseek-v4.1-flash / "hi" / non-stream: b370823e-e750-4c2b-9924-10010caaf42b
- deepseek-v4.1-flash / "hi" / stream: 711a31be-1ebb-43bf-87bd-c5443277c717
- deepseek-v4.1-flash / "hi" / stream: 9d99997a-daeb-44f3-9121-a24e325cef1a
- deepseek-v4.1-flash / "hi" / non-stream: 54d70392-9572-49f0-a6e7-5e4d82748561
- deepseek-v4.1-flash / "hi" / non-stream: cd1fc9c9-0adb-4077-849a-619a80fc92fa
- deepseek-v4.1-flash / "hi" / stream: 1cb8258b-7fa7-4b3d-a3d6-6df43af77940
- deepseek-v4-pro / 3-sentence prompt / non-stream: 2a5be718-8dcb-4a43-837a-3255e1aea24a
- deepseek-v4-pro / 3-sentence prompt / stream: 779df3ac-5663-41b7-85ff-a8307986f663
- deepseek-v4-pro / 3-sentence prompt / stream: 5a7f6426-0a52-4fef-9988-d5b17a2062ce
- deepseek-v4-pro / 3-sentence prompt / non-stream: 35fe9439-101d-485e-b00f-a3e6db1dc499
- deepseek-v4-pro / 3-sentence prompt / non-stream: d1e99f07-4781-4473-8efc-4449634b189e
- deepseek-v4-pro / 3-sentence prompt / stream: 0da66e1e-7388-46f3-a155-f27e28aa1ac6
- deepseek-v4-pro / 3-sentence prompt / stream: 500d84d4-2aa0-45a0-9fae-53d09c785426
- deepseek-v4-pro / 3-sentence prompt / non-stream: 4b8a1227-1359-4bb1-93e0-79f935e625e5
- deepseek-v4-pro / 3-sentence prompt / non-stream: d9ab5616-38f9-4479-9b1d-d4a89ec58a3f
- deepseek-v4-pro / 3-sentence prompt / stream: 411ae2fa-3e2f-4b2f-8c3a-43144635a13d

## 2. Charged cost above the catalogue price

**Result:** CONFIRMED

Cost follows Inferray's listed price, which differs from our catalogue for: deepseek-v4.1-flash, gemini-3.8-flash, gpt-5.6-sol, glm-5.3-flash, kimi-k2.6.

| model | run | promptTok | complTok | reasoningTok | finish | chargedUsd | expCatalogueUsd | expInferrayListedUsd | impliedOutPer1M | catalogueOutPer1M | verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| deepseek-v4.1-flash | 1 | 43 | 154 | 101 | stop | 0.000099 | 0.00006 | 0.000099 |  | 0.375 | matches Inferray listed price |
| deepseek-v4.1-flash | 2 | 17 | 63 | 0 | stop | 0.00004 | 0.000024 | 0.00004 |  | 0.375 | matches Inferray listed price |
| gemini-3.8-flash | 1 | 14 | 296 | 285 | length | 0.002241 | 0.001233 | 0.002241 |  | 4.125 | matches Inferray listed price |
| gemini-3.8-flash | 2 | 14 | 296 | 285 | length | 0.002241 | 0.001233 | 0.002241 |  | 4.125 | matches Inferray listed price |
| gpt-5.6-sol | 1 | 19 | 47 | 13 | stop | 0.001505 | 0.001016 | 0.001505 |  | 20 | matches Inferray listed price |
| gpt-5.6-sol | 2 | 19 | 43 | 11 | stop | 0.001385 | 0.000936 | 0.001385 |  | 20 | matches Inferray listed price |
| glm-5.3-flash | 1 | 25 | 276 | 211 | stop | 0.000142 | 0.000105 | 0.000142 |  | 0.375 | matches Inferray listed price |
| glm-5.3-flash | 2 | 25 | 202 | 154 | stop | 0.000105 | 0.000077 | 0.000105 |  | 0.375 | matches Inferray listed price |
| kimi-k2.6 | 1 | 20 | 300 | 299 | length | 0.001219 | 0.001036 | 0.001219 |  | 3.41 | matches Inferray listed price |
| kimi-k2.6 | 2 | 20 | 282 | 235 | stop | 0.001131 | 0.000975 | 0.001131 |  | 3.41 | matches Inferray listed price |
| claude-haiku-5-5 | 1 | 28 | 106 | 0 | stop | 0.000056 | 0.000056 | 0.000056 |  | 0.5 | matches catalogue |
| claude-haiku-5-5 | 2 | 28 | 116 | 0 | stop | 0.000061 | 0.000061 | 0.000061 |  | 0.5 | matches catalogue |
| deepseek-v4-pro | 1 | 96 | 60 | 15 | stop | 0.000182 | 0.000182 | 0.000182 |  | 1.98 | matches catalogue |
| deepseek-v4-pro | 2 | 96 | 66 | 20 | stop | 0.000194 | 0.000194 | 0.000194 |  | 1.98 | matches catalogue |

**Question for Inferray:** For reasoning models, are reasoning tokens included in usage.completion_tokens? If not, can usage report them so cost can be reproduced from token counts? Why does the billed cost differ from the listed per-token price on the flagged models?

**Request IDs:**
- deepseek-v4.1-flash: c74e2cbe-8633-4b3f-b187-52f701f960f0
- deepseek-v4.1-flash: 4685b6b5-4e47-46a7-bf8d-641327cc315c
- gemini-3.8-flash: 315ee9fb-5c0a-49a0-a28d-5064801d28c8
- gemini-3.8-flash: c8ff7bda-9991-469e-b5c2-3f9c9a713e92
- gpt-5.6-sol: 6e06dcba-0208-45e1-ba0f-ae54f0d73840
- gpt-5.6-sol: 6eb481b6-668c-4175-af2b-2a325ffc7dea
- glm-5.3-flash: 5de2067f-e65a-44f8-af32-9bf1873992ee
- glm-5.3-flash: 5252797b-6729-46f7-968a-5fb4a2c6ca18
- kimi-k2.6: 985896ee-b62d-4c4e-a718-b5d36034b4c0
- kimi-k2.6: e7c16665-4793-4e48-a280-15381c635c42
- claude-haiku-5-5: aa9b049c-c181-47fd-acca-1332f39d228d
- claude-haiku-5-5: 6630a839-119b-4604-9b8a-08fcf16696a5
- deepseek-v4-pro: 0b2ace2f-6ec8-4e81-90f2-e1f5da96b859
- deepseek-v4-pro: 18973aa9-a8d6-47aa-9aef-cb2391bc2505

## 3. Reasoning models use up a small token limit (empty or cut-off replies)

**Result:** CONFIRMED

2 of 3 models returned an empty or cut-off reply at max_tokens=300 (kimi-k2.6, gemini-3.8-flash). 7 other case(s) returned a complete reply. The API rejected reasoning controls for: gemini-3.8-flash / 300 + reasoning_effort none.

| model | case | ok | http | finish | contentChars | complTok | reasoningTok | reasoningVisible | ms | costUsd | note |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| kimi-k2.6 | max_tokens 300 | true | 200 | length | 250 | 300 | 256 | true | 7783 | 0.001203 | CUT OFF |
| kimi-k2.6 | max_tokens 2000 | true | 200 | stop | 257 | 373 | 325 | true | 10337.8 | 0.001495 |  |
| kimi-k2.6 | 300 + reasoning_effort none | true | 200 | stop | 343 | 57 | 1 | false | 3091.1 | 0.000247 |  |
| kimi-k2.6 | 300 + reasoning_effort low | true | 200 | length | 0 | 300 | 299 | true | 7562.6 | 0.001219 | EMPTY REPLY |
| kimi-k2.6 | 300 + reasoning.enabled=false | true | 200 | length | 0 | 300 | 299 | true | 9215 | 0.001203 | EMPTY REPLY |
| gemini-3.8-flash | max_tokens 300 | true | 200 | length | 58 | 296 | 284 | true | 5016.5 | 0.002241 | CUT OFF |
| gemini-3.8-flash | max_tokens 2000 | true | 200 | stop | 237 | 525 | 484 | true | 5835.3 | 0.003959 |  |
| gemini-3.8-flash | 300 + reasoning_effort none | false | 400 |  |  |  |  |  | 671.5 |  | The model gemini-3.8-flash rejected this request. Check the request and try agai |
| gemini-3.8-flash | 300 + reasoning_effort low | true | 200 | length | 54 | 296 | 285 | true | 4435 | 0.002241 | CUT OFF |
| gemini-3.8-flash | 300 + reasoning.enabled=false | true | 200 | length | 37 | 296 | 288 | true | 4475.3 | 0.002241 | CUT OFF |
| glm-5.3-flash | max_tokens 300 | true | 200 | stop | 333 | 231 | 172 | true | 1934.6 | 0.000119 |  |
| glm-5.3-flash | max_tokens 2000 | true | 200 | stop | 354 | 280 | 216 | true | 1647.8 | 0.000144 |  |
| glm-5.3-flash | 300 + reasoning_effort none | true | 200 | stop | 322 | 276 | 217 | true | 1671 | 0.000142 |  |
| glm-5.3-flash | 300 + reasoning_effort low | true | 200 | stop | 365 | 65 | 0 | false | 1539.4 | 0.000036 |  |
| glm-5.3-flash | 300 + reasoning.enabled=false | true | 200 | stop | 366 | 270 | 204 | true | 1529.5 | 0.000139 |  |

**Question for Inferray:** Which parameter turns reasoning off or down per model through Inferray (reasoning_effort, reasoning.enabled, other)? Can /v1/models expose which models always reason, and can the reasoning text be returned so it can be shown or hidden?

**Request IDs:**
- kimi-k2.6 / max_tokens 300: 9d22fc44-ce20-44b6-bbad-fa728acbc3e9
- kimi-k2.6 / max_tokens 2000: 6fe543bc-0d84-4e6a-8fc9-8aee18353feb
- kimi-k2.6 / 300 + reasoning_effort none: cfc6dac5-4c75-4144-bc1f-f2e1e00b906f
- kimi-k2.6 / 300 + reasoning_effort low: c118c95c-af13-4edb-8f61-3bc04ee0aa1b
- kimi-k2.6 / 300 + reasoning.enabled=false: 4abbb280-e1b5-4cc4-9eae-d09c559c1c08
- gemini-3.8-flash / max_tokens 300: d1ec014b-3903-4b7b-b907-18f78f6dee4a
- gemini-3.8-flash / max_tokens 2000: 20c463c9-0274-4112-b664-6ae84194fbe2
- gemini-3.8-flash / 300 + reasoning_effort none: 422a5bac-b7e5-438e-ac25-4d8ceb9d0feb
- gemini-3.8-flash / 300 + reasoning_effort low: a2338561-b3e2-4b5b-bed8-f222291d3b50
- gemini-3.8-flash / 300 + reasoning.enabled=false: 9ded73c4-f31e-49bb-9397-4eb5e8802091
- glm-5.3-flash / max_tokens 300: 04a7c89f-9d96-4142-a954-aef918650892
- glm-5.3-flash / max_tokens 2000: be13bc86-e983-4849-a0dd-898366eab3a4
- glm-5.3-flash / 300 + reasoning_effort none: 849875ac-5517-4f4e-91f3-cf266391a894
- glm-5.3-flash / 300 + reasoning_effort low: 1225563f-a43c-4527-b66c-009d8d50d6c3
- glm-5.3-flash / 300 + reasoning.enabled=false: af3fff23-8cd9-4bf4-992b-2095b06dbb37

## 4. Catalogue gaps

**Result:** CONFIRMED

Not in Inferray /v1/models under our keys: gpt-6-luna-pro, gpt-5-4-image-2. Qwen models found: 38. Model IDs also use dots (deepseek-v4.1-flash) where our keys use dashes.

| wanted | found | candidates |
| --- | --- | --- |
| gpt-6-luna-pro | 3 | gpt-6-luna, gpt-5.6-luna, gpt-6-luna-decisions |
| gpt-5-4-image-2 | 5 | gpt-image-2.5-sunburst, gpt-image-2.5-flare, gpt-image-2, gpt-image-2.6-flare, gpt-image-2.6-sunburst |
| Qwen (any) | 38 | qwen3.8-max, qwen-audio-3.0-tts-flash, qwen-audio-3.0-tts-plus, qwen-audio-3.1-tts-plus, qwen-flash, qwen-image-2.1-pro, qwen-image-2.1-turbo, qwen-image-3.0, qwen-image-3.0-pro, qwen-max, qwen-plus, qwen-plus-latest |
| Kimi | 12 | kimi-k3, kimi-k2.6, kimi-k2, kimi-k2.5, kimi-k2.7-code, kimi-k2.7-code-highspeed, kimi-k2.8-preview, kimi-k3-fast, kimi-k3.1-pro, kimi-k3.1-pro-abliterated, kimi-k3.1-pro-highspeed, kimi-k3.1-pro-prime |
| image models (/v1/images/generations) | 38 | gemini-3-pro-image-preview, gemini-3-pro-image, gemini-3.1-flash-image, gemini-3.1-flash-lite-image, gemini-nano-banana-2.1, gemini-2.5-flash-image, gpt-image-2.5-sunburst, gpt-image-2.5-flare, gpt-image-2, cogview-4, flux-2-klein-4b, flux-3-klein |

**Question for Inferray:** Are GPT-6 Luna Pro and GPT-5.4 Image 2 available under other IDs or planned? Do you have a stable alias list (OpenRouter-style slugs) so we can map IDs reliably?

## 5. Gateway overhead cannot be separated from provider time

**Result:** INFO

Edge-only (401) median 613.8 ms, single-model lookup 334.1 ms, full model list 410.9 ms, 1-token completion 1475.1 ms. The gap between the edge number and the 1-token completion is gateway plus provider time; this test cannot split it further without server-side timing.

| probe | runs | medianMs | minMs |
| --- | --- | --- | --- |
| models.list (348 models payload) | 5 | 410.9 | 401.9 |
| models.retrieve (single model) | 5 | 334.1 | 321.3 |
| invalid key -> 401 (edge only) | 3 | 613.8 | 513.2 |
| claude-haiku-5-5, max_tokens=1 (floor with model) | 5 | 1475.1 | 1432.9 |

**Question for Inferray:** Can responses include a server-timing style header (gateway time vs provider time, and which upstream provider served the request)? That would let us report latency honestly to Korexbase developers.
