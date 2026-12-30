import { describe, expect, it } from 'vitest';
import { better, cleanKept } from './keep';
import { clockOf, edgeOf } from './hud';

const night = (won: boolean, time: number) => ({ won, time, level: 10, kills: 100 });

describe('the best night', () => {
  it('is the longest one until somebody sees the dawn, and then the quickest dawn', () => {
    expect(better(night(false, 60), null)).toBe(true);
    expect(better(night(false, 300), night(false, 200))).toBe(true);
    expect(better(night(false, 200), night(false, 300))).toBe(false);
    expect(better(night(true, 1300), night(false, 1500))).toBe(true);
    expect(better(night(false, 1500), night(true, 1300))).toBe(false);
    expect(better(night(true, 1250), night(true, 1300))).toBe(true);
    expect(better(night(true, 1300), night(true, 1300))).toBe(false);
  });

  it('is read back only when it makes sense', () => {
    expect(cleanKept(null)).toEqual({ cls: 'warrior', shake: true, best: null });
    expect(cleanKept({ cls: 'bard', shake: 0, best: { won: true, time: 'long' } })).toEqual({ cls: 'warrior', shake: true, best: null });
    const kept = { cls: 'ranger', shake: false, best: night(true, 1290) };
    expect(cleanKept(JSON.parse(JSON.stringify(kept)))).toEqual(kept);
  });
});

describe('the clock of the night', () => {
  it('counts minutes and seconds', () => {
    expect(clockOf(0)).toBe('0:00');
    expect(clockOf(1002.9)).toBe('16:42');
  });
});

describe('a pointer at the edge of the window', () => {
  const [w, h, pad] = [800, 600, 40];

  it('stays inside, on the line from the middle to the goal', () => {
    for (const [dx, dy] of [[1, 0], [-1, 0.2], [0.3, -1], [0.7, 0.7], [0, 1]] as const) {
      const { x, y } = edgeOf(dx, dy, w, h, pad);
      expect(x).toBeGreaterThanOrEqual(pad - 1e-6);
      expect(x).toBeLessThanOrEqual(w - pad + 1e-6);
      expect(y).toBeGreaterThanOrEqual(pad - 1e-6);
      expect(y).toBeLessThanOrEqual(h - pad + 1e-6);
      // On the edge, and in the same direction.
      expect(Math.min(x - pad, w - pad - x, y - pad, h - pad - y)).toBeCloseTo(0);
      expect((x - w / 2) * dy - (y - h / 2) * dx).toBeCloseTo(0);
      expect((x - w / 2) * dx + (y - h / 2) * dy).toBeGreaterThan(0);
    }
  });
});
