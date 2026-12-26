/** Text, shapes, lower-third name cards, brand logo and selected-element inspector. */
import type { ImageElement, SceneElement, ShapeElement, TextElement } from '@openheygen/contracts';
import { Button, Field, Segmented, Slider } from '@openheygen/ui-theme';
import { AlignCenter, AlignLeft, AlignRight, BadgeCheck, Circle, Minus, Palette, Square, Trash2, Type } from 'lucide-react';
import { useCollection } from '../../services.tsx';
import { ColorField, percent, Section } from '../controls.tsx';
import { pictureBox, useEditor } from '../context.tsx';

export default function ElementsPanel() {
  const { state, project, scene, element, brandColors } = useEditor();
  const kits = useCollection('brandKits');
  const assets = useCollection('assets');
  const accent = brandColors[0] ?? '#00a8e8';
  const kit = kits?.find((k) => k.id === project.brandKitId);
  const logoAsset = kit?.logoAssetId ? assets?.find((a) => a.id === kit.logoAssetId) : undefined;

  const addText = (preset: 'title' | 'subtitle' | 'body') => {
    const map = {
      title: { name: 'Title', text: 'Headline text', size: 68, weight: 800 as const, y: 0.16, h: 0.18 },
      subtitle: { name: 'Subtitle', text: 'Supporting point', size: 42, weight: 600 as const, y: 0.36, h: 0.12 },
      body: { name: 'Text', text: 'Add your details here.', size: 30, weight: 400 as const, y: 0.5, h: 0.16 },
    }[preset];
    const item: TextElement = {
      id: crypto.randomUUID(), type: 'text', name: map.name, text: map.text,
      color: '#15211b', size: map.size, weight: map.weight, align: 'left',
      x: 0.08, y: map.y, w: 0.52, h: map.h, from: 0, to: 1,
    };
    state.addElements(scene.id, [item]);
  };

  const addShape = (shape: ShapeElement['shape']) => {
    const dims = shape === 'line'
      ? { name: 'Line', x: 0.1, y: 0.48, w: 0.44, h: 0.012 }
      : shape === 'circle'
      ? { name: 'Circle', x: 0.38, y: 0.32, w: 0.2, h: 0.2 * (project.aspect === '16:9' ? 16 / 9 : project.aspect === '9:16' ? 9 / 16 : 1) }
      : { name: 'Rectangle', x: 0.08, y: 0.22, w: 0.38, h: 0.26 };
    const item: ShapeElement = { id: crypto.randomUUID(), type: 'shape', shape, color: accent, ...dims, from: 0, to: 1 };
    state.addElements(scene.id, [item]);
  };

  const addNameCard = () => {
    const base: ShapeElement = { id: crypto.randomUUID(), type: 'shape', shape: 'rect', name: 'Card background', color: '#11131a', x: 0.06, y: 0.68, w: 0.4, h: 0.15, from: 0, to: 1 };
    const bar: ShapeElement = { id: crypto.randomUUID(), type: 'shape', shape: 'rect', name: 'Card accent', color: accent, x: 0.06, y: 0.68, w: 0.012, h: 0.15, from: 0, to: 1 };
    const person: TextElement = { id: crypto.randomUUID(), type: 'text', name: 'Speaker name', text: '[Speaker name]', color: '#ffffff', size: 34, weight: 800, align: 'left', x: 0.088, y: 0.705, w: 0.35, h: 0.06, from: 0, to: 1 };
    const role: TextElement = { id: crypto.randomUUID(), type: 'text', name: 'Speaker role', text: '[Role or team]', color: '#b6c4bb', size: 22, weight: 400, align: 'left', x: 0.088, y: 0.768, w: 0.35, h: 0.048, from: 0, to: 1 };
    state.addElements(scene.id, [base, bar, person, role]);
  };

  const addLogo = () => {
    if (!logoAsset) return;
    const box = pictureBox(project, logoAsset, 0.16);
    const item: ImageElement = { id: crypto.randomUUID(), type: 'image', name: `${kit?.name ?? 'Brand'} logo`, assetId: logoAsset.id, x: 0.05, y: 0.06, w: box.w, h: box.h, from: 0, to: 1 };
    state.addElements(scene.id, [item]);
  };

  return <>
    <Section title="Text">
      <div className="ed-grid-3">
        <button type="button" className="ed-choice-btn" onClick={() => addText('title')}><Type size={18} />Title</button>
        <button type="button" className="ed-choice-btn" onClick={() => addText('subtitle')}><Type size={15} />Subtitle</button>
        <button type="button" className="ed-choice-btn" onClick={() => addText('body')}><Type size={13} />Body</button>
      </div>
    </Section>

    <Section title="Shapes and cards">
      <div className="ed-grid-3">
        <button type="button" className="ed-choice-btn" onClick={() => addShape('rect')}><Square size={17} />Box</button>
        <button type="button" className="ed-choice-btn" onClick={() => addShape('circle')}><Circle size={17} />Circle</button>
        <button type="button" className="ed-choice-btn" onClick={() => addShape('line')}><Minus size={17} />Line</button>
      </div>
      <Button block onClick={addNameCard}><BadgeCheck size={16} />Add speaker name card</Button>
      {logoAsset ? <Button block onClick={addLogo}><Palette size={16} />Add {kit?.name} logo</Button> : null}
    </Section>

    {element ? <Inspector element={element} /> : null}
  </>;
}

