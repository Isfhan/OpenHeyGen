# Safety, Consent, and Model Licences

Checked on 2026-12-25. Companions: [ARCHITECTURE.md](../../ARCHITECTURE.md). Not legal advice.

## 1. Consent and synthetic-media disclosure in v1 (`works`)

1. **Avatar photo consent (`works`):** Creating an avatar requires choosing a basis (`self`, `permission`, or `synthetic`) and ticking a basis-specific attestation (`apps/web/src/pages/avatars/consent.tsx`). Changing the radio selection clears the checkbox so nobody attests unread text. `sceneProblems` and `renderProblems` refuse generation and export whenever consent is missing or unattested (`attestedAt === 0`, as on imported project files).
2. **Voice recording consent (`works`):** Uploading an audio file or recording from the microphone in the Studio (`apps/web/src/editor/audio.tsx`) requires explicit speaker permission attestation (`Scene.audioConsent`), which is likewise stripped when exporting project files and re-requested on import. Background music upload requires confirming audio usage rights (`apps/web/src/editor/panels/music.tsx`).
3. **Visible `"AI-generated"` disclosure (`works`):** `createProject` sets `aiLabel: true` by default, and `drawFrame` (`packages/studio-core/src/compose.ts`) paints a high-contrast `"AI-generated"` badge in the bottom-right corner of previewed and exported frames unless explicitly turned off. The toggle is surfaced in both the Captions panel and the Generate modal.
   - **Regulatory context:** Legal summaries of EU AI Act Article 50 note that deployer disclosure duties for synthetic audio/video resembling real persons took effect in August 2026. Keep visible disclosure enabled by default, add container metadata tags and C2PA + VideoSeal/AudioSeal provenance in v2b-3, and obtain legal review before operating any public hosted deployment.
4. **EXIF stripping (`works`):** Uploaded images are redrawn onto an offscreen canvas (`cleanPicture` in `apps/web/src/pages/common/photo.ts`), removing GPS and camera metadata before saving or sending to providers.

## 2. Honest limits of client-side open-source checks

Anyone running Apache-2.0 source code in their own browser or on their own machine can bypass client-side UI checks. Safeguards are enforceable only on a server operated by another party. Furthermore, no open-weights moderation model reliably detects CSAM, non-consensual intimate imagery, or public-figure impersonation. Any public multi-user service must add:
- Server-side verified consent (live video/audio challenge phrase + face match via Apache-2.0 `opencv/face_recognition_sface`).
- Dedicated perceptual hash-matching, vendor safety filters locked on, abuse reporting, human moderation, and legal sign-off prior to launch.

## 3. Open-weights model licence audit (checked 2026-12-25)

Repository code is `Apache-2.0`. Local models are never bundled in the repository; the runner requires every `plugin.json` to declare `code`, `weights`, `commercialUse`, and `verifiedFrom`.

**Transitive dependency rule:** Top-level Hugging Face tags frequently miss restrictive dependencies (`InsightFace` / `retina-face`, `HunyuanVideo` VAE territory caps, `YOLOv10` AGPL, `espeak-ng` GPL, `rembg` defaulting to non-commercial `RMBG-2.0`). Every v2a worker must pass a full dependency-tree licence scan before promotion.

| Stage | Model | Stated licence (code / weights) | Commercial status & required engineering caveat |
|---|---|---|---|
| Talking photo | `BadToBest/EchoMimicV3` | Apache-2.0 / Apache-2.0 | **Candidate with caveat:** Gradio `app_mm.py` (source of the 12 GB claim) imports `retina-face` (InsightFace-derived, unverified weight terms). Must use the `flash` path or supply face boxes via MediaPipe/YuNet, then re-measure VRAM. |
| Talking photo | `meituan-longcat/LongCat-Video-Avatar-1.6` | MIT / MIT | **Candidate with caveat:** Replace bundled `Kim_Vocal_2` separator (licence unverified) with Inworld Voice Isolator 1.5; measure VRAM (77.6 GB repo + 83.3 GB base). |
| Talking photo | `MeiGen-AI/InfiniteTalk` | Apache-2.0 / Apache-2.0 | Candidate (needs MIT `chinese-wav2vec2-base`; deprecating on fal hosted, usable locally). |
| Lip-sync | `KlingTeam/X-Dub` | Apache-2.0 / Apache-2.0 | **Default 24 GB+ candidate:** Uses DWPose (Apache-2.0), no InsightFace; single-person shots only (~21 GB VRAM). |
| Lip-sync | `TMElyralab/MuseTalk` (1.5) | MIT / MIT | **Small-GPU candidate:** Clear HDTF dataset notice and replace/verify S3FD detector weights first (4 GB tested, ~5 min per 8 s clip). |
| Lip-sync | `ByteDance/LatentSync-1.6` | Apache-2.0 / OpenRAIL++ | Opt-in only, and only after replacing InsightFace detector. |
| TTS & cloning | `openbmb/VoxCPM2` | Apache-2.0 | **Default GPU TTS/cloning candidate:** 30 languages, ~8 GB VRAM. |
| TTS & cloning | `Qwen/Qwen3-TTS-12Hz-1.7B-Base` | Apache-2.0 | Fallback TTS/cloning candidate (10 languages). |
| Stock TTS | `hexgrad/Kokoro-82M` | Apache-2.0 | Light stock TTS candidate; avoid or isolate GPL `espeak-ng` phonemizer dependencies. |
| ASR & timing | `openai/whisper-large-v3-turbo` + `Qwen/Qwen3-ForcedAligner-0.6B` | MIT + Apache-2.0 | Default transcription + word alignment (`CohereLabs/cohere-transcribe-2.0`, Apache-2.0, is a single-model alternative for 14 languages). |
| Translation | `tencent/Hy-MT3-1.8B` / `-7B` | Apache-2.0 | Default local translation (102 languages; supersedes region-limited HY-MT 1.5). |
| Diarization | `nvidia/Nemotron-3-Diarization` | OpenMDW-1.1 | Ungated, up to 8 speakers (review OpenMDW-1.1 terms). |
| Separation | `inworld/voice-isolator-v1.5` | Apache-2.0 | Cleanest code + weight licence for vocal/background separation. |
| Face detection | MediaPipe BlazeFace / `opencv/face_detection_yunet` | Apache-2.0 / MIT | Default permissive face detectors. |
| Background removal | `ZhengPeng7/BiRefNet` | MIT | Default matting model (never rely on `rembg` default `RMBG-2.0`). |
| Upscaling | `JunhaoZhuang/FlashVSR-v1.1` / `xinntao/Real-ESRGAN` | Apache-2.0 / BSD-3 (weights unstated) | FlashVSR has clearest weight licence; Real-ESRGAN is lighter on single GPUs. |
| Moderation | `Qwen/Qwen3Guard-Gen-4B` + `Marqo/nsfw-image-detection-384` | Apache-2.0 | Baseline text and frame filters (not sufficient for CSAM/likeness). |
| Provenance | `contentauth/c2pa-rs` + `facebook/video_seal` + `facebook/audioseal` | MIT / Apache-2.0 | C2PA metadata plus imperceptible video and audio watermarks. |
| **Excluded** | `InsightFace`, `F5-TTS`, `CodeFormer`, `RMBG-2.0/3.0`, `Kyutai AURA`, `Duix-Avatar`, `MiniMax-H3`, `Vidu-S3`, `HunyuanVideo-Avatar` | Non-commercial, S-Lab, territory-restricted, or contradictory | **Never bundled or enabled as defaults.** |
