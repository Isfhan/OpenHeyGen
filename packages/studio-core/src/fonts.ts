/** Font files from a brand system. They are drawn by drawFrame, so the canvas, thumbnails, preview and export match. */
import { FONT_ROLES, type BrandFonts, type BrandKit, type Project } from '@openheygen/contracts';
import type { StudioStore } from './api.ts';
import { brandFontFamily } from './compose.ts';

export const MAX_FONT_BYTES = 5 * 1024 * 1024;
/** What the file picker offers. Whether a file really is a font is checked by loading it. */
export const FONT_FILE_TYPES = ['.woff2', '.woff', '.ttf', '.otf'] as const;

/** Loads the file as a font before it is kept, so a file that is not one is refused at once instead of failing in every frame. */
export async function checkFontFile(blob: Blob): Promise<void> {
  if (blob.size > MAX_FONT_BYTES) throw new Error('This font file is larger than 5 MB. Choose a smaller one, such as the .woff2 version.');
  if (typeof FontFace === 'undefined') throw new Error('This browser cannot read font files.');
  try { await new FontFace('ohg-font-check', await blob.arrayBuffer()).load(); } catch { throw new Error('This file is not a font the browser can read. Choose a .woff2, .woff, .ttf or .otf file.'); }
}

const sameFonts = (a: BrandFonts | undefined, b: BrandFonts | undefined) => FONT_ROLES.every((r) => a?.[r]?.assetId === b?.[r]?.assetId && a?.[r]?.name === b?.[r]?.name);
/**
 * The project with the fonts of its brand system, when that system is the given kit. A project with no system here keeps its own,
 * which is how a project file that was sent to someone keeps its look.
 */
export function withBrandFonts(project: Project, kit: BrandKit | null | undefined): Project {
  if (!kit || kit.id !== project.brandKitId) return project;
  const fonts = FONT_ROLES.some((r) => kit.fonts?.[r]) ? kit.fonts : undefined;
  if (sameFonts(project.fonts, fonts)) return project;
  const { fonts: _old, ...rest } = project;
  return fonts ? { ...rest, fonts } : rest;
}
/** The same, reading the brand system from storage. */
export async function brandedProject(project: Project, store: Pick<StudioStore, 'brandKits'>): Promise<Project> {
  return project.brandKitId ? withBrandFonts(project, await store.brandKits.get(project.brandKitId)) : project;
}

/** Every weight comes from the one file, so a font looks the way it was made instead of being thickened by the browser. */
const DESCRIPTORS: FontFaceDescriptors = { weight: '1 1000' };
const loading = new Map<string, Promise<boolean>>();
/**
 * Adds the project's font files to the page and waits for them, because a canvas does not wait for fonts.
 * A missing or damaged file is skipped, and the frame fonts are used for that text instead.
 */
export async function loadBrandFonts(project: Pick<Project, 'fonts'>, store: Pick<StudioStore, 'assets'>): Promise<void> {
  if (typeof FontFace === 'undefined' || typeof document === 'undefined' || !document.fonts) return;
  const ids = new Set(FONT_ROLES.flatMap((r) => project.fonts?.[r]?.assetId ?? []));
  await Promise.all([...ids].map((id) => {
    let done = loading.get(id);
    if (!done) {
      done = (async () => {
        const asset = await store.assets.get(id);
        if (!asset) return false;
        const face = new FontFace(brandFontFamily(id), await asset.blob.arrayBuffer(), DESCRIPTORS);
        await face.load(); document.fonts.add(face);
        return true;
      })().catch(() => false);
      // A file that is not here yet, for example during an import, is tried again next time.
      void done.then((ok) => { if (!ok) loading.delete(id); });
      loading.set(id, done);
    }
    return done;
  }));
}
