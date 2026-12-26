# OpenHeyGen Architecture

Checked on 2026-12-25. `OpenHeyGen` is a working name configured solely in `packages/ui-theme/src/brand.ts`.

Status labels used across this document and `docs/architecture/`:
- **works**: implemented in this repository and covered by automated tests today.
- **in progress**: partially implemented in v1, with remaining scope noted.
- **plan**: designed for v1.1 or v2+, not built yet.

Companion design documents:
- [Stages and providers](docs/architecture/stages-and-providers.md)
- [Data ownership, migrations, and deletion](docs/architecture/data-and-deletion.md)
- [Safety, consent, and model licences](docs/architecture/safety-and-licences.md)
- [GitHub Pages and local runner](docs/architecture/pages-and-runner.md)
- [Screen map and rendering parity](docs/architecture/screen-map.md)
- [Feature coverage and build milestones](docs/architecture/feature-coverage.md)

## 1. Purpose and boundary

OpenHeyGen aims to cover the presenter-video workflows users expect from commercial studios such as HeyGen: combine a script, a consented presenter photo, and a voice or recording to produce a captioned talking video. Full parity is staged across milestones rather than claimed at v1; see [feature-coverage.md](docs/architecture/feature-coverage.md).

The system is organized around small **machines**. A machine is a module with one responsibility, private data ownership, a versioned contract, a designated team role, and tests that run it in isolation. Two runtime hosts share those contracts:
1. **Static web app (`apps/web`)** on GitHub Pages, calling user-configured AI providers directly from the browser.
2. **Optional local runner (`apps/runner`)** on the user's machine, serving the same web build on `http://127.0.0.1:7717` and running local CLI or HTTP model plugins.

**Originality rule.** We match high-level studio workflows and familiar panel ergonomics, never third-party source code, logos, artwork, copy, stock avatars, voices, or templates.

## 2. Core rules

1. **Every module is a machine, not automatically a network service.** Split into a separate OS process only for conflicting Python/CUDA stacks, GPU crash isolation, untrusted third-party model plugins, or long-lived WebRTC media sessions.
2. **Contract first.** Define inputs, outputs, error codes, and deterministic test fakes before implementation.
3. **One owner per fact.** Only the owning module mutates its records. Where v1 embeds records inside IndexedDB documents for offline simplicity, the planned extraction path is explicit.
4. **Ask for a stage, never a vendor.** Product and core code request `voice` or `talking-photo`, never a vendor name.
5. **No private doors.** First-party adapters and third-party plugins use the same public stage contracts.
6. **Never silently change cost or privacy.** Local work never falls back to a remote or paid service without explicit approval, and a chosen voice never silently swaps to a different voice.
7. **Treat a video like a build.** Each scene's take is keyed by a deterministic fingerprint of its spoken and visual inputs; unchanged scenes reuse finished media.
8. **Never resend a possibly billed call blindly.** Record in-flight paid work before network submission and ask the user after an interrupted reload before charging twice.

Measurable modularity goal: **a typical single-feature or single-provider change touches one module and runs a bounded test set, regardless of total repository size.**

## 3. Layering and same-layer DAG

```mermaid
flowchart TD
  L4["L4 Apps: web, runner (later CLI, admin)"]
  L3["L3 Product: consent -> avatars, voices, brand -> projects, captions -> templates, video, exports -> translation, live"]
  L2["L2 AI & Media: provider adapters, local model workers, media renderer"]
  UI["L0.5 UI Theme: design tokens, primitives, brand"]
  L1["L1 Platform: routing, jobs, files, keys, event-log, usage (v2: accounts, webhooks, gpu-scheduler)"]
  L0["L0 Contracts: core types, stage schemas, scene schema, render plan, error codes"]
  L4 --> L3
  L4 --> L2
  L4 --> UI
  L4 --> L1
  L3 --> L1
  L2 --> L1
  UI --> L0
  L1 --> L0
  L3 --> L0
  L2 --> L0
```

- **Downward imports only.** L3 and L2 never import each other; L4 wires them together through `BoundProvider` injection.
- **Same-layer rule.** Calls within a layer are permitted only along the declared `may_use` DAG (never cyclic). Within L3, dependencies flow strictly upward from `consent` -> `avatars`, `voices`, `brand` -> `projects`, `captions` -> `templates`, `video`, `exports` -> `translation`, `live`. Lower modules notify higher ones only via events.
- **Known v1 debt.** `packages/contracts/src/project.ts` currently lives alongside `provider.ts`. Before adding sister products or external adapter packages, split L0 into `contracts/core`, `contracts/stages`, `contracts/scene`, and `contracts/render-plan`, and match `ProviderError` by structural `code` rather than `instanceof`.

