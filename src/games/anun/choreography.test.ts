import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Arena } from '../../scene/arena';
import { solveLayout } from '../../scene/layout';
import { PerspectiveCamera } from 'three';
import { cardId, createMatch, DRAW2, REVERSE, SKIP, sortHand, viewFor, WILD, WILD4, type GameEvent, type PlayerView } from './engine';
import { BLITZ_PACE } from './blitz';
import { eventsSeconds, eventSeconds } from './timing';

/** Words and flat pictures over the table. */
const words = vi.hoisted(() => [] as string[]);
vi.mock('../../ui/fx', () => Object.fromEntries(['banner', 'clearFx', 'stamp', 'floatText', 'bolt', 'wheel', 'dim', 'verdict'].map((k) => [k, () => void (k !== 'clearFx' && words.push(k))])));
vi.mock('../../audio/sfx', () => ({ sfx: new Proxy({}, { get: () => () => {} }) }));

/** A table that keeps time and writes down what it was asked to do, but moves nothing. */
const calls: { what: string; with: unknown[]; at: number }[] = [];
const last = (sec: number): Promise<void> => new Promise((done) => setTimeout(done, (sec * 1000) / (table.timeScale || 1)));
const seen = (what: string) => calls.filter((c) => c.what === what);
const layout = solveLayout(new PerspectiveCamera(), 1280, 720, 3);
const lasting: Record<string, (...a: never[]) => Promise<unknown>> = {
  wait: (sec: number) => last(sec),
  riffle: (sec: number) => last(sec),
  gather: (_: number[], sec: number) => last(sec),
  drawTo: (_: number, __: number, o: { delay?: number; dur?: number } = {}) => last((o.delay ?? 0) + (o.dur ?? 0.42)),
  throwCard: (_: number, __: number, o: { dur?: number } = {}) => last(o.dur ?? 0.42),
  openCard: () => last(0.62),
  moveHands: () => last(1.1),
  reshuffle: () => last(0.7),
};
let standing = '';
let signs = true;
const table = new Proxy({} as Record<string | symbol, unknown>, {
  get: (own, key) => {
    if (key in own) return own[key];
    if (key === 'timeScale') return 1;
    if (key === 'solid') return signs;
    if (key === 'layout') return layout;
    if (key === 'hands') return [[], [], [], []];
    if (key === 'reaction') return { load() {} };
    if (key === 'particles') return { emit() {} };
    if (key === 'callout') return { play: (...a: unknown[]) => void calls.push({ what: 'word', with: a, at: Date.now() }) };
    if (key === 'ring') return { visible() {}, setDir() {} };
    return (...a: never[]) => {
      calls.push({ what: String(key), with: a, at: Date.now() });
      if (key === 'sign') standing = a[0]!;
      // Only what stands over the pile can be sent.
      if (key === 'send') return a[0] === standing && !!(standing = ' ');
      if (key === 'wheel' || key === 'sign') return signs;
      if (key === 'toScreen' || key === 'seatPoint') return { x: 0, y: 0, z: 0 };
      return lasting[String(key)]?.(...a);
    };
  },
  set: (own, key, value) => ((own[key] = value), true),
}) as unknown as Arena;

const page = Object.assign(new EventTarget(), { hidden: false, documentElement: { dataset: {}, style: { setProperty() {} } } });
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('document', page);
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('innerWidth', 1280);
  vi.stubGlobal('innerHeight', 720);
  calls.length = 0;
  standing = '';
  signs = true;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Plays some events for the player in seat 0 of four, and says how long it took. */
async function play(events: GameEvent[], patch: Partial<PlayerView> = {}, turn = 0): Promise<number> {
  const { Director } = await import('./director');
  const { hud } = await import('./state');
  const { layout: shown } = await import('../../app/state');
  shown.value = layout;
  const view = { ...viewFor(createMatch({ players: 4, seed: 7 }).state, 0), ...patch };
  const director = new Director(table);
  director.push({ seq: 1, view: { ...view, turn }, events: [], left: null, at: 0, resync: true });
  await vi.advanceTimersByTimeAsync(0);
  calls.length = words.length = 0;
  const from = Date.now();
  director.push({ seq: 2, view, events, left: null, at: 0, resync: false });
  for (let i = 0; i < 1000 && !hud.value?.settled; i++) await vi.advanceTimersByTimeAsync(10);
  // A move without any animation settles at once.
  await vi.advanceTimersByTimeAsync(0);
  const took = (Date.now() - from) / 1000;
  director.dispose();
  return took;
}

