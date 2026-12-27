import 'fake-indexeddb/auto';
import type { Project } from '@openheygen/contracts';
import { afterEach, beforeEach, expect, test } from 'vitest';
import type { StudioStore } from '../src/api.ts';
import { generateScene } from '../src/generate.ts';
import { followRate } from '../src/media.ts';
import { createProject } from '../src/project.ts';
import { clockAt, createPreview, playheadAt } from '../src/render.ts';
import { openStore } from '../src/store.ts';
import { buildTimeline, speechRanges } from '../src/timeline.ts';
import { fakeDecode, fakeFace, fakeVoice, seed } from './helpers.ts';

/** Every sound the preview schedules: when it starts on the audio clock, where in the sound, how long, at what speed, and when it is told to stop. */
interface Started { when: number; offset: number; length: number | undefined; rate: number; loop: boolean; stop?: number }
/** Every scheduled volume change: the kind of change, the value and the clock time. */
const changes: Array<[string, number, number]> = [];

/** A Web Audio stand-in. Its clock is real time, so the playhead moves like it would in a browser. */
function fakeAudio(started: Started[]) {
  const t0 = performance.now();
  const node = () => ({ connect() {}, disconnect() {} });
  const param = (value: number) => ({
    value, setTargetAtTime: (v: number, t: number) => { changes.push(['target', v, t]); },
    setValueAtTime: (v: number, t: number) => { changes.push(['set', v, t]); }, linearRampToValueAtTime: (v: number, t: number) => { changes.push(['ramp', v, t]); },
  });
  return class {
    state = 'suspended'; outputLatency = 0; destination = node();
    get currentTime() { return (performance.now() - t0) / 1000; }
    async resume() { this.state = 'running'; } async suspend() { this.state = 'suspended'; } async close() { this.state = 'closed'; }
    async decodeAudioData(bytes: ArrayBuffer) { const { durationSec } = await fakeDecode(new Blob([bytes])); return { duration: durationSec }; }
    createGain() { return { ...node(), gain: param(1) }; }
    createBufferSource() {
      let entry: Started | undefined;
      const s = { ...node(), buffer: null, loop: false, playbackRate: param(1),
        stop(when?: number) { if (entry && when !== undefined && entry.stop === undefined) entry.stop = when; },
        start(when: number, offset = 0, length?: number) { started.push(entry = { when, offset, length, rate: s.playbackRate.value, loop: s.loop }); } };
      return s;
    }
  };
}

let store: StudioStore; let n = 0; let started: Started[];
const real = { AudioContext: globalThis.AudioContext, requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame };
beforeEach(async () => {
  store = await openStore(`preview-${n++}`); started = []; changes.length = 0;
  Object.assign(globalThis, { AudioContext: fakeAudio(started), requestAnimationFrame: (f: () => void) => setTimeout(f, 16), cancelAnimationFrame: clearTimeout });
});
afterEach(() => { Object.assign(globalThis, real); });

/** A project with one generated scene made of two 4 second voice clips. The pictures are left out, the sound is what matters here. */
async function twoClips(): Promise<Project> {
  const scene = await seed(store, { script: 'The first part of the script is here. And this is the second part of it.' });
  const take = await generateScene({ store, scene, voice: fakeVoice({ maxChars: 40, seconds: () => 4 }).bound, talkingPhoto: fakeFace().bound, resolution: '480p', signal: new AbortController().signal, decodeAudio: fakeDecode });
  return { ...createProject(), scenes: [{ ...scene, take: { ...take, segments: take.segments.map((s) => ({ ...s, videoAssetId: null })) } }] };
}
const canvas = () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => ({ width: 10 }), set: () => true }) }) as unknown as HTMLCanvasElement;
const wait = (ms: number) => new Promise((r) => { setTimeout(r, ms); });

test('the playhead moves rate times as fast as the clock, and never before the start or past the end', () => {
  expect(playheadAt(3, 2, 1, 60)).toBe(5);
  expect(playheadAt(3, 2, 2, 60)).toBe(7);
  expect(playheadAt(3, 2, 0.5, 60)).toBe(4);
  expect(playheadAt(3, -0.1, 2, 60)).toBe(3);
  expect(playheadAt(3, 100, 2, 60)).toBe(60);
});

