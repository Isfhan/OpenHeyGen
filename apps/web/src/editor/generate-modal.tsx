/** Shows what will be made, by whom and for how much, before anything is sent. */
import type { ProviderManifest } from '@openheygen/contracts';
import { EXPORT_TAB_HINT, isTakeCurrent } from '@openheygen/studio-core';
import { Button, Chip, Modal, Notice, ProgressBar, Segmented } from '@openheygen/ui-theme';
import { Check, Download, RotateCcw, TriangleAlert } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { download, plural } from '../pages/common/format.ts';
import { messageOf } from '../pages/common/use-task.ts';
import { useApp } from '../services.tsx';
import { useEditor } from './context.tsx';
import { costLabel, describeCost, planScenes, totalCost, type RowStatus, type ScenePlan } from './generate.ts';
import type { Generator } from './generator.tsx';
import { clock } from './geometry.ts';

export function GenerateModal({ open, onClose, generator }: { open: boolean; onClose: () => void; generator: Generator }) {
  return <Modal title="Generate video" open={open} onClose={onClose} width={640}><Content generator={generator} onClose={onClose} /></Modal>;
}

function usePlans(): { plans: ScenePlan[] | null; exportable: boolean; error: string | null } {
  const { project, avatars, resolution, face, voiceFor } = useEditor(); const { settings } = useApp();
  const [result, setResult] = useState<{ plans: ScenePlan[] | null; exportable: boolean; error: string | null }>({ plans: null, exportable: false, error: null });
  useEffect(() => {
    let live = true;
    Promise.all([planScenes({ project, avatars, resolution, face, voiceFor }), Promise.all(project.scenes.map(isTakeCurrent))])
      .then(([plans, current]) => { if (live) setResult({ plans, exportable: current.every(Boolean), error: null }); }, (e: unknown) => { if (live) setResult({ plans: null, exportable: false, error: messageOf(e) }); });
    return () => { live = false; };
    // voiceFor and face are new on every render. The settings they come from are not.
  }, [project, avatars, resolution, settings, face?.adapter]);
  return result;
}

function Content({ generator, onClose }: { generator: Generator; onClose: () => void }) {
  const { state, project, face, resolution, fix } = useEditor(); const { updateSettings } = useApp(); const { plans, exportable, error } = usePlans();
  const { rows, generating, exporting, interrupted, dismissInterrupted } = generator;
  const [confirmBatch, setConfirmBatch] = useState<ScenePlan[] | null>(null);
  const needed = plans?.filter((p) => p.state === 'needed') ?? []; const blocked = plans?.filter((p) => p.state === 'blocked') ?? [];
  const sources = useMemo(() => {
    const used = new Map<string, { manifest: ProviderManifest; jobs: string[] }>();
    const add = (manifest: ProviderManifest | undefined, job: string) => { if (!manifest) return; const e = used.get(manifest.id) ?? { manifest, jobs: [] }; if (!e.jobs.includes(job)) e.jobs.push(job); used.set(manifest.id, e); };
    for (const p of needed) { add(p.voice?.adapter.manifest, 'Voice'); add(face?.adapter.manifest, 'Photo'); }
    return [...used.values()];
  }, [plans, face?.adapter]);
  if (error) return <Notice tone="danger">{error}</Notice>;
  if (!plans) return <p className="muted" role="status">Checking your scenes</p>;

  const startOrAsk = (batch: ScenePlan[]) => {
    const risky = batch.some((p) => interrupted.some((j) => j.sceneId === p.scene.id));
    if (risky) { setConfirmBatch(batch); return; }
    void generator.run(batch);
  };
  const confirmSendAgain = () => {
    if (!confirmBatch) return;
    for (const p of confirmBatch) dismissInterrupted(p.scene.id);
    const batch = confirmBatch;
    setConfirmBatch(null);
    void generator.run(batch);
  };

  const cost = describeCost(totalCost(needed.map((p) => p.estimate)), needed.length);
  const notes = [...new Set(needed.map((p) => p.estimate?.note).filter(Boolean))];
  const resolutions = face && face.adapter.manifest.location !== 'browser' ? face.adapter.talkingPhoto?.resolutions ?? [] : [];
  const riskyInConfirm = confirmBatch ? interrupted.filter((j) => confirmBatch.some((p) => p.scene.id === j.sceneId)) : [];

  return <>
    {interrupted.length && !generating ? <Notice tone="warn" icon={<TriangleAlert size={17} />}><div className="ed-stack">
      <p><b>A previous request was interrupted before finishing.</b> {interrupted.map((j) => `Scene ${j.sceneIndex + 1}${j.providers.length ? ` (${j.providers.join(' and ')})` : ''}`).join(', ')} may already have been billed if the page reloaded mid-job. Check your provider usage before sending again.</p>
      {confirmBatch ? <div className="ed-row">
        <Button variant="primary" onClick={confirmSendAgain}>Send {plural(riskyInConfirm.length || confirmBatch.length, 'scene')} again (may charge twice)</Button>
        <Button onClick={() => setConfirmBatch(null)}>Keep waiting</Button>
      </div> : <div className="ed-row"><Button onClick={() => dismissInterrupted()}>Dismiss notice</Button></div>}
    </div></Notice> : null}

    <p className="muted">{blocked.length ? `${plural(blocked.length, 'scene')} ${blocked.length === 1 ? 'needs' : 'need'} fixing first.` : needed.length ? `${plural(needed.length, 'scene')} to generate. Scenes that are up to date are not made again.` : 'Every scene is up to date.'}</p>
    <ul className="ed-plan">{plans.map((p) => <PlanRow key={p.scene.id} plan={p} status={rows.get(p.scene.id)} generating={generating} onRetry={() => startOrAsk([p])} onFix={(problem) => { onClose(); fix(problem, p.scene.id); }} />)}</ul>

    <label className="ed-check">
      <input type="checkbox" checked={project.aiLabel !== false} onChange={(e) => state.update((p) => ({ ...p, aiLabel: e.target.checked }))} />
      <span>Show visible &ldquo;AI-generated&rdquo; label on exported video (recommended for synthetic media disclosure)</span>
    </label>

    {generating ? <div className="ed-row"><p className="small muted ed-grow">You can close this window and keep editing. Stay in the studio until it is done.</p><Button onClick={generator.cancel}>Cancel</Button></div> : needed.length ? <>
      {resolutions.length > 1 ? <div className="ed-row"><b>Resolution</b><Segmented label="Resolution" value={resolution} onChange={(r) => updateSettings({ resolution: r })} options={resolutions.map((r) => ({ value: r, label: r }))} /></div> : null}
      <dl className="ed-sources">{sources.map(({ manifest: m, jobs }) => <div key={m.id}><dt>{jobs.join(' and ')}: {m.name}</dt><dd className="small muted">{m.dataSent}</dd></div>)}</dl>
      <div className="ed-total"><div><b>Estimated cost: {cost}</b>{notes.map((n) => <p key={n} className="small muted">{n}</p>)}</div>
        <Button variant="primary" onClick={() => startOrAsk(needed)}>Generate {plural(needed.length, 'scene')}</Button></div>
    </> : null}

    {!generating && exportable ? <ExportBox generator={generator} outdated={needed.length > 0} /> : null}
    {exporting.kind === 'done' ? <Exported generator={generator} /> : null}
  </>;
}

