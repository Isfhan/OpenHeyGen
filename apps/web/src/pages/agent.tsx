/** Video Agent: turn a brief into an editable multi-scene storyboard, then open directly in AI Studio. */
import type { Aspect } from '@openheygen/contracts';
import { Button, Chip, Notice, Segmented } from '@openheygen/ui-theme';
import { ArrowRight, Clapperboard, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../services.tsx';
import { AvatarSelect } from './common/avatar-select.tsx';
import { plural } from './common/format.ts';
import { draftProject, openNew } from './common/projects.ts';
import { chunkSentences, parseScript, titleFrom } from './common/script-text.ts';
import { DataNote, sourceState } from './common/sources.tsx';
import { AspectPicker, Page } from './common/ui.tsx';
import { progressText, useTask } from './common/use-task.ts';

type Style = 'explainer' | 'product' | 'training' | 'social';
const STYLES: Array<{ value: Style; label: string; guide: string }> = [
  { value: 'explainer', label: 'Explainer', guide: 'Clear hook, three concise points, friendly close.' },
  { value: 'product', label: 'Product launch', guide: 'Problem, crisp demo walkthrough, clear call to action.' },
  { value: 'training', label: 'Training', guide: 'Step-by-step instructional tone with a short recap.' },
  { value: 'social', label: 'Social short', guide: 'Fast opening hook, punchy lines, short runtime.' },
];
const LENGTHS = [15, 30, 60, 120] as const;

export default function VideoAgent() {
  const app = useApp();
  const writer = app.bound('script');
  const scriptState = sourceState(app, 'script');
  const [brief, setBrief] = useState('');
  const [style, setStyle] = useState<Style>('explainer');
  const [aspect, setAspect] = useState<Aspect>('16:9');
  const [seconds, setSeconds] = useState<number>(60);
  const [avatarId, setAvatarId] = useState('');
  const [scenes, setScenes] = useState<string[] | null>(null);
  const [title, setTitle] = useState('');
  const task = useTask();

  const buildPlan = () => task.run(async (ctx) => {
    const clean = brief.trim();
    if (!clean) return;
    const picked = STYLES.find((s) => s.value === style)!;
    if (writer?.adapter.script) {
      const instruction = `Style: ${picked.label} (${picked.guide})\nBrief:\n${clean}`;
      const res = await writer.adapter.script.write({ instruction, targetSeconds: seconds }, { credentials: writer.credentials, ...ctx });
      const drafted = res.scenes.map((s) => s.trim()).filter(Boolean);
      if (!drafted.length) throw new Error('No scenes returned. Add more detail to your brief and try again.');
      if (!ctx.signal.aborted) { setScenes(drafted); setTitle(titleFrom(clean)); }
      return;
    }
    const local = parseScript(clean);
    const split = local.length > 1 ? local : chunkSentences(clean, 35);
    setScenes(split.length ? split : [clean]);
    setTitle(titleFrom(clean));
  });

  const launchStudio = () => task.run(async () => {
    if (!scenes?.length) return;
    const cleaned = scenes.map((s) => s.trim()).filter(Boolean);
    if (!cleaned.length) throw new Error('Add script text to at least one scene before opening the studio.');
    await openNew(app.store, draftProject({ title: title.trim() || titleFrom(cleaned[0]!), aspect, avatarId: avatarId || null, scripts: cleaned }));
  });

  return <Page title="Video Agent" intro="Describe what you want to make. Review and edit the storyboard, then launch straight into AI Studio.">
    <section className="card pg-panel pg-agent-box">
      <div className="pg-row pg-between">
        <Segmented label="Video style" value={style} onChange={setStyle} options={STYLES.map((s) => ({ value: s.value, label: s.label }))} />
        <Chip tone={writer ? 'ok' : undefined}>{writer ? `AI writer: ${writer.adapter.manifest.name}` : 'Local splitter (no AI writer set)'}</Chip>
      </div>

      <textarea className="input pg-agent-input" rows={4} maxLength={20_000} value={brief} onChange={(e) => setBrief(e.target.value)}
        placeholder="Example: Introduce our new open-source desktop app in 60 seconds. Cover privacy, bring-your-own API keys, and local model plugins." />

      <div className="pg-prompt-bar">
        <AvatarSelect value={avatarId} onChange={setAvatarId} />
        <label className="pg-chip pg-chip-select"><span className="sr-only">Target duration</span>
          <select value={seconds} onChange={(e) => setSeconds(Number(e.target.value))}>
            {LENGTHS.map((s) => <option key={s} value={s}>{s < 60 ? `${s} seconds` : `${s / 60} ${s === 60 ? 'minute' : 'minutes'}`}</option>)}
          </select>
        </label>
        <AspectPicker value={aspect} onChange={setAspect} />
        <Button variant="primary" disabled={!brief.trim() || task.busy} onClick={() => void buildPlan()} className="pg-agent-go">
          <Sparkles size={16} />{writer ? 'Draft storyboard' : 'Split into scenes'}
        </Button>
      </div>

      {writer ? <DataNote stage="script" /> : <p className="small muted">Connect a script source in <a href="#/settings?stage=script">AI sources</a> ({scriptState.kind === 'incomplete' ? `add key for ${scriptState.provider.manifest.name}` : 'optional'}) to generate scenes from a short prompt. Without one, your text is split cleanly into scenes locally.</p>}
      {task.busy ? <div className="pg-row"><span role="status">{progressText(task.progress, 'Building storyboard...')}</span><Button variant="quiet" onClick={task.cancel}>Cancel</Button></div> : null}
      {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    </section>

    {scenes ? <section className="pg-stack">
      <div className="pg-row pg-between">
        <div className="pg-row">
          <h2>Storyboard</h2>
          <Chip>{plural(scenes.length, 'scene')}</Chip>
        </div>
        <div className="pg-row">
          <Button onClick={() => setScenes([...scenes, ''])}><Plus size={15} />Add scene</Button>
          <Button variant="primary" disabled={task.busy} onClick={() => void launchStudio()}><Clapperboard size={16} />Open in AI Studio<ArrowRight size={15} /></Button>
        </div>
      </div>

      <ol className="pg-agent-scenes">
        {scenes.map((text, i) => <li key={i} className="card pg-agent-scene">
          <div className="pg-row pg-between">
            <b>Scene {i + 1}</b>
            {scenes.length > 1 ? <Button variant="quiet" onClick={() => setScenes(scenes.filter((_, j) => j !== i))}><Trash2 size={14} />Remove</Button> : null}
          </div>
          <textarea className="input" rows={3} aria-label={`Scene ${i + 1} script`} value={text}
            onChange={(e) => setScenes(scenes.map((s, j) => (j === i ? e.target.value : s)))} />
        </li>)}
      </ol>
    </section> : null}
  </Page>;
}
