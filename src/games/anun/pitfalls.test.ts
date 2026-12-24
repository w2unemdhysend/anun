import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnunDriver } from './driver';
import { applyAction, cardId, createMatch, DEFAULT_RULES, DRAW2, SKIP, WILD, WILD4, type Action, type GameEvent, type GameState, type Rules } from './engine';

/**
 * What the patch notes of official card games had to repair over the years: matches that stop when somebody does nothing,
 * leaves or goes out on a special card, clocks that can be cheated, draws of no cards, cards left over from the last deal, two
 * winners. Here whole matches are played with nobody at the keys, and after every move the table has to be in order.
 */

let state: GameState;
let log: GameEvent[][];
let seats: { bot: 'chill' | 'smart' | 'ruthless' | null; online: boolean }[];
let deadline: number | null;
let driver: AnunDriver;

const everyCard = (s: GameState): number[] => [...s.draw, ...s.discard, ...s.seats.flatMap((x) => x.hand)].sort((a, b) => a - b);
let deck: string;

function inOrder(events: GameEvent[]): void {
  expect(everyCard(state).join()).toBe(deck);
  for (const e of events) if (e.t === 'draw') expect(e.count).toBeGreaterThan(0);
  const ends = events.filter((e) => e.t === 'roundEnd');
  expect(ends.length).toBeLessThanOrEqual(1);
  const over = state.phase === 'roundEnd' || state.phase === 'matchEnd';
  // Whoever has no cards has won, and nobody else has.
  const out = state.seats.flatMap((s, i) => (s.hand.length ? [] : [i]));
  if (over) expect(out.length).toBeLessThanOrEqual(1);
  else expect(out).toEqual([]);
  if (over && state.result!.reason === 'out') expect(out).toEqual([state.result!.winner]);
  // Once it is over nobody gets the turn any more.
  if (ends.length) expect(events.slice(events.indexOf(ends[0]!)).some((e) => e.t === 'turn')).toBe(false);
  if (state.stack) expect(state.phase).toBe('play');
}

function act(action: Action): string | null {
  const r = applyAction(state, action);
  if ('error' in r) return r.error;
  ({ state } = r);
  log.push(r.events);
  inOrder(r.events);
  driver.update();
  return null;
}

function start(players: number, rules: Partial<Rules>, seed: number, who: (i: number) => (typeof seats)[number] = () => ({ bot: null, online: true })): void {
  const m = createMatch({ players, rules: { ...DEFAULT_RULES, ...rules }, seed });
  ({ state } = m);
  log = [m.events];
  deck = everyCard(state).join();
  seats = Array.from({ length: players }, (_, i) => who(i));
  driver = new AnunDriver({
    get state() {
      return state;
    },
    get seats() {
      return seats as never;
    },
    wait: 0,
    setDeadline: (at) => void (deadline = at),
    act,
  });
  driver.update();
}

