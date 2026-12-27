import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { planOf, FRESH, pick, TIERS, type Tier } from '../perf/tiers';
import { BOARD, picturesOf, setsOf } from './boards';
import { THEMES } from './palette';
import { ART, artPixels, setPixels, SETS, type Pixels } from './synth';
import { sweep } from './scrap';
import { ART_FILES, Shelf, setFiles } from './textures';

const plan = (tier: Tier) => planOf(pick(FRESH, tier), 'high');
const settled = () => new Promise((r) => setTimeout(r, 5));
const shelf = (load: (url: string, size: number) => Promise<unknown>) => new Shelf({ load: load as never, paint: ((p: Pixels) => p) as never });

describe('texture files', () => {
  it('are all where the manifest says', () => {
    const files = [...SETS.flatMap((id) => Object.values(setFiles(id))), ...ART.map((id) => ART_FILES[id])];
    expect(files.length).toBe(SETS.length * 3 + ART.length);
    for (const f of files) expect(existsSync(resolve(import.meta.dirname, '../../public/textures', f)), f).toBe(true);
  });

  it('are chosen for every table there is', () => {
    for (const id of THEMES) {
      expect(setsOf(BOARD[id]).length, id).toBeGreaterThan(1);
      for (const s of setsOf(BOARD[id])) expect(SETS).toContain(s);
    }
    expect(picturesOf(BOARD.tavern)).toContain('rune');
    expect(picturesOf(BOARD.arcade)).toContain('circuit');
    expect(picturesOf(BOARD.sakura)).toContain('petal');
    expect(picturesOf(BOARD.orbital)).toEqual(expect.arrayContaining(['planet', 'nebula']));
    expect(picturesOf(BOARD.rain)).toContain('ripple');
  });
});

describe('texture shelf', () => {
  it('asks for the size of the preset and never twice for the same picture', () => {
    const load = vi.fn(async () => ({}));
    const s = shelf(load);
    s.set('walnut', plan('balanced').tex as 512);
    s.set('walnut', 512);
    s.set('walnut', plan('ultra').tex as 1024);
    expect(load.mock.calls.map((c) => (c as unknown[])[1])).toEqual([512, 512, 512, 1024, 1024, 1024]);
  });

  it('shows an average colour first and the picture as soon as it is there', async () => {
    const picture = { width: 1024, height: 1024 };
    const s = shelf(async () => picture);
    const { albedo } = s.set('brass', 1024);
    const first = albedo.image as unknown as Pixels;
    expect(first.width).toBe(1);
    expect(first.data[0]! + first.data[1]!).toBeGreaterThan(60);
    await settled();
    expect(albedo.image).toBe(picture);
  });

  it('tells how many of the pictures somebody needs are hung', async () => {
    const s = shelf(async () => ({ width: 8, height: 8 }));
    s.queued = true;
    expect(s.share([], 0, [])).toBe(1);
    expect(s.share(['brass'], 1024, ['spark'])).toBe(0);
    void s.arrived(['brass'], 1024, ['spark']);
    await settled();
    // On the page, but not on the graphics card yet.
    expect(s.share(['brass'], 1024, ['spark'])).toBe(0);
    s.unpack();
    expect(s.share(['brass'], 1024, ['spark'])).toBe(0.25);
    while (s.unpack());
    expect(s.share(['brass'], 1024, ['spark'])).toBe(1);
    expect(s.share(['brass'], 1024, ['spark', 'foil'])).toBe(0.8);
  });

  it('hangs one picture at a time when it is told to, and says when all of them are here', async () => {
    const picture = { width: 1024, height: 1024 };
    const s = shelf(async () => picture);
    s.queued = true;
    const { albedo } = s.set('brass', 1024);
    let here = false;
    void s.arrived(['brass'], 1024, ['rune']).then(() => (here = true));
    expect(here).toBe(false);
    await settled();
    expect(here).toBe(true);
    expect(albedo.image).not.toBe(picture);
    const hung = [1, 2, 3, 4].map(() => s.unpack());
    expect(new Set(hung).size).toBe(4);
    expect(hung).toContain(albedo);
    expect(albedo.image).toBe(picture);
    expect(s.unpack()).toBeNull();
  });

  it('does not hang a picture nobody wants any more', async () => {
    const s = shelf(async () => ({ width: 8, height: 8 }));
    s.queued = true;
    s.set('brass', 1024);
    await settled();
    s.keep([], 1024, []);
    expect(s.unpack()).toBeNull();
  });

  it('shows no rough copy of a drawn pattern while its picture is on the way', async () => {
    let arrive = (_: unknown): void => {};
    const s = shelf(() => new Promise((r) => (arrive = r)));
    for (const id of ['rune', 'circuit', 'ripple', 'shock', 'foil'] as const) {
      const t = s.art(id);
      const first = t.image as unknown as Pixels;
      expect([...first.data].filter((_, i) => i % 4 < 3).every((v) => v === 0), id).toBe(true);
      expect(t.userData.here, id).toBeFalsy();
    }
    // Paper without a weave is flat, not black.
    expect([...(s.art('linen').image as unknown as Pixels).data]).toEqual([128, 128, 255, 255]);
    const t = s.art('spark');
    arrive({ width: 64, height: 64 });
    await settled();
    expect(t.userData.here).toBe(true);
  });

  it('draws the ring of a table finely enough when its file never comes', async () => {
    const s = shelf(async () => Promise.reject(new Error('offline')));
    const t = s.art('circuit');
    await settled();
    expect((t.image as unknown as Pixels).width).toBeGreaterThanOrEqual(512);
    expect(t.userData.here).toBe(true);
  });

  it('draws a material by itself when its file does not arrive', async () => {
    const s = shelf(async (url) => {
      if (url.includes('flagstone')) throw new Error('offline');
      return { width: 8, height: 8 };
    });
    const stone = s.set('flagstone', 1024);
    const wood = s.set('walnut', 1024);
    await settled();
    for (const t of [stone.albedo, stone.normal, stone.arm]) expect((t.image as unknown as Pixels).width).toBeGreaterThanOrEqual(128);
    expect((wood.albedo.image as unknown as Pixels).width).toBe(8);
  });

  it('lets go of what the next table does not need', async () => {
    const s = shelf(async () => ({ width: 8, height: 8 }));
    const gone = vi.fn();
    s.set('walnut', 1024).albedo.addEventListener('dispose', gone);
    const kept = s.set('brass', 1024).albedo;
    s.art('rune');
    await settled();
    gone.mockClear();
    s.keep(['brass'], 1024, []);
    expect(gone).not.toHaveBeenCalled();
    sweep();
    expect(gone).toHaveBeenCalledTimes(1);
    expect(s.size).toBe(3);
    expect(s.set('brass', 1024).albedo).toBe(kept);
  });
});

