import { describe, expect, it } from 'vitest';
import { bakeRain, rainSteps } from './rain';

/** The same numbers every time. */
function dice(seed: number): () => number {
  return () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

describe('the sound of rain', () => {
  const rate = 24000;
  const [left, right] = bakeRain(rate, 3, dice(7));
  const rms = (b: Float32Array) => Math.sqrt(b.reduce((s, v) => s + v * v, 0) / b.length);

  it('fills both ears with different rain of the same strength', () => {
    expect(left).toHaveLength(rate * 3);
    expect(left).not.toEqual(right);
    expect(rms(left) / rms(right)).toBeGreaterThan(0.8);
    expect(rms(left) / rms(right)).toBeLessThan(1.25);
  });

  it('stays inside the range of a sound card and is not silent', () => {
    for (const b of [left, right]) {
      expect(b.every((v) => Math.abs(v) <= 1)).toBe(true);
      expect(rms(b)).toBeGreaterThan(0.03);
    }
  });

  it('starts over without a click', () => {
    for (const b of [left, right]) {
      const steps = Array.from({ length: 4000 }, (_, i) => Math.abs(b[i + 1]! - b[i]!)).sort((a, z) => a - z);
      expect(Math.abs(b[0]! - b[b.length - 1]!)).toBeLessThanOrEqual(steps[Math.floor(steps.length * 0.995)]!);
    }
  });

  it('is made in many small steps, so the game never waits for it', () => {
    const steps = rainSteps(rate, 3, dice(7));
    let n = 0;
    let made = steps.next();
    for (; !made.done; made = steps.next()) n++;
    expect(n).toBeGreaterThan(60);
    expect(made.value[0]).toEqual(left);
  });

  it('is even: no second is much louder than another', () => {
    const parts = [0, 1, 2].map((s) => rms(left.slice(s * rate, (s + 1) * rate)));
    expect(Math.max(...parts) / Math.min(...parts)).toBeLessThan(1.3);
  });
});
