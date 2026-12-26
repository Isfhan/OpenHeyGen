/** The canvas. Pixels come from drawFrame. Selection is a transparent layer on top. */
import { FRAME_SIZE, type SceneElement, type TextElement } from '@openheygen/contracts';
import { avatarBox, drawFrame, FRAME_FONT_FAMILY } from '@openheygen/studio-core';
import { IconButton, Segmented } from '@openheygen/ui-theme';
import { AlignCenter, AlignLeft, AlignRight, Trash2 } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { ColorField } from './controls.tsx';
import { useEditor, usePlayer } from './context.tsx';
import { fit, HANDLES, move, resize, type Box, type Handle } from './geometry.ts';
import { AVATAR } from './state.ts';

const SNAP_PX = 7; const DRAG_PX = 3;
interface Item { id: string; name: string; box: Box; element: SceneElement | null }

export function Stage() {
  const ed = useEditor(); const { state, player, live, scene, sceneIndex, images, project, timeline } = ed;
  const frame = FRAME_SIZE[project.aspect];
  const area = useRef<HTMLDivElement>(null); const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [editing, setEditing] = useState<string | null>(null);
  const [guides, setGuides] = useState({ x: false, y: false });
  const playing = usePlayer(player, (s) => s.playing || s.loading);
  // While playing, the preview paints and the time here stays put, so this does not render on every frame.
  const time = usePlayer(player, (s) => (s.playing ? -1 : s.time));

  useLayoutEffect(() => {
    const el = area.current; if (!el) return;
    const measure = () => setSize(fit(frame.width / frame.height, el.clientWidth, el.clientHeight));
    measure(); const watch = new ResizeObserver(measure); watch.observe(el); return () => watch.disconnect();
  }, [frame.width, frame.height]);
  useEffect(() => { player.canvas = canvas.current; return () => { player.canvas = null; }; }, [player]);
  useEffect(() => { setEditing((id) => (id === ed.snap.elementId ? id : null)); }, [ed.snap.elementId]);

  // Text being typed is shown by the box on top, so it is left out of the picture.
  const drawn = useMemo(() => (editing ? { ...live, scenes: live.scenes.map((s) => (s.id === scene.id ? { ...s, elements: s.elements.map((e) => (e.id === editing ? { ...e, hidden: true } : e)) } : s)) } : live), [live, editing, scene.id]);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (ctx && time >= 0 && (editing || !player.paints(live))) drawFrame(ctx, drawn, sceneIndex, time, images);
  }, [drawn, live, sceneIndex, time, images, player, editing, project.aspect]);

  const length = (timeline.sceneStarts[sceneIndex + 1] ?? timeline.duration) - (timeline.sceneStarts[sceneIndex] ?? 0);
  const at = length > 0 ? Math.max(0, time) / length : 0;
  // Selecting a layer that is not on screen yet moves the playhead to where it appears.
  useEffect(() => {
    const e = ed.element; if (!e || e.hidden || playing) return;
    if (at < e.from || (at >= e.to && e.to < 1)) player.seek(e.from * length + 0.001);
  }, [ed.element?.id, ed.element?.from, ed.element?.to]);

  const items = useMemo<Item[]>(() => {
    const a = avatarBox(scene.layout, frame);
    return [...(scene.avatarId ? [{ id: AVATAR, name: 'Avatar', element: null, box: { x: a.x / frame.width, y: a.y / frame.height, w: a.width / frame.width, h: a.height / frame.height } }] : []),
      ...scene.elements.filter((e) => !e.hidden && at >= e.from && (at < e.to || e.to >= 1)).map((e) => ({ id: e.id, name: e.name, element: e, box: { x: e.x, y: e.y, w: e.w, h: e.h } }))];
  }, [scene, frame, at]);

  // item and scene are the ones from the start of a drag, so scaling does not build on itself.
  const place = (item: Item, box: Box, key?: string) => {
    const options = key ? { key, hold: true } : { key: `nudge:${item.id}` };
    if (item.element) { state.updateElement(scene.id, item.id, box, options); return; }
    state.updateScene(scene.id, (s) => ({ ...s, layout: { ...s.layout, x: box.x + box.w / 2, y: box.y + box.h / 2, scale: scene.layout.scale * (box.w / item.box.w) } }), options);
  };
  const drag = (event: PointerEvent<HTMLElement>, item: Item, handle?: Handle) => {
    if (event.button !== 0 || editing === item.id) return;
    event.stopPropagation();
    const wasSelected = ed.snap.elementId === item.id;
    state.select(scene.id, item.id);
    // A full-frame avatar covers everything, so the first press only selects it.
    if (!item.element && !wasSelected) return;
    const target = event.currentTarget; const { pointerId, clientX, clientY } = event; const key = `drag:${crypto.randomUUID()}`; let started = false;
    target.setPointerCapture(pointerId);
    const onMove = (e: globalThis.PointerEvent) => {
      const px = e.clientX - clientX; const py = e.clientY - clientY;
      if (!started && Math.hypot(px, py) < DRAG_PX) return;
      started = true;
      const dx = px / size.width; const dy = py / size.height;
      if (handle) { place(item, resize(item.box, handle, dx, dy, item.element?.type === 'image' || !item.element || e.shiftKey), key); return; }
      const free = e.altKey ? 0 : SNAP_PX;
      const moved = move(item.box, dx, dy, free / size.width, free / size.height);
      setGuides({ x: moved.guideX, y: moved.guideY }); place(item, moved.box, key);
    };
    const stop = () => { setGuides({ x: false, y: false }); target.removeEventListener('pointermove', onMove); target.removeEventListener('pointerup', stop); target.removeEventListener('pointercancel', stop); };
    target.addEventListener('pointermove', onMove); target.addEventListener('pointerup', stop); target.addEventListener('pointercancel', stop);
  };
  const keys = (e: KeyboardEvent<HTMLElement>, item: Item) => {
    if (e.target !== e.currentTarget) return;
    const step = e.shiftKey ? 0.05 : 0.01; const by = ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] } as Record<string, [number, number]>)[e.key];
    if (by) { e.preventDefault(); place(item, e.altKey ? resize(item.box, 'se', by[0], by[1], !item.element) : move(item.box, by[0], by[1]).box); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && item.element) { e.preventDefault(); state.removeElement(scene.id, item.id); }
    else if (e.key === 'Enter') { e.preventDefault(); if (item.element?.type === 'text') setEditing(item.id); else if (!item.element) ed.openTool('avatar'); }
    else if (e.key === 'Escape') state.select(scene.id);
  };
  const selected = items.find((i) => i.id === ed.snap.elementId);

  return <div className="ed-stage" onPointerDown={() => state.select(scene.id)}>
    <div className="ed-toolbar-row" onPointerDown={(e) => e.stopPropagation()}>{ed.element && !playing ? <Toolbar element={ed.element} /> : null}</div>
    <div ref={area} className="ed-area">
      <div className="ed-frame" style={{ width: size.width, height: size.height }}>
        <canvas ref={canvas} width={frame.width} height={frame.height} role="img" aria-label={`Scene ${sceneIndex + 1}`} />
        {playing ? null : <div className="ed-overlay">
          {items.map((item) => <div key={item.id} role="button" tabIndex={0} aria-pressed={item === selected} aria-describedby="ed-canvas-help"
            aria-label={item.element?.type === 'text' ? `Text: ${item.element.text || 'empty'}` : item.name} className={`ed-box ${item === selected ? 'on' : ''}`}
            style={{ left: `${item.box.x * 100}%`, top: `${item.box.y * 100}%`, width: `${item.box.w * 100}%`, height: `${item.box.h * 100}%` }}
            onPointerDown={(e) => drag(e, item)} onFocus={(e) => { if (e.target === e.currentTarget) state.select(scene.id, item.id); }} onKeyDown={(e) => keys(e, item)}
            onDoubleClick={() => { if (item.element?.type === 'text') setEditing(item.id); else if (!item.element) ed.openTool('avatar'); }}>
            {editing === item.id && item.element?.type === 'text' ? <InlineText element={item.element} scale={size.width / frame.width} onDone={() => setEditing(null)} />
              : item === selected ? HANDLES.filter((h) => h.length === 2 || (item.element && item.element.type !== 'image')).map((h) => <i key={h} className={`ed-handle ${h}`} onPointerDown={(e) => drag(e, item, h)} />) : null}
          </div>)}
          {guides.x ? <i className="ed-guide x" /> : null}{guides.y ? <i className="ed-guide y" /> : null}
        </div>}
      </div>
    </div>
    <p id="ed-canvas-help" className="sr-only">Arrow keys move it, with Shift for bigger steps and Alt to resize. Enter edits, Delete removes.</p>
  </div>;
}