describe('drawn materials', () => {
  const mean = (p: Pixels, ch: number) => {
    let sum = 0;
    for (let i = ch; i < p.data.length; i += 4) sum += p.data[i]!;
    return sum / (p.data.length / 4);
  };

  it.each(SETS)('%s has colour, relief and a surface', (id) => {
    const { albedo, normal, arm } = setPixels(id, 64);
    expect(mean(albedo, 0) + mean(albedo, 1) + mean(albedo, 2)).toBeGreaterThan(40);
    // Mostly facing up, but not flat.
    expect(mean(normal, 2)).toBeGreaterThan(180);
    expect(new Set(normal.data).size).toBeGreaterThan(4);
    expect(mean(arm, 1)).toBeGreaterThan(20);
    if (['brass', 'titanium', 'hull'].includes(id)) expect(mean(arm, 2)).toBeGreaterThan(200);
    else expect(mean(arm, 2)).toBeLessThan(80);
  });

  it.each(SETS)('%s repeats without a seam', (id) => {
    const { albedo } = setPixels(id, 64);
    const at = (x: number, y: number) => albedo.data[(y * 64 + x) * 4]!;
    let inside = 0;
    let across = 0;
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 63; x++) inside = Math.max(inside, Math.abs(at(x, y) - at(x + 1, y)));
      across = Math.max(across, Math.abs(at(63, y) - at(0, y)));
    }
    expect(across).toBeLessThanOrEqual(inside + 2);
  });

  it('keeps the background of a petal transparent and that of a light black', () => {
    const petal = artPixels('petal', 64);
    expect(petal.data[3]).toBe(0);
    expect(petal.data[(32 * 64 + 32) * 4 + 3]).toBe(255);
    for (const id of ['rune', 'circuit', 'ripple', 'shock', 'spark'] as const) expect(artPixels(id, 64).data[0], id).toBe(0);
  });
});

describe('plans without materials', () => {
  it('need no texture file at all on Low and Ultra-Lite', () => {
    for (const t of TIERS) expect(plan(t).tex > 0).toBe(plan(t).detail === 2);
  });
});
