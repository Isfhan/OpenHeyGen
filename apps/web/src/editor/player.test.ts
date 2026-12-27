import { createProject, type PreviewHandle, type StudioStore } from '@openheygen/studio-core';
import { beforeEach, expect, test, vi } from 'vitest';
import { Player } from './player.ts';

/** What the editor's player asked the core preview to do, in order. */
const calls: string[] = [];
const handle: PreviewHandle = {
  durationSec: 6,
  play: vi.fn(async () => { calls.push('play'); }), pause: vi.fn(() => { calls.push('pause'); }),
  seek: vi.fn(async (sec: number) => { calls.push(`seek ${sec}`); }), setRate: vi.fn(async (rate: number) => { calls.push(`rate ${rate}`); }),
  destroy: vi.fn(() => { calls.push('destroy'); }),
};
vi.mock('@openheygen/studio-core', async (load) => ({ ...await load<typeof import('@openheygen/studio-core')>(), createPreview: vi.fn(async () => handle) }));

beforeEach(() => { calls.length = 0; vi.clearAllMocks(); });
const flush = () => new Promise((r) => { setTimeout(r, 0); });
function make(onError = vi.fn()) {
  const project = createProject();
  const player = new Player({} as StudioStore, project, project.scenes[0]!.id, () => undefined, onError);
  player.canvas = {} as HTMLCanvasElement;
  return player;
}

test('the preview plays at normal speed until another speed is chosen', async () => {
  const player = make();
  expect(player.getSnapshot().rate).toBe(1);
  player.toggle(); await flush();
  expect(calls).toEqual(['rate 1', 'seek 0', 'play']);
});

test('a speed chosen before playing is given to the new preview before it plays', async () => {
  const player = make();
  player.setRate(1.5);
  expect(player.getSnapshot().rate).toBe(1.5);
  player.toggle(); await flush();
  expect(calls).toEqual(['rate 1.5', 'seek 0', 'play']);
});

test('a speed chosen while the preview is open goes straight to it', async () => {
  const player = make();
  player.toggle(); await flush(); calls.length = 0;
  player.setRate(0.5); await flush();
  expect(calls).toEqual(['rate 0.5']);
  expect(player.getSnapshot().rate).toBe(0.5);
});

test('a speed the preview cannot use is reported like any other preview error', async () => {
  const onError = vi.fn(); const player = make(onError);
  player.toggle(); await flush();
  const failure = new Error('no sound');
  vi.mocked(handle.setRate).mockRejectedValueOnce(failure);
  player.setRate(2); await flush();
  expect(onError).toHaveBeenCalledWith(failure);
});
