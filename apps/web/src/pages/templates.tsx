import type { Aspect } from '@openheygen/contracts';
import { Button, Modal, Notice, Segmented } from '@openheygen/ui-theme';
import { useMemo, useState } from 'react';
import { useApp } from '../services.tsx';
import { AvatarSelect } from './common/avatar-select.tsx';
import { plural } from './common/format.ts';
import { openNew } from './common/projects.ts';
import { SceneThumb } from './common/scene-thumb.tsx';
import { ASPECTS, Page } from './common/ui.tsx';
import { useTask } from './common/use-task.ts';
import { templates, type Template } from './templates-data.ts';
import { projectFromTemplate } from './templates/build.ts';

const shapeName = (a: Aspect) => ASPECTS.find((x) => x.value === a)?.name ?? a;
export default function Templates() {
  const [filter, setFilter] = useState<Aspect | 'all'>('all'); const [chosen, setChosen] = useState<Template | null>(null);
  return <Page title="Templates" intro="Ready-made layouts with a placeholder script. Everything can be changed in the studio.">
    <Segmented label="Video shape" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, ...ASPECTS.map((a) => ({ value: a.value, label: a.name }))]} />
    <ul className="pg-grid">{templates.filter((t) => filter === 'all' || t.aspect === filter).map((t) => <Card key={t.id} template={t} onOpen={() => setChosen(t)} />)}</ul>
    <Modal title={chosen?.name ?? 'Template'} open={chosen !== null} onClose={() => setChosen(null)} width={820}>{chosen ? <Details template={chosen} /> : null}</Modal>
  </Page>;
}
function Card({ template: t, onOpen }: { template: Template; onOpen: () => void }) {
  const project = useMemo(() => projectFromTemplate(t), [t]);
  return <li className="pg-card"><button type="button" className="pg-thumb" aria-label={`Open the template ${t.name}`} onClick={onOpen}><SceneThumb project={project} placeholder /></button>
    <span className="pg-card-title">{t.name}</span><p className="small muted">{t.summary}</p><p className="small muted">{shapeName(t.aspect)}, {plural(t.scenes.length, 'scene')}</p></li>;
}
function Details({ template }: { template: Template }) {
  const { store } = useApp(); const [avatarId, setAvatarId] = useState(''); const task = useTask();
  const project = useMemo(() => projectFromTemplate(template, avatarId || null), [template, avatarId]);
  return <><p className="muted">{template.summary} Replace the text in [brackets] with your own.</p>
    <ol className="pg-scenes">{project.scenes.map((s, i) => <li key={s.id}><div className="pg-thumb"><SceneThumb project={project} scene={i} placeholder /></div><p className="small muted">{s.script}</p></li>)}</ol>
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    <div className="pg-row"><AvatarSelect value={avatarId} onChange={setAvatarId} /><Button variant="primary" disabled={task.busy} onClick={() => void task.run(() => openNew(store, project))}>Use template</Button></div></>;
}
