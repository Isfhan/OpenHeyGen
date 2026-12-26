import { BRAND } from '@openheygen/ui-theme';
import { Clapperboard, ImagePlus, Languages, LayoutTemplate, Sparkles } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { go } from '../router.ts';
import { useApp, useCollection } from '../services.tsx';
import { draftProject, openNew } from './common/projects.ts';
import { ProjectCard } from './common/project-card.tsx';
import { SceneThumb } from './common/scene-thumb.tsx';
import { Loading } from './common/ui.tsx';
import { messageOf } from './common/use-task.ts';
import { FirstSteps } from './home/first-steps.tsx';
import { PromptCard } from './home/prompt-card.tsx';
import { templates } from './templates-data.ts';
import { projectFromTemplate } from './templates/build.ts';

const RECENT = 8;
export default function Home() {
  const { store, toast } = useApp();
  const projects = useCollection('projects');
  const featured = useMemo(() => templates.slice(0, 4).map((t) => ({ template: t, preview: projectFromTemplate(t) })), []);
  useEffect(() => { document.title = BRAND.name; }, []);

  const startBlank = () => openNew(store, draftProject({ aspect: '16:9' })).catch((e: unknown) => toast(messageOf(e)));

  return <div className="pg-home-wrap">
    <div className="pg pg-home">
      <div className="pg-hero">
        <span className="pg-hero-badge"><Sparkles size={13} aria-hidden="true" />AI Video Studio</span>
        <h1>What will you create today?</h1>
      </div>

      <PromptCard />

      <div className="pg-quick-grid" role="group" aria-label="Quick start">
        <button type="button" className="card pg-quick" onClick={() => void startBlank()}>
          <span className="pg-app-icon pg-tone-cyan" aria-hidden="true"><Clapperboard size={18} /></span>
          <span><b>Create in Studio</b><small className="muted">Blank 16:9 scene</small></span>
        </button>
        <button type="button" className="card pg-quick" onClick={() => go('avatars?new=video')}>
          <span className="pg-app-icon pg-tone-indigo" aria-hidden="true"><ImagePlus size={18} /></span>
          <span><b>Photo to Video</b><small className="muted">Animate a portrait</small></span>
        </button>
        <button type="button" className="card pg-quick" onClick={() => go('translate')}>
          <span className="pg-app-icon pg-tone-violet" aria-hidden="true"><Languages size={18} /></span>
          <span><b>Video Translate</b><small className="muted">Script &amp; proofread</small></span>
        </button>
        <button type="button" className="card pg-quick" onClick={() => go('templates')}>
          <span className="pg-app-icon pg-tone-teal" aria-hidden="true"><LayoutTemplate size={18} /></span>
          <span><b>Use Template</b><small className="muted">8 studio layouts</small></span>
        </button>
      </div>

      {!projects ? <Loading /> : !projects.length ? <FirstSteps /> : <section className="pg-stack">
        <div className="pg-row pg-between">
          <h2>Recent projects</h2>
          {projects.length > RECENT ? <a href="#/projects">View all projects</a> : null}
        </div>
        <ul className="pg-grid">{projects.slice(0, RECENT).map((p) => <ProjectCard key={p.id} project={p} />)}</ul>
      </section>}

      <section className="pg-stack">
        <div className="pg-row pg-between">
          <h2>Start from a template</h2>
          <a href="#/templates">See all templates</a>
        </div>
        <ul className="pg-grid">
          {featured.map(({ template: t, preview }) => (
            <li key={t.id} className="pg-card">
              <button type="button" className="pg-thumb" aria-label={`Start with ${t.name}`}
                onClick={() => openNew(store, projectFromTemplate(t)).catch((e: unknown) => toast(messageOf(e)))}>
                <SceneThumb project={preview} placeholder />
              </button>
              <span className="pg-card-title">{t.name}</span>
              <span className="small muted">{t.aspect} · {t.summary}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  </div>;
}
