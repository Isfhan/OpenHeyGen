/** Visual stacking order, visibility, renaming and timing of elements in the selected scene. */
import type { SceneElement } from '@openheygen/contracts';
import { EmptyState, Field, IconButton, Slider } from '@openheygen/ui-theme';
import { ArrowDown, ArrowUp, Eye, EyeOff, Image as ImageIcon, Layers, Shapes, Trash2, Type, UserRound } from 'lucide-react';
import { percent, Section } from '../controls.tsx';
import { useEditor } from '../context.tsx';
import { clock } from '../geometry.ts';
import { AVATAR } from '../state.ts';

function LayerIcon({ element }: { element: SceneElement }) {
  if (element.type === 'text') return <Type size={15} aria-hidden="true" />;
  if (element.type === 'image') return <ImageIcon size={15} aria-hidden="true" />;
  return <Shapes size={15} aria-hidden="true" />;
}

export default function LayersPanel() {
  const { state, snap, scene, sceneIndex, element, timeline, openTool } = useEditor();
  const ordered = [...scene.elements].map((el, index) => ({ el, index })).reverse();
  const duration = Math.max(0.1, (timeline.sceneStarts[sceneIndex + 1] ?? timeline.duration) - (timeline.sceneStarts[sceneIndex] ?? 0));

  const moveLayer = (index: number, delta: 1 | -1) => {
    const target = index + delta;
    if (target < 0 || target >= scene.elements.length) return;
    state.updateScene(scene.id, (s) => {
      const next = [...s.elements];
      const [picked] = next.splice(index, 1);
      if (picked) next.splice(target, 0, picked);
      return { ...s, elements: next };
    });
  };

  return <>
    <Section title="Stack order (top to bottom)">
      {!ordered.length && !scene.avatarId
        ? <EmptyState icon={<Layers size={22} />} title="Nothing on this scene yet">Add text, pictures or shapes from Elements and Media.</EmptyState>
        : <ul className="ed-layers">
            {ordered.map(({ el, index }) => {
              const selected = snap.elementId === el.id;
              return <li key={el.id} className={`ed-layer ${selected ? 'on' : ''}`}>
                <button type="button" className="ed-layer-select" aria-pressed={selected} onClick={() => state.select(scene.id, el.id)}>
                  <LayerIcon element={el} />
                  <span>{el.type === 'text' ? (el.text.trim() || el.name) : el.name}</span>
                </button>
                <IconButton label={`Bring ${el.name} forward`} disabled={index === scene.elements.length - 1} onClick={() => moveLayer(index, 1)}><ArrowUp size={14} /></IconButton>
                <IconButton label={`Send ${el.name} backward`} disabled={index === 0} onClick={() => moveLayer(index, -1)}><ArrowDown size={14} /></IconButton>
                <IconButton label={el.hidden ? `Show ${el.name}` : `Hide ${el.name}`} onClick={() => state.updateElement(scene.id, el.id, { hidden: !el.hidden })}>
                  {el.hidden ? <EyeOff size={14} /> : <Eye size={14} />}
                </IconButton>
                <IconButton label={`Delete ${el.name}`} onClick={() => state.removeElement(scene.id, el.id)}><Trash2 size={14} /></IconButton>
              </li>;
            })}
            {scene.avatarId ? <li className={`ed-layer ${snap.elementId === AVATAR ? 'on' : ''}`}>
              <button type="button" className="ed-layer-select" aria-pressed={snap.elementId === AVATAR}
                onClick={() => state.select(scene.id, AVATAR)} onDoubleClick={() => openTool('avatar')}>
                <UserRound size={15} aria-hidden="true" />
                <span>Presenter (under layers)</span>
              </button>
            </li> : null}
          </ul>}
    </Section>

    {element ? <Section title="Layer details">
      <Field label="Name">
        <input className="input" maxLength={80} value={element.name}
          onChange={(e) => state.updateElement(scene.id, element.id, { name: e.target.value }, { key: `name:${element.id}` })} />
      </Field>
      <Slider label="Appears at" value={element.from} min={0} max={0.95} step={0.05}
        format={(v) => `${percent(v)} (${clock(v * duration)})`}
        onChange={(from) => state.updateElement(scene.id, element.id, { from, to: Math.max(element.to, Math.min(1, from + 0.05)) }, { key: `from:${element.id}` })} />
      <Slider label="Hides at" value={element.to} min={0.05} max={1} step={0.05}
        format={(v) => `${percent(v)} (${clock(v * duration)})`}
        onChange={(to) => state.updateElement(scene.id, element.id, { to, from: Math.min(element.from, Math.max(0, to - 0.05)) }, { key: `to:${element.id}` })} />
    </Section> : null}
  </>;
}