/** Lets time pass until the match is over or has had `most` moves. It must never stand still on the way. */
function watch(most: number, each = (): void => {}): void {
  let moves = log.length;
  for (let quiet = 0; state.phase !== 'matchEnd' && log.length < most; ) {
    vi.advanceTimersByTime(1000);
    each();
    quiet = log.length > moves ? 0 : quiet + 1;
    moves = log.length;
    if (quiet > 30) throw new Error(`stands still in ${state.phase}, turn ${state.turn}, stack ${state.stack}`);
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  // The same matches every time.
  let n = 20260;
  vi.spyOn(Math, 'random').mockImplementation(() => (n = (n * 16807) % 2147483647) / 2147483647);
});
afterEach(() => {
  driver.stop();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const HOUSES: [string, Partial<Rules>][] = [
  ['plain rules', { stacking: 'off', bluffing: false }],
  ['every house rule', { stacking: 'progressive', sevenZero: true, jumpIn: true, drawToMatch: true, forcePlay: true, bluffing: true }],
  ['forced cards and stacks of the same kind', { stacking: 'same', forcePlay: true, sevenZero: true }],
];

describe('a match goes on to its end', () => {
  // With Force Play a table of sleepers plays what it draws, so it goes on and on. But it goes on.
  it.each(HOUSES)('or at least goes on when everybody has fallen asleep: %s', (_, rules) => {
    for (const [players, seed] of [[2, 1], [3, 2], [5, 3], [12, 4]] as const) {
      start(players, { ...rules, timer: 10 }, seed);
      watch(400);
      if (!rules.forcePlay) expect(state.phase).toBe('matchEnd');
      driver.stop();
    }
  });

  it.each(HOUSES)('when half of the table drops out and comes back all the time: %s', (_, rules) => {
    for (const seed of [11, 12, 13]) {
      start(4, { ...rules, timer: 10 }, seed, (i) => ({ bot: i < 2 ? 'smart' : null, online: true }));
      let n = seed;
      watch(3000, () => {
        n = (n * 16807) % 2147483647;
        if (n % 5) return;
        const seat = seats[2 + (n % 2)]!;
        seat.online = !seat.online;
        driver.update();
      });
      expect(state.phase).toBe('matchEnd');
      driver.stop();
    }
  });

  it('over several rounds to 500 points, and every round starts with a full deck and seven cards each', () => {
    start(4, { format: 'classic', stacking: 'progressive', sevenZero: true, jumpIn: true }, 5, () => ({ bot: 'smart', online: true }));
    watch(5000);
    expect(state.phase).toBe('matchEnd');
    const deals = log.flat().filter((e) => e.t === 'deal');
    expect(deals.length).toBeGreaterThan(1);
    expect(log.flat().filter((e) => e.t === 'matchEnd')).toHaveLength(1);
  });
});

describe('the last card', () => {
  const last = (card: number, rules: Partial<Rules> = {}): GameEvent[] => {
    start(3, { timer: 10, ...rules }, 7);
    const spare = [...state.draw, ...state.seats.flatMap((s) => s.hand)].filter((id) => id !== card && id !== state.discard[0]);
    state.seats[0]!.hand = [card];
    state.seats[0]!.called = true;
    state.seats[1]!.hand = [cardId(0, DRAW2, 1), cardId(null, WILD4, 1)].filter((id) => id !== card);
    state.seats[2]!.hand = spare.filter((id) => !state.seats[1]!.hand.includes(id)).slice(0, 4);
    const held = new Set([card, ...state.seats.flatMap((s) => s.hand), ...state.discard]);
    state.draw = JSON.parse(`[${deck}]`).filter((id: number) => !held.has(id));
    Object.assign(state, { turn: 0, phase: 'play', color: 0, stack: 0, stackRank: 0, wild4: null, dir: 1 });
    expect(act({ type: 'play', seat: 0, card, color: 1, target: 1 })).toBeNull();
    return log[log.length - 1]!;
  };

  it.each([
    ['a skip', cardId(0, SKIP), {}],
    ['a wild card', cardId(null, WILD), {}],
    ['a seven under 7-0', cardId(0, 7), { sevenZero: true }],
    ['a zero under 7-0', cardId(0, 0), { sevenZero: true }],
  ] as const)('%s wins at once', (_, card, rules) => {
    last(card, rules);
    expect(state.phase).toBe('matchEnd');
    expect(state.result!.winner).toBe(0);
  });

  it.each([
    ['+2', cardId(0, DRAW2), 2],
    ['Wild +4', cardId(null, WILD4), 4],
  ] as const)('%s wins, too, and the next player still takes the cards although they hold an answer', (_, card, n) => {
    const events = last(card);
    expect(state.phase).toBe('matchEnd');
    expect(state.result!.winner).toBe(0);
    expect(events).toContainEqual(expect.objectContaining({ t: 'draw', seat: 1, count: n, reason: 'final' }));
  });
});

describe('the clock', () => {
  /** The opening card has had its effect, and somebody may simply play. */
  const settle = (): void => {
    for (let i = 0; i < 40 && (state.phase !== 'play' || state.stack); i++) vi.advanceTimersByTime(1000);
    expect([state.phase, state.stack]).toEqual(['play', 0]);
  };

  it('cannot be wound up again by calls, catches and refused moves', () => {
    start(3, { timer: 10 }, 21);
    settle();
    const { turn } = state;
    const end = deadline;
    expect(end).not.toBeNull();
    for (let i = 0; i < 8; i++) {
      vi.advanceTimersByTime(1000);
      for (let seat = 0; seat < 3; seat++) {
        act({ type: 'anun', seat });
        act({ type: 'catch', seat, target: (seat + 1) % 3 });
        act({ type: 'pass', seat });
        act({ type: 'challenge', seat });
      }
      driver.update();
      expect(state.turn).toBe(turn);
      expect(deadline).toBe(end);
    }
    vi.advanceTimersByTime(3000);
    expect(state.turn !== turn || state.phase === 'drawn').toBe(true);
  });

  it('lands a stack that nobody answers, whoever it is aimed at', () => {
    start(4, { timer: 10, stacking: 'progressive' }, 22);
    settle();
    const { turn } = state;
    const victim = (turn + state.dir + 4) % 4;
    const two = [cardId(state.color, DRAW2, 0), cardId(state.color, DRAW2, 1)];
    // Both of them move into the two hands, in exchange for something else.
    two.forEach((id, i) => {
      const to = state.seats[[turn, victim][i]!]!.hand;
      const from = [state.draw, ...state.seats.map((s) => s.hand), state.discard].find((pile) => pile.includes(id))!;
      const spare = to.findIndex((x) => !two.includes(x));
      from[from.indexOf(id)] = to[spare]!;
      to[spare] = id;
    });
    expect(state.seats[victim]!.hand).toContain(two[1]);
    expect(act({ type: 'play', seat: turn, card: two[0]! })).toBeNull();
    expect(state.stack).toBe(2);
    const before = state.seats[victim]!.hand.length;
    vi.advanceTimersByTime(12000);
    expect(state.stack).toBe(0);
    expect(state.seats[victim]!.hand).toHaveLength(before + 2);
  });
});
