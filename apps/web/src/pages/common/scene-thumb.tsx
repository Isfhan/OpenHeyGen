import { FRAME_SIZE, type Project } from '@openheygen/contracts';
import { avatarKey, drawFrame, estimateSpeechSeconds, loadFrameFonts, loadFrameImages } from '@openheygen/studio-core';
import { useEffect, useRef } from 'react';
import { useApp } from '../../services.tsx';

const LONG_SIDE = 640;
/** One scene, painted by the same code as the finished video. placeholder marks where the avatar goes when none is chosen. */
export function SceneThumb({ project, scene = 0, placeholder }: { project: Project; scene?: number; placeholder?: boolean }) {
  const { store } = useApp(); const ref = useRef<HTMLCanvasElement>(null);
  const { width, height } = FRAME_SIZE[project.aspect]; const scale = LONG_SIDE / Math.max(width, height);
  useEffect(() => {
    let live = true; const shown = project.scenes[scene];
    if (!shown) return;
    const single = { ...project, scenes: [shown] };
    // Part-way in, so text that appears after the start is there too.
    const time = (shown.take?.durationSec ?? Math.max(2, estimateSpeechSeconds(shown.script, shown.voice?.speed))) * 0.5;
    const text = [shown.script, ...shown.elements.map((e) => (e.type === 'text' ? e.text : ''))].join('');
    void Promise.all([loadFrameImages(single, store), loadFrameFonts(text)]).then(([{ images }]) => {
      const ctx = ref.current?.getContext('2d');
      if (!live || !ctx) return;
      if (placeholder && !images.has(avatarKey(0))) images.set(avatarKey(0), placeholderFace());
      drawFrame(ctx, single, 0, time, images);
    }).catch(() => undefined);
    return () => { live = false; };
  }, [project, scene, placeholder, store]);
  return <canvas ref={ref} className="pg-canvas" width={Math.round(width * scale)} height={Math.round(height * scale)} aria-hidden="true" />;
}

let face: HTMLCanvasElement | undefined;
/** A plain outline, clearly not a person. */
function placeholderFace(): HTMLCanvasElement {
  if (face) return face;
  face = Object.assign(document.createElement('canvas'), { width: 600, height: 600 });
  const c = face.getContext('2d');
  if (c) {
    c.fillStyle = '#c3cfc7'; c.fillRect(0, 0, 600, 600); c.fillStyle = '#93a59a';
    c.beginPath(); c.ellipse(300, 230, 92, 112, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(300, 600, 230, 215, 0, 0, Math.PI * 2); c.fill();
  }
  return face;
}
