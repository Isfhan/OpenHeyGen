import { FONT_ROLES, type BrandFonts, type BrandKit, type FontChoice, type FontRole } from '@openheygen/contracts';

export const newKit = (name: string, colors: string[]): BrandKit => ({ id: crypto.randomUUID(), name, colors: [...colors], logoAssetId: null, createdAt: Date.now() });
/** The logo and font files are shared. Each goes only when no system uses it any more. */
export const copyKit = (k: BrandKit): BrandKit => ({ ...structuredClone(k), id: crypto.randomUUID(), name: `Copy of ${k.name}`.slice(0, 80), createdAt: Date.now() });

/** The order and words of the brand page. title is bold text, body all other text, label the captions. */
export const FONT_USES: Array<{ role: FontRole; name: string; hint: string }> = [
  { role: 'body', name: 'Body', hint: 'Most text' }, { role: 'label', name: 'Label', hint: 'Captions' }, { role: 'title', name: 'Title', hint: 'Bold text, such as titles and names' },
];
/** A null choice goes back to the app's own font. */
export function withFont(fonts: BrandFonts | undefined, role: FontRole, choice: FontChoice | null): BrandFonts {
  const next: BrandFonts = { ...fonts };
  if (choice) next[role] = choice; else delete next[role];
  return next;
}
/** Each font file once, in the order of the roles, so it can be picked for another role without uploading it again. */
export const kitFonts = (fonts: BrandFonts | undefined): FontChoice[] =>
  [...new Map(FONT_ROLES.flatMap((r) => (fonts?.[r] ? [[fonts[r].assetId, fonts[r]] as const] : []))).values()];
/** The file name without its ending, which is the name most fonts are known by. */
export const fontName = (fileName: string): string => (fileName.replace(/\.[a-z0-9]+$/i, '').trim() || 'Font').slice(0, 80);
