import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
export { BRAND } from './brand.ts';

export function BrandMark({ size = 26 }: { size?: number }) {
  const grad = useId();
  return <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" style={{ flex: 'none', display: 'block' }}>
    <defs><linearGradient id={grad} x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse"><stop offset="0%" stopColor="#00C3FF" /><stop offset="55%" stopColor="#5B6CF9" /><stop offset="100%" stopColor="#8A4FFF" /></linearGradient></defs>
    <rect width="32" height="32" rx="9" fill={`url(#${grad})`} />
    <path d="M12.2 10.1c0-1.15 1.24-1.86 2.23-1.28l8.6 5.02c.98.57.98 1.99 0 2.56l-8.6 5.02c-.99.58-2.23-.13-2.23-1.28V10.1Z" fill="#fff" />
    <circle cx="10.2" cy="10.5" r="1.9" fill="#DFF8FF" />
  </svg>;
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'default' | 'primary' | 'danger' | 'quiet'; block?: boolean };
export function Button({ variant = 'default', block, className = '', ...rest }: BtnProps) {
  return <button type="button" className={`btn ${variant === 'default' ? '' : `btn-${variant}`} ${block ? 'btn-block' : ''} ${className}`} {...rest} />;
}
export function IconButton({ label, outlined, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; outlined?: boolean }) {
  return <button type="button" aria-label={label} title={label} className={`icon-btn ${outlined ? 'outlined' : ''} ${className}`} {...rest} />;
}
export function Field({ label, help, children }: { label: string; help?: ReactNode; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}{help ? <span className="small muted">{help}</span> : null}</label>;
}
export function Slider({ label, value, min, max, step, format, onChange }: { label: string; value: number; min: number; max: number; step: number; format?: (v: number) => string; onChange: (v: number) => void }) {
  return <label className="field"><span style={{ display: 'flex', justifyContent: 'space-between' }}>{label}<output className="muted">{format ? format(value) : value}</output></span>
    <input className="slider" type="range" {...{ min, max, step, value }} onChange={(e) => onChange(Number(e.target.value))} /></label>;
}
export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<{ value: T; label: ReactNode; title?: string }>; onChange: (v: T) => void }) {
  return <div className="segmented" role="group" aria-label={label}>{options.map((o) => <button key={o.value} type="button" title={o.title} aria-label={o.title} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>)}</div>;
}
export function Tabs<T extends string>({ value, options, onChange }: { value: T; options: Array<{ value: T; label: string }>; onChange: (v: T) => void }) {
  return <div className="tabs" role="tablist">{options.map((o) => <button key={o.value} type="button" role="tab" aria-selected={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>)}</div>;
}
export function Notice({ tone = 'info', icon, children }: { tone?: 'info' | 'warn' | 'danger'; icon?: ReactNode; children: ReactNode }) {
  return <div className={`notice ${tone === 'info' ? '' : `notice-${tone}`}`} role={tone === 'danger' ? 'alert' : undefined}>{icon}<div>{children}</div></div>;
}
export function Chip({ tone, children }: { tone?: 'ok' | 'warn' | 'danger'; children: ReactNode }) { return <span className={`chip ${tone ? `chip-${tone}` : ''}`}>{children}</span>; }
export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="empty">{icon}<h3>{title}</h3>{children ? <p>{children}</p> : null}{action}</div>;
}
export function ProgressBar({ value, label }: { value: number; label: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return <div className="progress" role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%` }} /></div>;
}
export function Modal({ title, open, onClose, children, width }: { title: string; open: boolean; onClose: () => void; children: ReactNode; width?: number }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  return <dialog ref={ref} className="modal" style={width ? { width: `min(${width}px, calc(100vw - 32px))` } : undefined} aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
    {open ? <><div className="modal-head"><h2>{title}</h2><IconButton label="Close" onClick={onClose}><X size={18} /></IconButton></div><div className="modal-body">{children}</div></> : null}</dialog>;
}
