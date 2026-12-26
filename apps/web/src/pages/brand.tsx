import type { BrandKit } from '@openheygen/contracts';
import { Button, EmptyState, Field, IconButton, Modal, Notice } from '@openheygen/ui-theme';
import { Palette, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useApp, useAssetUrl, useCollection } from '../services.tsx';
import { cleanPicture, PICTURE_TYPES } from './common/photo.ts';
import { removeUnusedAssets } from './common/projects.ts';
import { Loading, Page } from './common/ui.tsx';
import { useUndo } from './common/undo.tsx';
import { useTask } from './common/use-task.ts';

const MAX_COLORS = 8;
export default function Brand() {
  const { store } = useApp();
  const kits = useCollection('brandKits');
  const [editing, setEditing] = useState<BrandKit | 'new' | null>(null);
  const undo = useUndo(); const task = useTask();
  const remove = (k: BrandKit) => task.run(async () => {
    await store.brandKits.remove(k.id);
    undo.offer({ label: `Deleted "${k.name}"`, undo: () => store.brandKits.put(k), finish: () => removeUnusedAssets(store, k.logoAssetId ? [k.logoAssetId] : []) });
  });
  return <Page title="Brand" intro="Save your colours and logo once, then pick them in AI Studio." actions={<Button variant="primary" onClick={() => setEditing('new')}><Plus size={17} />New brand kit</Button>}>
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    {!kits ? <Loading /> : !kits.length ? <EmptyState icon={<Palette />} title="No brand kits yet">Add your colours and a logo to keep videos looking the same.</EmptyState>
      : <ul className="pg-grid pg-wide">{kits.map((k) => <li key={k.id} className="card pg-kit">
        <div className="pg-kit-top"><Logo assetId={k.logoAssetId} name={k.name} /><h2>{k.name}</h2></div>
        <ul className="pg-swatches" aria-label="Colours">{k.colors.map((c, i) => <li key={i} style={{ background: c }} title={c}><span className="sr-only">{c}</span></li>)}</ul>
        <div className="pg-tools"><IconButton label={`Edit ${k.name}`} onClick={() => setEditing(k)}><Pencil size={16} /></IconButton><IconButton label={`Delete ${k.name}`} onClick={() => void remove(k)}><Trash2 size={16} /></IconButton></div>
      </li>)}</ul>}
    <Modal title={editing === 'new' ? 'New brand kit' : 'Edit brand kit'} open={editing !== null} onClose={() => setEditing(null)}>{editing ? <Editor kit={editing === 'new' ? null : editing} onDone={() => setEditing(null)} /> : null}</Modal>
    {undo.bar}
  </Page>;
}
function Logo({ assetId, name }: { assetId: string | null; name: string }) {
  const url = useAssetUrl(assetId);
  return url ? <img className="pg-logo" src={url} alt={`${name} logo`} /> : <span className="pg-logo" aria-hidden="true"><Palette size={18} /></span>;
}
function Editor({ kit, onDone }: { kit: BrandKit | null; onDone: () => void }) {
  const { store } = useApp();
  const [name, setName] = useState(kit?.name ?? ''); const [colors, setColors] = useState(kit?.colors ?? ['#00c3ff', '#6d4aff', '#ffffff']);
  // undefined = keep the saved logo, null = no logo, Blob = a new one that is stored on save.
  const [logo, setLogo] = useState<Blob | null | undefined>(undefined);
  const saved = useAssetUrl(logo === undefined ? kit?.logoAssetId : null);
  const [preview, setPreview] = useState<string>();
  useEffect(() => { if (!logo) return setPreview(undefined); const u = URL.createObjectURL(logo); setPreview(u); return () => URL.revokeObjectURL(u); }, [logo]);
  const task = useTask(); const shown = preview ?? saved;
  const save = () => task.run(async () => {
    const old = kit?.logoAssetId ?? null;
    const logoAssetId = logo === undefined ? old : logo ? (await store.addAsset({ kind: 'image', name: `${name.trim()} logo`, blob: logo })).id : null;
    await store.brandKits.put({ id: kit?.id ?? crypto.randomUUID(), name: name.trim(), colors, logoAssetId, createdAt: kit?.createdAt ?? Date.now() });
    if (old && old !== logoAssetId) await removeUnusedAssets(store, [old]);
    onDone();
  });
  return <form className="pg-form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
    <Field label="Name"><input className="input" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></Field>
    <fieldset className="pg-set"><legend>Colours</legend><div className="pg-colors">{colors.map((c, i) => <span key={i}>
      <input type="color" aria-label={`Colour ${i + 1}, ${c}`} value={c} onChange={(e) => setColors(colors.map((x, j) => (j === i ? e.target.value : x)))} />
      {colors.length > 1 ? <IconButton label={`Remove colour ${i + 1}`} onClick={() => setColors(colors.filter((_, j) => j !== i))}><X size={14} /></IconButton> : null}</span>)}
      {colors.length < MAX_COLORS ? <Button onClick={() => setColors([...colors, '#808080'])}><Plus size={16} />Add colour</Button> : null}</div></fieldset>
    <fieldset className="pg-set"><legend>Logo (optional)</legend><div className="pg-row">{shown ? <img className="pg-logo pg-logo-big" src={shown} alt="Logo preview" /> : null}
      <label className="btn pg-file"><Upload size={16} />{shown ? 'Replace logo' : 'Upload logo'}<input type="file" className="sr-only" accept={PICTURE_TYPES.join(',')} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void task.run(() => cleanPicture(f, { maxSide: 1024 })).then((b) => { if (b) setLogo(b); }); }} /></label>
      {shown ? <Button variant="quiet" onClick={() => setLogo(null)}>Remove logo</Button> : null}</div><span className="small muted">PNG, JPEG or WebP. A PNG with a see-through background works best.</span></fieldset>
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    <Button type="submit" variant="primary" disabled={!name.trim() || task.busy}>Save brand kit</Button>
  </form>;
}