describe('what a move looks like', () => {
  it('my cards come as they were dealt and are put in order only when all of them are here', async () => {
    const hand = [cardId(3, 5), cardId(0, 9), cardId(null, WILD), cardId(0, 1), cardId(2, 2), cardId(1, 7), cardId(0, 3)];
    await play([{ t: 'deal', dealer: 3, each: 7 }], { hand });
    const mine = seen('drawTo').filter((c) => c.with[0] === 0);
    expect(mine.map((c) => c.with[1])).toEqual(hand);
    const [gather] = seen('gather');
    expect(gather!.with[0]).toEqual(sortHand(hand));
    expect(gather!.at).toBeGreaterThan(Math.max(...seen('drawTo').map((c) => c.at)));
    expect(seen('riffle')[0]!.at).toBeLessThan(Math.min(...seen('drawTo').map((c) => c.at)));
  });

  it('cards that the opening card made me draw are not in my hand yet', async () => {
    const hand = [cardId(3, 5), cardId(0, 9), cardId(2, 2), cardId(1, 7), cardId(0, 3), cardId(0, 5), cardId(1, 1), cardId(2, 8), cardId(2, 9)];
    await play([{ t: 'deal', dealer: 3, each: 7 }, { t: 'open', card: cardId(1, DRAW2) }, { t: 'draw', seat: 0, count: 2, reason: 'opening', cards: hand.slice(7) }], { hand });
    expect(seen('gather')[0]!.with[0]).toEqual(sortHand(hand.slice(0, 7)));
  });

  it('a skip rises from its card, flies to whoever it stops, and only then their hand turns grey', async () => {
    await play([{ t: 'play', seat: 0, card: cardId(1, SKIP), left: 5, jump: false, stack: 0 }, { t: 'skip', seat: 1 }, { t: 'turn', seat: 2 }]);
    expect(seen('sign')[0]!.with).toEqual(['skip', 1]);
    const [sent] = seen('send');
    expect(sent!.with.slice(0, 2)).toEqual(['skip', 1]);
    expect(seen('numb')[0]!.with[0]).toBe(1);
    expect(seen('numb')[0]!.at).toBeGreaterThan(sent!.at);
  });

  it('the shout is heard once the card is down, looks as its player chose, and comes before what the card does', async () => {
    await play([{ t: 'play', seat: 1, card: cardId(1, SKIP), left: 1, jump: false, stack: 0 }, { t: 'anun', seat: 1 }, { t: 'skip', seat: 2 }, { t: 'turn', seat: 3 }]);
    const [thrown, word, sent] = [seen('throwCard')[0]!, seen('word')[0]!, seen('send')[0]!];
    expect(word.at).toBeGreaterThan(thrown.at + 200);
    expect(sent.at - word.at).toBeGreaterThan(700);
    expect(word.with[0]).toBe('mix');
    expect(Number.isInteger(word.with[1])).toBe(true);
  });

  it('a penalty that was taken stops its victim at once: no second sign has to fly for that', async () => {
    await play([{ t: 'draw', seat: 1, count: 2, reason: 'penalty' }, { t: 'skip', seat: 1 }, { t: 'turn', seat: 2 }]);
    expect(seen('sign').map((c) => c.with[0])).toEqual(['+2']);
    expect(seen('numb')[0]!.with[0]).toBe(1);
  });

  it.each([
    ['penalty', 6],
    ['caught', 2],
    ['final', 4],
  ] as const)('whoever takes cards for a %s sees the number come for them', async (reason, count) => {
    await play([{ t: 'draw', seat: 3, count, reason }]);
    expect(seen('sign')[0]!.with[0]).toBe(`+${count}`);
    expect(seen('send').some((c) => c.with[0] === `+${count}` && c.with[1] === 3)).toBe(true);
  });

  it('an ordinary draw is nobody’s business: no sign', async () => {
    await play([{ t: 'draw', seat: 3, count: 1, reason: 'turn' }, { t: 'keep', seat: 3 }]);
    expect(seen('sign')).toEqual([]);
  });

  it('+4 shows its colour first and its number after that, in the colour that was named', async () => {
    await play([{ t: 'play', seat: 1, card: cardId(null, WILD4), left: 3, jump: false, stack: 4 }, { t: 'color', seat: 1, color: 2, wild: true }, { t: 'turn', seat: 2 }]);
    expect(seen('sign')).toHaveLength(1);
    expect(seen('sign')[0]!.with).toEqual(['+4', 2, true]);
    expect(seen('wheel')[0]!.with[0]).toBe(2);
    expect(seen('sign')[0]!.at).toBeGreaterThan(seen('wheel')[0]!.at);
  });

  it('nothing written covers what the table itself shows: a new colour and a new direction', async () => {
    const wild: GameEvent[] = [{ t: 'play', seat: 1, card: cardId(null, WILD), left: 3, jump: false, stack: 0 }, { t: 'color', seat: 1, color: 2, wild: true }, { t: 'turn', seat: 2 }];
    const turned: GameEvent[] = [{ t: 'play', seat: 1, card: cardId(0, REVERSE), left: 3, jump: false, stack: 0 }, { t: 'reverse', dir: -1 }, { t: 'turn', seat: 0 }];
    await play(wild);
    expect(words).toEqual([]);
    await play(turned);
    expect(words).toEqual([]);
    // The cheapest preset has no signs, so there it is still said in words.
    signs = false;
    await play(wild);
    expect(words).toEqual(['wheel', 'banner']);
    await play(turned);
    expect(words).toEqual(['banner']);
  });

  it('a growing penalty shows the sum', async () => {
    await play([{ t: 'play', seat: 1, card: cardId(3, DRAW2), left: 3, jump: false, stack: 6 }, { t: 'color', seat: 1, color: 3, wild: false }, { t: 'turn', seat: 2 }]);
    expect(seen('sign').map((c) => c.with)).toEqual([['+6', 3, true]]);
  });

  it('a penalty and a skip are said once: by the thing that flies over, with nothing flat on top of it', async () => {
    const taken: GameEvent[] = [{ t: 'draw', seat: 1, count: 2, reason: 'penalty' }, { t: 'skip', seat: 1 }, { t: 'turn', seat: 2 }];
    const stopped: GameEvent[] = [{ t: 'play', seat: 0, card: cardId(1, SKIP), left: 5, jump: false, stack: 0 }, { t: 'skip', seat: 1 }, { t: 'turn', seat: 2 }];
    await play(taken);
    expect(words).toEqual([]);
    await play(stopped);
    expect(words).toEqual([]);
    signs = false;
    await play(taken);
    expect(words).toEqual(['floatText', 'stamp']);
    await play(stopped);
    expect(words).toEqual(['stamp']);
  });

  it('whoever comes back in the middle of a penalty finds its sum standing there', async () => {
    await play([], { stack: 4, color: 1 });
    expect(seen('hold').at(-1)!.with).toEqual(['+4', 1]);
  });

  it('the deck calls only for somebody who has nothing to play', async () => {
    const asked = (): unknown => seen('beckon').at(-2)?.with[0];
    const red5 = cardId(0, 5);
    await play([{ t: 'turn', seat: 0 }], { turn: 0, me: 0, phase: 'play', stack: 0, color: 0, discard: [red5], hand: [cardId(1, 3), cardId(2, 7)] }, 3);
    expect(asked()).toBe(true);
    calls.length = 0;
    await play([{ t: 'turn', seat: 0 }], { turn: 0, me: 0, phase: 'play', stack: 0, color: 0, discard: [red5], hand: [cardId(0, 3), cardId(2, 7)] }, 3);
    expect(asked()).toBe(false);
    calls.length = 0;
    await play([{ t: 'turn', seat: 1 }], { turn: 1, me: 0, phase: 'play', stack: 0, color: 0, discard: [red5], hand: [cardId(1, 3)] }, 0);
    expect(asked()).toBe(false);
  });

  it('the spark runs from the last player to the next, the way the game runs, and not when the turn stays', async () => {
    await play([{ t: 'turn', seat: 1 }], { dir: 1 }, 0);
    expect(seen('pass')[0]!.with.slice(0, 3)).toEqual([0, 1, 1]);
    calls.length = 0;
    await play([{ t: 'reverse', dir: -1 }, { t: 'turn', seat: 3 }], { dir: -1 }, 0);
    expect(seen('pass')[0]!.with.slice(0, 3)).toEqual([0, 3, -1]);
    calls.length = 0;
    await play([{ t: 'turn', seat: 2 }], {}, 2);
    expect(seen('pass')).toEqual([]);
  });
});

