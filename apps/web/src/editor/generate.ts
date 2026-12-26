/** Decides which scenes need work and runs them one at a time. No React in here. */
import { ProviderError, type Avatar, type Estimate, type Progress, type Project, type Scene, type SceneTake } from '@openheygen/contracts';
import { estimateScene, sceneInputHash, sceneProblems, type BoundProvider, type SceneProblem } from '@openheygen/studio-core';

export type Resolution = '480p' | '720p';
export interface ScenePlan {
  scene: Scene; index: number; state: 'ready' | 'needed' | 'blocked';
  problems: SceneProblem[]; voice: BoundProvider | null; estimate: Estimate | null;
}
export interface PlanInput {
  project: Project; avatars: Avatar[]; resolution: Resolution; face: BoundProvider | null;
  /** The provider a scene's own voice belongs to, or null when it is not set up. */
  voiceFor(scene: Scene): BoundProvider | null;
}

/** Everything that stops a scene, including missing AI sources. */
export function problemsFor(scene: Scene, avatars: Avatar[], voice: BoundProvider | null, face: BoundProvider | null): SceneProblem[] {
  const found = [...sceneProblems(scene, avatars)];
  const add = (code: SceneProblem['code'], message: string) => { if (!found.some((p) => p.code === code)) found.push({ code, message }); };
  if (!scene.audioAssetId && scene.voice && !voice) add('no-voice-provider', `The AI source for the voice "${scene.voice.name}" is not set up.`);
  if (!face) add('no-animation-provider', 'No AI source is set up to animate the photo.');
  return found;
}

export async function planScenes({ project, avatars, resolution, face, voiceFor }: PlanInput): Promise<ScenePlan[]> {
  return Promise.all(project.scenes.map(async (scene, index): Promise<ScenePlan> => {
    const voice = scene.audioAssetId ? null : voiceFor(scene);
    // A finished scene stays finished even if its voice source was disconnected since.
    if (scene.take && face && scene.take.inputHash === await sceneInputHash(scene, resolution, face.adapter.manifest.id)) return { scene, index, state: 'ready', problems: [], voice, estimate: null };
    const problems = problemsFor(scene, avatars, voice, face);
    if (problems.length || !face) return { scene, index, state: 'blocked', problems, voice, estimate: null };
    return { scene, index, state: 'needed', problems, voice, estimate: estimateScene(scene, voice, face, resolution) };
  }));
}

export interface CostTotal { usd: number; unknown: number }
export const totalCost = (estimates: Array<Estimate | null>): CostTotal =>
  estimates.reduce<CostTotal>((t, e) => (e?.usd == null ? { ...t, unknown: t.unknown + 1 } : { ...t, usd: t.usd + e.usd }), { usd: 0, unknown: 0 });
export function money(usd: number): string { return usd === 0 ? 'free' : usd < 0.01 ? 'under $0.01' : `about $${usd.toFixed(2)}`; }
export function describeCost({ usd, unknown }: CostTotal, count: number): string {
  if (unknown === 0) return money(usd);
  if (unknown === count) return 'unknown';
  return `${money(usd)} plus ${unknown} ${unknown === 1 ? 'scene' : 'scenes'} with unknown cost`;
}
export const describeEstimate = (e: Estimate): string => (e.usd === null ? 'unknown' : money(e.usd));
/** For use on its own, without the word cost before it. */
export const costLabel = (e: Estimate | null): string => { if (!e || e.usd === null) return 'Cost unknown'; const m = money(e.usd); return m.charAt(0).toUpperCase() + m.slice(1); };

export type RowStatus =
  | { kind: 'waiting' } | { kind: 'running'; step: string; fraction?: number } | { kind: 'done' }
  | { kind: 'failed'; message: string } | { kind: 'stopped' };

export function errorMessage(e: unknown): string {
  if (e instanceof ProviderError) return e.retryAfterSec ? `${e.message} Try again in ${Math.ceil(e.retryAfterSec)} seconds.` : e.message;
  return e instanceof Error && e.message ? e.message : 'Something went wrong. Try again.';
}
/** These fail the same way for every scene, so stop instead of repeating the error. */
const isFatal = (e: unknown) => e instanceof ProviderError && (e.code === 'auth' || e.code === 'balance');

export async function runScenes(plans: ScenePlan[], options: {
  signal: AbortSignal;
  generate(plan: ScenePlan, onProgress: (p: Progress & { step: string }) => void): Promise<SceneTake>;
  onRow(sceneId: string, status: RowStatus): void;
  onTake(plan: ScenePlan, take: SceneTake): void;
}): Promise<void> {
  const { signal, generate, onRow, onTake } = options;
  let stop = false;
  for (const { scene } of plans) onRow(scene.id, { kind: 'waiting' });
  for (const plan of plans) {
    const id = plan.scene.id;
    if (stop || signal.aborted) { onRow(id, { kind: 'stopped' }); continue; }
    onRow(id, { kind: 'running', step: 'Starting' });
    try {
      const take = await generate(plan, (p) => {
        if (!signal.aborted) onRow(id, { kind: 'running', step: p.note ? `${p.step}: ${p.note}` : p.step, ...(p.fraction === undefined ? {} : { fraction: p.fraction }) });
      });
      onTake(plan, take); onRow(id, { kind: 'done' });
    } catch (e) {
      if (signal.aborted || (e instanceof ProviderError && e.code === 'cancelled')) { stop = true; onRow(id, { kind: 'stopped' }); }
      else { stop = isFatal(e); onRow(id, { kind: 'failed', message: errorMessage(e) }); }
    }
  }
}
