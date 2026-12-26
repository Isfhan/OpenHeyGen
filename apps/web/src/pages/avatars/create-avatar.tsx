import type { Avatar } from '@openheygen/contracts';
import { Button, Field, Notice, Segmented } from '@openheygen/ui-theme';
import { ImagePlus, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApp } from '../../services.tsx';
import { money } from '../common/format.ts';
import { cleanPicture, PICTURE_TYPES } from '../common/photo.ts';
import { DataNote, SetupNotice, sourceState } from '../common/sources.tsx';
import { progressText, useTask } from '../common/use-task.ts';
import { ConsentFields, consentFrom, NO_CONSENT } from './consent.tsx';

type Source = 'upload' | 'generate';
/** Below this a face has too little detail to animate. */
const MIN_SIDE = 256;
export function CreateAvatar({ saveLabel, onSaved }: { saveLabel: string; onSaved: (a: Avatar) => void | Promise<void> }) {
  const app = useApp();
  const [source, setSource] = useState<Source>('upload'); const [photo, setPhoto] = useState<Blob | null>(null); const [name, setName] = useState('');
  const [consent, setConsent] = useState(NO_CONSENT); const [prompt, setPrompt] = useState(''); const [over, setOver] = useState(false);
  const [url, setUrl] = useState<string>();
  useEffect(() => { if (!photo) return setUrl(undefined); const u = URL.createObjectURL(photo); setUrl(u); return () => URL.revokeObjectURL(u); }, [photo]);
  const making = useTask(); const saving = useTask();
  const image = app.bound('image'); const face = sourceState(app, 'talking-photo');

  const change = (s: Source) => { making.cancel(); setSource(s); setPhoto(null); setConsent(NO_CONSENT); };
  // A new photo is a new person, so it needs a new confirmation.
  const accept = (b: Blob | undefined) => { if (b) { setPhoto(b); setConsent(NO_CONSENT); } };
  const upload = (file: File | undefined) => { if (file) void making.run(() => cleanPicture(file, { minSide: MIN_SIDE })).then(accept); };
  const generate = () => making.run(async (ctx) => {
    const stage = image?.adapter.image;
    if (!image || !stage) throw new Error('Choose an image source in AI sources first.');
    const made = await stage.create({ prompt: `Photo portrait of a fictional adult who does not exist. Head and shoulders, facing the camera, mouth closed, even light, plain background. ${prompt.trim()}`, aspect: '1:1' }, { credentials: image.credentials, ...ctx });
    return cleanPicture(made.image);
  }).then(accept);
  const save = () => saving.run(async () => {
    const agreed = consentFrom(consent);
    if (!photo || !agreed) return;
    const asset = await app.store.addAsset({ kind: 'image', name: name.trim(), blob: photo });
    const avatar: Avatar = { id: crypto.randomUUID(), name: name.trim(), photoAssetId: asset.id, consent: agreed, createdAt: Date.now() };
    await app.store.avatars.put(avatar);
    await onSaved(avatar);
  });
  const missing = !photo ? 'Add a photo to continue.' : !name.trim() ? 'Give the avatar a name.' : !consent.basis ? 'Say who is in the photo.' : !consent.ticked ? 'Tick the box to confirm.' : null;

  return <form className="pg-form" onSubmit={(e) => { e.preventDefault(); if (!missing) void save(); }}>
    <Segmented label="Where the photo comes from" value={source} onChange={change} options={[{ value: 'upload', label: 'Upload a photo' }, { value: 'generate', label: 'Generate a person' }]} />
    {source === 'upload' ? <label className={`pg-drop ${over ? 'pg-over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files[0]); }}>
      {url ? <img src={url} alt="Your photo" /> : <ImagePlus size={26} aria-hidden="true" />}
      <b>{making.busy ? 'Preparing the photo...' : photo ? 'Choose a different photo' : 'Choose a photo, or drop one here'}</b><span className="small muted">JPEG, PNG or WebP, up to 20 MB. Location and camera details are removed.</span>
      <input type="file" className="sr-only" accept={PICTURE_TYPES.join(',')} onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} /></label>
      : <><SetupNotice stage="image" purpose="Generating a person" />
        {image ? <><Field label="Describe a made-up person" help="Do not name or describe a real person."><textarea className="input" rows={3} maxLength={1000} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="A friendly science teacher in her fifties, green cardigan" /></Field>
          <div className="pg-row"><Button disabled={!prompt.trim() || making.busy} onClick={() => void generate()}><Sparkles size={16} />{photo ? 'Generate another' : 'Generate picture'}</Button>{making.busy ? <Button variant="quiet" onClick={making.cancel}>Cancel</Button> : null}
            <span className="small muted" aria-live="polite">{making.busy ? progressText(making.progress, 'Working...') : `Cost: ${money(image.adapter.image?.estimate() ?? { usd: null, note: 'not known' })}`}</span></div><DataNote stage="image" /></> : null}
        {url ? <div className="pg-drop pg-static"><img src={url} alt="Generated person" /></div> : null}</>}
    {making.error ? <Notice tone="danger">{making.error}</Notice> : null}
    {photo ? <><Field label="Name"><input className="input" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <ConsentFields key={source} value={consent} onChange={setConsent} {...(source === 'generate' ? { only: 'synthetic' as const } : {})} />
      {face.kind !== 'none' ? <p className="small muted">The photo stays in this browser until you create a video. Then {face.provider.manifest.name} is used. {face.provider.manifest.dataSent}</p> : null}</> : null}
    {saving.error ? <Notice tone="danger">{saving.error}</Notice> : null}
    <div className="pg-row"><Button type="submit" variant="primary" disabled={Boolean(missing) || saving.busy}>{saveLabel}</Button>{missing ? <span className="small muted">{missing}</span> : null}</div>
  </form>;
}
