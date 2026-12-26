# GitHub Pages and Local Runner

Checked on 2026-12-25. Companions: [ARCHITECTURE.md](../../ARCHITECTURE.md), [apps/runner/README.md](../../apps/runner/README.md).

## 1. Two hosts, two runner profiles

| Capability | Static Pages alone | Runner (`personal` profile, v1 `works`) | Runner (`server` profile, v2b-1 `plan`) |
|---|---|---|---|
| Network binding & auth | Static HTTPS site | `127.0.0.1:7717` only, `Host`/`Origin` check, single `0600` bearer token | TLS reverse proxy, `accounts` & workspace RBAC required (refuses startup with a shared token) |
| Studio, templates, brand, backups | Yes (browser IndexedDB) | Yes (serves identical web build) | Yes (Postgres + object store) |
| Vendor stages (ImagineArt, fal, ElevenLabs, OpenAI-compatible) | Yes (direct browser HTTPS) | Yes | Yes (keys stay server-side) |
| CORS-blocked vendors (Replicate) & local plugins | No | Yes | Yes |
| Export | Browser `MediaRecorder` up to 720p | Browser `MediaRecorder` in v1; 1080p+ runner render in v2a | Server worker queue |
| Continues when browser tab closes | Remote vendor finishes; next steps pause | Local job finishes; multi-step orchestration pauses until v2a | Yes |
| Multi-user teams, share links, webhooks, enforced moderation | No | No | Yes |

**Docker note for v2:** Inside a container, binding `127.0.0.1` blocks host port-forwarding. In `docker compose` (`personal` profile), the container binds `0.0.0.0` internally while Compose publishes `127.0.0.1:7717:7717` on the host.

## 2. Browser export codecs (`works`)

`packages/studio-core/src/render.ts` (`pickRecordingType`) probes `MediaRecorder.isTypeSupported` in priority order:

| Browser / OS | Typical export container | Notes |
|---|---|---|
| Chrome / Edge on macOS & Windows | `video/mp4` (H.264 + AAC) | Preferred; widest editor and social-platform support. |
| Safari (current macOS / iOS) | `video/mp4` (H.264 + AAC) | Requires user gesture to unlock `AudioContext` (handled in `render.ts`). |
| Firefox (all OSes) & Chromium on desktop Linux | `video/webm` (VP9/VP8 + Opus) | AAC encoding is often absent; `webm.ts` patches EBML duration so scrubbing works everywhere. Keep tab visible during real-time export. |

v2a adds guaranteed MP4 output on the runner for Linux/Firefox users.

## 3. Browser-to-vendor CORS and API key protection

- **Preflight checks (2026-12-25 from a `github.io` origin):** fal storage-upload, queue, status, and CDN media URLs returned `access-control-allow-origin`; ElevenLabs, OpenAI, and ImagineArt generate/upload-start endpoints passed preflight. Stage 0 still requires one real paid ImagineArt upload + video download smoke test because ImagineArt's upload host is dynamically issued per key.
- **Key hygiene:** ImagineArt, ElevenLabs, and fal all advise against shipping keys in client code. When a user supplies their own key on Pages:
  - Keys live in `sessionStorage` by default (`apps/web/src/settings.ts`) and vanish when the tab closes.
  - `"Remember on this device"` writes plain text to `localStorage` and warns against shared computers.
  - CSP restricts `script-src 'self'`, while `connect-src https:` remains open so users can connect custom OpenAI-compatible servers. For locked-down deployments, publish under a dedicated custom domain or GitHub organization (avoiding shared `*.github.io` origin storage) and restrict ImagineArt keys by HTTP origin, model, spend cap, and expiry.
- **Connecting HTTPS Pages to localhost:** Opening `http://127.0.0.1:7717` directly works in every browser. Calling `127.0.0.1` from an `https://` page triggers Local Network Access permission prompts in Chrome 142+ and Firefox 153+, and remains unreliable in Safari (WebKit bug 171934).

## 4. Plugin sandboxing and local hardware requirements

- **v1 plugin security boundary:** `apps/runner/src/run.mjs` spawns plugins without a shell, strips unapproved environment variables, validates magic bytes on outputs, and wipes per-job temp folders, **but plugins still run as the logged-in OS user with network and filesystem access.** Only install trusted plugins in `apps/runner/plugins.local`. v2a runs local workers inside root-read-only, `--network=none` containers mounting only the single job directory, with weight downloads performed as a separate audited install command.
- **GPU memory release (`plan` for v2a):** The v2a Python worker kit requires `load()`, `run()`, and **`unload()`** (falling back to process termination) plus conformance checks verifying VRAM returns to baseline so an 8 GB TTS worker and a 12 GB face worker can share one 16 GB card sequentially.
- **Realistic v2a local hardware & disk profile:**
  - **OS & GPU:** Linux or Windows WSL2 with NVIDIA CUDA 12.1+. macOS has no CUDA path for EchoMimicV3/LongCat/X-Dub and should use hosted providers or CPU speech (`macos-say` / Kokoro).
  - **Disk space:** Full local suite weights total roughly **85 GB** before containers (EchoMimicV3 + Wan2.1 base + wav2vec2 ~28 GB, VoxCPM2 ~5 GB, X-Dub ~30 GB, Hy-MT3-7B ~15 GB, Whisper/helpers ~7 GB; LongCat 1.6 adds ~161 GB if opted in). `docker compose up` in v2a starts with **zero** pre-downloaded weights and checks free disk space before each user-selected model download.