## 4. Module catalogue

**Where:** P = Pages browser, R = Runner, P+R = both.

| Layer & Module | Single job | Owned data | May use | Where | Status |
|---|---|---|---|---|---|
| **L0** `contracts` | Shared schemas and error codes | None | None | P+R | **works** (split in v2) |
| **L0.5** `ui-theme` | Tokens, base controls, `BRAND` | None | `contracts` | P | **works** |
| **L1** `routing` | Stage-to-provider map, price approvals | Settings, approvals | `contracts`, `keys` | P+R | **in progress** (in `web/settings.ts` today) |
| `keys` | Hold provider credentials | Session/local secrets | `contracts` | P+R | **works** (browser), **plan** (encrypted R) |
| `jobs` | Track paid/long runs, locks, recovery | In-flight & job rows | `contracts`, `event-log` | P+R | **works** (reload guard + R queue), **plan** (v2 outbox) |
| `files` | Store blobs, hashes, reference counts | Blobs, refs, lineage | `contracts` | P+R | **in progress** (IndexedDB blobs work; ref API v2) |
| `event-log` | Internal idempotent module events | Event outbox | `contracts` | P+R | **plan** |
| `usage` | Cost estimates, sent-data disclosures, ledger | Usage ledger | `contracts`, `event-log` | P+R | **in progress** (estimates work; ledger v2) |
| `accounts` | Workspaces, users, roles, API tokens | Account tables | `contracts` | R | **plan** (v2b-1) |
| `webhooks` | Outgoing signed HTTP deliveries | Delivery queue | `contracts`, `event-log` | R | **plan** (v2b-1) |
| `gpu-scheduler` | Lease GPU memory to one heavy worker | Active leases | `contracts` | R | **in progress** (serial GPU flag works; `unload()` v2a) |
| **L2** `providers` | Vendor & local-runner adapters | None | `contracts` | P+R | **works** (6 adapters) |
| `worker-*` | Local Python/CLI model plugins | Model weights | `contracts` | R (GPU/CPU) | **in progress** (`plugin.json` v1; conformance kit v2a) |
| `media` | Audio decode/split/pad, frame paint, encode | Temp buffers | `contracts`, `files` | P+R | **works** (browser), **plan** (R headless/ffmpeg parity) |
| `safety` | Policy warnings and moderation hooks | Policy decisions | `contracts` | P+R | **plan** (v2) |
| `provenance` | C2PA signing and invisible watermarks | Signing manifests | `contracts`, `files` | R | **plan** (v2b-3; visible label **works** in `video` now) |
| **L3** `consent` | Attestations for faces and voice audio | Consent records | `contracts`, `files` | P+R | **works** (declared photo + audio), **plan** (`Person` v2) |
| `avatars` | Presenter photos and looks | Avatar records | `contracts`, `files`, `consent` | P+R | **works** |
| `voices` | Voice browsing, samples, later `voiceRef` | Voice bindings | `contracts`, `files`, `consent` | P+R | **works** (catalog), **plan** (`voiceRef` + clones v2) |
| `brand` | Palettes, logos, later glossary | Brand kits | `contracts`, `files` | P+R | **works** (kits), **plan** (glossary) |
| `projects` | Scene document, undo/redo, tab locks | Projects, backups | `contracts`, `files`, `avatars`, `voices`, `brand` | P+R | **works** |
| `captions` | Word timing, cue layout, SRT export | Caption styles | `contracts`, `projects` | P+R | **works** |
| `templates` | Original starter layouts | Template definitions | `contracts`, `projects` | P+R | **works** (8 templates) |
| `video` | Scene planner, take cache, visible AI label | Takes | `contracts`, `jobs`, `files`, `projects`, `captions`, `media` | P+R | **works** |
| `exports` | Rendered MP4/WebM library | Export records | `contracts`, `files`, `video` | P+R | **works** |
| `translation` | Script copy translation; v2 dubbing | Dubbing drafts | `contracts`, `projects`, `voices`, `consent`, `video` | P+R | **in progress** (script copy works; video dub v2b-2) |
| `live` | Realtime WebRTC avatar sessions | Active sessions | `contracts`, `avatars`, `consent`, `gpu-scheduler` | R (GPU) | **plan** (later) |
| **L4** `web` | App shell, pages, 8-panel Studio | UI state | L0-L3 | P+R | **works** |
| `runner` | Loopback server and plugin host | Token, temp job dirs | `node:*` (v1), L0-L3 (v2) | R | **works** (v1 personal profile) |