function InlineText({ element, scale, onDone }: { element: TextElement; scale: number; onDone: () => void }) {
  const { state, scene } = useEditor(); const before = useRef(element.text);
  const pad = element.background ? element.size * 0.35 * scale : 0;
  return <textarea className="ed-inline" aria-label="Edit text" autoFocus value={element.text} onFocus={(e) => e.target.select()} onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}
    style={{ color: element.color, background: element.background, fontSize: element.size * scale, fontWeight: element.weight, textAlign: element.align, fontFamily: FRAME_FONT_FAMILY, padding: pad }}
    onChange={(e) => state.updateElement(scene.id, element.id, { text: e.target.value }, { key: `text:${element.id}` })} onBlur={onDone}
    onKeyDown={(e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { state.updateElement(scene.id, element.id, { text: before.current }, { key: `text:${element.id}` }); onDone(); }
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) onDone();
    }} />;
}

function Toolbar({ element: e }: { element: SceneElement }) {
  const { state, scene } = useEditor();
  const set = (patch: Partial<SceneElement>, key: string) => state.updateElement(scene.id, e.id, patch, { key: `${key}:${e.id}` });
  return <div className="ed-toolbar" role="toolbar" aria-label={`${e.name} options`}>
    {e.type !== 'image' ? <ColorField compact label={e.type === 'text' ? 'Text colour' : 'Shape colour'} value={e.color} onChange={(color) => set({ color }, 'color')} /> : null}
    {e.type === 'text' ? <>
      <label className="ed-size"><span className="sr-only">Text size</span><input type="number" className="input" min={10} max={300} value={e.size} onChange={(ev) => { const size = Math.round(Number(ev.target.value)); if (size > 0) set({ size: Math.min(300, size) }, 'size'); }} /></label>
      <label><span className="sr-only">Text weight</span><select className="input" value={e.weight} onChange={(ev) => set({ weight: Number(ev.target.value) as TextElement['weight'] }, 'weight')}><option value={400}>Regular</option><option value={600}>Bold</option><option value={800}>Heavy</option></select></label>
      <Segmented label="Align text" value={e.align} onChange={(align) => set({ align }, 'align')} options={[{ value: 'left', title: 'Align left', label: <AlignLeft size={15} /> }, { value: 'center', title: 'Align centre', label: <AlignCenter size={15} /> }, { value: 'right', title: 'Align right', label: <AlignRight size={15} /> }]} />
    </> : null}
    <IconButton label={`Delete ${e.name}`} onClick={() => state.removeElement(scene.id, e.id)}><Trash2 size={16} /></IconButton>
  </div>;
}
