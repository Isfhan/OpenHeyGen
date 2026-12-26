/** Turns one scene into voice and talking video. Knows limits and order, never which vendor does the work. */
import { ProviderError, type Asset, type AssetKind, type Avatar, type Estimate, type Progress, type RunContext, type Scene, type SceneTake, type TakeSegment, type TalkingPhotoStage, type VoiceStage, type Word } from '@openheygen/contracts';
import type { BoundProvider, GenerateOptions, SceneProblem } from './api.ts';
import { decodeAudio as browserDecode, encodeWav, padAudio, splitAudio, type DecodeAudio, type DecodedAudio } from './audio.ts';
import { estimateWords, placeWords } from './captions.ts';
import { cancellable, SceneProblemError, throwIfCancelled } from './errors.ts';
import { hashBlob, sceneInputHash, sha256, spokenText } from './hash.ts';
import { sceneProblems } from './project.ts';
import { chunkScript, estimateSpeechSeconds } from './speech.ts';

export interface GenerateExtras {
  /** Make a new version even if the finished parts are stored. This pays again. A failed redo can be retried without paying twice. */
  fresh?: boolean;
  /** Replaced in tests, where the browser decoder does not exist. */
  decodeAudio?: DecodeAudio;
}

/** Generated files live beside uploads. Pages that list a user's own files can hide them with this. */
export const isGeneratedAsset = (asset: Pick<Asset, 'id'>): boolean => /^(voice|part|face)-[0-9a-f]{64}$/.test(asset.id);

/** Word timing is saved with the voice, so a retry gets both without paying. */
type VoiceAsset = Asset & { words?: Word[] };
interface Clip { assetId: string; blob: Blob; audio: DecodedAudio }

/** null means the photo stays still and no service is called. */
const animationStage = (p: BoundProvider): TalkingPhotoStage | null => (p.adapter.manifest.location === 'browser' ? null : p.adapter.talkingPhoto ?? null);

/** Speech length is a guess until the voice exists, so aim below the limit. */
const scriptParts = (scene: Scene, voice: VoiceStage, stage: TalkingPhotoStage | null) =>
  chunkScript(spokenText(scene), { maxChars: voice.maxChars, maxSeconds: (stage?.maxSeconds ?? Infinity) * 0.9, speed: scene.voice?.speed ?? 1 });

export function generationProblems(scene: Scene, avatars: Avatar[], voice: BoundProvider | null, talkingPhoto: BoundProvider): SceneProblem[] {
  const problems = sceneProblems(scene, avatars);
  if (!scene.audioAssetId) {
    if (!voice?.adapter.voice) problems.push({ code: 'no-voice-provider', message: 'Choose a voice source in AI sources.' });
    else if (scene.voice && scene.voice.providerId !== voice.adapter.manifest.id) {
      problems.push({ code: 'no-voice-provider', message: `The voice ${scene.voice.name} is not from ${voice.adapter.manifest.name}. Choose another voice, or change the voice source.` });
    }
  }
  if (talkingPhoto.adapter.manifest.location !== 'browser' && !talkingPhoto.adapter.talkingPhoto) {
    problems.push({ code: 'no-animation-provider', message: `${talkingPhoto.adapter.manifest.name} cannot animate photos. Choose another source in AI sources.` });
  }
  return problems;
}

export function estimateScene(scene: Scene, voice: BoundProvider | null, talkingPhoto: BoundProvider, resolution: '480p' | '720p'): Estimate {
  const stage = animationStage(talkingPhoto);
  if (scene.audioAssetId) {
    if (!stage) return { usd: 0, note: 'No AI service is used.' };
    const per = stage.estimate({ durationSec: 10, resolution });
    return { usd: null, note: `Depends on the length of the recording. ${per.usd === null ? per.note : `About $${per.usd.toFixed(2)} for every 10 seconds.`}` };
  }
  const voiceStage = voice?.adapter.voice;
  if (!voiceStage || !scene.voice) return { usd: null, note: 'Choose a voice to see the cost.' };
  const { voiceId, speed } = scene.voice;
  const parts = scriptParts(scene, voiceStage, stage);
  if (!parts.length) return { usd: null, note: 'Write a script to see the cost.' };
  const costs = parts.flatMap((text) => [
    voiceStage.estimate({ text, voiceId, speed }),
    ...(stage ? [stage.estimate({ durationSec: Math.max(stage.minSeconds, estimateSpeechSeconds(text, speed)), resolution })] : []),
  ]);
  return {
    usd: costs.some((c) => c.usd === null) ? null : costs.reduce((sum, c) => sum + (c.usd ?? 0), 0),
    note: [...new Set(costs.map((c) => c.note).filter(Boolean))].join(' '),
  };
}

