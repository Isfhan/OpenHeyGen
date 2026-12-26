/** Apps hub: quick entry into translation, finished videos, photo avatars, agent and AI sources. */
import { ArrowUpRight, Blocks, Film, ImagePlus, Languages, LayoutTemplate, Sparkles } from 'lucide-react';
import { Page } from './common/ui.tsx';

const APPS = [
  { href: '#/translate', title: 'Video Translate', desc: 'Translate project scripts into another language with side-by-side proofreading.', icon: Languages, tone: 'cyan', tag: 'Built-in' },
  { href: '#/videos', title: 'Exported Videos', desc: 'Watch, download, and manage finished MP4 and WebM videos rendered in this browser.', icon: Film, tone: 'violet', tag: 'Library' },
  { href: '#/avatars?new=video', title: 'Photo to Video', desc: 'Turn a single consented portrait photo into a speaking presenter in seconds.', icon: ImagePlus, tone: 'blue', tag: 'Quick start' },
  { href: '#/agent', title: 'Video Agent', desc: 'Draft a structured multi-scene storyboard from a short idea and open it in AI Studio.', icon: Sparkles, tone: 'indigo', tag: 'AI workflow' },
  { href: '#/templates', title: 'Templates Gallery', desc: 'Start from original landscape, portrait, and square multi-scene layouts.', icon: LayoutTemplate, tone: 'teal', tag: '8 layouts' },
  { href: '#/settings', title: 'AI Sources & Local Runner', desc: 'Connect hosted API keys or your own machine for private local voice and video plugins.', icon: Blocks, tone: 'slate', tag: 'BYOK / Local' },
] as const;

export default function Apps() {
  return <Page title="Apps" intro="Specialized workflows and utilities built right into your workspace.">
    <ul className="pg-apps">
      {APPS.map(({ href, title, desc, icon: Icon, tone, tag }) => (
        <li key={href}>
          <a className="card pg-app-card" href={href}>
            <div className="pg-row pg-between">
              <span className={`pg-app-icon pg-tone-${tone}`} aria-hidden="true"><Icon size={20} /></span>
              <span className="chip">{tag}</span>
            </div>
            <h3>{title}</h3>
            <p className="small muted">{desc}</p>
            <span className="pg-app-open small">Open <ArrowUpRight size={14} /></span>
          </a>
        </li>
      ))}
    </ul>
  </Page>;
}
