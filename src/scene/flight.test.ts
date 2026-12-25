import { describe, expect, it } from 'vitest';
import { Brush, GRID, HIGH } from './brush';
import { horizonAt, leanAt, LOOP, puffs, TILES } from './flight';
import { CRANE, laneAt, lanes, LANTERN, RUSH, TRACKS } from './flyby';
import { crowd } from './folk';
import { ROW } from './skyline';
import { VISTAS } from './vistas';

const OVAL = { x: 5.1, z: 4 };

describe('the flight of the carpet', () => {
  it('starts over without a jump: every pattern has run full rounds by then', () => {
    const often = [...TILES, TILES[0] / 4, 1 / ROW.near.wide, 1 / ROW.far.wide, TRACKS.lantern, TRACKS.wisp * RUSH, 1 / 256];
    for (const f of often) expect(Number.isInteger(f * LOOP)).toBe(true);
  });

  it('has clouds without a seam', () => {
    const n = 64;
    const px = puffs(n);
    // What lies across the end differs no more than any two neighbours do.
    const step = (a: number, b: number): number => Math.abs(px[a * 4]! - px[b * 4]!);
    const mean = (at: (i: number) => [number, number]): number => Array.from({ length: n }, (_, i) => step(...at(i))).reduce((s, v) => s + v, 0) / n;
    const inside = Array.from({ length: n - 1 }, (_, k) => mean((i) => [i * n + k, i * n + k + 1]));
    expect(mean((i) => [i * n + n - 1, i * n])).toBeLessThanOrEqual(Math.max(...inside));
    expect(mean((i) => [(n - 1) * n + i, i])).toBeLessThanOrEqual(Math.max(...inside) * 1.2);
  });

  it('banks now and then, a little and never at once, and hardly at all in Eye-Comfort', () => {
    let [most, quick, calm] = [0, 0, 0];
    for (let t = 0; t < 400; t += 1 / 30) {
      const [roll, nod] = leanAt(t, 0);
      most = Math.max(most, Math.abs(roll), Math.abs(nod));
      quick = Math.max(quick, Math.abs(leanAt(t + 1 / 30, 0)[0] - roll) * 30);
      calm = Math.max(calm, Math.abs(leanAt(t, 1)[0]));
    }
    expect(most).toBeGreaterThan(0.04);
    expect(most).toBeLessThan(0.07);
    expect(quick).toBeLessThan(0.05);
    expect(calm).toBeLessThan(0.01);
  });

  it('keeps the horizon above the carpet and below the top of the screen', () => {
    for (let edge = -0.2; edge <= 0.8; edge += 0.05) {
      const y = horizonAt(edge);
      expect(y).toBeGreaterThan(edge);
      expect(y).toBeLessThanOrEqual(0.84);
    }
  });
});

describe('what the carpet flies past', () => {
  it.each([OVAL, { x: 10.3, z: 4.1 }, { x: 3.3, z: 3.7 }, { x: 4.4, z: 5.1 }])('no lantern ever comes near the cards', (oval) => {
    const at = lanes(14, oval);
    for (let i = 0; i < at.length; i += 4) {
      for (let way = 0; way < 200; way += 0.5) {
        const [x, y, z] = laneAt([at[i]!, at[i + 1]!, at[i + 2]!, at[i + 3]!], way, oval);
        // Behind the carpet, or well below it.
        if (Math.abs(x) < oval.x + 1 && z > -oval.z - 1) expect(y).toBeLessThan(-2);
      }
    }
  });
  it('and none begins again where somebody could see it', () => {
    const at = lanes(14, OVAL);
    for (let i = 0; i < at.length; i += 4) {
      const who = [at[i]!, at[i + 1]!, at[i + 2]!, at[i + 3]!] as const;
      for (let way = 0; way < 100; way += 0.25) {
        const [a, b] = [laneAt(who, way, OVAL)[0], laneAt(who, way + 0.25, OVAL)[0]];
        if (b > a) expect(Math.min(b, -a)).toBeGreaterThan(OVAL.x * 1.5 + 8);
      }
    }
  });
  it('little pictures are whole: all frames are of one size, and every sign has a colour', () => {
    for (const { tones, frames } of [LANTERN, CRANE]) {
      const size = frames[0]!.map((r) => r.length);
      for (const f of frames) {
        expect(f.map((r) => r.length)).toEqual(size);
        for (const c of f.join('')) expect(c === '.' || c in tones).toBe(true);
      }
      expect(new Set(size).size).toBe(1);
    }
  });

  it.each(['far', 'mid', 'near'] as const)('the %s painted picture goes on where it ends', (layer) => {
    const b = new Brush();
    VISTAS.carpet[layer]!(b);
    const px = b.develop(1);
    // Columns of filled pixels: from the last to the first no more changes than anywhere else in the picture.
    const differ = (p: number, q: number): number => Array.from({ length: b.h }, (_, y) => Math.abs((px[(y * b.w + p) * 4 + 3] ? 1 : 0) - (px[(y * b.w + q) * 4 + 3] ? 1 : 0))).reduce((s, v) => s + v, 0);
    expect(differ(b.w - 1, 0)).toBeLessThanOrEqual(4);
  });

  it.each([['far', -1.4], ['mid', -1.95], ['near', -2.4]] as const)('in the %s picture the clouds are closed, and nothing of the city hangs below them', (layer, under) => {
    const b = new Brush();
    VISTAS.carpet[layer]!(b);
    const px = b.develop(1);
    let [holes, strange] = [0, 0];
    for (let i = Math.ceil((HIGH - under) * GRID) * b.w * 4; i < px.length; i += 4) {
      const [r, g, blue, a] = [px[i]!, px[i + 1]!, px[i + 2]!, px[i + 3]!];
      if (!a) holes++;
      // Clouds are violet; a warm lamp above them may redden them, but domes, palms and walls are other colours.
      else if (blue < r || g > r) strange++;
    }
    expect([holes, strange]).toEqual([0, 0]);
  });

  it('three or four others are in the air, far from each other and at different heights', () => {
    const at = crowd('carpet').sort((p, q) => p.x - q.x);
    expect(at.length).toBeGreaterThanOrEqual(3);
    expect(at.length).toBeLessThanOrEqual(4);
    at.slice(1).forEach((p, i) => expect(p.x - at[i]!.x).toBeGreaterThan(5));
    expect(new Set(at.map((p) => p.y)).size).toBe(at.length);
  });
});
