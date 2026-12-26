# Screen Map and Rendering Parity

Checked on 2026-12-25. Companions: [ARCHITECTURE.md](../../ARCHITECTURE.md).

## 1. Implemented UI map (`works`)

Product naming comes exclusively from `BRAND.name` in `packages/ui-theme/src/brand.ts`. Visible strings currently live in TypeScript components (external locale files are `plan`).

| Route / Surface | Implementation | Regions and behaviour (`works`) | Reference note |
|---|---|---|---|
| App shell | `apps/web/src/shell/` | Collapsible left sidebar (236 px / 68 px, mobile drawer below 800 px), BrandMark + `OpenHeyGen`, wide **Create** flyout, primary nav (**Home**, **Projects**, **Video Agent**, **Apps**), library nav (**Avatars**, **Voices**, **Templates**, **Brand**), live **AI sources** status card, and system/light/dark theme switcher. | Matches HeyGen's sidebar grouping (`Home`, `Projects`, `Video Agent`, `Apps`, `Assets`). |
| Home (`#/`) | `pages/home.tsx` | Centered `"What will you create today?"` hero, elevated prompt composer with avatar, duration, and aspect controls, 4 quick-start launch cards, recent projects grid, and featured templates strip. | Verified at 390 px and 1440 px. |
| Video Agent (`#/agent`) | `pages/agent.tsx` | Style presets (`Explainer`, `Product launch`, `Training`, `Social short`), brief editor, duration/aspect/avatar selectors, editable storyboard cards, and one-click `Open in AI Studio`. | Uses configured `script` stage or local sentence splitter. |
| Apps (`#/apps`) | `pages/apps.tsx` | Clean card grid launching **Video Translate**, **Exported Videos**, **Photo to Video**, **Video Agent**, **Templates**, and **AI Sources & Local Runner**. | Keeps `#/translate` and `#/videos` directly routable too. |
| Create flyout | `shell/create-menu.tsx` | Aspect picker (`16:9`, `9:16`, `1:1`), blank video, import script (`.txt`, `.md`, `.srt`, `.vtt` or pasted text), avatar start, or template gallery. | Works offline. |
| Studio (`#/studio/:id`) | `editor/studio.tsx` | **Top bar:** back, project menu (rename, duplicate, SRT export, delete), aspect switcher, brand kit selector, translate copy shortcut, save/conflict state, undo/redo, preview play, **Generate**. **Left:** growing title + numbered scene cards with avatar chip, voice sample pill or consented recording pill, problem fix chips, add scene, upload/record audio. **Centre:** interactive canvas (`Stage`) with drag/resize/snap guides, inline text editing, floating element toolbar, and collapsible bottom scene strip (`Strip`) with transport and music pill. **Right:** floating 8-icon rail + lazy tool drawer (below 960 px, switches cleanly via `Script | Canvas | Tools` tabs). | Studio ergonomics inspired by December 2025 public studio documentation; original layout, tokens, and icons. |
| Studio panels (8) | `editor/panels/*.tsx` | `avatar` (presenter, framing, animation source & motion prompt, voice/speed/volume/apply-all, background), `ai` (script writer & priced background/layer image generator), `media` (EXIF-cleaned uploads & library), `elements` (text presets, shapes, one-step speaker name card, brand logo, inspector), `music` (licensed upload, preview, ducked volume), `captions` (7 styles, vertical position, SRT, `"AI-generated"` label toggle), `templates` (8 original layouts: style scene or insert scenes), `layers` (stack reorder, show/hide, rename, timing). | All 8 lazy chunks build and load on demand. |
| Generate modal | `editor/generate-modal.tsx` | Per-scene readiness & problem fix links, interrupted-job double-charge warning, resolution picker, data-sent summary per provider, cost total, `"AI-generated"` disclosure toggle, background progress, real-time MP4/WebM export, and immediate download. | Never runs paid calls without explicit click. |
| Projects (`#/projects`) | `pages/projects.tsx` | Searchable project cards, duplicate, export `.json` backup, import `.json` backup with unconfirmed-consent handoff, delete with undo bar. | Works offline. |
| Videos (`#/videos`) | `pages/videos.tsx` | Saved rendered video library with modal player, download, and delete with undo. | Works offline. |
| Avatars (`#/avatars`) | `pages/avatars.tsx` | `My avatars` + `How it works` tabs, photo dropzone with dimension/EXIF cleaning, consent radio + checkbox attestation, re-confirmation modal for imported avatars. | Blocks generation until attested. |
| Voices (`#/voices`) | `pages/voices.tsx` | Live voice list from configured `voice` provider, search, language & gender filters, cached paid sample preview with upfront cost note, one-click new project. | Empty/setup guidance when unconfigured. |
| Templates (`#/templates`) | `pages/templates.tsx` | Aspect filter, live canvas thumbnails (`SceneThumb`), multi-scene preview modal with avatar selector, `Use template`. | 8 original multi-scene layouts. |
| Brand kit (`#/brand`) | `pages/brand.tsx` | Custom colour palettes (up to 8 swatches) and optional logo asset; integrates into Studio colour pickers and Elements panel. | Expandable to fonts/glossary in v2. |
| Translate (`#/translate`) | `pages/translate.tsx` | Creates a translated copy of any project via the `translate` stage with side-by-side editable proofread cards before saving. | Clears stale takes/recordings on the translated copy. |
| AI sources (`#/settings`) | `pages/settings.tsx` | Per-stage provider selection, non-billing `Test connection`, session-default key storage, privacy/data-sent facts, and full local data wipe (`Danger zone`). | Our addition for bring-your-own-key transparency. |

## 2. Neutral render plan for browser/runner parity (`plan` for v2a)

Today `drawFrame` (`packages/studio-core/src/compose.ts`) is shared by the interactive canvas, scene thumbnails, live preview, and browser `MediaRecorder` export, guaranteeing identical framing, line breaks, RTL text direction, word-highlighted captions, and `"AI-generated"` labels in v1.

Because `render.ts` relies on browser DOM APIs (`HTMLCanvasElement`, `HTMLVideoElement`, `AudioContext`), a naive `ffmpeg` filter graph on the v2a runner would drift on font metrics and caption wrapping. In v2a:
1. Extract a scene-agnostic **`RenderPlan`** in L0 (frame dimensions, timed visual layers, pre-wrapped text runs, audio clips with ducking envelopes, and disclosure badge).
2. Render on the runner either by driving the exact `drawFrame` code in headless Chromium or by verifying `ffmpeg` frame output against `drawFrame` golden images in CI.
