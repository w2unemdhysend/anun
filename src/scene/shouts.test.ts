import { describe, expect, it } from 'vitest';
import { LAST, LETTERS, letter, LOOKS, nextLook, REST, SLOTS, TILES, tile, type Pose } from './shouts';

const parts = (p: Pose): number[] => [p.x, p.y, p.z, p.rx, p.ry, p.rz, p.sx, p.sy, p.sz];
const gone = (p: Pose): boolean => Math.min(Math.abs(p.sx), Math.abs(p.sy)) < 0.02 || Math.abs(p.y) > 3;
const each = LOOKS.flatMap((look) => [false, true].map((calm) => [look, calm] as const));

describe.each(each)('the shout %s, calm %s', (look, calm) => {
  const at = (t: number): Pose[] => LETTERS.map((_, i) => (look === 'mosaic' ? { ...letter('burst', i, 0, true), sx: 1, sy: 1 } : letter(look, i, t, calm)));

  it('can be read from left to right for most of a second', () => {
    if (look === 'mosaic') return;
    for (let t = REST[look][0]; t <= REST[look][1]; t += 0.05) {
      const now = at(t);
      now.forEach((p, i) => {
        expect(Math.abs(p.rx) + Math.abs(p.rz)).toBeLessThan(0.45);
        expect(Math.cos(p.ry)).toBeGreaterThan(0.85);
        for (const s of [p.sx, p.sy]) expect(Math.abs(s - 1)).toBeLessThan(0.25);
        expect(Math.abs(p.y)).toBeLessThan(0.4);
        if (i) expect(p.x - now[i - 1]!.x).toBeGreaterThan(0.6);
      });
    }
    expect(REST[look][1] - REST[look][0]).toBeGreaterThan(0.6);
  });

  it('starts from nothing, leaves nothing behind, and never breaks', () => {
    if (look === 'mosaic') return;
    for (const p of [...at(0), ...at(LAST[look])]) expect(gone(p)).toBe(true);
    for (let t = 0; t <= LAST[look] + 0.1; t += 1 / 30) for (const p of at(t)) expect(parts(p).every(Number.isFinite)).toBe(true);
  });

  it('takes no longer than a turn can spare', () => expect(LAST[look]).toBeLessThanOrEqual(2.6));
});

describe.each([false, true])('the mosaic, calm %s', (calm) => {
  it('puts every stone in its place, holds, and sweeps them away', () => {
    TILES.forEach((home, k) => {
      for (let t = REST.mosaic[0]; t <= REST.mosaic[1]; t += 0.1) {
        const p = tile(k, t, calm);
        expect(Math.hypot(p.x - home.x, p.y - home.y)).toBeLessThan(0.02);
        expect(Math.abs(p.rx) + Math.abs(p.ry) + Math.abs(p.rz)).toBeLessThan(0.05);
      }
      for (const t of [0, LAST.mosaic]) expect(gone(tile(k, t, calm))).toBe(true);
    });
  });

  it('is built from stones of all four colours and a plain mark', () => {
    expect(new Set(TILES.map((x) => x.letter))).toEqual(new Set([0, 1, 2, 3, 4]));
    expect(TILES.length).toBeLessThan(200);
  });
});

describe('Eye-Comfort', () => {
  it('moves nothing quickly', () => {
    const step = 1 / 60;
    for (const look of LOOKS) {
      if (look === 'mosaic') continue;
      for (let t = step; t < LAST[look]; t += step)
        LETTERS.forEach((_, i) => {
          const [a, b] = [letter(look, i, t - step, true), letter(look, i, t, true)];
          // Half the width of the word in a second at most.
          expect(Math.hypot(b.x - a.x, b.y - a.y) / step).toBeLessThan(5);
        });
    }
  });
});

describe('a different one each time', () => {
  it('agrees on every screen and never shows the same twice in a row', () => {
    let last: string | undefined;
    for (let n = 0; n < 60; n++) {
      const look = nextLook('mix', (n * n) % 7, last as never);
      expect(LOOKS).toContain(look);
      expect(look).toBe(nextLook('mix', (n * n) % 7, last as never));
      expect(look).not.toBe(last);
      last = look;
    }
  });
  it('keeps to the one that was chosen', () => expect(nextLook('neon', 3, 'neon')).toBe('neon'));
  it('gets round to all of them', () => expect(new Set(Array.from({ length: 12 }, (_, n) => nextLook('mix', n))).size).toBe(LOOKS.length));
});

it('leaves room between the letters', () => {
  for (let i = 1; i < 4; i++) expect(SLOTS[i]! - SLOTS[i - 1]!).toBeGreaterThan(1);
});
