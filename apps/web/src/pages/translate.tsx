import type { Project } from '@openheygen/contracts';
import { Button, EmptyState, Field, Notice } from '@openheygen/ui-theme';
import { Languages } from 'lucide-react';
import { useState } from 'react';
import { useApp, useCollection } from '../services.tsx';
import { plural } from './common/format.ts';
import { openNew } from './common/projects.ts';
import { DataNote, SetupNotice, useVoices, voiceChoice } from './common/sources.tsx';
import { Loading, Page } from './common/ui.tsx';
import { progressText, useTask } from './common/use-task.ts';
import { translatedCopy } from './translate/copy.ts';

const LANGUAGES = ['Arabic', 'Bengali', 'Chinese (Simplified)', 'Chinese (Traditional)', 'Dutch', 'English', 'French', 'German', 'Hindi', 'Indonesian', 'Italian', 'Japanese', 'Korean', 'Persian', 'Polish', 'Portuguese (Brazil)', 'Russian', 'Spanish', 'Swahili', 'Thai', 'Turkish', 'Ukrainian', 'Urdu', 'Vietnamese'];
interface Result { project: Project; language: string; texts: Record<string, string> }

export default function Translate() {
  const app = useApp(); const projects = useCollection('projects');
  const [projectId, setProjectId] = useState(''); const [language, setLanguage] = useState('');
  const [result, setResult] = useState<Result | null>(null); const [voiceId, setVoiceId] = useState('');
  const task = useTask(); const voices = useVoices(); const source = app.bound('translate');
  const project = projects?.find((p) => p.id === projectId);
  const spoken = project?.scenes.filter((s) => s.script.trim()) ?? [];
  const translate = () => task.run(async (ctx) => {
    const stage = source?.adapter.translate;
    if (!project || !source || !stage) throw new Error('Choose a translation source in AI sources first.');
    const { texts } = await stage.translate({ texts: spoken.map((s) => s.script), targetLanguage: language.trim() }, { credentials: source.credentials, ...ctx });
    if (texts.length !== spoken.length) throw new Error('The translation came back incomplete. Try again.');
    setResult({ project, language: language.trim(), texts: Object.fromEntries(spoken.map((s, i) => [s.id, texts[i] ?? ''])) });
  });
  const voice = voices.voices?.find((v) => v.id === voiceId);
  const create = () => result && task.run(() => openNew(app.store, translatedCopy(result.project, result.language, result.texts, voice && voices.source ? voiceChoice(voices.source.adapter.manifest.id, voice) : null)));

  return <Page title="Translate" intro="Make a copy of a project in another language. Your original stays as it is.">
    <SetupNotice stage="translate" purpose="Translating" />
    {!projects ? <Loading /> : !projects.length ? <EmptyState icon={<Languages />} title="No projects to translate" action={<a className="btn" href="#/home">Create a video</a>}>Create a project first, then translate it here.</EmptyState> : <>
      <form className="card pg-panel" onSubmit={(e) => { e.preventDefault(); void translate(); }}>
        <div className="pg-two"><Field label="Project"><select className="input" value={projectId} onChange={(e) => { setProjectId(e.target.value); setResult(null); }}><option value="">Choose a project</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select></Field>
          <Field label="Translate to" help="Pick a language or type any other."><input className="input" list="pg-languages" maxLength={60} value={language} onChange={(e) => setLanguage(e.target.value)} /></Field><datalist id="pg-languages">{LANGUAGES.map((l) => <option key={l} value={l} />)}</datalist></div>
        {project && !spoken.length ? <Notice tone="warn">This project has no script yet. <a href={`#/studio/${project.id}`}>Open it in the studio</a> and write one.</Notice> : null}
        {source ? <div className="pg-row"><Button type="submit" variant={result ? 'default' : 'primary'} disabled={!spoken.length || !language.trim() || task.busy}>{result ? 'Translate again' : spoken.length ? `Translate ${plural(spoken.length, 'scene')}` : 'Translate'}</Button>
          {task.busy ? <><span role="status">{progressText(task.progress, 'Working...')}</span><Button variant="quiet" onClick={task.cancel}>Cancel</Button></> : result ? <span className="small muted">This replaces the text below, including your edits.</span> : null}</div> : null}
        <DataNote stage="translate" />
      </form>
      {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
      {result ? <section className="pg-stack"><h2>Check the translation</h2>
        <ol className="pg-proof">{result.project.scenes.map((s, i) => s.id in result.texts ? <li key={s.id} className="card"><div><h3>Scene {i + 1}, original</h3><p>{s.script}</p></div>
          <Field label={`Scene ${i + 1}, ${result.language}`}><textarea className="input" dir="auto" value={result.texts[s.id]} onChange={(e) => setResult({ ...result, texts: { ...result.texts, [s.id]: e.target.value } })} /></Field></li> : null)}</ol>
        <div className="card pg-panel"><Field label="Voice for the new project" help={`Pick a voice that speaks ${result.language}. You can change it later in the studio.`}>
          <select className="input" value={voiceId} onChange={(e) => setVoiceId(e.target.value)}><option value="">Keep the current voices</option>{voices.voices?.map((v) => <option key={v.id} value={v.id}>{[v.name, v.language].filter(Boolean).join(', ')}</option>)}</select></Field>
          {voices.loading ? <Loading label="Getting the voice list" /> : null}{voices.error ? <Notice tone="danger">{voices.error}</Notice> : null}<SetupNotice stage="voice" purpose="Choosing a new voice" />
          <p className="small muted">The copy starts without voice and animation, so you generate those again. Uploaded recordings are removed because they are in the original language. On-screen text is copied unchanged.</p>
          <div className="pg-row"><Button variant="primary" disabled={task.busy} onClick={() => void create()}>Create translated copy</Button></div></div>
      </section> : null}
    </>}
    <p className="small muted">Translating a finished video file is not built yet. It will need the local runner, because this page cannot do that work.</p>
  </Page>;
}
