import type { Stage } from '@openheygen/contracts';
import { BRAND, BrandMark, IconButton, Segmented } from '@openheygen/ui-theme';
import { AudioLines, ChevronsLeft, ChevronsRight, Menu, Monitor, Moon, Plus, SmilePlus, Sun, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { features } from '../features.ts';
import { sourceState } from '../pages/common/sources.tsx';
import { useApp } from '../services.tsx';
import type { Settings } from '../settings.ts';
import { useDialog } from './use-dialog.ts';

interface SidebarProps { page: string; collapsed: boolean; inDrawer?: boolean; onCreate: () => void; onToggle: () => void; onNavigate?: () => void }
export function Sidebar({ page, collapsed, inDrawer, onCreate, onToggle, onNavigate }: SidebarProps) {
  const isCurrent = (target: string) => page === target || (target === 'apps' && (page === 'videos' || page === 'translate'));
  const links = (group: 'main' | 'assets') => <ul>{features.filter((f) => f.group === group).map(({ page: target, label, icon: Icon }) => <li key={target}>
    <a className="sh-link" href={`#/${target}`} aria-current={isCurrent(target) ? 'page' : undefined} aria-label={label} title={collapsed ? label : undefined} onClick={onNavigate}><Icon size={18} aria-hidden="true" /><span>{label}</span></a></li>)}</ul>;
  const toggleLabel = inDrawer ? 'Close menu' : collapsed ? 'Expand sidebar' : 'Collapse sidebar';
  return <div className="sh-side-in">
    <div className="sh-brand">
      {collapsed ? <a href="#/home" aria-label={BRAND.name} title={BRAND.name} className="sh-brand-mark" onClick={onNavigate}><BrandMark size={26} /></a>
        : <a href="#/home" className="sh-brand-link" onClick={onNavigate}><BrandMark size={26} /><span>{BRAND.name}</span></a>}
      <IconButton label={toggleLabel} onClick={onToggle}>{inDrawer ? <X size={18} /> : collapsed ? <ChevronsRight size={17} /> : <ChevronsLeft size={17} />}</IconButton>
    </div>
    <button type="button" className="btn btn-primary btn-block sh-create" aria-haspopup="dialog" aria-label="Create" title={collapsed ? 'Create' : undefined} onClick={onCreate}><Plus size={18} aria-hidden="true" /><span>Create</span></button>
    <nav aria-label="Main">{links('main')}<h2 className="sh-heading">Assets</h2>{links('assets')}</nav>
    <div className="sh-foot"><Sources current={page === 'settings'} collapsed={collapsed} onNavigate={onNavigate} /><ThemeSwitch collapsed={collapsed} /></div>
  </div>;
}

function Sources({ current, collapsed, onNavigate }: { current: boolean; collapsed: boolean; onNavigate?: (() => void) | undefined }) {
  const app = useApp();
  const row = (stage: Stage, label: string, icon: ReactNode) => {
    const s = sourceState(app, stage);
    return { label, icon, ok: s.kind === 'ready', text: s.kind === 'none' ? 'Set up' : s.kind === 'incomplete' ? 'Add key' : s.provider.manifest.name };
  };
  const rows = [row('voice', 'Voice', <AudioLines size={14} />), row('talking-photo', 'Animation', <SmilePlus size={14} />)];
  const summary = `AI sources. ${rows.map((r) => `${r.label}: ${r.text}`).join('. ')}`;
  return <a className="sh-sources" href="#/settings" aria-current={current ? 'page' : undefined} aria-label={summary} title={collapsed ? summary : undefined} onClick={onNavigate}>
    <strong>AI sources</strong>{rows.map((r) => <span key={r.label} className="sh-source"><i className={r.ok ? 'sh-ok' : 'sh-todo'}>{r.icon}</i><span>{r.label}</span><b className={r.ok ? undefined : 'sh-warn'}>{r.text}</b></span>)}
  </a>;
}

const THEMES: Array<{ value: Settings['theme']; title: string; Icon: typeof Sun }> = [{ value: 'system', title: 'Match device', Icon: Monitor }, { value: 'light', title: 'Light', Icon: Sun }, { value: 'dark', title: 'Dark', Icon: Moon }];
function ThemeSwitch({ collapsed }: { collapsed: boolean }) {
  const { settings, updateSettings } = useApp();
  if (!collapsed) return <Segmented label="Theme" value={settings.theme} onChange={(theme) => updateSettings({ theme })} options={THEMES.map(({ value, title, Icon }) => ({ value, title, label: <Icon size={15} /> }))} />;
  const at = THEMES.findIndex((t) => t.value === settings.theme);
  const now = THEMES[at] ?? THEMES[0]!; const next = THEMES[(at + 1) % THEMES.length]!;
  return <IconButton label={`Theme: ${now.title}. Switch to ${next.title}`} onClick={() => updateSettings({ theme: next.value })}><now.Icon size={17} /></IconButton>;
}

export function TopBar({ onMenu, onCreate }: { onMenu: () => void; onCreate: () => void }) {
  return <header className="sh-top">
    <IconButton label="Open menu" aria-haspopup="dialog" onClick={onMenu}><Menu size={20} /></IconButton>
    <a href="#/home" className="sh-brand-link"><BrandMark size={24} /><span>{BRAND.name}</span></a>
    <IconButton label="Create" aria-haspopup="dialog" className="sh-top-create" onClick={onCreate}><Plus size={19} /></IconButton>
  </header>;
}
export function Drawer({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  return <dialog className="sh-drawer" aria-label="Menu" {...useDialog(open, onClose)}>{open ? children : null}</dialog>;
}
