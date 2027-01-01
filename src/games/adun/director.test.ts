import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Arena } from '../../scene/arena';
import { createMatch, viewFor } from './engine';

// Lettering over the table: nothing here waits for it.
vi.mock('../../ui/fx', () => ({ banner() {}, clearFx() {} }));

/** A page that can be hidden, and a table whose time stands still, as it does without frames. */
const page = Object.assign(new EventTarget(), { hidden: false, documentElement: { dataset: {}, style: { setProperty() {} } } });
const waits: Array<() => void> = [];
const pause = (): Promise<void> => new Promise((done) => waits.push(done));
const table = new Proxy({} as Record<string | symbol, unknown>, {
  get: (own, key) => {
    if (key in own) return own[key];
    if (key === 'finish') return () => waits.splice(0).forEach((done) => done());
    if (key === 'hands') return [[], []];
    if (key === 'reaction') return { load() {} };
    if (key === 'ring') return { visible() {}, setDir() {} };
    if (key === 'wait' || key === 'fly') return pause;
    return () => {};
  },
  set: (own, key, value) => ((own[key] = value), true),
}) as unknown as Arena;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('document', page);
  vi.stubGlobal('window', new EventTarget());
});
afterEach(() => {
  page.hidden = false;
  waits.length = 0;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('a page hidden in the middle of a move still arrives at the state the move led to', async () => {
  const { Director } = await import('./director');
  const { hud } = await import('./state');
  const view = viewFor(createMatch({ players: 2, seed: 7 }).state, 0);
  const director = new Director(table);
  director.push({ seq: 1, view, events: [], left: null, at: 0, resync: true });
  await vi.advanceTimersByTimeAsync(0);
  expect(hud.value?.settled).toBe(true);

  director.push({ seq: 2, view: { ...view, drawCount: view.drawCount - 1 }, events: [{ t: 'reverse', dir: -1 }], left: null, at: 0, resync: false });
  await vi.advanceTimersByTimeAsync(5000);
  expect(hud.value?.settled).toBe(false);

  page.hidden = true;
  page.dispatchEvent(new Event('visibilitychange'));
  await vi.advanceTimersByTimeAsync(5000);
  expect(hud.value?.settled).toBe(true);
  expect(hud.value?.pile).toBe(view.drawCount - 1);
  director.dispose();
});
