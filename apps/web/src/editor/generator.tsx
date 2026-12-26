/** Runs generation and export. Lives in the studio, not the window, so closing the window does not stop paid work. */
import { ProviderError, type Progress } from '@openheygen/contracts';
import { generateScene, renderProject, SceneProblemError, sceneInputHash } from '@openheygen/studio-core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fileName } from '../pages/common/format.ts';
import { messageOf } from '../pages/common/use-task.ts';
import { useApp } from '../services.tsx';
import type { Editor } from './context.tsx';
import { costLabel, runScenes, type RowStatus, type ScenePlan } from './generate.ts';
import { clearInFlight, interruptedJobsFor, isPaidOrRemotePlan, markInFlight, type InFlightJob } from './inflight.ts';

export interface Exported { blob: Blob; name: string; durationSec: number; saved: boolean }
export type ExportState = { kind: 'idle' } | { kind: 'running'; fraction: number } | { kind: 'done'; video: Exported; project: Editor['project'] } | { kind: 'failed'; message: string };
export interface Generator {
  rows: ReadonlyMap<string, RowStatus>; generating: boolean; exporting: ExportState; busy: boolean;
  /** Paid or remote scene jobs that were in flight when the page previously reloaded or crashed. */
  interrupted: InFlightJob[];
  /** Short progress for the button in the top bar, or null when nothing is running. */
  label: string | null;
  run(plans: ScenePlan[]): Promise<void>;
  dismissInterrupted(sceneId?: string): void;
  exportVideo(): Promise<void>;
  cancel(): void;
}

const unchargedError = (e: unknown): boolean =>
  e instanceof SceneProblemError
  || (e instanceof ProviderError && ['auth', 'balance', 'invalid-input', 'unsupported', 'rejected'].includes(e.code));

const withSceneLock = <T,>(hash: string, fn: () => Promise<T>): Promise<T> =>
  typeof navigator !== 'undefined' && navigator.locks ? navigator.locks.request(`ov.generate.${hash}`, fn) as Promise<T> : fn();

export function useGenerator(ed: Editor): Generator {
  const { store } = useApp(); const { state, project, face, resolution } = ed;
  const [rows, setRows] = useState<ReadonlyMap<string, RowStatus>>(new Map()); const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState<ExportState>({ kind: 'idle' });
  const [flightVersion, setFlightVersion] = useState(0);
  const job = useRef<AbortController | null>(null);
  const unloading = useRef(false);
  const userCancelled = useRef(false);
  const busy = generating || exporting.kind === 'running';

  useEffect(() => () => job.current?.abort(), []);
  useEffect(() => {
    const markUnload = () => { unloading.current = true; };
    addEventListener('pagehide', markUnload); addEventListener('beforeunload', markUnload);
    return () => { removeEventListener('pagehide', markUnload); removeEventListener('beforeunload', markUnload); };
  }, []);
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener('beforeunload', warn); return () => removeEventListener('beforeunload', warn);
  }, [busy]);

  const interrupted = useMemo(() => interruptedJobsFor(project), [project, flightVersion]);
  const dismissInterrupted = useCallback((sceneId?: string) => {
    clearInFlight(project.id, sceneId);
    setFlightVersion((v) => v + 1);
  }, [project.id]);

  const run = async (plans: ScenePlan[]) => {
    if (busy || !face || !plans.length) return;
    userCancelled.current = false;
    const { signal } = job.current = new AbortController();
    const projectId = state.getSnapshot().project.id;
    setGenerating(true); setRows(new Map());
    try {
      await runScenes(plans, {
        signal, onRow: (id, status) => setRows((r) => new Map(r).set(id, status)),
        onTake: ({ scene }, take) => {
          state.setTake(scene.id, scene, take);
          void state.flush().finally(() => { clearInFlight(projectId, scene.id); setFlightVersion((v) => v + 1); });
        },
        generate: async (plan, onProgress: (p: Progress & { step: string }) => void) => {
          const { scene, voice } = plan;
          const inputHash = await sceneInputHash(scene, resolution, face.adapter.manifest.id);
          return withSceneLock(inputHash, async () => {
            const tracked = isPaidOrRemotePlan(plan, face);
            if (tracked) {
              const providers = [...new Set([voice?.adapter.manifest.name, face.adapter.manifest.location !== 'browser' ? face.adapter.manifest.name : undefined].filter((x): x is string => Boolean(x)))];
              markInFlight({ projectId, sceneId: scene.id, sceneIndex: plan.index, inputHash, providers, cost: costLabel(plan.estimate), startedAt: Date.now() });
              setFlightVersion((v) => v + 1);
            }
            try {
              return await generateScene({ store, scene, voice, talkingPhoto: face, resolution, signal, onProgress });
            } catch (e) {
              if (tracked && !unloading.current && (unchargedError(e) || userCancelled.current)) {
                clearInFlight(projectId, scene.id);
                setFlightVersion((v) => v + 1);
              }
              throw e;
            }
          });
        },
      });
    } finally { setGenerating(false); }
  };

  const exportVideo = async () => {
    if (busy) return;
    const { signal } = job.current = new AbortController(); const { project: current } = state.getSnapshot();
    setExporting({ kind: 'running', fraction: 0 });
    try {
      const { blob, mimeType, durationSec } = await renderProject({ store, project: current, signal, onProgress: (fraction) => { if (!signal.aborted) setExporting({ kind: 'running', fraction }); } });
      const name = fileName(current.title, mimeType.includes('mp4') ? 'mp4' : 'webm');
      // Real-time work must not be lost because storage is full, so the download is offered either way.
      const saved = await store.addAsset({ kind: 'video', name, blob }).then((asset) => store.exports.put({ id: crypto.randomUUID(), projectId: current.id, title: current.title, assetId: asset.id, mimeType, durationSec, createdAt: Date.now() })).then(() => true, () => false);
      setExporting({ kind: 'done', project: current, video: { blob, name, durationSec, saved } });
    } catch (e) { setExporting(signal.aborted ? { kind: 'idle' } : { kind: 'failed', message: messageOf(e) }); }
  };
  const cancel = useCallback(() => { userCancelled.current = true; job.current?.abort(); }, []);

  const settled = [...rows.values()].filter((r) => r.kind !== 'waiting' && r.kind !== 'running').length;
  const label = generating ? `Scene ${Math.min(settled + 1, rows.size)} of ${rows.size}` : exporting.kind === 'running' ? `Exporting ${Math.round(exporting.fraction * 100)}%` : null;
  return { rows, generating, exporting, busy, interrupted, label, run, dismissInterrupted, exportVideo, cancel };
}
