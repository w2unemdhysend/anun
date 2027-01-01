import { describe, expect, it } from 'vitest';
import { adun } from './adun/core';
import type { GameState as Cards } from './adun/engine';
import { memes } from './memes/core';
import type { GameState as Forge } from './memes/engine';
import { spygrid } from './spygrid/core';
import type { GameState as Spies } from './spygrid/engine';
import { placesOf } from './places';

describe('places at the end of a match', () => {
  it('are shared by equal scores, and the next one is skipped', () => {
    expect(placesOf([5, 9, 5, 1])).toEqual([2, 1, 2, 4]);
  });

  describe('in ADUN', () => {
    const match = (phase: Cards['phase'], format: Cards['rules']['format'], rows: [points: number, total: number][], winner: number) =>
      ({ ...adun.create({ players: rows.length, rules: { ...adun.defaultRules, format }, seed: 1 }).state, phase, result: { winner, reason: 'out', gained: 40, rows: rows.map(([points, total], seat) => ({ seat, cards: [], points, total })) } }) as Cards;

    it('come out with the match, not with a round', () => {
      expect(adun.result!(adun.create({ players: 3, rules: adun.defaultRules, seed: 1 }).state)).toBeNull();
      expect(adun.result!(match('roundEnd', 'classic', [[0, 90], [40, 0]], 0))).toBeNull();
    });
    it('follow the cards that are left in a short match', () => {
      expect(adun.result!(match('matchEnd', 'quick', [[12, 0], [0, 40], [3, 0], [12, 0]], 1))).toEqual({ places: [3, 1, 2, 3] });
      // The winner of a stalemate still holds cards, and somebody else may hold as few.
      expect(adun.result!(match('matchEnd', 'quick', [[5, 0], [5, 40]], 1))).toEqual({ places: [2, 1] });
    });
    it('follow the points in a long one', () => {
      expect(adun.result!(match('matchEnd', 'classic', [[12, 120], [0, 510], [3, 340]], 1))).toEqual({ places: [3, 1, 2] });
    });
  });

  describe('in SpyGrid', () => {
    const roles = ['c0', 'a0', 'c1', 'a1', null] as const;
    const start = (mode: Spies['rules']['mode'], list: readonly (string | null)[] = roles) => spygrid.create({ players: list.length, rules: { ...spygrid.defaultRules, mode }, seed: 3, roles: list }).state;

    it('belong to teams, and spectators have none', () => {
      expect(spygrid.result!(start('duel'))).toBeNull();
      expect(spygrid.result!({ ...start('duel'), phase: 'over', outcome: { winner: 1, reason: 'words' } })).toEqual({ places: [2, 2, 1, 1, null] });
    });
    it('put a team that is out behind one that is still searching', () => {
      const s = start('trio', ['c0', 'a0', 'c1', 'a1', 'c2', 'a2']);
      expect(spygrid.result!({ ...s, phase: 'over', out: [true, false, false], outcome: { winner: 2, reason: 'words' } })).toEqual({ places: [3, 3, 2, 2, 1, 1] });
    });
    it('are the first for everybody, or for nobody, where all play together', () => {
      const s = start('coop', ['c0', 'a0', 'a0']);
      expect(spygrid.result!({ ...s, phase: 'over', outcome: { winner: 0, reason: 'words' } })).toEqual({ places: [1, 1, 1] });
      expect(spygrid.result!({ ...s, phase: 'over', outcome: { winner: null, reason: 'turns' } })).toEqual({ places: [2, 2, 2] });
    });
  });

  describe('in MemeForge', () => {
    const over = (mode: Forge['rules']['mode'], scores: number[]): Forge => ({ ...memes.create({ players: scores.length, rules: { ...memes.defaultRules, mode }, seed: 1 }).state, phase: 'over', scores });

    it('follow the points', () => {
      expect(memes.result!(memes.create({ players: 3, rules: memes.defaultRules, seed: 1 }).state)).toBeNull();
      expect(memes.result!(over(memes.defaultRules.mode, [300, 900, 300]))).toEqual({ places: [2, 1, 2] });
    });
    it('do not exist without marks, or where nobody has got any', () => {
      expect(memes.result!(over('relax', [0, 0, 0]))).toEqual({ places: null });
      expect(memes.result!(over(memes.defaultRules.mode, [0, 0, 0]))).toEqual({ places: null });
    });
  });
});
