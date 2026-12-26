/** Apply a template layout to the current scene or insert template scenes into the project. */
import type { SceneElement } from '@openheygen/contracts';
import { createScene } from '@openheygen/studio-core';
import { Button, Segmented } from '@openheygen/ui-theme';
import { useState } from 'react';
import { plural } from '../../pages/common/format.ts';
import { templates, type Template, type TemplateElement } from '../../pages/templates-data.ts';
import { useApp } from '../../services.tsx';
import { Section } from '../controls.tsx';
import { useEditor } from '../context.tsx';

const buildElements = (list: TemplateElement[]): SceneElement[] =>
  list.map((e) => ({ from: 0, ...e, to: 1, id: crypto.randomUUID() }) as SceneElement);

export default function TemplatesPanel() {
  const { toast } = useApp();
  const { state, project, scene } = useEditor();
  const [scope, setScope] = useState<'matching' | 'all'>('matching');

  const shown = templates.filter((t) => scope === 'all' || t.aspect === project.aspect);

  const applyFirstLayout = (t: Template) => {
    const first = t.scenes[0];
    if (!first) return;
    state.updateScene(scene.id, (s) => ({
      ...s,
      background: { kind: 'color', color: first.background },
      layout: { ...first.layout },
      elements: buildElements(first.elements),
      ...(s.script.trim() ? {} : { script: first.script }),
    }));
    toast(`Applied "${t.name}" layout to this scene.`);
  };

  const insertAllScenes = (t: Template) => {
    const added = t.scenes.map((ts) => ({
      ...createScene(),
      script: ts.script,
      avatarId: scene.avatarId,
      voice: scene.voice ? { ...scene.voice } : null,
      background: { kind: 'color' as const, color: ts.background },
      layout: { ...ts.layout },
      elements: buildElements(ts.elements),
    }));
    state.update((p) => {
      const at = p.scenes.findIndex((s) => s.id === scene.id) + 1;
      return { ...p, scenes: [...p.scenes.slice(0, at), ...added, ...p.scenes.slice(at)] };
    });
    if (added[0]) state.select(added[0].id);
    toast(`Inserted ${plural(added.length, 'scene')} (${t.name}).`);
  };

  return <Section title="Layouts">
    <Segmented label="Template shapes" value={scope} onChange={setScope} options={[
      { value: 'matching', label: `${project.aspect} layouts` },
      { value: 'all', label: 'All shapes' },
    ]} />
    <ul className="ed-templates">
      {shown.map((t) => {
        const colors = [...new Set(t.scenes.flatMap((s) => [s.background, ...s.elements.map((e) => e.color)]))].slice(0, 4);
        return <li key={t.id} className="ed-template-card">
          <div className="ed-row ed-between">
            <b>{t.name}</b>
            <span className="small muted">{t.aspect} · {plural(t.scenes.length, 'scene')}</span>
          </div>
          <p className="small muted">{t.summary}</p>
          <div className="ed-template-swatches" aria-hidden="true">
            {colors.map((c) => <i key={c} style={{ background: c }} />)}
          </div>
          <div className="ed-grid-2">
            <Button onClick={() => applyFirstLayout(t)}>Style this scene</Button>
            <Button onClick={() => insertAllScenes(t)}>Insert {plural(t.scenes.length, 'scene')}</Button>
          </div>
        </li>;
      })}
    </ul>
  </Section>;
}
