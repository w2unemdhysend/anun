import { describe, expect, it } from 'vitest';
import type { PlayerView, ShownEntry } from '../../engine';
import { bestOf, gather } from './gather';

const meme = (round: number, by: number[], points = 0, s = 'a'): ShownEntry => ({ by, mine: false, round, meme: { tpl: 'drake', sheet: 'over', boxes: [{ s, x: 0.5, y: 0.5, w: 1, a: 0, z: 0.1, f: 'classic', c: '#ffffff', k: 'plain', al: 'c' }] }, vote: null, votes: [], verdict: null, points });
const at = (v: Partial<PlayerView>): PlayerView => ({ round: 1, step: 1, phase: 'write', entries: [], best: [], ...v }) as PlayerView;

describe('the memes of a match', () => {
  const one = [meme(1, [0]), meme(1, [1])];
  const two = [meme(2, [1]), meme(2, [0])];

  it('are gathered round by round', () => {
    const first = gather([], at({ phase: 'round', entries: one }));
    expect(first).toEqual(one);
    expect(gather(first, at({ phase: 'round', round: 2, entries: two }))).toEqual([...one, ...two]);
  });

  it('are not counted twice when a round is told again', () => {
    expect(gather(one, at({ phase: 'round', entries: one }))).toEqual(one);
  });

  it('stay the very same list while nothing happens', () => {
    expect(gather(one, at({ phase: 'show', round: 2 }))).toBe(one);
    const none: ShownEntry[] = [];
    expect(gather(none, at({}))).toBe(none);
  });

  it('are forgotten when a new match begins', () => {
    expect(gather(one, at({}))).toEqual([]);
    expect(gather(one, at({ round: 2 }))).toBe(one);
  });

  it('are completed with the best ones by somebody who has just come back', () => {
    const best = [meme(2, [1]), meme(1, [0])];
    expect(gather([], at({ phase: 'over', round: 2, best }))).toEqual([best[1], best[0]]);
    expect(gather([...one, ...two], at({ phase: 'over', round: 2, best }))).toHaveLength(4);
    // One author can have two memes in a round where they are passed on.
    expect(gather([meme(1, [0], 0, 'b')], at({ phase: 'over', best: [meme(1, [0])] }))).toHaveLength(2);
  });

  it('name the best one of a player, also when two have made it', () => {
    const list = [meme(1, [2, 0], 900), meme(1, [0, 1], 500)];
    expect(bestOf(list, 0)?.points).toBe(900);
    expect(bestOf(list, 1)?.points).toBe(500);
    expect(bestOf(list, 5)).toBeUndefined();
  });
});
