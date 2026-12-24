import { describe, expect, it } from 'vitest';
import { HAND_SHADE } from './handGround';

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const smoothstep = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** The very line the shader runs, read as JavaScript. */
const shade = new Function('q', 'smoothstep', 'abs', `return ${HAND_SHADE};`) as (q: { x: number; y: number }, s: typeof smoothstep, a: typeof Math.abs) => number;
const at = (x: number, y: number): number => shade({ x, y }, smoothstep, Math.abs);

describe('the wide shadow under the own hand', () => {
  it('has no edge anywhere: in the studio the picture goes on below the cards', () => {
    for (let k = -1; k <= 1; k += 0.1) {
      expect(at(k, 0)).toBeCloseTo(0);
      expect(at(k, 1)).toBeCloseTo(0);
      expect(at(-1, (k + 1) / 2)).toBeCloseTo(0);
      expect(at(1, (k + 1) / 2)).toBeCloseTo(0);
    }
  });

  it('is there under the middle of the cards and never jumps', () => {
    expect(at(0, 0.35)).toBeGreaterThan(0.7);
    for (let x = -1; x <= 1; x += 0.02) for (let y = 0; y <= 0.98; y += 0.02) expect(Math.abs(at(x, y + 0.02) - at(x, y))).toBeLessThan(0.12);
  });
});
