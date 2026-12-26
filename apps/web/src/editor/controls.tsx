/** Small controls shared by the toolbar and the panels. */
import { useState, type ReactNode } from 'react';
import { useApp } from '../services.tsx';
import { messageOf } from '../pages/common/use-task.ts';
import { useEditor } from './context.tsx';

const BASICS = ['#ffffff', '#11131a', '#f4f6fa', '#00c3ff', '#6d4aff', '#d92d20', '#f59e0b'];
/** The browser's colour picker, plus the project's brand colours. */
export function ColorField({ label, value, onChange, compact }: { label: string; value: string; onChange: (color: string) => void; compact?: boolean }) {
  const { brandColors } = useEditor();
  const picker = <input type="color" className="ed-color" aria-label={label} title={label} value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#000000'} onChange={(e) => onChange(e.target.value)} />;
  const swatches = [...new Set([...brandColors, ...(compact ? [] : BASICS)].map((c) => c.toLowerCase()))];
  return <div className={compact ? 'ed-swatches' : 'ed-stack'} role="group" aria-label={label}>
    {compact ? null : <span className="ed-label">{label}</span>}
    <div className="ed-swatches">{picker}{swatches.map((c) => <button key={c} type="button" className="ed-swatch" style={{ background: c }} aria-label={`${brandColors.some((b) => b.toLowerCase() === c) ? 'Brand colour' : 'Colour'} ${c}`} aria-pressed={c === value.toLowerCase()} onClick={() => onChange(c)} />)}</div>
  </div>;
}
export function Section({ title, children }: { title: string; children: ReactNode }) { return <section className="ed-section"><h3>{title}</h3>{children}</section>; }

/** Looks like a button, opens the file picker, and shows any error from the work it starts. */
export function FileButton({ accept, multiple, icon, children, onFiles, className = 'btn btn-block' }: { accept: string; multiple?: boolean; icon?: ReactNode; children: ReactNode; className?: string; onFiles: (files: File[]) => Promise<void> }) {
  const { toast } = useApp(); const [busy, setBusy] = useState(false);
  return <label className={`${className} ed-file`} aria-busy={busy}>{icon}{busy ? 'Adding' : children}
    <input type="file" className="sr-only" accept={accept} multiple={multiple} disabled={busy} onChange={async (e) => {
      const input = e.currentTarget; const files = [...input.files ?? []]; input.value = '';
      if (!files.length) return;
      setBusy(true);
      try { await onFiles(files); } catch (error) { toast(messageOf(error)); } finally { setBusy(false); }
    }} /></label>;
}
export const percent = (v: number): string => `${Math.round(v * 100)}%`;
