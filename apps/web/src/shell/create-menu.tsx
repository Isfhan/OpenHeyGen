import type { Aspect } from '@openheygen/contracts';
import { Clapperboard, FileText, ImagePlus, Languages, LayoutTemplate, Sparkles, Video } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { draftProject, openNew } from '../pages/common/projects.ts';
import { ASPECTS } from '../pages/common/ui.tsx';
import { messageOf } from '../pages/common/use-task.ts';
import { go } from '../router.ts';
import { useApp } from '../services.tsx';
import { useDialog } from './use-dialog.ts';

type Mode = 'create' | 'translate';
export function CreateMenu({ open, onClose, onImport }: { open: boolean; onClose: () => void; onImport: () => void }) {
  const { store, toast } = useApp();
  const [mode, setMode] = useState<Mode>('create');
  useEffect(() => { if (open) setMode('create'); }, [open]);
  const visit = (path: string) => { onClose(); go(path); };
  const start = (aspect: Aspect) => { onClose(); openNew(store, draftProject({ aspect })).catch((e: unknown) => toast(`The project was not created. ${messageOf(e)}`)); };
  const tab = (value: Mode, icon: ReactNode, label: string, hint: string) => <button type="button" className="sh-tab" aria-pressed={mode === value} onClick={() => setMode(value)}>{icon}<span><b>{label}</b><small>{hint}</small></span></button>;
  const item = (icon: ReactNode, label: string, hint: string, onClick: () => void) => <button type="button" className="sh-item" onClick={onClick}>{icon}<span><b>{label}</b><small>{hint}</small></span></button>;
  return <dialog className="sh-flyout" aria-label="Create" {...useDialog(open, onClose)}>{open ? <div className="sh-flyout-in">
    <div className="sh-col">
      {tab('create', <Video size={19} />, 'Create a video', 'A presenter reads your script')}
      {tab('translate', <Languages size={19} />, 'Translate a video', 'Make a copy in another language')}
    </div>
    <div className="sh-col">{mode === 'create' ? <>
      <div className="sh-item sh-start"><Clapperboard size={19} /><span><b>Start in AI Studio</b><small>Begin with an empty scene. Pick a shape:</small>
        <span className="sh-shapes">{ASPECTS.map(({ value, name, icon: Icon }) => <button key={value} type="button" className="btn" aria-label={`Start in AI Studio, ${name} ${value}`} onClick={() => start(value)}><Icon size={16} aria-hidden="true" />{name}</button>)}</span></span></div>
      {item(<Sparkles size={19} />, 'Video Agent', 'Draft a multi-scene storyboard from an idea', () => visit('agent'))}
      {item(<ImagePlus size={19} />, 'Photo to video', 'Turn a photo into an avatar that speaks', () => visit('avatars?new=video'))}
      {item(<LayoutTemplate size={19} />, 'Use a template', 'Start from a ready-made layout', () => visit('templates'))}
      {item(<FileText size={19} />, 'Import a script', 'Text, Markdown or subtitle file', onImport)}
    </> : <>
      {item(<Languages size={19} />, 'Translate a project', 'Choose a project, check the text, get a copy', () => visit('translate'))}
      <p className="small muted sh-note">Only projects made here can be translated today. Full video dubbing arrives with the v2 local runner.</p>
    </>}</div>
  </div> : null}</dialog>;
}
