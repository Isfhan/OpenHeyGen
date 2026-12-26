import type { Scene } from '@openheygen/contracts';

export async function sha256(data: string | ArrayBuffer): Promise<string> {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) => b.toString(16).padStart(2, '0')).join('');
}
export async function hashBlob(blob: Blob): Promise<string> { return sha256(await blob.arrayBuffer()); }

/** The words that are spoken, without differences nobody can hear. */
export const spokenText = (scene: Scene): string => scene.script.replace(/\r\n?/g, '\n').trim();

/**
 * Covers only what a provider receives. Layout, elements, background, volume and names are applied while drawing
 * and mixing, so changing them keeps the take. With an uploaded recording the script is captions only.
 */
export function sceneInputHash(scene: Scene, resolution: '480p' | '720p', talkingPhotoProviderId: string): Promise<string> {
  const voice = scene.audioAssetId
    ? ['recording', scene.audioAssetId]
    : ['speech', spokenText(scene), scene.voice?.providerId ?? null, scene.voice?.voiceId ?? null, scene.voice?.speed ?? null];
  return sha256(JSON.stringify([1, voice, scene.avatarId, scene.motionPrompt.trim(), resolution, talkingPhotoProviderId]));
}

/** True when the take still matches the scene, whichever resolution it was made at. */
export async function isTakeCurrent(scene: Scene): Promise<boolean> {
  const { take } = scene;
  if (!take) return false;
  const id = take.talkingPhotoProviderId ?? '';
  return take.inputHash === await sceneInputHash(scene, '720p', id) || take.inputHash === await sceneInputHash(scene, '480p', id);
}