export async function generateScene(options: GenerateOptions & GenerateExtras): Promise<SceneTake> {
  const { store, scene, voice, talkingPhoto, resolution, signal, decodeAudio = browserDecode } = options;
  throwIfCancelled(signal);
  const problems = generationProblems(scene, await store.avatars.list(), voice, talkingPhoto);
  if (problems.length) throw new SceneProblemError(problems);
  const stage = animationStage(talkingPhoto);
  const faceId = talkingPhoto.adapter.manifest.id;
  if (stage && !stage.resolutions.includes(resolution)) {
    throw new ProviderError(faceId, 'unsupported', `${talkingPhoto.adapter.manifest.name} cannot make ${resolution} video. Choose ${stage.resolutions.join(' or ')}.`);
  }
  const avatar = (await store.avatars.get(scene.avatarId!))!;
  const photo = await store.assets.get(avatar.photoAssetId);
  if (!photo) throw new Error(`The photo of ${avatar.name} is missing. Add the avatar again.`);
  const inputHash = await sceneInputHash(scene, resolution, faceId);
  // A redo needs new cache keys. The old take identifies the redo, so retrying it finds the parts already made.
  const salt = options.fresh && scene.take ? String(scene.take.createdAt) : '';

  let best = 0;
  const report = (step: string, fraction: number, progress: Partial<Progress> = {}) => {
    if (signal.aborted) return;
    best = Math.max(best, Math.min(1, Number.isFinite(fraction) ? fraction : 0));
    options.onProgress?.({ phase: 'running', ...progress, step, fraction: best });
  };
  const run = (p: BoundProvider, step: string, from: number, size: number): RunContext => ({
    credentials: p.credentials, signal, onProgress: (e) => report(step, from + size * Math.max(0, Math.min(1, e.fraction ?? 0)), e),
  });
  const save = async (asset: Omit<VoiceAsset, 'createdAt'>) => { await store.assets.put({ ...asset, createdAt: Date.now() }); };
  const decode = async (blob: Blob, what: string) => {
    const audio = await decodeAudio(blob).catch(() => null);
    if (!audio || audio.durationSec <= 0) throw new Error(`${what} could not be read as audio. Try again, or use an MP3 or WAV file.`);
    return audio;
  };
  /** One stored voice becomes one clip, or several when it is longer than the animation limit. */
  const toClips = async (assetId: string, blob: Blob, audio: DecodedAudio): Promise<Clip[]> => {
    if (!stage || audio.durationSec <= stage.maxSeconds) return [{ assetId, blob, audio }];
    return Promise.all(splitAudio(audio, stage.maxSeconds, stage.minSeconds).map(async (part) => {
      const wav = encodeWav(part);
      const id = `part-${await hashBlob(wav)}`;
      if (!await store.assets.get(id)) await save({ id, kind: 'audio', name: 'Voice part', blob: wav, durationSec: part.durationSec });
      return { assetId: id, blob: wav, audio: part };
    }));
  };

  const voiceShare = stage ? 0.2 : 1;
  const clips: Clip[] = [];
  const words: Word[] = [];
  let length = 0;
  if (scene.audioAssetId) {
    report('Reading the recording', 0);
    const recording = await store.assets.get(scene.audioAssetId);
    if (!recording) throw new Error('The recording is missing. Upload it again.');
    const audio = await cancellable(signal, decode(recording.blob, 'The recording'));
    clips.push(...await toClips(recording.id, recording.blob, audio));
    length = audio.durationSec;
    words.push(...estimateWords(scene.script, length));
  } else {
    // All voices come first: they are cheap, and a failure here costs nothing for video.
    const parts = scriptParts(scene, voice!.adapter.voice!, stage);
    for (const [i, text] of parts.entries()) {
      const step = parts.length > 1 ? `Making the voice, part ${i + 1} of ${parts.length}` : 'Making the voice';
      const from = (i / parts.length) * voiceShare;
      report(step, from);
      const spoken = await cancellable(signal, speak(text, step, from, voiceShare / parts.length));
      clips.push(...await toClips(spoken.asset.id, spoken.asset.blob, spoken.audio));
      words.push(...(spoken.asset.words?.length ? placeWords(spoken.asset.words, spoken.audio.durationSec, length) : estimateWords(text, spoken.audio.durationSec, length)));
      length += spoken.audio.durationSec;
    }
  }

  const segments: TakeSegment[] = [];
  let done = 0;
  for (const [i, clip] of clips.entries()) {
    throwIfCancelled(signal);
    const { durationSec } = clip.audio;
    const step = clips.length > 1 ? `Animating the photo, part ${i + 1} of ${clips.length}` : 'Animating the photo';
    const from = voiceShare + (done / length) * (1 - voiceShare);
    if (stage) report(step, from);
    const videoAssetId = stage ? await cancellable(signal, animate(stage, clip, step, from, (durationSec / length) * (1 - voiceShare))) : null;
    segments.push({ audioAssetId: clip.assetId, videoAssetId, durationSec });
    done += durationSec;
  }
  throwIfCancelled(signal);
  report('Done', 1);
  return { inputHash, segments, words, durationSec: segments.reduce((sum, s) => sum + s.durationSec, 0), createdAt: Date.now(), talkingPhotoProviderId: faceId };

  /** Settings such as a model or server address change the result, so they are part of the key. Secrets never are. */
  function cacheKey(p: BoundProvider, parts: unknown[]): Promise<string> {
    const settings = p.adapter.manifest.credentials.filter((f) => !f.secret).map((f) => [f.key, p.credentials[f.key] ?? '']);
    return sha256(JSON.stringify([1, p.adapter.manifest.id, settings, salt, ...parts]));
  }

  // Both functions save a paid result before anything else can stop them, even if the user has just cancelled.
  async function speak(text: string, step: string, from: number, size: number): Promise<{ asset: VoiceAsset; audio: DecodedAudio }> {
    const { voiceId, speed } = scene.voice!;
    const id = `voice-${await cacheKey(voice!, [voiceId, speed, text])}`;
    const saved = await store.assets.get(id) as VoiceAsset | undefined;
    if (saved) return { asset: saved, audio: await decode(saved.blob, 'The saved voice') };
    throwIfCancelled(signal);
    const result = await voice!.adapter.voice!.speak({ text, voiceId, speed }, run(voice!, step, from, size));
    const audio = await decode(result.audio, 'The voice');
    const asset = { id, kind: 'audio' as AssetKind, name: 'Scene voice', blob: result.audio, durationSec: audio.durationSec, ...(result.words ? { words: result.words } : {}) };
    await save(asset);
    return { asset: { ...asset, createdAt: Date.now() }, audio };
  }

  async function animate(face: TalkingPhotoStage, clip: Clip, step: string, from: number, size: number): Promise<string> {
    // Only the copy that is sent is padded. The scene keeps the real voice, so there is no silent gap in the video.
    const sent = clip.audio.durationSec < face.minSeconds ? padAudio(clip.audio, face.minSeconds) : clip.audio;
    const audio = sent === clip.audio ? clip.blob : encodeWav(sent);
    const motionPrompt = scene.motionPrompt.trim();
    const id = `face-${await cacheKey(talkingPhoto, [await hashBlob(photo!.blob), await hashBlob(audio), resolution, motionPrompt])}`;
    if (await store.assets.get(id)) return id;
    throwIfCancelled(signal);
    const { video } = await face.animate({ photo: photo!.blob, audio, durationSec: sent.durationSec, resolution, ...(motionPrompt ? { motionPrompt } : {}) }, run(talkingPhoto, step, from, size));
    if (!video.size) throw new ProviderError(faceId, 'unknown', `${talkingPhoto.adapter.manifest.name} returned an empty video. Try again.`);
    await save({ id, kind: 'video', name: 'Scene video', blob: video });
    return id;
  }
}
