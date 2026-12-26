/** Background music track for the whole project, with ducking during speech. */
import { Button, EmptyState, IconButton, Slider } from '@openheygen/ui-theme';
import { Music, Pause, Play, Trash2, Upload } from 'lucide-react';
import { useState } from 'react';
import { messageOf } from '../../pages/common/use-task.ts';
import { useApp, useCollection } from '../../services.tsx';
import { checkAudio } from '../audio.tsx';
import { FileButton, percent, Section } from '../controls.tsx';
import { useEditor } from '../context.tsx';
import { playSound, stopSound, usePlaying } from '../sound.ts';

export default function MusicPanel() {
  const { store, toast } = useApp();
  const { state, project } = useEditor();
  const [licensed, setLicensed] = useState(false);
  const music = project.music;
  const asset = useCollection('assets')?.find((a) => a.id === music?.assetId);
  const key = `music:${project.id}`;
  const playing = usePlaying(key);

  const upload = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    await checkAudio(file);
    stopSound();
    const saved = await store.addAsset({ kind: 'audio', name: file.name, blob: file });
    const cleanName = file.name.replace(/\.[^.]+$/, '') || 'Background music';
    state.update((p) => ({ ...p, music: { assetId: saved.id, name: cleanName, volume: p.music?.volume ?? 0.25 } }));
  };

  const remove = () => {
    stopSound();
    state.update((p) => ({ ...p, music: null }));
  };

  return <>
    <Section title="Current track">
      {music ? <div className="ed-stack">
        <div className="ed-row">
          <IconButton outlined label={playing ? 'Stop music preview' : 'Play music preview'} disabled={!asset}
            onClick={() => (playing ? stopSound() : asset && void playSound(key, asset.blob, music.volume).catch((e: unknown) => toast(messageOf(e))))}>
            {playing ? <Pause size={16} /> : <Play size={16} />}
          </IconButton>
          <b className="ed-grow">{music.name}</b>
          <IconButton label="Remove music" onClick={remove}><Trash2 size={16} /></IconButton>
        </div>
        <Slider label="Volume" value={music.volume} min={0} max={1} step={0.05} format={percent}
          onChange={(volume) => state.update((p) => (p.music ? { ...p, music: { ...p.music, volume } } : p), { key: 'music:vol' })} />
        <p className="small muted">Loops gently behind all scenes, lowers automatically while the presenter speaks, and fades out at the end.</p>
      </div> : <EmptyState icon={<Music size={22} />} title="No background music">Upload an audio track to play softly underneath your scenes.</EmptyState>}
    </Section>

    <Section title={music ? 'Replace track' : 'Upload music'}>
      <label className="ed-check">
        <input type="checkbox" checked={licensed} onChange={(e) => setLicensed(e.target.checked)} />
        <span>I confirm I have the right or licence to use this audio track in my video.</span>
      </label>
      {licensed
        ? <FileButton accept="audio/*" icon={<Upload size={15} />} onFiles={upload}>{music ? 'Upload another track' : 'Upload audio track'}</FileButton>
        : <Button block disabled><Upload size={15} />{music ? 'Upload another track' : 'Upload audio track'}</Button>}
      <p className="small muted">MP3, WAV or M4A up to 100 MB.</p>
    </Section>
  </>;
}
