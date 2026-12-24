import { describe, expect, it } from 'vitest';
import { BOARD } from './boards';
import { THICK } from './smoke';

/** The same line of shader code, worked out here. */
const thick = new Function('d', 'exp', 'pow', 'max', 'smoothstep', `return ${THICK}`) as (d: number, ...f: unknown[]) => number;
const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};
const at = (d: number): number => thick(d, Math.exp, Math.pow, Math.max, smooth);

describe('smoke around the table', () => {
  it('is thickest right beside the table and gone before the walls', () => {
    expect(at(0)).toBeGreaterThan(0.9);
    expect(at(7)).toBeLessThan(0.02);
    for (let d = 0; d < 7; d += 0.1) expect(at(d + 0.1)).toBeLessThanOrEqual(at(d));
  });
  it('has no edge anywhere: it never changes by much from one place to the next', () => {
    for (let d = 0; d < 8; d += 0.05) expect(at(d) - at(d + 0.05)).toBeLessThan(0.03);
  });
  it('is black in the rain and pink among the cherry trees', () => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(BOARD.sakura.smoke!.light.slice(i, i + 2), 16)) as [number, number, number];
    expect(r).toBeGreaterThan(b);
    expect(b).toBeGreaterThan(g);
    for (const hue of [BOARD.rain.smoke!.dark, BOARD.rain.smoke!.light]) for (const i of [1, 3, 5]) expect(parseInt(hue.slice(i, i + 2), 16)).toBeLessThan(48);
  });
});
