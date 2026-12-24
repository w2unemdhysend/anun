import { describe, expect, it } from 'vitest';
import { PLATE, SETS, wax } from './wax';

describe('candles on a post', () => {
  it('no two posts next to each other look alike, and no two candles on one', () => {
    expect(SETS.length).toBeGreaterThan(2);
    for (const set of SETS) {
      expect(new Set(set.map((c) => `${c.r},${c.h}`)).size).toBe(set.length);
      expect(new Set(set.map((c) => c.hue)).size).toBeGreaterThan(1);
      const tall = set.map((c) => c.h + (c.on ?? 0));
      expect(Math.max(...tall) / Math.min(...tall)).toBeGreaterThan(2);
    }
  });
  it('they all stand on the plate, beside and not inside each other', () => {
    for (const set of SETS) set.forEach((a, i) => {
      expect(Math.hypot(a.x, a.z) + a.r).toBeLessThanOrEqual(PLATE);
      // Higher than that, and they would stand in front of a portrait.
      expect(a.h + (a.on ?? 0)).toBeLessThanOrEqual(1.02);
      for (const b of set.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(a.r + b.r);
    });
  });
  it('wax runs down the side, and the top has melted into a bowl', () => {
    const { geometry, wicks } = wax(SETS[0]!, 24, 14);
    const [p, below] = [geometry.getAttribute('position'), geometry.getAttribute('aBelow')];
    const per = p.count / SETS[0]!.length;
    SETS[0]!.forEach((c, k) => {
      const at = Array.from({ length: per }, (_, i) => k * per + i);
      const far = at.map((i) => Math.hypot(p.getX(i) - c.x, p.getZ(i) - c.z));
      // It is not turned on a lathe: half way up the sides are uneven.
      const waist = at.filter((_, j) => far[j]! > c.r * 0.9 && far[j]! < c.r * 1.6).map((i) => Math.hypot(p.getX(i) - c.x, p.getZ(i) - c.z) / c.r);
      expect(Math.max(...waist) - Math.min(...waist)).toBeGreaterThan(0.08);
      const top = Math.max(...at.map((i) => p.getY(i)));
      const middle = at.filter((_, j) => far[j]! < c.r * 0.2).map((i) => p.getY(i));
      expect(Math.max(...middle)).toBeLessThan(top - 0.01);
      for (const i of at) expect(below.getX(i)).toBeGreaterThan(0);
    });
    expect(wicks).toHaveLength(SETS[0]!.length);
    for (let i = 0; i < p.count * 3; i++) expect(Number.isFinite(p.array[i]!)).toBe(true);
  });
});
