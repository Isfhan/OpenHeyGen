import { Button } from '@openheygen/ui-theme';
import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { useApp, useCollection } from '../../services.tsx';
import { PROMPT_ID } from './prompt-card.tsx';

/** Shown until the first project exists. */
export function FirstSteps() {
  const app = useApp(); const avatars = useCollection('avatars');
  const steps: Array<{ title: string; text: string; done: boolean; action: ReactNode }> = [
    { title: 'Choose a voice source', text: 'Something has to read your script aloud. Use your own computer or your own account.', done: app.bound('voice') !== null, action: <a className="btn" href="#/settings?stage=voice">Set up voice</a> },
    { title: 'Add an avatar', text: 'One clear photo of you, or of someone who agreed.', done: Boolean(avatars?.some((a) => a.consent.attestedAt)), action: <a className="btn" href="#/avatars?new=1">Add a photo</a> },
    { title: 'Write your script', text: 'Type it above, then finish the video in the studio.', done: false, action: <Button onClick={() => document.getElementById(PROMPT_ID)?.focus()}>Start writing</Button> },
  ];
  return <section className="pg-stack"><h2>Three steps to your first video</h2><ol className="pg-steps">{steps.map((s, i) => <li key={s.title} className="card">
    <i className={s.done ? 'pg-done' : undefined} aria-hidden="true">{s.done ? <Check size={16} /> : i + 1}</i><h3>{s.title}{s.done ? <span className="sr-only"> (done)</span> : null}</h3><p className="small muted">{s.text}</p>{s.done ? <span className="small pg-ok">Done</span> : s.action}
  </li>)}</ol></section>;
}
