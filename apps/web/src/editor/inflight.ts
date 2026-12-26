/** Tracks paid generation requests across page reloads so nothing is resent blindly after an interruption. */
import type { Project } from '@openheygen/contracts';
import type { BoundProvider } from '@openheygen/studio-core';
import type { ScenePlan } from './generate.ts';

export interface InFlightJob {
  projectId: string;
  sceneId: string;
  sceneIndex: number;
  inputHash: string;
  providers: string[];
  cost: string;
  startedAt: number;
}

export interface KeyStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const KEY = 'ov.inflight.v1';
const defaultStore = (): KeyStore | null => {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
};

function readAll(storage: KeyStore | null): InFlightJob[] {
  if (!storage) return [];
  try {
    const raw = JSON.parse(storage.getItem(KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter((j): j is InFlightJob =>
      typeof j === 'object' && j !== null
      && typeof j.projectId === 'string' && typeof j.sceneId === 'string'
      && typeof j.sceneIndex === 'number' && typeof j.inputHash === 'string'
      && Array.isArray(j.providers) && typeof j.cost === 'string' && typeof j.startedAt === 'number');
  } catch { return []; }
}

function writeAll(storage: KeyStore | null, jobs: InFlightJob[]): void {
  if (!storage) return;
  try {
    if (jobs.length) storage.setItem(KEY, JSON.stringify(jobs));
    else storage.removeItem(KEY);
  } catch { /* storage disabled or full */ }
}

/** True when running this scene plan could trigger a billable or remote provider request. */
export function isPaidOrRemotePlan(plan: ScenePlan, face: BoundProvider | null): boolean {
  const voiceRemote = !plan.scene.audioAssetId && plan.voice?.adapter.manifest.location === 'remote';
  const faceRemote = face?.adapter.manifest.location === 'remote';
  const hasUsd = plan.estimate !== null && (plan.estimate.usd === null || plan.estimate.usd > 0);
  return Boolean(voiceRemote || faceRemote || hasUsd);
}

export function markInFlight(job: InFlightJob, storage: KeyStore | null = defaultStore()): void {
  const rest = readAll(storage).filter((j) => !(j.projectId === job.projectId && j.sceneId === job.sceneId));
  writeAll(storage, [...rest, job]);
}

export function clearInFlight(projectId: string, sceneId?: string, storage: KeyStore | null = defaultStore()): void {
  const next = readAll(storage).filter((j) => j.projectId !== projectId || (sceneId !== undefined && j.sceneId !== sceneId));
  writeAll(storage, next);
}

/** Returns interrupted jobs for a project, pruning any scene whose matching take already finished saving. */
export function interruptedJobsFor(project: Project, storage: KeyStore | null = defaultStore()): InFlightJob[] {
  const all = readAll(storage);
  let changed = false;
  const kept = all.filter((job) => {
    if (job.projectId !== project.id) return true;
    const scene = project.scenes.find((s) => s.id === job.sceneId);
    if (!scene || scene.take?.inputHash === job.inputHash) { changed = true; return false; }
    return true;
  });
  if (changed) writeAll(storage, kept);
  return kept.filter((j) => j.projectId === project.id);
}
