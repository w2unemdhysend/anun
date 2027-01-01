import { describe, expect, it } from 'vitest';
import { GAME_IDS } from '../games/cores';
import { LEAVES, MOST_SPARKS, STAKE } from '../games/vatra/progression/hubRelics';
import { packProfile, unpackProfile, type Bundle } from './bundle';
import { cleanProgress, earn, freshProgress, type Room } from './progress';

/** Table Sparks: every finished match leaves a few, and VATRA burns them. */
const table = (game: string): Room => ({ game, players: 4, humans: 1, hosting: true });

describe('sparks of the table', () => {
  it('leaves some after every match, and nothing after a round', () => {
    let p = freshProgress();
    p = earn(p, { round: { won: true } }, table('adun')).next;
    expect(p.sparks).toBe(0);
    p = earn(p, { match: { won: false, rules: [] } }, table('adun')).next;
    expect(p.sparks).toBe(LEAVES.adun);
    expect(p.sparks).toBeGreaterThanOrEqual(STAKE);
    p = earn(p, { match: { won: true, rules: [] } }, table('spygrid')).next;
    expect(p.sparks).toBe(LEAVES.adun! + LEAVES.spygrid!);
  });
  it('names only tables there are', () => {
    for (const id of Object.keys(LEAVES)) expect(GAME_IDS).toContain(id);
    expect(earn(freshProgress(), { match: { won: true, rules: [] } }, table('nowhere')).next.sparks).toBe(0);
    expect(earn(freshProgress(), { match: { won: true, rules: [] } }, table('constructor')).next.sparks).toBe(0);
  });
  it('never runs over', () => {
    let p = freshProgress();
    for (let i = 0; i < 60; i++) p = earn(p, { match: { won: false, rules: [] } }, table('adun')).next;
    expect(p.sparks).toBe(MOST_SPARKS);
  });
  it('opens an old record without loss, and keeps out what is no number', () => {
    const old = { xp: 500, coins: 40, stats: freshProgress().stats, medals: { ears: 1 } };
    expect(cleanProgress(old)).toEqual({ ...freshProgress(), xp: 500, coins: 40, medals: { ears: 1 }, sparks: 0 });
    for (const sparks of ['7', -4, NaN, null, {}]) expect(cleanProgress({ ...old, sparks }).sparks).toBe(0);
    expect(cleanProgress({ ...old, sparks: 7.9 }).sparks).toBe(7);
    expect(cleanProgress({ ...old, sparks: 1e9 }).sparks).toBe(MOST_SPARKS);
  });
  it('goes along in the file of a profile', () => {
    const progress = { ...freshProgress(), sparks: 12 };
    const bundle = { progress, identity: null, owned: [], picture: null, cover: null, stickers: [] } as unknown as Bundle;
    const back = unpackProfile(packProfile(bundle));
    expect(back.progress.sparks).toBe(12);
  });
});
