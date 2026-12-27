import 'fake-indexeddb/auto';
import type { BrandKit, Project } from '@openheygen/contracts';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { brandFontFamily, drawFrame, FRAME_FONT_FAMILY, frameFont } from '../src/compose.ts';
import { brandedProject, checkFontFile, loadBrandFonts, MAX_FONT_BYTES, withBrandFonts } from '../src/fonts.ts';
import { createProject, createScene } from '../src/project.ts';
import { createPreview } from '../src/render.ts';
import { openStore } from '../src/store.ts';

/** Remembers the font that was set when each piece of text was painted. */
function recorder() {
  const painted: Array<[text: string, font: string]> = [];
  const target: Record<string, unknown> = { canvas: { width: 640, height: 360 }, font: '', measureText: (t: string) => ({ width: t.length * 10 }) };
  const ctx = new Proxy(target, {
    get: (t, k: string) => t[k] ?? ((...a: unknown[]) => { if (k === 'fillText') painted.push([String(a[0]), String(t.font)]); }),
    set: (t, k: string, v) => { t[k] = v; return true; },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, painted };
}
const el = { x: 0.1, y: 0.1, w: 0.8, h: 0.3, from: 0, to: 1, color: '#fff', size: 40, align: 'left' as const };
const project = (fonts?: Project['fonts']): Project => ({
  ...createProject(), ...(fonts ? { fonts } : {}), scenes: [{ ...createScene(), script: 'Spoken', elements: [
    { ...el, id: '1', name: 'Title', type: 'text', text: 'Big', weight: 800 },
    { ...el, id: '2', name: 'Subtitle', type: 'text', text: 'Middle', weight: 600 },
    { ...el, id: '3', name: 'Text', type: 'text', text: 'Small', weight: 400 },
  ] }],
});
const fontOf = (painted: Array<[string, string]>, text: string) => painted.find(([t]) => t === text)?.[1] ?? '';

test('each kind of text is painted in its own font, and the AI label always in the frame font', () => {
  const fonts = { title: { assetId: 't', name: 'Display' }, body: { assetId: 'b', name: 'Serif' }, label: { assetId: 'l', name: 'Mono' } };
  const { ctx, painted } = recorder(); drawFrame(ctx, project(fonts), 0, 0.1, new Map());
  expect(fontOf(painted, 'Big')).toContain(`'${brandFontFamily('t')}', ${FRAME_FONT_FAMILY}`);
  expect(fontOf(painted, 'Middle')).toContain(`'${brandFontFamily('b')}', ${FRAME_FONT_FAMILY}`);
  expect(fontOf(painted, 'Small')).toContain(`'${brandFontFamily('b')}', ${FRAME_FONT_FAMILY}`);
  expect(fontOf(painted, 'Spoken')).toContain(`'${brandFontFamily('l')}', ${FRAME_FONT_FAMILY}`);
  expect(fontOf(painted, 'AI-generated')).toMatch(new RegExp(`px ${FRAME_FONT_FAMILY.replace(/[()]/g, '\\$&')}$`));
});

test('a role without a font, and a project without fonts, use the frame font as before', () => {
  const only = recorder(); drawFrame(only.ctx, project({ title: { assetId: 't', name: 'Display' } }), 0, 0.1, new Map());
  expect(fontOf(only.painted, 'Big')).toContain(brandFontFamily('t'));
  for (const text of ['Small', 'Spoken']) expect(fontOf(only.painted, text)).not.toContain('ohg-font');
  const plain = recorder(); drawFrame(plain.ctx, project(), 0, 0.1, new Map());
  expect(plain.painted.length).toBeGreaterThan(3);
  for (const [, font] of plain.painted) expect(font.endsWith(`px ${FRAME_FONT_FAMILY}`)).toBe(true);
  expect(frameFont({}, 'title')).toBe(FRAME_FONT_FAMILY);
});

const kit = (fonts?: BrandKit['fonts']): BrandKit => ({ id: 'kit', name: 'Kit', colors: [], logoAssetId: null, createdAt: 1, ...(fonts ? { fonts } : {}) });
test('a project shows its brand system fonts, and keeps its own without one', () => {
  const own = { body: { assetId: 'own', name: 'Own' } }; const system = { title: { assetId: 'sys', name: 'System' } };
  const mine = { ...project(own), brandKitId: 'kit' };
  expect(withBrandFonts(mine, kit(system)).fonts).toEqual(system);
  expect('fonts' in withBrandFonts(mine, kit())).toBe(false);
  expect(withBrandFonts(mine, kit({}))).not.toHaveProperty('fonts');
  // Another system, no system, or a system that is gone: the project's own fonts stay.
  expect(withBrandFonts(mine, { ...kit(system), id: 'other' })).toBe(mine);
  expect(withBrandFonts({ ...mine, brandKitId: null }, kit(system)).fonts).toEqual(own);
  expect(withBrandFonts(mine, undefined)).toBe(mine);
  // Nothing changes when the fonts are already the same, so the studio does not paint again for nothing.
  const same = { ...project(system), brandKitId: 'kit' }; expect(withBrandFonts(same, kit(structuredClone(system)))).toBe(same);
});

test('brandedProject reads the system from storage', async () => {
  const store = await openStore(`fonts-${Math.random()}`);
  await store.brandKits.put(kit({ label: { assetId: 'sys', name: 'System' } }));
  expect((await brandedProject({ ...project(), brandKitId: 'kit' }, store)).fonts).toEqual({ label: { assetId: 'sys', name: 'System' } });
  expect((await brandedProject({ ...project(), brandKitId: 'gone' }, store)).fonts).toBeUndefined();
});

/** A font file here is any file that starts with FONT. */
class FakeFontFace {
  static made: Array<{ family: string; bytes: string; descriptors?: FontFaceDescriptors }> = [];
  private readonly bytes: string;
  constructor(readonly family: string, source: ArrayBuffer, descriptors?: FontFaceDescriptors) {
    this.bytes = new TextDecoder().decode(source); FakeFontFace.made.push({ family, bytes: this.bytes, ...(descriptors ? { descriptors } : {}) });
  }
  async load() { await Promise.resolve(); if (!this.bytes.startsWith('FONT')) throw new Error('bad font'); return this; }
}
let added: string[] = [];
beforeEach(() => { FakeFontFace.made = []; added = []; vi.stubGlobal('FontFace', FakeFontFace); vi.stubGlobal('document', { fonts: { add: (f: FakeFontFace) => added.push(f.family), load: async () => [] } }); });
afterEach(() => { vi.unstubAllGlobals(); });

test('font files are added to the page once, before drawing, and a missing one is tried again later', async () => {
  const store = await openStore(`fonts-${Math.random()}`);
  const font = await store.addAsset({ kind: 'font', name: 'Display', blob: new Blob(['FONT display']) });
  const broken = await store.addAsset({ kind: 'font', name: 'Broken', blob: new Blob(['not a font']) });
  const fonts = { title: { assetId: font.id, name: 'Display' }, body: { assetId: font.id, name: 'Display' }, label: { assetId: broken.id, name: 'Broken' } };
  await loadBrandFonts({ fonts }, store);
  expect(added).toEqual([brandFontFamily(font.id)]);
  expect(FakeFontFace.made.find((f) => f.family === brandFontFamily(font.id))).toMatchObject({ bytes: 'FONT display', descriptors: { weight: '1 1000' } });
  await loadBrandFonts({ fonts }, store); expect(added).toEqual([brandFontFamily(font.id)]);

  const later = { title: { assetId: 'later', name: 'Later' } };
  await loadBrandFonts({ fonts: later }, store); expect(added).toHaveLength(1);
  await store.assets.put({ id: 'later', kind: 'font', name: 'Later', blob: new Blob(['FONT later']), createdAt: 1 });
  await loadBrandFonts({ fonts: later }, store); expect(added).toEqual([brandFontFamily(font.id), brandFontFamily('later')]);
});

test('only a file the browser can load as a font is accepted, up to 5 MB', async () => {
  await expect(checkFontFile(new Blob(['FONT ok']))).resolves.toBeUndefined();
  await expect(checkFontFile(new Blob(['<html>']))).rejects.toThrow('not a font the browser can read');
  await expect(checkFontFile(new Blob([new Uint8Array(MAX_FONT_BYTES + 1)]))).rejects.toThrow('larger than 5 MB');
});

test('the preview and the export paint with the brand system fonts, read from storage', async () => {
  const store = await openStore(`fonts-${Math.random()}`);
  const font = await store.addAsset({ kind: 'font', name: 'Display', blob: new Blob(['FONT display']) });
  await store.brandKits.put(kit({ title: { assetId: font.id, name: 'Display' } }));
  // The studio's own copy of the project has no fonts. The player finds them in the brand system, as the export does.
  const { ctx, painted } = recorder();
  vi.stubGlobal('cancelAnimationFrame', () => undefined); vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('AudioContext', class { currentTime = 0; state = 'suspended'; destination = {}; async close() {} async suspend() {} async resume() {} });
  const canvas = { width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement;
  const preview = await createPreview(canvas, { ...project(), brandKitId: 'kit' }, store);
  expect(fontOf(painted, 'Big')).toContain(`'${brandFontFamily(font.id)}', ${FRAME_FONT_FAMILY}`);
  expect(fontOf(painted, 'Small')).not.toContain('ohg-font');
  // It waited for the font file before painting.
  expect(added).toEqual([brandFontFamily(font.id)]);
  preview.destroy();
});
