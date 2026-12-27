import type { BrandKit, FontChoice, FontRole } from '@openheygen/contracts';
import { brandFontFamily, checkFontFile, FONT_FILE_TYPES, FRAME_FONT_FAMILY, loadBrandFonts } from '@openheygen/studio-core';
import { BRAND, Button, EmptyState, IconButton, Notice } from '@openheygen/ui-theme';
import { Check, ChevronDown, Palette, Plus, Shapes, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { go } from '../../router.ts';
import { useApp, useAssetUrl, useCollection } from '../../services.tsx';
import { StubButton } from '../../stubs/ui.tsx';
import { cleanPicture, PICTURE_TYPES } from '../common/photo.ts';
import { Pop } from '../common/pop.tsx';
import { draftProject, openNew, removeUnusedAssets } from '../common/projects.ts';
import { Loading, RenameForm } from '../common/ui.tsx';
import { useUndo } from '../common/undo.tsx';
import { useTask } from '../common/use-task.ts';
import { FrameArt, FRAMES } from './art.tsx';
import { copyKit, FONT_USES, fontName, kitFonts, withFont } from './kits.ts';
import { MAX_COLORS, readable, ROLES } from './styles.ts';

const TABS = [['spec', 'Brand spec'], ['assets', 'Assets'], ['logos', 'Logos'], ['motion', 'Motion']] as const;
type Tab = (typeof TABS)[number][0];
export function System({ id }: { id: string }) {
  const kit = useCollection('brandKits')?.find((k) => k.id === id); const loaded = useCollection('brandKits');
  useEffect(() => { scrollTo(0, 0); }, []);
  if (!loaded) return <div className="pg"><Loading /></div>;
  if (!kit) return <div className="pg"><EmptyState icon={<Palette />} title="This brand system is not here" action={<a className="btn" href="#/brand">Go to brand systems</a>}>It may have been deleted, or made in another browser.</EmptyState></div>;
  return <Loaded kit={kit} />;
}
function Loaded({ kit }: { kit: BrandKit }) {
  const { store } = useApp(); const logo = useAssetUrl(kit.logoAssetId); const [tab, setTab] = useState<Tab>('spec'); const [renaming, setRenaming] = useState(false);
  const task = useTask(); const undo = useUndo(); const tabs = useRef<HTMLDivElement>(null);
  useEffect(() => { document.title = `${kit.name} - ${BRAND.name}`; }, [kit.name]);
  /** Reads the system again first, so an undo that comes late changes its own part only. */
  const save = async (patch: Partial<BrandKit> | ((now: BrandKit) => Partial<BrandKit>)) => { const now = await store.brandKits.get(kit.id) ?? kit; await store.brandKits.put({ ...now, ...(typeof patch === 'function' ? patch(now) : patch) }); };
  const setLogo = (file: File | undefined) => { if (file) void task.run(async () => {
    const made = await store.addAsset({ kind: 'image', name: `${kit.name} logo`, blob: await cleanPicture(file, { maxSide: 1024 }) }); const old = kit.logoAssetId;
    await save({ logoAssetId: made.id }); if (old) await removeUnusedAssets(store, [old]);
  }); };
  const dropLogo = () => task.run(async () => { const old = kit.logoAssetId; await save({ logoAssetId: null }); undo.offer({ label: 'Removed the logo', key: 'logo', undo: async () => { const next = (await store.brandKits.get(kit.id))?.logoAssetId; await save({ logoAssetId: old }); if (next) await removeUnusedAssets(store, [next]); }, finish: () => removeUnusedAssets(store, old ? [old] : []) }); });
  const { fonts } = kit;
  useEffect(() => { void loadBrandFonts({ fonts }, store); }, [fonts, store]);
  /** A font file that no role uses any more is deleted, like a replaced logo. */
  const setFont = async (role: FontRole, choice: FontChoice | null) => {
    const old = (await store.brandKits.get(kit.id) ?? kit).fonts?.[role]?.assetId;
    await save((now) => ({ fonts: withFont(now.fonts, role, choice) }));
    if (old && old !== choice?.assetId) await removeUnusedAssets(store, [old]);
  };
  const uploadFont = (role: FontRole, file: File | undefined) => { if (file) void task.run(async () => {
    await checkFontFile(file);
    const made = await store.addAsset({ kind: 'font', name: fontName(file.name), blob: file });
    await setFont(role, { assetId: made.id, name: made.name });
  }); };
  const dropColor = (at: number) => task.run(async () => { const gone = kit.colors[at]!; await save((now) => ({ colors: now.colors.filter((_, i) => i !== at) })); undo.offer({ label: `Removed ${gone}`, key: `color-${at}`, undo: () => save((now) => ({ colors: now.colors.toSpliced(at, 0, gone) })) }); });
  const arrows = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!step) return;
    const at = (TABS.findIndex(([t]) => t === tab) + step + TABS.length) % TABS.length; setTab(TABS[at]![0]); tabs.current?.querySelectorAll('button')[at]?.focus();
  };
  const upload = (label: string) => <label className="btn pg-file"><Upload size={15} aria-hidden="true" />{label}<input type="file" className="sr-only" accept={PICTURE_TYPES.join(',')} disabled={task.busy} onChange={(e) => { setLogo(e.target.files?.[0]); e.target.value = ''; }} /></label>;

  return <div className="by"><header className="by-head"><span className="by-tile" style={{ background: kit.colors[0], color: readable(kit.colors[0] ?? '') }}>{logo ? <img src={logo} alt={`${kit.name} logo`} /> : <Shapes size={24} aria-hidden="true" />}</span>
    {renaming ? <RenameForm label="Name of the brand system" value={kit.name} back={() => document.querySelector<HTMLElement>('.by-head h1 button')} onSave={(name) => { setRenaming(false); void task.run(() => save({ name: name.slice(0, 80) })); }} onCancel={() => setRenaming(false)} /> : <h1><button type="button" title="Rename" aria-label={`${kit.name}, rename`} onClick={() => setRenaming(true)}>{kit.name}</button></h1>}
    <div className="by-end"><Button disabled={task.busy} onClick={() => void task.run(async () => { const copy = copyKit(kit); await store.brandKits.put(copy); go(`brand/${encodeURIComponent(copy.id)}`); })}>Make a copy</Button>
      <Button variant="primary" disabled={task.busy} title="Start a video with this system" onClick={() => void task.run(() => openNew(store, { ...draftProject({}), brandKitId: kit.id }))}>Use this system</Button></div></header>
    <p>Set the colours and the logo here once. The studio offers them in every video that uses this system.</p>
    <div ref={tabs} className="by-tabs" role="tablist" aria-label="Parts of the system" onKeyDown={arrows}>{TABS.map(([value, label]) => <button key={value} type="button" role="tab" id={`by-${value}`} aria-selected={tab === value} aria-controls="by-panel" tabIndex={tab === value ? 0 : -1} onClick={() => setTab(value)}>{label}</button>)}</div>
    {task.error ? <Notice tone="danger">{task.error}</Notice> : null}
    <div id="by-panel" role="tabpanel" aria-labelledby={`by-${tab}`}>{tab === 'spec' ? <div className="by-body"><section className="by-spec" aria-label="Colours and fonts"><h2>Colours</h2>
      {kit.colors.map((c, i) => <Color key={`${i}-${kit.colors.length}`} itemKey={`color-${i}`} name={ROLES[i] ?? `Extra colour ${i + 1 - ROLES.length}`} value={c} onSave={(next) => void task.run(() => save((now) => ({ colors: now.colors.map((x, j) => (j === i ? next : x)) })))} onRemove={kit.colors.length > 1 ? () => void dropColor(i) : undefined} />)}
      {kit.colors.length < MAX_COLORS ? <button type="button" className="by-color" onClick={() => void task.run(() => save((now) => ({ colors: [...now.colors, '#808080'] })))}><i><Plus size={15} aria-hidden="true" /></i><b>Add a new colour</b></button> : null}
      <h2>Fonts</h2>{FONT_USES.map(({ role, name, hint }) => <FontPicker key={role} name={name} hint={hint} value={kit.fonts?.[role] ?? null} options={kitFonts(kit.fonts)} busy={task.busy}
        onPick={(choice) => void task.run(() => setFont(role, choice))} onUpload={(file) => uploadFont(role, file)} />)}</section>
      <section className="by-show" aria-label="Examples"><header><h2>Example frames</h2><span>16:9</span></header><ul>{FRAMES.map((f) => <li key={f.kind}><span className="by-frame"><FrameArt kind={f.kind} colors={kit.colors} logo={logo} /></span><p>{f.name}<span>{f.note}</span></p></li>)}</ul></section></div>
      : tab === 'assets' ? <ul className="by-tiles"><li><div className="by-pic"><StubButton stub="brand-assets" className="btn"><Plus size={15} aria-hidden="true" />Upload</StubButton></div></li></ul>
        : tab === 'logos' ? <div className="by-pane"><h2>Main logo</h2><ul className="by-tiles"><li><div className="by-pic">{logo ? <img src={logo} alt={`${kit.name} logo`} /> : upload('Upload')}</div><p>{logo ? 'Main logo' : 'PNG, JPEG or WebP. A see-through PNG works best.'}</p></li></ul>
          {logo ? <div className="pg-row" data-key="logo">{upload('Replace logo')}<Button variant="quiet" disabled={task.busy} onClick={() => void dropLogo()}><Trash2 size={15} aria-hidden="true" />Remove logo</Button></div> : null}
          <h2>All logos</h2><ul className="by-tiles"><li><div className="by-pic"><StubButton stub="brand-logos" className="btn"><Plus size={15} aria-hidden="true" />Upload</StubButton></div></li>{logo ? <li><div className="by-pic"><img src={logo} alt="" /></div><p>Main logo</p></li> : null}</ul></div>
          : <div className="by-empty"><div aria-hidden="true"><i><Sparkles size={26} /></i><i><Sparkles size={34} /></i><i><Sparkles size={26} /></i></div><p>Openings, endings and moving titles will be kept here.</p><StubButton stub="brand-motion" className="btn">What is missing</StubButton></div>}</div>
    {undo.bar}
  </div>;
}
/** The built-in font, the fonts this system already has, and a way to add one. Each name is shown in its own font. */
function FontPicker({ name, hint, value, options, busy, onPick, onUpload }: { name: string; hint: string; value: FontChoice | null; options: FontChoice[]; busy: boolean; onPick: (choice: FontChoice | null) => void; onUpload: (file: File | undefined) => void }) {
  const look = (f: FontChoice | null) => ({ fontFamily: f ? `'${brandFontFamily(f.assetId)}', ${FRAME_FONT_FAMILY}` : FRAME_FONT_FAMILY });
  const item = (f: FontChoice | null, close: () => void) => <button key={f?.assetId ?? 'figtree'} type="button" aria-pressed={(f?.assetId ?? null) === (value?.assetId ?? null)} disabled={busy} onClick={() => { onPick(f); close(); }}>
    <span className="by-font-name" style={look(f)}>{f?.name ?? 'Figtree'}</span>{(f?.assetId ?? null) === (value?.assetId ?? null) ? <Check size={16} aria-hidden="true" /> : null}</button>;
  return <div className="by-font"><span>{name} <small>{hint}</small></span>
    <Pop label={`Font for ${name.toLowerCase()} text, ${value?.name ?? 'Figtree'}`} className="by-font-pick" width={260} trigger={<><span className="by-font-name" style={look(value)}>{value?.name ?? 'Figtree'}</span><ChevronDown size={14} aria-hidden="true" /></>}>{(close) => <>
      {item(null, close)}{options.map((f) => item(f, close))}
      <label className="pg-file by-font-add"><Upload size={15} aria-hidden="true" />Upload a font<input type="file" className="sr-only" accept={FONT_FILE_TYPES.join(',')} disabled={busy} onChange={(e) => { onUpload(e.target.files?.[0]); e.target.value = ''; close(); }} /></label>
      <p className="by-font-note">Use a font you may use in videos. WOFF2, WOFF, TTF or OTF, up to 5 MB.</p></>}</Pop></div>;
}
/** Shows every step while the colour is being picked, and saves once when it is done. */
function Color({ itemKey, name, value, onSave, onRemove }: { itemKey: string; name: string; value: string; onSave: (c: string) => void; onRemove?: () => void }) {
  const [draft, setDraft] = useState(value); const input = useRef<HTMLInputElement>(null); const save = useRef(onSave); save.current = onSave;
  useEffect(() => setDraft(value), [value]);
  // React calls every step "change". The browser's own event comes once, when the picker is closed.
  useEffect(() => { const e = input.current; if (!e) return; const done = () => save.current(e.value); e.addEventListener('change', done); return () => e.removeEventListener('change', done); }, []);
  return <div data-key={itemKey} className="by-color"><i style={{ background: draft }} aria-hidden="true" /><span><b>{name}</b><small>{draft}</small></span><input ref={input} type="color" aria-label={`${name}, ${draft}`} value={draft} onChange={(e) => setDraft(e.target.value)} />{onRemove ? <IconButton label={`Remove ${name.toLowerCase()}`} onClick={onRemove}><X size={14} /></IconButton> : null}</div>;
}
