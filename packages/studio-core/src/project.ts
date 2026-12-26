import { PROJECT_SCHEMA_VERSION, type Avatar, type Consent, type Project, type Scene } from '@openheygen/contracts';
import type { SceneProblem } from './api.ts';

const newId = () => crypto.randomUUID();

export function createProject(aspect: Project['aspect'] = '16:9', title = 'Untitled video'): Project {
  const now = Date.now();
  return {
    schemaVersion: PROJECT_SCHEMA_VERSION, id: newId(), title, aspect, scenes: [createScene()],
    captions: { enabled: true, styleId: 'plain', y: 0.86 }, music: null, aiLabel: true, brandKitId: null, createdAt: now, updatedAt: now,
  };
}

/** A blank scene, or an independent copy of `from`. The copy keeps its take because the voice and face are the same. */
export function createScene(from?: Scene): Scene {
  if (from) {
    const copy = structuredClone(from);
    return { ...copy, id: newId(), elements: copy.elements.map((e) => ({ ...e, id: newId() })) };
  }
  return {
    id: newId(), script: '', avatarId: null, voice: null, audioAssetId: null, audioConsent: null, motionPrompt: '',
    background: { kind: 'color', color: '#f4f6fa' }, layout: { mode: 'full', radius: 0, x: 0.5, y: 0.5, scale: 1 }, elements: [], take: null,
  };
}

type Doc = Record<string, unknown>;
/** Index n turns a version n document into version n + 1. Add a step here when PROJECT_SCHEMA_VERSION goes up. */
const PROJECT_MIGRATIONS: Record<number, (doc: Doc) => Doc> = {};

export function migrateProject(raw: unknown, steps = PROJECT_MIGRATIONS, target: number = PROJECT_SCHEMA_VERSION): Project {
  let doc = raw as Doc;
  let version = Number(doc.schemaVersion);
  if (version > target) throw new Error('This project was saved by a newer version of the app. Reload the page to update, then open it again.');
  for (; version < target; version++) {
    const step = steps[version];
    if (!step) throw new Error('This project was saved in a format this version cannot read.');
    doc = { ...step(doc), schemaVersion: version + 1 };
  }
  return doc as unknown as Project;
}

export function hasValidConsent(c: Consent | null | undefined): boolean {
  return !!c && ['self', 'permission', 'synthetic'].includes(c.basis) && c.attestedAt > 0;
}

export function hasConsent(avatar: Avatar): boolean {
  return hasValidConsent(avatar.consent as Avatar['consent'] | undefined);
}

/** Everything the user must fix in the scene itself. Missing providers are checked when generating. */
export function sceneProblems(scene: Scene, avatars: Avatar[]): SceneProblem[] {
  const problems: SceneProblem[] = [];
  const avatar = avatars.find((a) => a.id === scene.avatarId);
  if (!avatar) problems.push({ code: 'no-avatar', message: scene.avatarId ? 'This avatar was deleted. Choose another one.' : 'Choose an avatar for this scene.' });
  else if (!hasConsent(avatar)) problems.push({ code: 'no-consent', message: `Confirm you have permission to use the photo of ${avatar.name}.` });
  if (scene.audioAssetId) {
    if (!hasValidConsent(scene.audioConsent)) problems.push({ code: 'no-audio-consent', message: 'Confirm you have permission to use this recording.' });
  } else {
    if (!scene.script.trim()) problems.push({ code: 'no-script', message: 'Write a script or upload a recording.' });
    if (!scene.voice) problems.push({ code: 'no-voice', message: 'Choose a voice for this scene.' });
  }
  return problems;
}
