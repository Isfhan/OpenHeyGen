import { expect, it } from 'vitest';
import { imagineart } from '../src/adapters/imagineart.ts';
import { advance, blob, bytes, context, failure, json, server, settle, useFastClock } from './helpers.ts';

useFastClock();
const API = 'https://api.imagine.art/v1'; const KEY = 'SECRET-ia'; const UP = 'https://bucket.example-storage.com/put'; const OUT = 'https://out.example-cdn.com/v.mp4?sig=abc';
const request = { photo: blob('image/png'), audio: blob('audio/mpeg', 20), durationSec: 4.2, resolution: '720p' as const };
const job = (status: string, extra = {}) => json({ status: 'success', data: { id: 'gen-1', status, ...extra } });
const routes = () => ({
  [`POST ${API}/assets/files/uploads`]: (c: { body: unknown }) => {
    const image = (c.body as { content_type: string }).content_type.startsWith('image/');
    return json({ status: 'success', data: { id: image ? 'img-1' : 'aud-1', upload_url: `${UP}/${image ? 'img' : 'aud'}` } });
  },
  [`PUT ${UP}`]: new Response(''),
  // Documented quirk: 500 while the file is still being prepared.
  [`GET ${API}/assets/files/img-1/status`]: (_: unknown, n: number) => (n < 8 ? json({ status: 'error', code: 1, error: 'x', message: 'x' }, 500) : json({ status: 'success', data: { status: 'finished' } })),
  [`GET ${API}/assets/files/aud-1/status`]: (_: unknown, n: number) => json({ status: 'success', data: { status: n < 2 ? 'processing' : 'finished' } }),
  [`POST ${API}/video/generate`]: () => { const r = job('pending'); return new Response(r.body, { status: 202, headers: r.headers }); },
  [`GET ${API}/generations/gen-1/status`]: (_: unknown, n: number) => [job('pending'), job('processing')][n - 1] ?? job('completed', { videos: [{ url: OUT }] }),
  'GET https://out.example-cdn.com/': bytes('video/mp4', 99),
});
const animate = (over: Record<string, unknown> = {}, req = {}) => {
  const s = server({ ...routes(), ...over } as Parameters<typeof server>[0]); const c = context(s.fetch, { apiKey: ` ${KEY} ` });
  return { ...s, ...c, run: imagineart.talkingPhoto!.animate({ ...request, ...req }, c.ctx) };
};