test('a moment of the project plays rate times sooner on the audio clock', () => {
  expect(clockAt(10, 8, 4, 1)).toBe(14);
  expect(clockAt(10, 8, 4, 2)).toBe(12);
  expect(clockAt(10, 8, 4, 0.5)).toBe(18);
});

test('scene videos follow the voice around the preview speed', () => {
  expect(followRate(0, 1)).toBe(1);
  expect(followRate(0, 2)).toBe(2);
  expect(followRate(0.1, 1)).toBeCloseTo(0.9);
  expect(followRate(0.1, 2)).toBeCloseTo(1.8);
  expect(followRate(-1, 0.5)).toBeCloseTo(0.575);
});

test('at 2x each voice clip starts at half the delay, plays twice as fast, and still plays whole', async () => {
  const project = await twoClips(); const { clips } = buildTimeline(project);
  expect(clips).toHaveLength(2);
  const times: number[] = [];
  const preview = await createPreview(canvas(), project, store, (sec, playing) => { if (playing) times.push(sec); });
  await preview.setRate(2);
  await preview.play(); await wait(400); preview.pause();
  const at = started[0]!.when;
  expect(started.map((s) => s.rate)).toEqual([2, 2]);
  expect(started[0]!.when - at).toBe(0);
  expect(started[1]!.when - at).toBeCloseTo(clips[1]!.start / 2, 9);
  // Offsets and lengths are in the sound's own seconds: the whole clip still plays.
  expect(started.map((s) => [s.offset, s.length])).toEqual(clips.map((c) => [0, c.duration]));
  // About 0.4 s of real time is about 0.8 s of the project.
  expect(times.at(-1)!).toBeGreaterThan(0.55);
  preview.destroy();
});

test('changing the speed while playing starts again from the same moment', async () => {
  const project = await twoClips(); const { clips } = buildTimeline(project);
  const times: number[] = [];
  const preview = await createPreview(canvas(), project, store, (sec, playing) => { if (playing) times.push(sec); });
  await preview.play(); await wait(300);
  started.length = 0; const before = times.at(-1)!;
  await preview.setRate(0.5);
  expect(started.map((s) => s.rate)).toEqual([0.5, 0.5]);
  const [first, second] = started;
  // The first clip carries on from where it was, the second waits twice as long as its distance in the project.
  expect(first!.offset).toBeGreaterThanOrEqual(before - 0.05);
  expect(first!.length).toBeCloseTo(clips[0]!.duration - first!.offset, 5);
  expect(second!.when - first!.when).toBeCloseTo((clips[1]!.start - first!.offset) * 2, 5);
  preview.destroy();
});

test('at 2x the music plays twice as fast, and ducks, fades and stops at half the clock time', async () => {
  const song = await store.addAsset({ kind: 'audio', name: 'song', blob: new Blob(['sec=10']) });
  const project = { ...await twoClips(), music: { assetId: song.id, name: 'Song', volume: 0.8 } };
  const { duration } = buildTimeline(project); const ranges = speechRanges(project);
  const preview = await createPreview(canvas(), project, store);
  await preview.setRate(2);
  await preview.play();
  const at = started[0]!.when; const music = started.find((s) => s.loop)!;
  expect(music).toMatchObject({ when: at, offset: 0, rate: 2 });
  // Sounds are stopped by pause, so the planned stop is read before pausing.
  expect(music.stop).toBeCloseTo(at + duration / 2, 9);
  const targets = changes.filter(([kind]) => kind === 'target').map(([, , t]) => t);
  const expected = ranges.flatMap((r) => [...(r.start > 0 ? [Math.max(at, at + r.start / 2 - 0.15)] : []), at + r.end / 2]);
  expect(targets).toHaveLength(expected.length);
  targets.forEach((t, i) => expect(t).toBeCloseTo(expected[i]!, 9));
  expect(changes.find(([kind]) => kind === 'ramp')).toEqual(['ramp', 0, expect.closeTo(at + duration / 2, 9)]);
  preview.destroy();
});

test('a new preview plays at normal speed', async () => {
  const preview = await createPreview(canvas(), await twoClips(), store);
  await preview.play(); preview.pause();
  expect(started.map((s) => s.rate)).toEqual([1, 1]);
  preview.destroy();
});
