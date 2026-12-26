/**
 * Names a file by its first bytes, never by what the sender claims. This keeps playlist and
 * vector formats, which can point at other files or addresses, away from media tools.
 */
export function sniff(b) {
  const at = (s, i = 0) => b.toString('latin1', i, i + s.length) === s;
  if (at('\x89PNG\r\n\x1a\n')) return { kind: 'image', ext: 'png', mime: 'image/png' };
  if (at('\xff\xd8\xff')) return { kind: 'image', ext: 'jpg', mime: 'image/jpeg' };
  if (at('RIFF') && at('WEBP', 8)) return { kind: 'image', ext: 'webp', mime: 'image/webp' };
  if (at('RIFF') && at('WAVE', 8)) return { kind: 'audio', ext: 'wav', mime: 'audio/wav' };
  if (at('fLaC')) return { kind: 'audio', ext: 'flac', mime: 'audio/flac' };
  if (at('OggS')) return { kind: 'audio', ext: 'ogg', mime: 'audio/ogg' };
  if (at('ID3') || (b[0] === 0xff && (b[1] & 0xe6) === 0xe2)) return { kind: 'audio', ext: 'mp3', mime: 'audio/mpeg' };
  if (b[0] === 0xff && (b[1] & 0xf6) === 0xf0) return { kind: 'audio', ext: 'aac', mime: 'audio/aac' };
  // These two containers hold sound or video. The caller knows which one it asked for.
  if (at('\x1a\x45\xdf\xa3')) return { kind: 'container', ext: 'webm', mime: 'webm' };
  if (at('ftyp', 4)) return { kind: 'container', ext: 'mp4', mime: 'mp4' };
  return null;
}

/** Returns {ext, mime} when the bytes are the wanted kind, otherwise null. */
export function identify(bytes, kind) {
  const f = sniff(bytes);
  if (!f) return null;
  if (f.kind === 'container' && kind !== 'image') return { ext: kind === 'audio' && f.ext === 'mp4' ? 'm4a' : f.ext, mime: `${kind}/${f.mime}` };
  return f.kind === kind ? { ext: f.ext, mime: f.mime } : null;
}
