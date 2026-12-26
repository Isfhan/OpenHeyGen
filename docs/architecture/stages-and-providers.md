# Stages and Providers

Checked on 2026-12-25. Companions: [ARCHITECTURE.md](../../ARCHITECTURE.md).

## 1. Current v1 contracts (`works`)

`packages/contracts/src/provider.ts` defines five typed stages:
- `voice`: `listVoices`, `speak`, `estimate`, `maxChars`
- `talking-photo`: `animate`, `estimate`, `minSeconds`, `maxSeconds`, `resolutions`
- `script`: `write`
- `translate`: `translate`
- `image`: `create`, `estimate`

`packages/providers` ships six adapters tested against shared contract suites (`packages/providers/test/contract.test.ts`):
1. `still-photo` (`browser`): keeps the photo still while speech plays; zero network traffic and zero cost.
2. `local-runner` (`local`): talks to `apps/runner` over loopback HTTP with a Bearer token (`voice`, `talking-photo`).
3. `imagineart` (`remote`): ImagineArt API (`talking-photo`, `image`).
4. `fal` (`remote`): fal queue API using `veed/fabric-1.0` by default (`talking-photo`).
5. `elevenlabs` (`remote`): ElevenLabs API with word timestamps (`voice`).
6. `openai-compatible` (`remote`): OpenAI or any compatible server (`voice`, `script`, `translate`).

## 2. Verified vendor matrix and retirement notes (2026-12-25)

| Capability | Local candidate (v2a) | ImagineArt | ElevenLabs | fal | OpenAI | Compatible server (yours) |
|---|---|---|---|---|---|---|
| Script to voice | Kokoro, VoxCPM2 (`macos-say` in v1 on Mac, personal use only) | Not in direct REST docs (workflow Apps untested) | **Yes** (`works`) | Available on platform (`plan` adapter) | **Retires 2027-01-06** | **Yes** (`works`) |
| Voice cloning | VoxCPM2, Qwen3-TTS-Base | No | Vendor-side clones appear in `listVoices` | F5-TTS hosted (open weights are NC; verify terms) | Not via `/audio/speech` | Server-dependent |
| Photo to talking video | EchoMimicV3 (flash path), LongCat-Avatar 1.6 | **Yes** (`works`, `imagineart-frame-1.0`, 1 to 60 s, 480p/720p on live API) | No | **Yes** (`works`, `veed/fabric-1.0`, up to 60 s, 480p/720p) | No | No |
| Lip-sync on video | X-Dub (single speaker), MuseTalk 1.5 | No | No | Platform models (`plan`) | No | No |
| Speech to text & diarization | Whisper large-v3-turbo + Qwen3-ForcedAligner; Nemotron 3 Diarization | No | Scribe / up to 32 speakers (`plan`) | Whisper with `diarize` (`plan`) | `gpt-4o-transcribe-diarize` retires 2027-02-26 | Server-dependent |
| Text translation | Hy-MT3-7B / 1.8B | No | Dubbing pipeline only | Not checked | **Yes** (`works`) | **Yes** (`works`) |
| Script writing | Gemma 4 / Qwen / Llama via local server | No | No | Not checked | **Yes** (`works`) | **Yes** (`works`) |
| Image creation | Optional local server | **Yes** (`works`) | No | Platform models (`plan`) | Not wired | Not wired |
| Video upscale / bg removal | Real-ESRGAN, FlashVSR 1.1; BiRefNet | Upscale 1 to 300 s (`plan`) | Voice Isolator only | `topaz/upscale/video`, `ben/v2/image` (`plan`) | No | No |

### Critical vendor notes

1. **OpenAI speech endpoint shutdown (2027-01-06).** OpenAI's deprecation schedule retires `tts-1`, `tts-1-hd`, and `gpt-4o-mini-tts` on `/v1/audio/speech` on January 6, 2027, and realtime replacements do not run on `/v1/audio/speech` or guarantee verbatim script reading. `openai-compatible.ts` warns users in the Speech model help text. Add a second hosted TTS adapter (for example fal TTS) so hosted voice retains two independent vendors after January 6, 2027.
2. **Pricing comparison at the same resolution (60 s, 720p, checked 2026-12-25):**
   - **ImagineArt Frame (`imagineart-frame-1.0`):** \$0.036/s at 720p (about **\$2.16 / 60 s**); live `GET /models` and `GET /cost` also list 480p at half the 720p rate. Output URLs expire after 166 hours, so media is downloaded into local storage immediately.
   - **fal (`veed/fabric-1.0`):** \$0.08/s at 480p (**\$4.80 / 60 s**) and \$0.15/s at 720p (**\$9.00 / 60 s**), max 60 s per call. Uploads carry a 24-hour expiration header (`X-Fal-Object-Lifecycle`). Note: `fal-ai/infinitalk` is marked deprecated on fal and capped at 721 frames (~29 s at 25 fps), so `veed/fabric-1.0` is used instead.

## 3. Unifying stages, models, and runner plugins (`plan` for v2a)

In v1, adding a brand-new stage (such as `lip-sync`) requires editing `Stage` in `packages/contracts`, `apps/runner/src/plugins.mjs`, and `apps/runner/src/server.mjs`, and each adapter exposes a single hardcoded estimate per stage. Before v2a adds local lip-sync and dubbing stages:

1. **Data-driven stage descriptors in L0:** Define each stage by `{ id, version, inputFiles, inputFields, outputKind, limitsSchema }`. Adapters expose `stages: Partial<Record<StageId, StageHandler>>`.
2. **Model discovery and dated pricing:** Add `listModels(ctx)` returning `{ id, stage, limits, resolutions, price, checkedAt, retiresOn }` with a bundled offline fallback, and include `modelId` + `modelVersion` (including the active local runner plugin ID and version) in `sceneInputHash`.
3. **Single runner job route and version handshake:** Unify `plugin.json` and `ProviderManifest` under one JSON schema, serve `POST /v1/stages/{stage}/jobs` using consistent states (`queued | running | waiting | succeeded | failed | cancelled`), and return `{ apiVersion, minWebVersion, stages }` from `GET /v1/health` so a newer Pages build can prompt the user when their local runner needs updating.
