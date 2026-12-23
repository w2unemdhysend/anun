import { describe, expect, it } from 'vitest';
import { DeedReader } from './deeds';
import { DEFAULT_RULES, DRAW2, rankOf, SKIP, WILD, WILD4, type GameEvent, type PlayerView, type Rules } from './engine';

const card = (rank: number): number => Array.from({ length: 108 }, (_, id) => id).find((id) => rankOf(id) === rank)!;
const view = (rules: Partial<Rules> = {}): PlayerView => ({ me: 1, rules: { ...DEFAULT_RULES, ...rules }, round: 1 }) as PlayerView;
const read = (r: DeedReader, events: GameEvent[], rules?: Partial<Rules>, resync = false) => r.read({ view: view(rules), events, resync });
const play = (seat: number, c: number, left: number, stack = 0, jump = false): GameEvent => ({ t: 'play', seat, card: c, left, jump, stack });
const end = (winner: number, gained: number): GameEvent => ({ t: 'roundEnd', result: { winner, reason: 'out', gained, rows: [] } });

describe('what counts for a player', () => {
  it('counts only their own moves', () => {
    const r = new DeedReader();
    const d = read(r, [play(0, card(WILD4), 5, 4), play(1, card(SKIP), 5), play(1, card(WILD4), 4, 4, true), { t: 'anun', seat: 2 }, { t: 'anun', seat: 1 }, { t: 'catch', by: 1, target: 0 }, { t: 'catch', by: 0, target: 1 }, { t: 'swap', a: 1, b: 2 }]);
    expect(d.add).toEqual({ actions: 2, wild4: 1, jumps: 1, shouts: 1, catches: 1, swaps: 1 });
  });

  it('measures a stack by what was aimed at them, passed on or taken', () => {
    const r = new DeedReader();
    expect(read(r, [play(1, card(DRAW2), 4, 10)]).peak).toEqual({ stack: 8 });
    expect(read(r, [play(1, card(DRAW2), 4, 2)]).peak?.stack).toBeUndefined();
    expect(read(r, [{ t: 'draw', seat: 1, count: 12, reason: 'penalty' }]).peak).toEqual({ stack: 12 });
    expect(read(r, [{ t: 'draw', seat: 0, count: 20, reason: 'penalty' }]).peak?.stack).toBeUndefined();
  });

  it('exposes a bluff only when their own challenge was right', () => {
    const r = new DeedReader();
    const challenge = (by: number, bluff: boolean): GameEvent => ({ t: 'challenge', by, target: 0, bluff, hand: [], against: 0, stack: 4 });
    expect(read(r, [challenge(1, true)]).add?.bluffs).toBe(1);
    expect(read(r, [challenge(1, false)]).add?.bluffs).toBeUndefined();
    expect(read(r, [challenge(2, true)]).add?.bluffs).toBeUndefined();
  });
});

describe('the end of a round and a match', () => {
  it('credits the winner with points, a wild finish and a round without drawing', () => {
    const r = new DeedReader();
    read(r, [{ t: 'deal', dealer: 0, each: 7 }]);
    const d = read(r, [play(1, card(WILD), 0), end(1, 160), { t: 'matchEnd', winner: 1 }], { jumpIn: true });
    expect(d).toMatchObject({ add: { points: 160, wildFinish: 1, cleanRounds: 1 }, peak: { bestRound: 160 }, round: { won: true }, match: { won: true } });
    expect(d.match!.rules).toEqual(['stacking', 'jumpIn', 'bluffing']);
  });

  it('gives a loser the match but not the points', () => {
    const d = read(new DeedReader(), [play(0, card(3), 0), end(0, 90), { t: 'matchEnd', winner: 0 }]);
    expect(d.add?.points).toBeUndefined();
    expect(d).toMatchObject({ round: { won: false }, match: { won: false } });
  });

  it('does not promise a clean round after a reload in the middle of it', () => {
    const r = new DeedReader();
    read(r, [{ t: 'deal', dealer: 0, each: 7 }]);
    read(r, [], {}, true);
    expect(read(r, [play(1, card(3), 0), end(1, 20)]).add?.cleanRounds).toBeUndefined();
  });
});
