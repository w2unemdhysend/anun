import { describe, expect, it } from 'vitest';
import { blade, walk } from './trail';

const near = (a: { x: number; y: number; turn: number }, x: number, y: number, turn: number) => {
  expect(a.x).toBeCloseTo(x, 0);
  expect(a.y).toBeCloseTo(y, 0);
  expect(a.turn).toBeCloseTo(turn, 0);
};

describe('the way of an arrow', () => {
  it('is cut into steps of the same length, also where the curve itself is uneven', () => {
    const steps = walk('M0 0C0 0 0 0 100 0', 4);
    expect(steps.map((s) => Math.round(s.x))).toEqual([0, 25, 50, 75, 100]);
  });
  it('turns with the curve', () => {
    // A quarter of a circle: up from the left, then over to the right.
    const steps = walk('M0 100C0 44.8 44.8 0 100 0', 2);
    near(steps[0]!, 0, 100, -90);
    near(steps[1]!, 29.3, 29.3, -45);
    near(steps[2]!, 100, 0, 0);
  });
  it('goes on through several pieces', () => {
    const steps = walk('M0 100C0 44.8 44.8 0 100 0C155.200 0 200 44.800 200 100', 4);
    near(steps[2]!, 100, 0, 0);
    near(steps[4]!, 200, 100, 90);
  });
  it('never spins the long way round between two steps', () => {
    // The lower half of a circle, from right to left: the direction passes 180 degrees.
    const turns = walk('M200 100C200 155.200 155.200 200 100 200C44.800 200 0 155.200 0 100', 12).map((s) => s.turn);
    for (let i = 1; i < turns.length; i++) expect(Math.abs(turns[i]! - turns[i - 1]!)).toBeLessThan(30);
  });
});

describe('the blade of an arrow', () => {
  it('is thin at the tail and as wide as asked at the tip', () => {
    const at = [...blade('M0 0C30 0 70 0 100 0', 10).matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
    const wide = (x: number) => Math.max(...at.filter((p) => Math.abs(p[0] - x) < 0.1).map((p) => p[1])) * 2;
    expect(wide(100)).toBeCloseTo(10, 1);
    expect(wide(0)).toBeLessThan(4);
  });
});
