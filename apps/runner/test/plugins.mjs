import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { test } from 'node:test';
import { loadPlugins, validateManifest } from '../src/plugins.mjs';
import { buildArgs } from '../src/run.mjs';
import { join, licence, start, tempDir } from '../support/harness.mjs';

const good = () => ({
  id: 'demo', name: 'Demo', version: '1', contract: 1, stage: 'talking-photo', license: { ...licence }, limits: { minSeconds: 1, maxSeconds: 5 },
  run: { type: 'command', command: 'python3', args: ['x.py', '{photo}', '{audio}', '{output}'] },
});
const voice = (over = {}) => ({ ...good(), stage: 'voice', limits: { maxChars: 10 }, voices: [{ id: 'a', name: 'A' }], run: { type: 'http', url: 'http://127.0.0.1:1/x', body: { input: '{text}' } }, ...over });
const has = (m, re) => assert.ok(validateManifest(m).some((p) => re.test(p)), `${re} not in ${JSON.stringify(validateManifest(m))}`);

test('accepts complete plugins', () => { assert.deepEqual(validateManifest(good()), []); assert.deepEqual(validateManifest(voice()), []); });

test('refuses missing licence details', () => {
  has({ ...good(), license: undefined }, /license is missing/);
  for (const k of ['code', 'weights', 'verifiedFrom', 'commercialUse']) has({ ...good(), license: { ...licence, [k]: undefined } }, new RegExp(`license.${k}`));
  has({ ...good(), license: { ...licence, commercialUse: 'yes' } }, /commercialUse/);
});

test('refuses broken or unsafe settings', () => {
  const run = (over) => ({ ...good(), run: { ...good().run, ...over } });
  has(null, /one object/); has({ ...good(), id: '../x' }, /id must/); has({ ...good(), contract: 2 }, /contract/); has({ ...good(), stage: 'toString' }, /stage/);
  for (const command of ['bash', '/bin/sh', 'cmd.exe', 'C:\\x\\run.bat', 'pwsh']) has(run({ command }), /is a shell/);
  has(run({ args: ['-c', 'print("{prompt}")', '{photo}', '{audio}', '{output}'] }), /inline code/);
  has(run({ args: ['{photo}', '{audio}'] }), /\{output\}/); has(run({ args: ['{photo}', '{audio}', '{output}', '{home}'] }), /does not exist/);
  for (const url of ['https://example.com', 'http://192.168.1.4/', 'http://127.0.0.1.evil.example/', 'x']) has(voice({ run: { type: 'http', url, body: {} } }), /this computer/);
  has({ ...good(), limits: { minSeconds: 9, maxSeconds: 5 } }, /minSeconds/); has(voice({ voices: [] }), /voices/);
  has({ ...good(), run: { type: 'shell' } }, /run.type/);
});

test('fills placeholders once and never splits a value', () => {
  assert.deepEqual(buildArgs(['--t={text}', '{text}', '{speed}', '{other}'], { text: '-x {speed} "a b"', speed: 1.2 }), ['--t=-x {speed} "a b"', ' -x {speed} "a b"', '1.2', '{other}']);
});

test('loads good plugins, explains skipped ones and warns about licences', async (t) => {
  const root = await tempDir(t);
  const add = async (name, body) => { await mkdir(join(root, name)); await writeFile(join(root, name, 'plugin.json'), typeof body === 'string' ? body : JSON.stringify(body)); };
  await add('a', good()); await add('b', { ...good(), license: undefined }); await add('c', '{'); await add('d', good());
  await add('e', { ...good(), id: 'unsure', license: { ...licence, commercialUse: 'unknown' } }); await add('f', { ...good(), id: 'other-os', platforms: ['nothing'] });
  const r = await loadPlugins([root, join(root, 'missing')]);
  assert.deepEqual(r.plugins.map((p) => p.id), ['demo', 'unsure']); assert.equal(r.skipped.length, 4);
  assert.equal(r.warnings.length, 1); assert.match(r.warnings[0], /not confirmed/);
});

test('examples are only missing what the user must fill in', async () => {
  for (const name of ['openai-compatible-speech', 'talking-photo-command']) {
    const m = JSON.parse(await readFile(new URL(`../examples/${name}/plugin.json`, import.meta.url), 'utf8'));
    assert.deepEqual(validateManifest(m), ['replace every FILL_IN value first']);
  }
});

test('macOS voices make a real WAV', { skip: process.platform !== 'darwin' }, async (t) => {
  const { plugins } = await loadPlugins([new URL('../plugins', import.meta.url).pathname.replaceAll('%20', ' ')]);
  const s = await start(t, { plugins });
  const { voices } = (await s.call('GET', '/v1/voices')).json;
  const english = voices.find((v) => v.language.startsWith('en')); assert.ok(english);
  const seconds = async (speed) => { const r = await s.speak({ text: '-o this is a short test of the voice, "quoted".', voiceId: english.id, speed }); assert.equal(r.status, 200, r.bytes.toString().slice(0, 200)); assert.equal(r.bytes.toString('latin1', 8, 12), 'WAVE'); return r.bytes.length / (22050 * 2); };
  const normal = await seconds(1); assert.ok(normal > 1); assert.ok(await seconds(2) < normal * 0.8);
});
