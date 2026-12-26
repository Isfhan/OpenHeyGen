/** The bottom card: playback and scenes in order. */
import { createScene } from '@openheygen/studio-core';
import { IconButton } from '@openheygen/ui-theme';
import { ChevronDown, Music, Pause, Play, Plus, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { PROBLEM_LABEL, useEditor, usePlayer } from './context.tsx';
import { Thumb } from './frames.tsx';
import { clock } from './geometry.ts';
import type { EditorState } from './state.ts';

/** A new scene keeps the presenter and look of the one before it, but not its words or recording. */
export function addSceneAfter(state: EditorState, id: string): void {
  const { avatarId, voice, background, layout } = state.getSnapshot().project.scenes.find((s) => s.id === id)!;
  state.addScene({ ...createScene(), avatarId, voice, background, layout }, id);
}

export function PlayButton({ className, size = 18 }: { className: string; size?: number }) {
  const { player, setView } = useEditor(); const active = usePlayer(player, (s) => s.playing || s.loading); const loading = usePlayer(player, (s) => s.loading);
  return <button type="button" className={className} aria-label={active ? 'Pause' : 'Play preview'} title={active ? 'Pause (space)' : 'Play preview (space). Scenes that are not generated play without sound.'} aria-busy={loading}
    onClick={() => { if (!active) setView('canvas'); player.toggle(); }}>{active ? <Pause size={size} /> : <Play size={size} />}</button>;
}
function Time() {
  const { player, timeline, sceneIndex } = useEditor(); const sec = usePlayer(player, (s) => Math.floor(s.time + (timeline.sceneStarts[sceneIndex] ?? 0)));
  return <span className="ed-time">{clock(sec)} <span className="muted">/ {clock(timeline.duration)}</span></span>;
}

export function Strip() {
  const { state, project, live, scene, images, problems, openTool, setView } = useEditor(); const [open, setOpen] = useState(true);
  return <section className={`ed-strip card ${open ? '' : 'shut'}`} aria-label="Scenes">
    <IconButton className="ed-fold" label={open ? 'Hide the scenes' : 'Show the scenes'} aria-expanded={open} onClick={() => setOpen(!open)}><ChevronDown size={16} /></IconButton>
    <div className="ed-transport"><PlayButton className="ed-play" /><Time /></div>
    {open ? <div className="ed-scenes"><div className="ed-lane">
      <ol>{project.scenes.map((s, i) => { const found = problems.get(s.id)?.[0]; return <li key={s.id}>
        <button type="button" className="ed-tile" aria-current={s.id === scene.id} aria-label={`Scene ${i + 1}${found ? `. ${found.message}` : ''}`} title={found?.message} onClick={() => state.select(s.id)}>
          <Thumb project={live} index={i} images={images} /><span className="ed-num">{i + 1}</span>
          {found ? <span className="ed-warn"><TriangleAlert size={11} />{PROBLEM_LABEL[found.code]}</span> : null}</button></li>; })}</ol>
      {project.music ? <button type="button" className="ed-music" onClick={() => { openTool('music'); setView('tools'); }}><Music size={12} /><span>{project.music.name}</span></button> : null}
    </div><button type="button" className="ed-add" aria-label="Add a scene" title="Add a scene" onClick={() => addSceneAfter(state, project.scenes.at(-1)!.id)}><Plus size={20} /></button></div> : null}
  </section>;
}
