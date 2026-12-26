import type { Voice } from '@openheygen/contracts';
import { Button, EmptyState, IconButton, Notice } from '@openheygen/ui-theme';
import { AudioLines, Pause, Play, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../services.tsx';
import { money, plural } from './common/format.ts';
import { draftProject, openNew } from './common/projects.ts';
import { DataNote, SetupNotice, useVoices, voiceChoice } from './common/sources.tsx';
import { Loading, Page, SearchBox, Select } from './common/ui.tsx';
import { messageOf, useTask } from './common/use-task.ts';

const PAGE = 60; const SAMPLE = 'Hello. This is how I sound when I read your script.';
const options = (voices: Voice[], pick: (v: Voice) => string | undefined) => [...new Set(voices.map(pick).filter((x): x is string => Boolean(x)))].sort();

export default function Voices() {
  const { store, toast } = useApp();
  const { source, voices, loading, error, reload } = useVoices();
  const [query, setQuery] = useState(''); const [language, setLanguage] = useState(''); const [gender, setGender] = useState(''); const [limit, setLimit] = useState(PAGE);
  const preview = usePreview();
  useEffect(() => setLimit(PAGE), [query, language, gender]);
  const text = query.trim().toLowerCase();
  const shown = voices?.filter((v) => (!language || v.language === language) && (!gender || v.gender === gender) && (!text || [v.name, v.description, v.language, v.gender].some((x) => x?.toLowerCase().includes(text)))) ?? [];
  const stage = source?.adapter.voice; const needsSamples = voices?.some((v) => !v.previewUrl);
  const play = (v: Voice) => void preview.toggle(v.id, async (ctx) => {
    if (v.previewUrl) return v.previewUrl;
    if (!source || !stage) throw new Error('Choose a voice source first.');
    return (await stage.speak({ text: SAMPLE, voiceId: v.id, speed: 1 }, { credentials: source.credentials, ...ctx })).audio;
  });
  const use = (v: Voice) => source && openNew(store, draftProject({ voice: voiceChoice(source.adapter.manifest.id, v) })).catch((e: unknown) => toast(messageOf(e)));
  const languages = options(voices ?? [], (v) => v.language); const genders = options(voices ?? [], (v) => v.gender);

  return <Page title="Voices" intro={source ? `From ${source.adapter.manifest.name}.` : 'The voice reads your script. Choose where voices come from first.'}
    actions={source ? <Button onClick={reload} disabled={loading}><RefreshCw size={16} />Refresh list</Button> : null}>
    <SetupNotice stage="voice" purpose="Listing voices" />
    {error ? <Notice tone="danger">{error} <a href="#/settings?stage=voice">Check AI sources</a></Notice> : null}
    {preview.error ? <Notice tone="danger">{preview.error}</Notice> : null}
    {!source ? <EmptyState icon={<AudioLines />} title="No voices to show yet" action={<a className="btn btn-primary" href="#/settings?stage=voice">Set up a voice source</a>}>Voices come from a program on your computer or from a service where you have an account. Pick one, test the connection, then come back.</EmptyState>
      : loading ? <Loading label="Getting the voice list" /> : voices ? !voices.length ? <EmptyState icon={<AudioLines />} title="This source has no voices">Add a voice at {source.adapter.manifest.name}, then refresh the list.</EmptyState> : <>
        <div className="pg-bar"><SearchBox label="Search voices" value={query} onChange={setQuery} />
          {languages.length > 1 ? <Select label="Language" value={language} onChange={setLanguage}><option value="">All languages</option>{languages.map((l) => <option key={l}>{l}</option>)}</Select> : null}
          {genders.length > 1 ? <Select label="Voice type" value={gender} onChange={setGender}><option value="">All voice types</option>{genders.map((g) => <option key={g}>{g}</option>)}</Select> : null}
          <span className="small muted" aria-live="polite">{plural(shown.length, 'voice')}</span></div>
        {needsSamples && stage ? <div><p className="small">Some voices have no ready-made preview. Playing one creates a short sample. Cost per sample: {money(stage.estimate({ text: SAMPLE, voiceId: voices.find((v) => !v.previewUrl)?.id ?? '', speed: 1 }))}.</p><DataNote stage="voice" /></div> : null}
        {shown.length ? <ul className="pg-voices">{shown.slice(0, limit).map((v) => <li key={v.id} className="card">
          <IconButton outlined label={preview.playing === v.id ? `Stop ${v.name}` : v.previewUrl ? `Play ${v.name}` : `Create and play a sample of ${v.name}`} aria-busy={preview.loading === v.id} onClick={() => play(v)}>{preview.playing === v.id ? <Pause size={17} /> : preview.loading === v.id ? <i className="pg-spin" /> : <Play size={17} />}</IconButton>
          <div><h3>{v.name}</h3><p className="small muted">{[v.language, v.gender, v.description].filter(Boolean).join(', ') || 'No details given'}</p></div>
          <Button aria-label={`Use ${v.name} in a new video`} onClick={() => void use(v)}>Use</Button>
        </li>)}</ul> : <EmptyState title="No voices match">Change the search or filters.</EmptyState>}
        {shown.length > limit ? <Button onClick={() => setLimit((l) => l + PAGE)}>Show more</Button> : null}
      </> : null}
  </Page>;
}

type Sound = string | Blob;
/** Plays one sample at a time. Samples that had to be created are kept until the page is left, so they are paid for once. */
function usePreview() {
  const [playing, setPlaying] = useState<string | null>(null); const [loading, setLoading] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement>(null); const made = useRef(new Map<string, string>());
  const { run, cancel, error, fail } = useTask();
  useEffect(() => { const urls = made.current; return () => { audio.current?.pause(); urls.forEach((u) => URL.revokeObjectURL(u)); urls.clear(); }; }, []);
  const toggle = async (id: string, load: (ctx: Parameters<Parameters<typeof run>[0]>[0]) => Promise<Sound>) => {
    audio.current?.pause(); setPlaying(null);
    if (playing === id || loading === id) { cancel(); setLoading(null); return; }
    setLoading(id);
    const sound = made.current.get(id) ?? await run(load);
    setLoading((l) => (l === id ? null : l));
    if (!sound) return;
    const url = typeof sound === 'string' ? sound : URL.createObjectURL(sound);
    if (typeof sound !== 'string') made.current.set(id, url);
    const el = audio.current ??= new Audio(); el.src = url;
    el.onended = () => setPlaying(null);
    try { await el.play(); setPlaying(id); } catch (e) { if (!(e instanceof DOMException && e.name === 'AbortError')) fail('This sample could not be played. Check your sound settings, then try again.'); }
  };
  return { playing, loading, error, toggle };
}