function PlanRow({ plan, status, generating, onRetry, onFix }: { plan: ScenePlan; status: RowStatus | undefined; generating: boolean; onRetry: () => void; onFix: (p: ScenePlan['problems'][number]) => void }) {
  const { scene, index, state, problems, estimate } = plan; const words = scene.script.replace(/\s+/g, ' ').trim();
  const running = status?.kind === 'running' ? status : null; const failed = status?.kind === 'failed' && state !== 'ready' ? status : null;
  return <li>
    <span className="ed-badge">{index + 1}</span>
    <div className="ed-grow">
      <p className="ed-clip">{words || (scene.audioAssetId ? 'Recording' : 'No script yet')}</p>
      {running ? <><p className="small muted" role="status">{running.step}</p><ProgressBar value={running.fraction ?? 0} label={`Scene ${index + 1} progress`} /></> : null}
      {failed ? <p className="small ed-bad" role="alert">{failed.message}</p> : null}
      {problems.map((p) => <p key={p.code} className="small ed-problem"><TriangleAlert size={13} /><span>{p.message}</span><button type="button" onClick={() => onFix(p)}>Fix</button></p>)}
    </div>
    {running ? null : failed && !generating ? <Button onClick={onRetry}><RotateCcw size={14} />Retry ({costLabel(estimate).toLowerCase()})</Button>
      : state === 'ready' ? <Chip tone="ok"><Check size={12} />Up to date</Chip> : state === 'blocked' ? <Chip tone="warn">Needs fixing</Chip>
      : status?.kind === 'waiting' ? <Chip>Waiting</Chip> : <span className="small muted">{status?.kind === 'stopped' ? 'Not started. ' : ''}{costLabel(estimate)}</span>}
  </li>;
}

function ExportBox({ generator, outdated }: { generator: Generator; outdated: boolean }) {
  const { timeline } = useEditor(); const { exporting } = generator;
  return <section className="ed-export">
    <div className="ed-grow"><b>{exporting.kind === 'running' ? 'Exporting' : 'Ready to export'}</b>
      <p className="small muted">Runs in real time, so this takes about {clock(timeline.duration)}. {EXPORT_TAB_HINT}{outdated ? ' Your scenes were made with other settings. You can export them as they are.' : ''}</p></div>
    {exporting.kind === 'running' ? <Button onClick={generator.cancel}>Cancel</Button> : <Button variant={outdated ? 'default' : 'primary'} onClick={() => void generator.exportVideo()}>Export video</Button>}
    {exporting.kind === 'running' ? <ProgressBar value={exporting.fraction} label="Export progress" /> : null}
    {exporting.kind === 'failed' ? <Notice tone="danger">{exporting.message}</Notice> : null}
  </section>;
}
function Exported({ generator: { exporting } }: { generator: Generator }) {
  const { project } = useEditor();
  if (exporting.kind !== 'done') return null;
  const { video } = exporting;
  return <Notice icon={<Check size={17} />}><div className="ed-stack">
    <p>{video.name} is ready ({clock(video.durationSec)}). {video.saved ? <>It is also in <a href="#/videos">Videos</a>.</> : 'Your browser had no room to keep a copy, so download it now.'}{project.scenes !== exporting.project.scenes ? ' You have edited the project since.' : ''}</p>
    <Button variant="primary" onClick={() => download(video.blob, video.name)}><Download size={15} />Download</Button></div></Notice>;
}