/** Official patch notes of other card games are full of bots and timers that ran ahead of the picture. */
describe('the host waits at least as long as the picture takes', () => {
  const moves: [string, GameEvent[]][] = [
    ['a round opens', [{ t: 'deal', dealer: 1, each: 7 }, { t: 'open', card: cardId(1, SKIP) }, { t: 'skip', seat: 2 }, { t: 'turn', seat: 3 }]],
    ['a number', [{ t: 'play', seat: 1, card: cardId(0, 4), left: 3, jump: false, stack: 0 }, { t: 'turn', seat: 2 }]],
    ['a jump-in', [{ t: 'play', seat: 1, card: cardId(0, 4), left: 3, jump: true, stack: 0 }, { t: 'turn', seat: 2 }]],
    ['a skip', [{ t: 'play', seat: 1, card: cardId(0, SKIP), left: 3, jump: false, stack: 0 }, { t: 'skip', seat: 2 }, { t: 'turn', seat: 3 }]],
    ['a skip in another colour', [{ t: 'play', seat: 1, card: cardId(3, SKIP), left: 3, jump: false, stack: 0 }, { t: 'color', seat: 1, color: 3, wild: false }, { t: 'skip', seat: 2 }, { t: 'turn', seat: 3 }]],
    ['a reverse between two', [{ t: 'play', seat: 1, card: cardId(0, REVERSE), left: 3, jump: false, stack: 0 }, { t: 'reverse', dir: -1 }, { t: 'skip', seat: 0 }, { t: 'turn', seat: 1 }]],
    ['a wild card', [{ t: 'play', seat: 1, card: cardId(null, WILD), left: 3, jump: false, stack: 0 }, { t: 'color', seat: 1, color: 2, wild: true }, { t: 'turn', seat: 2 }]],
    ['+4 that hits at once', [{ t: 'play', seat: 1, card: cardId(null, WILD4), left: 3, jump: false, stack: 4 }, { t: 'color', seat: 1, color: 2, wild: true }, { t: 'draw', seat: 2, count: 4, reason: 'penalty' }, { t: 'skip', seat: 2 }, { t: 'turn', seat: 3 }]],
    ['a huge penalty', [{ t: 'draw', seat: 2, count: 30, reason: 'penalty' }, { t: 'skip', seat: 2 }, { t: 'turn', seat: 3 }]],
    ['a catch', [{ t: 'catch', by: 0, target: 1 }, { t: 'draw', seat: 1, count: 2, reason: 'caught' }]],
    ['a swap', [{ t: 'play', seat: 1, card: cardId(0, 7), left: 3, jump: false, stack: 0 }, { t: 'swap', a: 1, b: 3 }, { t: 'turn', seat: 2 }]],
  ];
  it.each(moves)('%s', async (_, events) => {
    const took = await play(events, {}, 1);
    expect(took).toBeLessThanOrEqual(eventsSeconds(events) + 0.02);
    // And nobody waits for nothing.
    expect(took).toBeGreaterThan(eventsSeconds(events) - 0.45);
  });

  it.each(moves)('%s in a blitz', async (_, events) => {
    const { rules } = viewFor(createMatch({ players: 4, seed: 7 }).state, 0);
    const took = await play(events, { rules: { ...rules, format: 'blitz' } }, 1);
    expect(took).toBeLessThanOrEqual(eventsSeconds(events) / BLITZ_PACE + 0.02);
    expect(took).toBeGreaterThan(eventsSeconds(events) / BLITZ_PACE - 0.45);
  });

  it('a deal takes no longer than it did before the hand was put in order in front of everybody', () => {
    expect(eventSeconds({ t: 'deal', dealer: 0, each: 7 })).toBeLessThanOrEqual(2.75);
  });
});