it('uploads, generates, polls and downloads', async () => {
  const t = animate({}, { motionPrompt: ' nods ' });
  const { video } = await settle(t.run);
  expect(video.size).toBe(99); expect(video.type).toBe('video/mp4');
  expect(t.to(`POST ${API}/assets`).map((c) => c.body)).toEqual([{ content_type: 'image/png', content_length: 8 }, { content_type: 'audio/mpeg', content_length: 20 }]);
  expect(t.to('PUT').map((c) => c.headers.get('content-type'))).toEqual(['image/png', 'audio/mpeg']);
  expect(t.to(`POST ${API}/video`)[0]!.body).toEqual({ model: 'imagineart-frame-1.0', input: {
    image_url: 'https://asset.imagine.art/processed/img-1', audio_url: 'https://asset.imagine.art/processed/aud-1', resolution: '720p', prompt: 'nods' } });
  expect(t.progress.map((p) => p.phase)).toEqual(['uploading', 'queued', 'queued', 'running', 'downloading']);
});
it('sends the key to the API only', async () => {
  const t = animate(); await settle(t.run);
  for (const c of t.calls) {
    expect(c.url).not.toContain(KEY);
    if (c.url.startsWith(API)) expect(c.headers.get('authorization')).toBe(`Bearer ${KEY}`);
    else expect(JSON.stringify([...c.headers])).not.toContain(KEY);
  }
});
it('leaves out an empty motion description', async () => {
  const t = animate({}, { motionPrompt: '  ' }); await settle(t.run);
  expect(t.to(`POST ${API}/video`)[0]!.body).not.toHaveProperty('input.prompt');
});
it('checks length and description before uploading', async () => {
  for (const req of [{ durationSec: 61 }, { durationSec: 0.4 }, { durationSec: NaN }, { motionPrompt: 'x'.repeat(501) }]) {
    const t = animate({}, req);
    expect((await failure(t.run)).code).toBe('invalid-input'); expect(t.calls).toEqual([]);
  }
});
it.each([
  [401, 'auth'], [402, 'balance'], [403, 'auth'], [422, 'rejected'], [429, 'rate-limit'], [400, 'invalid-input'], [500, 'unknown'],
] as const)('maps HTTP %i to %s and does not resubmit', async (status, code) => {
  const t = animate({ [`POST ${API}/video/generate`]: json({ status: 'error', code: 1, error: 'E', message: `Reason ${KEY} https://x.test/a?token=zzz` }, status, { 'Retry-After': '7' }) });
  const e = await failure(t.run);
  expect(e.code).toBe(code); expect(e.message).not.toContain(KEY); expect(e.message).not.toContain('zzz');
  expect(e.retryAfterSec).toBe(status === 429 ? 7 : undefined);
  expect(t.to(`POST ${API}/video`)).toHaveLength(1);
});
it('explains a failed job and the refund', async () => {
  const e = await failure(animate({ [`GET ${API}/generations/`]: undefined, [`GET ${API}/generations/gen-1/status`]: job('failed') }).run);
  expect(e.message).toMatch(/refunded/);
});
it('rides out a 429 and a dropped connection while polling', async () => {
  const t = animate({ [`GET ${API}/generations/gen-1/status`]: (_: unknown, n: number) => [json({}, 429, { 'Retry-After': '30' }), new TypeError('Failed to fetch'), json({}, 502)][n - 1] ?? job('completed', { videos: [{ url: OUT }] }) });
  const before = Date.now(); await settle(t.run);
  expect(Date.now() - before).toBeGreaterThan(30_000); expect(t.to(`POST ${API}/video`)).toHaveLength(1);
});
it('gives up on an upload that keeps answering 500 for a minute', async () => {
  const t = animate({ [`GET ${API}/assets/files/img-1/status`]: json({}, 500) });
  expect((await failure(t.run)).code).toBe('unknown');
  expect(t.to(`GET ${API}/assets/files/img-1`).length).toBeGreaterThanOrEqual(29); expect(t.to(`POST ${API}/video`)).toEqual([]);
});
it('reports a file it could not open', async () => {
  expect((await failure(animate({ [`GET ${API}/assets/files/img-1/status`]: json({ data: { status: 'error' } }) }).run)).message).toMatch(/could not open the photo/);
});
it('stops polling on cancel and warns about the charge', async () => {
  const t = animate({ [`GET ${API}/generations/gen-1/status`]: job('processing') });
  t.run.catch(() => {});
  await advance(40_000); expect(t.to(`GET ${API}/generations`).length).toBeGreaterThan(0);
  t.stop.abort(); const e = await failure(t.run); const n = t.calls.length;
  await advance(20_000);
  expect(e.code).toBe('cancelled'); expect(e.message).toMatch(/may still charge/); expect(t.calls).toHaveLength(n);
});
it('times out after ten minutes', async () => {
  expect((await failure(animate({ [`GET ${API}/generations/gen-1/status`]: job('processing') }).run)).code).toBe('timeout');
});
it('retries a download, then says where the video is', async () => {
  const t = animate({ 'GET https://out.example-cdn.com/': new TypeError('Failed to fetch') });
  const e = await failure(t.run);
  expect(e.message).toMatch(/ImagineArt account/); expect(e.message).not.toContain('sig='); expect(t.to('GET https://out')).toHaveLength(3);
});
it('refuses an upload address that is not https', async () => {
  const t = animate({ [`POST ${API}/assets/files/uploads`]: json({ data: { id: 'x', upload_url: 'http://plain.example.com/' } }) });
  await failure(t.run); expect(t.to('PUT')).toEqual([]);
});
it('creates an image', async () => {
  const s = server({ [`POST ${API}/image/generate`]: job('pending'), [`GET ${API}/generations/gen-1/status`]: job('completed', { images: [{ url: 'https://out.example-cdn.com/i.png' }] }), 'GET https://out.example-cdn.com/': bytes('image/png') });
  const { image } = await settle(imagineart.image!.create({ prompt: 'a red door', aspect: '9:16' }, context(s.fetch, { apiKey: KEY }).ctx));
  expect(image.type).toBe('image/png');
  expect(s.calls[0]!.body).toEqual({ model: 'imagineart-2.0', input: { prompt: 'a red door', aspect_ratio: '9:16' } });
});
it('rounds the estimate up to whole seconds', () => {
  expect(imagineart.talkingPhoto!.estimate({ durationSec: 9.1, resolution: '720p' }).usd).toBe(0.36);
  expect(imagineart.talkingPhoto!.estimate({ durationSec: 9.1, resolution: '480p' }).usd).toBe(0.18);
});
