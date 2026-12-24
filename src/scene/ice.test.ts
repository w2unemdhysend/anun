import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { cluster, CRUST, crust, GLINT } from './ice';

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};
const glint = new Function('t', 'smoothstep', `return ${GLINT}`) as (t: number, s: typeof smooth) => number;
const cover = new Function('d', 'n', 'smoothstep', `return ${CRUST}`) as (d: number, n: number, s: typeof smooth) => number;

describe('a glint on a crystal', () => {
  it('swells and fades, and is never switched on or off', () => {
    let [most, last] = [0, glint(0, smooth)];
    expect(last).toBeCloseTo(0);
    expect(glint(1, smooth)).toBeCloseTo(0);
    // One frame is about 1/400 of its life.
    for (let t = 0; t <= 1; t += 1 / 400) {
      const now = glint(t, smooth);
      expect(Math.abs(now - last)).toBeLessThan(0.06);
      [most, last] = [Math.max(most, now), now];
    }
    expect(most).toBeGreaterThan(0.9);
  });
  it('is rare: most of the time there is none', () => {
    const n = Array.from({ length: 1000 }, (_, i) => glint(i / 1000, smooth)).filter((v) => v > 0.05).length;
    expect(n).toBeLessThan(300);
  });
});

describe('where crystals stand', () => {
  it('ice covers the stone at their feet and runs out without an edge, whatever the noise says', () => {
    for (const n of [0, 0.5, 1]) {
      expect(cover(0, n, smooth)).toBeGreaterThan(0.85);
      expect(cover(1, n, smooth)).toBeCloseTo(0);
      for (let d = 0; d < 1; d += 0.01) expect(cover(d, n, smooth) - cover(d + 0.01, n, smooth)).toBeLessThan(0.09);
    }
  });
  it('a crust of ice rises from the ground around every one of them', () => {
    const at = new Vector3(4, -2.6, -3);
    const pieces = cluster(at, 1, 3.5);
    const g = crust();
    const p = g.getAttribute('position');
    const far = Math.max(...Array.from({ length: p.count }, (_, i) => Math.hypot(p.getX(i), p.getZ(i))));
    // It starts below the stone, so there is no gap, and reaches further than the outermost piece.
    expect(Math.min(...Array.from({ length: p.count }, (_, i) => p.getY(i)))).toBeLessThan(0);
    for (const { p: q } of pieces) expect(Math.hypot(q.x - at.x, q.z - at.z)).toBeLessThan(far);
  });
});
