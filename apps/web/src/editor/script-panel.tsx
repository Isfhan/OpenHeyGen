/** The left card: title and one block per scene. */
import type { Scene } from '@openheygen/contracts';
import { createScene, sceneDuration } from '@openheygen/studio-core';
import { ArrowDown, ArrowUp, Copy, Ellipsis, Plus, Trash2, TriangleAlert, UserRound } from 'lucide-react';
import { useLayoutEffect, useRef, type TextareaHTMLAttributes } from 'react';
import { useAssetUrl } from '../services.tsx';
import { AudioButton, RecordingPill } from './audio.tsx';
import { PROBLEM_LABEL, useEditor } from './context.tsx';
import { MenuItem, Popover } from './menu.tsx';
import { addSceneAfter } from './strip.tsx';
import { VoicePill } from './voice.tsx';

/** Grows with its text. field-sizing does this in CSS, but not in every browser yet. */
function GrowingText(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const grow = () => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; };
    grow(); let width = el.clientWidth;
    const watch = new ResizeObserver(() => { if (el.clientWidth !== width) { width = el.clientWidth; grow(); } }); watch.observe(el);
    return () => watch.disconnect();
  }, [props.value]);
  return <textarea ref={ref} rows={1} {...props} />;
}

export function ScriptPanel() {
  const { state, project } = useEditor();
  return <section className="ed-script card" aria-label="Script">
    <GrowingText id="ed-title" className="ed-title" aria-label="Video title" placeholder="Untitled video" maxLength={120} value={project.title}
      onChange={(e) => state.update((p) => ({ ...p, title: e.target.value.replace(/\n/g, ' ') }), { key: 'title' })} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
      onBlur={() => { if (!project.title.trim()) state.update((p) => ({ ...p, title: 'Untitled video' }), { key: 'title' }); }} />
    <ol>{project.scenes.map((s, i) => <SceneBlock key={s.id} scene={s} index={i} />)}</ol>
  </section>;
}

function SceneBlock({ scene, index }: { scene: Scene; index: number }) {
  const { state, scene: current, project, avatars, openTool, problems, fix } = useEditor();
  const avatar = avatars.find((a) => a.id === scene.avatarId); const photo = useAssetUrl(avatar?.photoAssetId); const n = index + 1;
  const select = () => { if (current.id !== scene.id) state.select(scene.id); };
  const issues = (problems.get(scene.id) ?? []).filter((p) => p.code !== 'no-script');
  return <li className={`ed-scene ${current.id === scene.id ? 'on' : ''}`} onPointerDown={select} onFocus={select}>
    <div className="ed-scene-head">
      <span className="ed-badge" aria-label={`Scene ${n}`}>{n}</span>
      <button type="button" className="ed-face" aria-label={avatar ? `Avatar: ${avatar.name}. Change it` : 'Choose an avatar'} title={avatar ? avatar.name : 'Choose an avatar'} onClick={() => { state.select(scene.id); openTool('avatar'); }}>{photo ? <img src={photo} alt="" /> : <UserRound size={15} />}</button>
      {scene.audioAssetId ? <RecordingPill scene={scene} /> : <VoicePill scene={scene} />}
      <Popover menu label={`Scene ${n} options`} className="icon-btn ed-more" trigger={<Ellipsis size={16} />} width={190}>{(close) => <>
        <MenuItem icon={<Copy size={15} />} onClick={() => { state.addScene(createScene(scene), scene.id); close(); }}>Duplicate</MenuItem>
        <MenuItem icon={<ArrowUp size={15} />} disabled={index === 0} onClick={() => { state.moveScene(scene.id, -1); close(); }}>Move up</MenuItem>
        <MenuItem icon={<ArrowDown size={15} />} disabled={index === project.scenes.length - 1} onClick={() => { state.moveScene(scene.id, 1); close(); }}>Move down</MenuItem>
        <MenuItem icon={<Trash2 size={15} />} danger disabled={project.scenes.length === 1} onClick={() => { close(); state.removeScene(scene.id); }}>Delete</MenuItem>
      </>}</Popover>
    </div>
    <GrowingText id={`ed-script-${scene.id}`} className="ed-text" aria-label={`Script for scene ${n}`} dir="auto" placeholder={scene.audioAssetId ? 'Type what the recording says, for captions' : 'Type what the avatar should say'} value={scene.script}
      onChange={(e) => state.updateScene(scene.id, { script: e.target.value }, { key: `script:${scene.id}` })} />
    {issues.map((p) => <button key={p.code} type="button" className="ed-issue" title={p.message} onClick={() => fix(p, scene.id)}><TriangleAlert size={12} />{PROBLEM_LABEL[p.code]}. <u>Fix</u></button>)}
    <div className="ed-scene-foot">
      <button type="button" className="ed-faint" aria-label={`Add a scene after scene ${n}`} onClick={() => addSceneAfter(state, scene.id)}><Plus size={13} />Scene</button>
      <AudioButton scene={scene} />
      <span className="ed-scene-dur small muted" title={scene.take ? 'Generated duration' : 'Estimated speaking duration'}>{scene.take ? '' : '~'}{Math.round(sceneDuration(scene))}s</span>
    </div>
  </li>;
}
