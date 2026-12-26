import type { Aspect, Project, Scene, VoiceChoice } from '@openheygen/contracts';
import { createProject, createScene, sceneInputHash, type StudioStore } from '@openheygen/studio-core';
import { go } from '../../router.ts';
import type { Settings } from '../../settings.ts';

export interface Draft { title?: string; aspect?: Aspect; scripts?: string[]; avatarId?: string | null; voice?: VoiceChoice | null }
export function draftProject({ title = 'Untitled video', aspect = '16:9', scripts = [], avatarId = null, voice = null }: Draft): Project {
  return { ...createProject(aspect, title), scenes: (scripts.length ? scripts : ['']).map((script) => ({ ...createScene(), script, avatarId, voice })) };
}
export async function openNew(store: StudioStore, project: Project): Promise<void> {
  await store.projects.put(project);
  go(`studio/${project.id}`);
}
export function duplicateProject(project: Project): Project {
  const now = Date.now();
  return { ...structuredClone(project), id: crypto.randomUUID(), title: `Copy of ${project.title}`, createdAt: now, updatedAt: now };
}
export function projectAssetIds(p: Project): string[] {
  const ids = [p.music?.assetId, ...p.scenes.flatMap((s) => [
    s.audioAssetId, s.background.kind === 'image' ? s.background.assetId : null,
    ...s.elements.map((e) => (e.type === 'image' ? e.assetId : null)),
    ...(s.take?.segments.flatMap((t) => [t.audioAssetId, t.videoAssetId]) ?? []),
  ])];
  return [...new Set(ids.filter((id): id is string => Boolean(id)))];
}
/** Projects share assets after a copy, so an asset goes only when nothing points at it. */
export async function removeUnusedAssets(store: StudioStore, candidates: string[]): Promise<void> {
  const [projects, avatars, kits, videos] = await Promise.all([store.projects.list(), store.avatars.list(), store.brandKits.list(), store.exports.list()]);
  const used = new Set([...projects.flatMap(projectAssetIds), ...avatars.map((a) => a.photoAssetId), ...kits.map((k) => k.logoAssetId), ...videos.map((v) => v.assetId)]);
  for (const id of candidates) if (!used.has(id)) await store.assets.remove(id);
}
export interface TakeInputs { resolution: Settings['resolution']; provider: string }
/** The settings a take was made with, or null when the scene has changed since. */
export async function takeInputs(scene: Scene): Promise<TakeInputs | null> {
  if (!scene.take) return null;
  const provider = scene.take.talkingPhotoProviderId ?? '';
  for (const resolution of ['720p', '480p'] as const) if (scene.take.inputHash === await sceneInputHash(scene, resolution, provider)) return { resolution, provider };
  return null;
}
/** Ready = every scene has a finished take that still matches it, so the project can be exported. */
export async function isReady(p: Project): Promise<boolean> {
  return p.scenes.length > 0 && (await Promise.all(p.scenes.map(takeInputs))).every(Boolean);
}
