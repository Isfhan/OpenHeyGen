/** Avatar, framing, animation source, voice and scene background. */
import type { Avatar, AvatarLayout } from '@openheygen/contracts';
import { hasConsent } from '@openheygen/studio-core';
import { Button, Chip, Field, Segmented, Slider } from '@openheygen/ui-theme';
import { ImagePlus, Plus, RotateCcw, UserRound } from 'lucide-react';
import { cleanPicture, PICTURE_TYPES } from '../../pages/common/photo.ts';
import { go } from '../../router.ts';
import { useApp, useAssetUrl, useCollection } from '../../services.tsx';
import { RecordingPill } from '../audio.tsx';
import { ColorField, FileButton, percent, Section } from '../controls.tsx';
import { useEditor } from '../context.tsx';
import { VoicePicker, VoiceSample } from '../voice.tsx';

export default function AvatarPanel() {
  const { store, toast } = useApp();
  const { state, project, scene, avatars, face, voiceFor } = useEditor();
  const assets = useCollection('assets');
  const { layout, voice, background } = scene;

  const setLayout = (patch: Partial<AvatarLayout>, key: string) =>
    state.updateScene(scene.id, (s) => ({ ...s, layout: { ...s.layout, ...patch } }), { key: `layout:${key}:${scene.id}` });
  const moved = layout.x !== 0.5 || layout.y !== 0.5 || layout.scale !== 1 || layout.radius !== 0;

  const applyVoiceAll = () => {
    if (!voice) return;
    state.update((p) => ({ ...p, scenes: p.scenes.map((s) => (s.audioAssetId ? s : { ...s, voice: { ...voice } })) }));
    toast(`Applied ${voice.name} to every scene without a recording.`);
  };
  const uploadBg = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    const blob = await cleanPicture(file);
    const asset = await store.addAsset({ kind: 'image', name: file.name, blob });
    state.updateScene(scene.id, { background: { kind: 'image', assetId: asset.id } });
  };
  const bgImage = background.kind === 'image' ? assets?.find((a) => a.id === background.assetId) : undefined;

  return <>
    <Section title="Presenter">
      {avatars.length ? <ul className="ed-avatar-grid">
        {avatars.map((a) => <AvatarTile key={a.id} avatar={a} chosen={scene.avatarId === a.id} onPick={() => state.updateScene(scene.id, { avatarId: a.id })} />)}
      </ul> : <p className="small muted">No avatars saved yet. Add a photo to turn it into a presenter.</p>}
      <div className="ed-row">
        <Button onClick={() => go('avatars?new=1')}><Plus size={15} />New avatar</Button>
        {avatars.length ? <Button variant="quiet" onClick={() => go('avatars')}>Manage</Button> : null}
      </div>
    </Section>

    <Section title="Framing">
      <Segmented label="Avatar framing" value={layout.mode} onChange={(mode) => setLayout({ mode }, 'mode')} options={[
        { value: 'full', label: 'Full' },
        { value: 'closeup', label: 'Close-up' },
        { value: 'circle', label: 'Circle' },
      ]} />
      <Slider label="Size" value={layout.scale} min={0.25} max={2.5} step={0.05} format={percent} onChange={(scale) => setLayout({ scale }, 'scale')} />
      <Slider label="Horizontal" value={layout.x} min={0} max={1} step={0.01} format={percent} onChange={(x) => setLayout({ x }, 'x')} />
      <Slider label="Vertical" value={layout.y} min={0} max={1} step={0.01} format={percent} onChange={(y) => setLayout({ y }, 'y')} />
      {layout.mode !== 'circle' ? <Slider label="Rounded corners" value={layout.radius} min={0} max={1} step={0.02} format={percent} onChange={(radius) => setLayout({ radius }, 'radius')} /> : null}
      {moved ? <Button onClick={() => state.updateScene(scene.id, (s) => ({ ...s, layout: { mode: s.layout.mode, radius: 0, x: 0.5, y: 0.5, scale: 1 } }))}><RotateCcw size={14} />Reset framing</Button> : null}
    </Section>

    <Section title="Animation">
      <div className="ed-row ed-between">
        <span className="small">Source: <b>{face ? face.adapter.manifest.name : 'Not connected'}</b></span>
        <a className="small" href="#/settings?stage=talking-photo">Change</a>
      </div>
      {face?.adapter.manifest.location === 'browser'
        ? <p className="small muted">The photo stays still while the voice plays. Connect an animation source in AI sources to move the face.</p>
        : <Field label="Motion direction (optional)" help="Used by animation models that accept a movement prompt.">
            <input className="input" maxLength={240} placeholder="Calm nod, natural eye contact" value={scene.motionPrompt}
              onChange={(e) => state.updateScene(scene.id, { motionPrompt: e.target.value }, { key: `motion:${scene.id}` })} />
          </Field>}
    </Section>

    <Section title="Voice">
      {scene.audioAssetId ? <div className="ed-stack">
        <p className="small muted">This scene uses a recorded audio file instead of a generated voice.</p>
        <div className="ed-row"><RecordingPill scene={scene} /></div>
        <Button onClick={() => state.updateScene(scene.id, { audioAssetId: null, audioConsent: null })}>Switch to generated voice</Button>
      </div> : <>
        {voice ? <div className="ed-stack">
          <div className="ed-row ed-between">
            <span className="small">Chosen: <b>{voice.name}</b></span>
            <VoiceSample scene={scene} voice={voice} source={voiceFor(scene)} className="btn" />
          </div>
          <Slider label="Speed" value={voice.speed} min={0.5} max={2} step={0.05} format={(v) => `${v.toFixed(2)}x`}
            onChange={(speed) => state.updateScene(scene.id, { voice: { ...voice, speed } }, { key: `speed:${scene.id}` })} />
          <Slider label="Volume" value={voice.volume} min={0} max={1.5} step={0.05} format={percent}
            onChange={(volume) => state.updateScene(scene.id, { voice: { ...voice, volume } }, { key: `vol:${scene.id}` })} />
          {project.scenes.length > 1 ? <Button onClick={applyVoiceAll}>Use this voice in all scenes</Button> : null}
        </div> : null}
        <VoicePicker value={voice} onPick={(picked) => state.updateScene(scene.id, { voice: picked })} />
      </>}
    </Section>

    <Section title="Background">
      <ColorField label="Background colour" value={background.kind === 'color' ? background.color : '#f4f6fa'}
        onChange={(color) => state.updateScene(scene.id, { background: { kind: 'color', color } }, { key: `bg:${scene.id}` })} />
      {background.kind === 'image' ? <div className="ed-row ed-between">
        <span className="small muted ed-grow">Picture: {bgImage?.name ?? 'Custom image'}</span>
        <Button onClick={() => state.updateScene(scene.id, { background: { kind: 'color', color: '#f4f6fa' } })}>Use colour</Button>
      </div> : null}
      <FileButton accept={PICTURE_TYPES.join(',')} icon={<ImagePlus size={15} />} onFiles={uploadBg}>Upload background picture</FileButton>
    </Section>
  </>;
}

function AvatarTile({ avatar, chosen, onPick }: { avatar: Avatar; chosen: boolean; onPick: () => void }) {
  const url = useAssetUrl(avatar.photoAssetId);
  const ok = hasConsent(avatar);
  return <li>
    <button type="button" className="ed-avatar-btn" aria-pressed={chosen} onClick={onPick} title={ok ? avatar.name : `${avatar.name} needs permission confirmation`}>
      <span className="ed-avatar-pic">{url ? <img src={url} alt="" /> : <UserRound size={20} />}</span>
      <span className="ed-avatar-name">{avatar.name}</span>
      {ok ? null : <Chip tone="warn">Confirm</Chip>}
    </button>
  </li>;
}
