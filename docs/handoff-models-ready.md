# Hint model switch, December 13, 2026

**Ready for Scan App Features to review and merge with the switch off.** Branch `job/models-ready-1213` in `hint-models-ready` starts at `882234c2`. Code and tests are in `a0a49b89`. Keep the earlier `job/models-1212` separate. This version adapts its speech and text work to the current provider safeguards and leaves Render and the app UI untouched.

**Offline migration readiness rose from 5/10 to 8/10.** This estimate covers the model switch alone. The candidate originally had three retiring defaults and no compatible Realtime speech path. The new branch adds an opt-in switch, a restricted fallback and tests for all three paths. A 9 needs live evidence of access, response quality, voice fidelity, costs and timing. The installed app and production service are unchanged.

## One-line switch

After Jack provides the server key through the existing secret configuration and approves a live trial, set this one backend environment line and restart the API process.

```dotenv
OPENAI_MODEL_PROFILE=next
```

Without this setting the existing aliases remain active. The selector recognizes the three exact aliases below, including when pinned by the current deployment configuration or supplied by the server defaults. Other custom IDs and snapshots stay pinned. Check those separately. The existing key, base URL, voice and older `OPENAI_TRANSCRIBE_MODEL` alias keep their precedence.

| Existing variable | Current alias | With the switch on | Old alias shuts down |
| --- | --- | --- | --- |
| `OPENAI_TTS_MODEL` | `gpt-4o-mini-tts` | `gpt-realtime-2.1-mini` | Jan 6, 2027 |
| `OPENAI_MODEL` | `gpt-4o-mini` | `gpt-6-luna` | Jan 14, 2027 |
| `OPENAI_TRANSCRIPTION_MODEL` | `gpt-4o-mini-transcribe` | `gpt-transcribe` | Feb 26, 2027 |

**Rollback** is to remove the profile line and restart while all three aliases still work. After the first shutdown, keep the profile on and use individual model variables for tested alternatives. Setting an explicit replacement ID bypasses automatic fallback for that service.

**Fallback** runs once, within the original time and budget limits, only on an explicit `404 model_not_found` without a retry hint, or an equivalent Realtime rejection before generation starts. The server logs the affected feature without the prompt or credentials. Each fallback expires at 00:00 UTC on its listed shutdown date. No replay on a lost connection, cancellation, rate limit, authentication failure, partial reply or encoding error. The normal provider outage response remains available.

[OpenAI shutdown schedule](https://developers.openai.com/api/docs/deprecations) and [speech migration guidance](https://developers.openai.com/api/docs/guides/text-to-speech) checked December 13. The new speech model requires a Realtime WebSocket. The API asks it to read the supplied text verbatim, then encodes completed 24 kHz mono PCM to MP3 in memory. The app still receives `audio/mpeg`. [Recorded voice uploads](https://developers.openai.com/api/docs/guides/speech-to-text) keep the same endpoint and use `languages[]` on the new model.

## Expected cost and timing

Illustrative USD costs at standard rates, with the same uncached token counts. No live billing or provider latency was measured.

| Workload | Current | Next | Expected change |
| --- | ---: | ---: | --- |
| Ask, 500 input and 150 output tokens | $0.000165 | $0.000125 | 24% lower |
| Three-card reading, 4,000 input and 800 output tokens | $0.001080 | $0.000800 | 26% lower |
| Speech, 1,200 output audio tokens only | $0.0144 | $0.0240 | 67% higher |
| Transcription, one minute | ~$0.0030 | $0.0045 | ~50% higher |

[GPT-4o mini](https://developers.openai.com/api/docs/models/gpt-4o-mini) and [Luna](https://developers.openai.com/api/docs/models/gpt-6-luna) cost $0.15/$0.60 and $0.10/$0.50 per million input/output tokens. [Audio rates](https://developers.openai.com/api/docs/pricing.md) are $12 and $20 per million generated audio tokens. Speech also costs $0.60 per million text input tokens on both paths, plus $2.40 per million text output tokens if reported on Realtime. On [Realtime](https://developers.openai.com/api/docs/guides/realtime-costs), 1,200 output audio tokens approximate one minute. Actual usage varies with delivery, caching, generated text and service tier.

| Path | Expected latency |
| --- | --- |
| Text | Same single Chat Completions request. Luna uses `reasoning_effort=none` to avoid extra reasoning work. No assumed speedup. The 11.5 s tarot chat, 12.5 s structured reading and 20 s general deadlines remain. |
| Transcription | Same single file upload. Expect a similar network round trip. Recognition time is unmeasured. |
| Speech | Expect more startup work for WebSocket setup, full audio collection and MP3 encoding. Local encoding alone took a median 140 ms for 60 seconds and 463 ms for 240 seconds of synthetic audio, five runs each with FFmpeg 9.0.2. The server still allows 20 s total and the app allows 25 s per chunk. |
| Fallback | Adds one rejection round trip inside the original deadline. |

## Verification and remaining checks

Node 24.23.0, pnpm 11.5.0 and cached dependencies. Shared declarations, API TypeScript, production build and Git whitespace checks passed. The build flagged the 4.0 MB server bundle size.

* 86 focused offline tests passed in seven suites. Five fixed tarot prompts and one Ask request kept their original content, schemas where applicable and output caps across model attempts. Additional tests covered SDK multipart encoding, deadlines, cancellation, outages, retirement boundaries, missing credentials and partial audio. Real FFmpeg encoded and decoded simulated audio.
* 63 more tests passed in the existing speech, lease, Ask and tarot route suites using a temporary in-process HTTP adapter. Loopback binding returned `EPERM`. Real sockets, PostgreSQL, deployment and iPhone/iPad playback were outside this verification.
* No live provider calls, secrets, app changes, host changes, merge, push or deployment. Before activation, verify key access, WebSocket connectivity and FFmpeg with `libmp3lame` on the intended host. With separate approval, compare the fixed prompts, the five supported recording languages and short and long spoken readings on iPhone and iPad. Check exact wording, costs, completion times and fallback warnings before rollout.
