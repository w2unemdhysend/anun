import { describe, expect, it } from 'vitest';
import { BRAZIERS, HALL, HEARTH, PILLARS } from '../types';
import { BODY, settle, walk } from './walk';

const far = (at: { x: number; z: number }, x: number, z: number): number => Math.hypot(at.x - x, at.z - z);

describe('walking', () => {
  it('goes as far as the speed allows, and not faster aslant', () => {
    const at = { x: 5, z: 0 };
    walk(at, 1, 1, 5, 0.1);
    expect(far(at, 5, 0)).toBeCloseTo(0.5);
    walk(at, 0.5, 0, 5, 0.1);
    expect(far(at, 5 + Math.SQRT1_2 / 2, Math.SQRT1_2 / 2)).toBeCloseTo(0.25);
  });

  it('stays inside of the hall', () => {
    const at = { x: 30, z: 4 };
    for (let i = 0; i < 200; i++) walk(at, 1, 0.1, 6, 1 / 60);
    expect(Math.hypot(at.x, at.z)).toBeLessThanOrEqual(HALL - BODY + 1e-6);
    expect(at.x).toBeGreaterThan(30);
  });

  it('never ends up in a column, a brazier or the fire, and slides around them', () => {
    const round: [number, number, number][] = [...PILLARS.map(([x, z, r]): [number, number, number] => [x, z, r]), ...BRAZIERS.map(([x, z]): [number, number, number] => [x, z, 0.7]), [0, 0, HEARTH]];
    for (const [x, z, r] of round) {
      const at = { x: x - 4, z: z + 0.05 };
      if (Math.hypot(at.x, at.z) > HALL - 1) continue;
      for (let i = 0; i < 150; i++) {
        walk(at, 1, 0, 5, 1 / 60);
        expect(far(at, x, z)).toBeGreaterThanOrEqual(r + BODY - 1e-6);
      }
      expect(at.x, `${x} ${z}`).toBeGreaterThan(x);
    }
  });

  it('puts one who stands where nobody can stand beside it, and says how far that was', () => {
    const at = { x: 0, z: 0.001 };
    expect(settle(at)).toBeGreaterThan(1);
    expect(Math.hypot(at.x, at.z)).toBeCloseTo(HEARTH + BODY);
    expect(settle(at)).toBeCloseTo(0);
    const lost = { x: 0, z: 0 };
    settle(lost);
    expect(Math.hypot(lost.x, lost.z)).toBeCloseTo(HEARTH + BODY);
  });
});
