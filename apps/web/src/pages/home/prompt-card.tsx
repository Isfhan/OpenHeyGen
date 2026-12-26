import type { Aspect } from '@openheygen/contracts';
import { Button, IconButton, Notice } from '@openheygen/ui-theme';
import { ArrowUp } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../../services.tsx';
import { AvatarSelect } from '../common/avatar-select.tsx';
import { draftProject, openNew } from '../common/projects.ts';
import { parseScript, titleFrom } from '../common/script-text.ts';
import { DataNote, sourceState } from '../common/sources.tsx';
import { AspectPicker } from '../common/ui.tsx';
import { progressText, useTask } from '../common/use-task.ts';

export const PROMPT_ID = 'home-prompt';
const LENGTHS = [[15, '15 sec'], [30, '30 sec'], [60, '1 min'], [120, '2 min'], [180, '3 min']] as const;
export function PromptCard() {
  const app = useApp(); const { store } = app;
  const [text, setText] = useState(''); const [avatarId, setAvatarId] = useState(''); const [seconds, setSeconds] = useState(30); const [aspect, setAspect] = useState<Aspect>('16:9');
  const task = useTask();
  const writer = app.bound('script'); const state = sourceState(app, 'script'); const empty = !text.trim();
  const open = (scripts: string[]) => openNew(store, draftProject({ title: titleFrom(text), aspect, avatarId: avatarId || null, scripts }));
  const asIs = () => task.run(() => open(parseScript(text)));
  const draft = () => task.run(async (ctx) => {
    const stage = writer?.adapter.script;
    if (!writer || !stage) return open(parseScript(text));
    const { scenes } = await stage.write({ instruction: text.trim(), targetSeconds: seconds }, { credentials: writer.credentials, ...ctx });
    const scripts = scenes.map((s) => s.trim()).filter(Boolean);
    if (!scripts.length) throw new Error('No scenes came back. Add more detail, then try again.');
    if (!ctx.signal.aborted) await open(scripts);
  });
  return <div className="pg-stack">
    <form className="card pg-prompt" onSubmit={(e) => { e.preventDefault(); if (!empty && !task.busy) void draft(); }}>
      <label className="sr-only" htmlFor={PROMPT_ID}>{writer ? 'Describe your video' : 'Script'}</label>
      <textarea id={PROMPT_ID} rows={3} maxLength={20_000} value={text} onChange={(e) => setText(e.target.value)}
        placeholder={writer ? 'Describe your video idea, audience, and tone, or paste a script...' : 'Type or paste your script to open in AI Studio. Blank lines split scenes...'}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
      <div className="pg-prompt-bar">
        <AvatarSelect value={avatarId} onChange={setAvatarId} />
        {writer ? <label className="pg-chip pg-chip-select"><span className="sr-only">Length</span><select value={seconds} onChange={(e) => setSeconds(Number(e.target.value))}>{LENGTHS.map(([s, label]) => <option key={s} value={s}>{label}</option>)}</select></label> : null}
        <AspectPicker value={aspect} onChange={setAspect} />
        <IconButton type="submit" className={`pg-submit ${empty ? '' : 'pg-submit-live'}`} label={writer ? 'Draft scenes with AI' : 'Start in AI Studio'} disabled={empty || task.busy}><ArrowUp size={19} /></IconButton>
      </div>
    </form>
    {task.busy ? <div className="pg-row pg-center"><span role="status">{progressText(task.progress, writer ? 'Writing your scenes...' : 'Opening AI Studio...')}</span><Button variant="quiet" onClick={task.cancel}>Cancel</Button></div> : null}
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    {writer ? <div className="pg-row pg-center pg-under"><DataNote stage="script" /><Button disabled={empty || task.busy} onClick={() => void asIs()}>Use my text verbatim</Button></div>
      : <p className="small muted pg-center-text">Your text opens directly as your script. To draft from a prompt with AI, {state.kind === 'none' ? <><a href="#/settings?stage=script">connect a script source</a>.</> : <><a href="#/settings?stage=script">add the missing key for {state.provider.manifest.name}</a>.</>}</p>}
  </div>;
}
