import type { Project } from '@openheygen/contracts';
import { Chip } from '@openheygen/ui-theme';
import { useEffect, useState, type ReactNode } from 'react';
import { relativeTime } from './format.ts';
import { isReady } from './projects.ts';
import { SceneThumb } from './scene-thumb.tsx';

export function ProjectCard({ project, title, children }: { project: Project; /** Replaces the title, for renaming. */ title?: ReactNode; children?: ReactNode }) {
  const [ready, setReady] = useState<boolean>();
  useEffect(() => { let live = true; void isReady(project).then((r) => { if (live) setReady(r); }); return () => { live = false; }; }, [project]);
  return <li className="pg-card">
    <a className="pg-thumb" href={`#/studio/${project.id}`} aria-label={`Open ${project.title}`}><SceneThumb project={project} /></a>
    {title ?? <a className="pg-card-title" href={`#/studio/${project.id}`} tabIndex={-1} title={project.title}>{project.title}</a>}
    <div className="pg-card-meta">{ready === undefined ? null : ready ? <Chip tone="ok">Ready</Chip> : <Chip>Draft</Chip>}<span className="small muted">{relativeTime(project.updatedAt)}</span></div>
    {children}
  </li>;
}
