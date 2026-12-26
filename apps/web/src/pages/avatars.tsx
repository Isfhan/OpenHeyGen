import type { Avatar } from '@openheygen/contracts';
import { Button, Chip, EmptyState, IconButton, Modal, Notice, Tabs } from '@openheygen/ui-theme';
import { Pencil, Plus, Trash2, UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { go, useRoute } from '../router.ts';
import { useApp, useAssetUrl, useCollection } from '../services.tsx';
import { BASIS, ConsentFields, consentFrom, NO_CONSENT } from './avatars/consent.tsx';
import { CreateAvatar } from './avatars/create-avatar.tsx';
import { plural } from './common/format.ts';
import { draftProject, openNew, removeUnusedAssets } from './common/projects.ts';
import { Loading, Page, RenameForm } from './common/ui.tsx';
import { useUndo } from './common/undo.tsx';
import { useTask } from './common/use-task.ts';

export default function Avatars() {
  const { store } = useApp();
  const avatars = useCollection('avatars'); const projects = useCollection('projects');
  const wanted = useRoute().query.get('new');
  const [tab, setTab] = useState<'mine' | 'how'>('mine'); const [creating, setCreating] = useState(false);
  const [confirming, setConfirming] = useState<Avatar | null>(null); const [renaming, setRenaming] = useState<string | null>(null);
  const task = useTask(); const undo = useUndo();
  useEffect(() => { if (wanted) setCreating(true); }, [wanted]);
  const close = () => { setCreating(false); if (wanted) go('avatars'); };
  const makeVideo = (a: Avatar) => openNew(store, draftProject({ title: `Video with ${a.name}`, avatarId: a.id }));
  const pick = (a: Avatar) => { if (a.consent.attestedAt) void task.run(() => makeVideo(a)); else setConfirming(a); };
  const remove = (a: Avatar) => task.run(async () => {
    const uses = projects?.filter((p) => p.scenes.some((s) => s.avatarId === a.id)).length ?? 0;
    await store.avatars.remove(a.id);
    undo.offer({ label: `Deleted "${a.name}"${uses ? `. ${plural(uses, 'project')} used it and will need another avatar` : ''}`, undo: () => store.avatars.put(a), finish: () => removeUnusedAssets(store, [a.photoAssetId]) });
  });
  return <Page title="Avatars" intro="A photo becomes a presenter that speaks your script." actions={<Button variant="primary" onClick={() => setCreating(true)}><Plus size={17} />New avatar</Button>}>
    <Tabs value={tab} onChange={setTab} options={[{ value: 'mine', label: 'My avatars' }, { value: 'how', label: 'How it works' }]} />
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    {tab === 'how' ? <HowItWorks /> : !avatars ? <Loading /> : !avatars.length ? <EmptyState icon={<UserRound />} title="No avatars yet" action={<Button onClick={() => setCreating(true)}>Add a photo</Button>}>Use a photo of yourself, of someone who agreed, or a generated person.</EmptyState>
      : <><p className="small muted">Choose an avatar to start a new video with it.</p><ul className="pg-grid pg-people">{avatars.map((a) => <li key={a.id} className="pg-card">
        <button type="button" className="pg-thumb pg-square" aria-label={a.consent.attestedAt ? `New video with ${a.name}` : `Confirm permission for ${a.name}`} onClick={() => pick(a)}><Photo avatar={a} /></button>
        {renaming === a.id ? <RenameForm label="Avatar name" value={a.name} onCancel={() => setRenaming(null)} onSave={(name) => void task.run(async () => { await store.avatars.put({ ...a, name }); setRenaming(null); })} /> : <span className="pg-card-title" title={a.name}>{a.name}</span>}
        <div className="pg-card-meta">{a.consent.attestedAt ? <span className="small muted">{BASIS[a.consent.basis].label}</span> : <Chip tone="warn">Needs confirmation</Chip>}</div>
        <div className="pg-tools"><IconButton label={`Rename ${a.name}`} onClick={() => setRenaming(a.id)}><Pencil size={16} /></IconButton><IconButton label={`Delete ${a.name}`} onClick={() => void remove(a)}><Trash2 size={16} /></IconButton></div>
      </li>)}</ul></>}
    <Modal title="New avatar" open={creating} onClose={close} width={600}><CreateAvatar saveLabel={wanted === 'video' ? 'Save and start a video' : 'Save avatar'} onSaved={(a) => { if (wanted === 'video') return makeVideo(a); close(); }} /></Modal>
    <Modal title="Confirm permission" open={confirming !== null} onClose={() => setConfirming(null)}>{confirming ? <Confirm key={confirming.id} avatar={confirming} onDone={() => setConfirming(null)} /> : null}</Modal>
    {undo.bar}
  </Page>;
}
function Photo({ avatar }: { avatar: Avatar }) {
  const url = useAssetUrl(avatar.photoAssetId);
  return url ? <img src={url} alt="" /> : null;
}
/** For avatars that came from a project file. Consent never travels with a file. */
function Confirm({ avatar, onDone }: { avatar: Avatar; onDone: () => void }) {
  const { store } = useApp(); const [draft, setDraft] = useState(NO_CONSENT); const task = useTask();
  const consent = consentFrom(draft);
  return <form className="pg-form" onSubmit={(e) => { e.preventDefault(); if (consent) void task.run(async () => { await store.avatars.put({ ...avatar, consent }); onDone(); }); }}>
    <p>{avatar.name} came from an imported project. The photo cannot be animated until you confirm that you may use it.</p>
    <div className="pg-drop pg-static"><Photo avatar={avatar} /></div>
    <ConsentFields value={draft} onChange={setDraft} />
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    <Button type="submit" variant="primary" disabled={!consent || task.busy}>Confirm</Button>
  </form>;
}
function HowItWorks() {
  return <div className="pg-how">
    <section><h2>From photo to presenter</h2><ol><li>Add one photo and confirm who is in it.</li><li>Write a script in the studio and pick a voice.</li><li>Your voice source reads the script. Your animation source moves the face to match it.</li></ol>
      <p className="muted">Without an animation source the video still works, but the photo stays still while the voice plays. You can change this in <a href="#/settings?stage=talking-photo">AI sources</a>.</p></section>
    <section><h2>Photos that work well</h2><ul><li>One person, looking at the camera.</li><li>Head and shoulders in view, with some space above the hair.</li><li>Mouth closed or nearly closed.</li><li>Even light, with no hands, hair or microphone over the mouth.</li><li>Sharp, and at least 512 pixels on each side.</li></ul></section>
    <section><h2>Permission comes first</h2><p>Only animate yourself, someone who agreed, or a person who does not exist. Every avatar needs this confirmation before it can speak, including avatars from imported projects.</p></section>
  </div>;
}
