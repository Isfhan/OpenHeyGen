import type { Avatar, ProviderAdapter, Scene, VoiceRequest } from '@openheygen/contracts';
import type { BoundProvider, StudioStore } from '../src/api.ts';
import type { DecodedAudio } from '../src/audio.ts';
import { createScene } from '../src/project.ts';

export const RATE = 1000;
/** Test audio is a text blob that says how long it is. The level is even but no two stretches are identical. Real WAV made by the module is read from its header. */
export async function fakeDecode(blob: Blob): Promise<DecodedAudio> {
  const bytes = await blob.arrayBuffer();
  const isWav = new TextDecoder().decode(bytes.slice(0, 4)) === 'RIFF';
  const seconds = isWav ? (bytes.byteLength - 44) / 2 / RATE : Number(/^sec=([\d.]+)/.exec(new TextDecoder().decode(bytes))?.[1]);
  if (!Number.isFinite(seconds)) throw new Error('not audio');
  return { samples: Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => (Math.sin(i * i) > 0 ? 0.5 : -0.5)), sampleRate: RATE, durationSec: seconds };
}

export function fakeVoice(options: { maxChars?: number; seconds?: (text: string) => number; speak?: (req: VoiceRequest, call: number) => void | Promise<void> } = {}) {
  const calls: VoiceRequest[] = [];
  const adapter: ProviderAdapter = {
    manifest: { id: 'voice-a', name: 'Voice A', tagline: '', location: 'remote', stages: ['voice'], credentials: [{ key: 'key', label: 'Key', secret: true, required: true }, { key: 'model', label: 'Model', secret: false, required: false }], dataSent: '', worksInBrowser: true },
    check: async () => ({ ok: true, message: '' }),
    voice: {
      maxChars: options.maxChars ?? 1000, listVoices: async () => [], estimate: (r) => ({ usd: r.text.length / 1000, note: 'Per character.' }),
      async speak(req) { calls.push(req); await options.speak?.(req, calls.length); return { audio: new Blob([`sec=${options.seconds?.(req.text) ?? 6};${req.text}`]) }; },
    },
  };
  return { calls, bound: { adapter, credentials: { key: 'secret-value', model: 'm1' } } satisfies BoundProvider };
}
export function fakeFace(options: { min?: number; max?: number; location?: 'remote' | 'browser'; animate?: (call: number, signal: AbortSignal) => void | Promise<void> } = {}) {
  const calls: Array<{ durationSec: number; audio: Blob }> = [];
  const adapter: ProviderAdapter = {
    manifest: { id: 'face-a', name: 'Face A', tagline: '', location: options.location ?? 'remote', stages: ['talking-photo'], credentials: [], dataSent: '', worksInBrowser: true },
    check: async () => ({ ok: true, message: '' }),
    talkingPhoto: {
      minSeconds: options.min ?? 1, maxSeconds: options.max ?? 10, resolutions: ['480p'], estimate: (r) => ({ usd: r.durationSec / 10, note: 'Per second.' }),
      async animate(req, ctx) { calls.push(req); ctx.onProgress?.({ phase: 'running', fraction: 0.5 }); await options.animate?.(calls.length, ctx.signal); return { video: new Blob([`video ${calls.length}`]) }; },
    },
  };
  return { calls, bound: { adapter, credentials: {} } satisfies BoundProvider };
}

export async function seed(store: StudioStore, patch: Partial<Scene> = {}): Promise<Scene> {
  const photo = await store.addAsset({ kind: 'image', name: 'photo', blob: new Blob(['photo']) });
  const avatar: Avatar = { id: 'av', name: 'Test photo', photoAssetId: photo.id, consent: { basis: 'synthetic', attestedAt: 1 }, createdAt: 1 };
  await store.avatars.put(avatar);
  return { ...createScene(), avatarId: 'av', script: 'Hello there. This is a test.', voice: { providerId: 'voice-a', voiceId: 'v1', name: 'V', speed: 1, volume: 1 }, ...patch };
}