In v1, L1/L2/L3 browser logic lives inside `packages/studio-core` and `apps/web` behind clean TypeScript modules. Folders graduate into standalone workspaces when they gain an independent release cycle or second consumer.

## 5. Stage execution and provider neutrality

Users bind one provider per stage in **AI sources**. Five stages have typed TypeScript contracts today (`voice`, `talking-photo`, `script`, `translate`, `image`), and `apps/runner` hosts local `plugin.json` (`contract: 1`) plugins for `voice` and `talking-photo`.

Key realities verified on 2026-12-25 (details in [stages-and-providers.md](docs/architecture/stages-and-providers.md)):
- **OpenAI `/v1/audio/speech` retires on 2027-01-06** (`tts-1`, `tts-1-hd`, `gpt-4o-mini-tts`). Our `openai-compatible` adapter warns users in settings and remains valuable for local or self-hosted compatible speech servers plus `script` and `translate`. Hosted v1 voice relies on ElevenLabs, with a second hosted TTS adapter scheduled before retirement.
- **Talking-photo pricing and models at 720p (60 s):** ImagineArt Frame (`imagineart-frame-1.0`, 1 to 60 s, 480p or 720p on live API) lists at about **\$2.16**. Our `fal` adapter uses **`veed/fabric-1.0`** (up to 60 s, \$0.08/s at 480p = \$4.80, \$0.15/s at 720p = **\$9.00**), replacing deprecated `InfiniteTalk`.
- **Stage unification (v2a plan):** Replace closed stage fields and separate `plugin.json` validation with data-driven stage descriptors in L0 and a single runner endpoint (`POST /v1/stages/{stage}/jobs`), while `/v1/health` reports `apiVersion`, `minWebVersion`, and active plugin/model digests so version skew and model swaps are detected automatically.

## 6. Jobs, caching, and payment safety

Every paid or remote operation obeys three safeguards:
1. **Pre-flight cost and privacy disclosure (`works`).** Before any network call, the Generate dialog lists which scenes need work, which provider receives which data (`manifest.dataSent`), and the estimated cost (`unknown` when a custom server cannot quote a price, never `$0.00`).
2. **Content-addressed reuse (`works`).** Voice clips (`voice-<sha256>`) and animated segments (`face-<sha256>`) are cached in `store.assets` before returning, and `EditorState.setTake` writes completed takes across matching undo history states so Undo never discards paid media. Long scripts split at sentence boundaries before TTS, and audio exceeding `maxSeconds` splits at quiet points without re-billing TTS.
3. **Reload and two-tab protection (`works` in v1, expanded in v2).** Browser generation acquires a Web Lock per scene input hash (`ov.generate.<hash>`) so two tabs cannot submit simultaneously, and writes an `ov.inflight.v1` record to `localStorage` before calling a remote or priced stage. Because synchronous TTS (`speak`) returns audio directly with no vendor job ID, an interrupted tab reload cannot prove whether the vendor billed. On reload, `GenerateModal` detects unfinished in-flight records (pruning any scene whose take finished saving) and requires explicit user confirmation before re-sending. In v2, async stages add `onSubmitted(jobRef)` (awaited) + `resume(jobRef)` and an atomic Postgres job outbox.

## 7. Data, hosts, and security

