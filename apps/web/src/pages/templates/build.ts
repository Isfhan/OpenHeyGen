import type { Project, SceneElement } from '@openheygen/contracts';
import { createProject, createScene } from '@openheygen/studio-core';
import type { Template } from '../templates-data.ts';

export function projectFromTemplate(t: Template, avatarId: string | null = null): Project {
  return { ...createProject(t.aspect, t.name), scenes: t.scenes.map((s) => ({
    ...createScene(), script: s.script, avatarId, background: { kind: 'color', color: s.background }, layout: { ...s.layout },
    elements: s.elements.map((e) => ({ from: 0, ...e, to: 1, id: crypto.randomUUID() }) as SceneElement),
  })) };
}
