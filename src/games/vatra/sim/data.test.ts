import { describe, expect, it } from 'vitest';
import { BOONS, CHARMS, CLASSES, CRAFTS, FOES, NIGHT, type GiftId } from '../types';
import { crowdOf, foeStats, GIFTS, HEROES, income, needOf, RUSHES, CHAMPIONS, statsOf, thinOf, waveAt, type Stats } from './data';

describe('gifts', () => {
  it('has all of them: five levels for boons and charms, four for the crafts of one class', () => {
    for (const id of [...BOONS, ...CHARMS]) expect(GIFTS[id]).toMatchObject({ max: 5 });
    for (const cls of CLASSES) for (const id of CRAFTS[cls]) expect(GIFTS[id]).toMatchObject({ max: 4, of: cls });
    expect(Object.keys(GIFTS)).toHaveLength(BOONS.length + CHARMS.length + 16);
  });

  it('makes a hero better from the first level on, and more so with every level', () => {
    // What a boon changes, and which way.
    const does: Partial<Record<GiftId, [keyof Stats, 1 | -1]>> = {
      might: ['might', 1], haste: ['haste', 1], swift: ['speed', 1], crit: ['crit', 1], cruelty: ['cruelty', 1], vigor: ['hp', 1], mend: ['mend', 1],
      reach: ['size', 1], pull: ['pull', 1], guard: ['guard', -1], wisdom: ['wisdom', 1], breath: ['wait', -1], lantern: ['light', 1],
    };
    for (const id of BOONS) {
      const [what, way] = does[id]!;
      for (const cls of CLASSES) {
        const at = [0, 1, 2, 3, 4, 5].map((level) => statsOf(cls, level ? { [id]: level } : {})[what]);
        for (let i = 1; i < at.length; i++) expect((at[i]! - at[i - 1]!) * way, `${cls} ${id} ${i}`).toBeGreaterThan(0);
        if (at[0]) expect(Math.abs(at[1]! / at[0] - 1), `${cls} ${id}`).toBeGreaterThanOrEqual(0.05);
      }
    }
  });
});

describe('the night', () => {
  it('sends more and tougher dead as time goes on', () => {
    for (let t = 60; t < NIGHT; t += 60) expect(waveAt(t).rate).toBeGreaterThanOrEqual(waveAt(t - 60).rate);
    for (const kind of FOES.slice(0, 5)) for (let rank = 1; rank < 4; rank++) {
      expect(foeStats(kind, rank, false, 0, 1).hp).toBeGreaterThan(foeStats(kind, rank - 1, false, 0, 1).hp);
      expect(foeStats(kind, rank, false, 0, 1).damage).toBeGreaterThan(foeStats(kind, rank - 1, false, 0, 1).damage);
    }
    expect(foeStats('bones', 0, false, 0, 4).hp).toBeGreaterThan(foeStats('bones', 0, false, 0, 1).hp);
    expect(crowdOf(4).rate).toBeGreaterThan(2);
  });

  it('has a champion every two to three minutes', () => {
    const times = CHAMPIONS.map((c) => c.at);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    times.forEach((at, i) => expect(at - (times[i - 1] ?? 0)).toBeLessThanOrEqual(180));
    expect(NIGHT - times.at(-1)!).toBeLessThan(180);
    expect(RUSHES.every((r) => r.at < NIGHT)).toBe(true);
  });

  it('brings a run that goes well to level 42 at 16:42 and to 50 at dawn', () => {
    const levelAt = (end: number): number => {
      let [level, xp] = [1, 0];
      for (let t = 0; t < end; t++) for (xp += income(t); xp >= needOf(level); level++) xp -= needOf(level);
      return level;
    };
    expect(levelAt(16 * 60 + 42)).toBeGreaterThanOrEqual(41);
    expect(levelAt(16 * 60 + 42)).toBeLessThanOrEqual(43);
    expect(levelAt(NIGHT)).toBeGreaterThanOrEqual(49);
    expect(levelAt(NIGHT)).toBeLessThanOrEqual(51);
    // The first gift comes soon.
    expect(levelAt(15)).toBeGreaterThanOrEqual(2);
  });

  it('gives weak devices fewer dead, but just as many souls', () => {
    const [all, few] = [thinOf(420, 4), thinOf(120, 4)];
    expect(all).toBe(1);
    expect(few).toBeCloseTo(120 / 420);
    expect(thinOf(420, 1)).toBe(1);
  });

  it('knows four different heroes', () => {
    expect(HEROES.warrior.hp).toBe(150);
    expect(HEROES.warlock.hp).toBe(85);
    expect(HEROES.ranger.hp).toBe(95);
    expect(HEROES.cleric.hp).toBe(110);
    expect(HEROES.ranger.speed).toBeGreaterThan(HEROES.warrior.speed);
  });
});