function Inspector({ element: e }: { element: SceneElement }) {
  const { state, scene } = useEditor();
  const set = (patch: Partial<SceneElement>, key: string) => state.updateElement(scene.id, e.id, patch, { key: `${key}:${e.id}` });

  return <Section title={`Selected: ${e.name}`}>
    {e.type === 'text' ? <>
      <Field label="Words">
        <textarea className="input" rows={2} value={e.text} onChange={(ev) => set({ text: ev.target.value }, 'text')} />
      </Field>
      <ColorField label="Text colour" value={e.color} onChange={(color) => set({ color }, 'color')} />
      <label className="ed-check">
        <input type="checkbox" checked={Boolean(e.background)} onChange={(ev) => set(ev.target.checked ? { background: '#101814' } : { background: undefined }, 'bg-on')} />
        <span>Fill background box</span>
      </label>
      {e.background ? <ColorField label="Box colour" value={e.background} onChange={(background) => set({ background }, 'bg')} /> : null}
      <Slider label="Font size" value={e.size} min={12} max={180} step={2} format={(v) => `${v}px`} onChange={(size) => set({ size }, 'size')} />
      <div className="ed-row ed-between">
        <Segmented label="Font weight" value={String(e.weight) as '400' | '600' | '800'} onChange={(w) => set({ weight: Number(w) as TextElement['weight'] }, 'weight')} options={[
          { value: '400', label: 'Regular' },
          { value: '600', label: 'Bold' },
          { value: '800', label: 'Heavy' },
        ]} />
        <Segmented label="Alignment" value={e.align} onChange={(align) => set({ align }, 'align')} options={[
          { value: 'left', title: 'Align left', label: <AlignLeft size={14} /> },
          { value: 'center', title: 'Align centre', label: <AlignCenter size={14} /> },
          { value: 'right', title: 'Align right', label: <AlignRight size={14} /> },
        ]} />
      </div>
    </> : null}

    {e.type === 'shape' ? <ColorField label="Shape colour" value={e.color} onChange={(color) => set({ color }, 'color')} /> : null}

    <Slider label="Appears at" value={e.from} min={0} max={0.95} step={0.05} format={percent}
      onChange={(from) => set({ from, to: Math.max(e.to, Math.min(1, from + 0.05)) }, 'from')} />
    <Slider label="Hides at" value={e.to} min={0.05} max={1} step={0.05} format={percent}
      onChange={(to) => set({ to, from: Math.min(e.from, Math.max(0, to - 0.05)) }, 'to')} />
    <Button variant="danger" onClick={() => state.removeElement(scene.id, e.id)}><Trash2 size={15} />Remove layer</Button>
  </Section>;
}