Full details live in [data-and-deletion.md](docs/architecture/data-and-deletion.md) and [pages-and-runner.md](docs/architecture/pages-and-runner.md):
- **Single home per project.** Browser storage is origin-scoped. Users opening the runner should always use the exact URL printed at startup (`http://127.0.0.1:7717`); v1.1 redirects `localhost` to `127.0.0.1` so IndexedDB stores never appear split. Projects move across browsers or machines via validated `.json` backup files (350 MB cap, no SVG, fresh asset IDs on import).
- **Consent never travels in backup files (`works`).** Exporting a project strips every `attestedAt` timestamp for both avatar photos and scene voice recordings; importing marks avatars and recordings unconfirmed until the recipient attests permission.
- **Browser API keys.** ImagineArt, ElevenLabs, and fal all advise against embedding keys in browser apps. Keys default to `sessionStorage` (forgotten when the tab closes), CSP blocks external scripts, and users are advised to set vendor spend limits and origin restrictions (supported by ImagineArt keys).
- **Runner profiles and plugin trust.** The v1 runner implements the **`personal` profile** (`127.0.0.1` only, `Host`/`Origin` check, `0600` token in `~/.openheygen/runner-token`). Local v1 plugins run as normal user child processes without a container sandbox, so only trusted plugins should be installed; v2a adds no-network container workers. Multi-user features require a separate **`server` profile** behind TLS with mandatory `accounts` and row-level `Caller` workspace isolation.
- **Browser video export (`works`).** Preview and export share `drawFrame` and the Web Audio clock so frames and ducked background music match. `MediaRecorder` prefers MP4 (H.264/AAC) where supported and falls back to duration-patched WebM (VP9/Opus) on browsers without AAC encoding (such as Firefox or desktop Linux).

## 8. Safety, disclosure, and licences

Full details live in [safety-and-licences.md](docs/architecture/safety-and-licences.md):
- **Visible AI disclosure (`works`).** Every new project enables `aiLabel: true` by default, drawing a legible `"AI-generated"` pill on previewed and exported frames via `drawFrame` to support deployer disclosure duties (including EU AI Act Article 50). v2b-3 adds C2PA manifests and VideoSeal/AudioSeal watermarks on the runner.
- **Face and voice consent (`works`).** Both avatar photos (`Avatar.consent`) and uploaded or microphone-recorded scene audio (`Scene.audioConsent`) require explicit basis selection (`self`, `permission`, or `synthetic`) and attestation before generation or export. v2 extracts a `Person` record so one withdrawal revokes all looks, cloned voices, and cached takes for that person.
- **Honest open-source limits.** Client-side checks in Apache-2.0 code protect conscientious users, not against a modified fork. Any public hosted deployment requires server-side enforcement, hash matching, human review, and legal counsel before launch.
- **Model licences.** Repository code is `Apache-2.0`. Local models are never bundled; plugins must declare `code`, `weights`, and `commercialUse`. Beware transitive non-commercial traps: InsightFace (`buffalo_l` / `retina-face`, used in EchoMimicV3's Gradio preview path; use the flash path or MediaPipe/YuNet instead), `F5-TTS` (`CC BY-NC`), `CodeFormer` (`S-Lab 1.0`), and `rembg`'s `RMBG-2.0` default.

## 9. Enforced checks and build order

| Automated check | Command | Status |
|---|---|---|
| Strict TypeScript across all packages and web app | `npm run typecheck` | **works** |
| Workspace allow-lists, undeclared-workspace failure, and vendor neutrality across UI/core | `npm run check:boundaries` | **works** |
| Provider contract tests, take reuse, consent gates, AI label, and reload recovery | `npm test` | **works** |
| Local runner security, origin/token checks, timeouts, cleanup, and plugin manifest validation | `npm test -w @openheygen/runner` | **works** |
| Sub-module `may_use` checks inside `studio-core` and additive schema compatibility CI | Planned script | **plan** (v1.1) |

Milestones (full breakdown and completion tests in [feature-coverage.md](docs/architecture/feature-coverage.md)):
1. **Stage 0 (Live smoke):** Run one real low-cost ImagineArt and fal job from a deployed Pages URL to confirm upload CORS and media download end to end.
2. **v1 (Static Studio + Personal Runner, current):** Shell, 8-panel Studio, photo avatars, voice catalog + consented audio upload/recording, scene caching, visible `"AI-generated"` label, mid-job reload payment guard, `.json` project backups, MP4/WebM + SRT export, and personal runner.
3. **v2a (Local GPU Workers):** L0 data-driven stage descriptors, neutral render plan, containerised Python workers with `unload()`, conformance kit, and hardware/disk preflight (~85 GB full local profile on Linux/WSL2 NVIDIA CUDA).
4. **v2b-1..4 (Server Platform, split into 4 independent releases):** (1) Server profile + accounts + `/v1/stages/{stage}/jobs` + webhooks; (2) Audio-first video translation with human proofread wait state; (3) `Person` verified consent + C2PA/VideoSeal signing; (4) Batch jobs + CLI.
