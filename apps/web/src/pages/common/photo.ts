/** Pictures are redrawn before saving, which drops location and camera details hidden in the file. */
export const PICTURE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 20 * 1024 * 1024;

export async function cleanPicture(file: Blob, { maxSide = 2048, minSide = 1 } = {}): Promise<Blob> {
  if (!PICTURE_TYPES.includes(file.type)) throw new Error('This file type is not supported. Choose a JPEG, PNG or WebP picture.');
  if (file.size > MAX_BYTES) throw new Error('This picture is over 20 MB. Choose a smaller one.');
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('This picture could not be opened. It may be damaged. Try another one.'); });
  try {
    if (Math.min(bitmap.width, bitmap.height) < minSide) throw new Error(`This picture is too small. Each side needs at least ${minSide} pixels.`);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser could not process the picture. Reload the page and try again.');
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    // PNG keeps see-through areas, which JPEG would turn black.
    const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
    const out = await new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.92));
    if (!out) throw new Error('This browser could not process the picture. Try a smaller one.');
    return out;
  } finally { bitmap.close(); }
}
