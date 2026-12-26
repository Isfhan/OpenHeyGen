/** Shared by the tests: a runner on a spare port, with plugins that are tiny Node programs. */
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { createRunner } from '../src/server.mjs';

export const TOKEN = 'test-token-test-token-test-token-test-token';
export const PNG = Buffer.from('89504e470d0a1a0a00000000', 'hex');
export const WAV = Buffer.concat([Buffer.from('RIFF\0\0\0\0WAVEfmt '), Buffer.alloc(32)]);
export const MP4 = Buffer.concat([Buffer.from('\0\0\0\x18ftypisom', 'latin1'), Buffer.alloc(32)]);
export const licence = { code: 'MIT', weights: 'none', commercialUse: true, verifiedFrom: 'this test' };

export async function until(check, ms = 8000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) { const v = await check(); if (v) return v; }
  throw new Error('waited too long');
}
export const isAlive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

export async function tempDir(t) {
  const dir = await mkdtemp(join(tmpdir(), 'ov-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

/** A plugin whose program is the given JavaScript. Arguments start at process.argv[2]. */
export async function plugin(root, manifest, code) {
  const dir = join(root, manifest.id); await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'main.mjs'), code);
  const voice = manifest.stage === 'voice';
  return {
    name: manifest.id, version: '1', contract: 1, license: licence, gpu: true, dir, voices: voice ? [{ id: 'one', name: 'One' }] : [],
    limits: voice ? { maxChars: 100 } : { minSeconds: 1, maxSeconds: 10 },
    run: { type: 'command', command: 'node', args: ['{pluginDir}/main.mjs', ...(voice ? ['{text}', '{output}'] : ['{photo}', '{audio}', '{output}', '{prompt}'])] },
    ...manifest,
  };
}

export async function start(t, options = {}) {
  const web = options.webRoot ?? join(await tempDir(t), 'dist');
  if (!options.webRoot) { await mkdir(join(web, 'assets'), { recursive: true }); await writeFile(join(web, 'index.html'), '<h1>page</h1>'); await writeFile(join(web, '..', 'secret.txt'), 'secret'); }
  const runner = createRunner({ token: TOKEN, version: '9.9.9', ...options, webRoot: web });
  const port = await runner.listen(0);
  t.after(() => runner.close());
  /** Raw request, so tests can send headers and paths that fetch would tidy up. */
  const call = (method, path, { headers = {}, body, auth = true } = {}) => new Promise((done, fail) => {
    const req = request({ host: '127.0.0.1', port, method, path, headers: { ...(auth ? { authorization: `Bearer ${TOKEN}` } : {}), ...headers } }, async (res) => {
      const chunks = []; for await (const c of res) chunks.push(c);
      const bytes = Buffer.concat(chunks);
      done({ status: res.statusCode, headers: res.headers, bytes, get json() { return JSON.parse(bytes); } });
    });
    req.on('error', fail); req.end(body);
  });
  const speak = (body) => call('POST', '/v1/voice', { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const animate = async (fields = {}) => {
    const form = new FormData();
    for (const [k, v] of Object.entries({ photo: new Blob([PNG]), audio: new Blob([WAV]), resolution: '480p', prompt: '', ...fields })) if (v !== null) form.set(k, v);
    const packed = new Response(form);
    return call('POST', '/v1/talking-photo', { headers: { 'content-type': packed.headers.get('content-type') }, body: Buffer.from(await packed.arrayBuffer()) });
  };
  const status = async (id) => (await call('GET', `/v1/jobs/${id}`)).json;
  return { runner, port, call, speak, animate, status, web };
}
export { existsSync, join, sleep };
