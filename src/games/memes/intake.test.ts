import { describe, expect, it } from 'vitest';
import { cleanOwn } from './core';
import { fitInto, MOVING, planSheet, shrink, sniff, unitsOf } from './intake';
import { columnsOf, pickFrames } from './sheet';

const bytes = (...parts: (string | number[])[]): Uint8Array<ArrayBuffer> => new Uint8Array(parts.flatMap((p) => (typeof p === 'string' ? [...p].map((c) => c.charCodeAt(0)) : p)));
const same = (n: number, ms: number): number[] => Array<number>(n).fill(ms);

describe('sizes', () => {
  it('shrinks to the longer side and never enlarges', () => {
    expect(fitInto(4000, 3000, 960)).toEqual({ w: 960, h: 720 });
    expect(fitInto(3000, 4000, 960)).toEqual({ w: 720, h: 960 });
    expect(fitInto(300, 200, 960)).toEqual({ w: 300, h: 200 });
    expect(fitInto(9000, 3, 960)).toEqual({ w: 960, h: 1 });
  });
  it('gives every shape units that a template may have', () => {
    expect(unitsOf(4000, 3000)).toEqual({ w: 640, h: 480 });
    expect(unitsOf(30, 60)).toEqual({ w: 320, h: 640 });
    for (const [w, h] of [[1, 1], [1000, 100], [100, 1000], [12_000, 9000]] as const) {
      const u = unitsOf(w, h)!;
      expect(cleanOwn({ id: '~0123456789a', ...u, slots: [] })).toMatchObject(u);
    }
  });
  it('refuses strips that nobody could write on', () => {
    expect(unitsOf(5000, 100)).toBeNull();
    expect(unitsOf(100, 5000)).toBeNull();
    expect(unitsOf(0, 100)).toBeNull();
    expect(unitsOf(Number.NaN, 100)).toBeNull();
  });
});

describe('the choice of frames', () => {
  it('takes all of a short film', () => {
    expect(pickFrames(same(12, 80), 36)).toEqual({ at: [...Array(12).keys()], ms: 960 });
  });
  it('spreads over the whole of a long one', () => {
    const { at, ms } = pickFrames(same(200, 40), 36);
    expect(at).toHaveLength(36);
    expect(ms).toBe(8000);
    expect(at[0]).toBeLessThan(5);
    expect(at.at(-1)).toBeGreaterThan(194);
    const steps = at.slice(1).map((v, i) => v - at[i]!);
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(5);
    expect(Math.max(...steps)).toBeLessThanOrEqual(6);
  });
  it('lets a picture that stays longer be seen longer', () => {
    // Three quick ones, then one that is held: frames are played evenly, so it has to lie on the sheet several times.
    expect(pickFrames([100, 100, 100, 500], 36)).toEqual({ at: [0, 1, 2, 3, 3, 3, 3, 3], ms: 800 });
  });
  it('treats missing and tiny delays like browsers do', () => {
    expect(pickFrames([0, 0, 10, 0], 36)).toEqual({ at: [0, 1, 2, 3], ms: 400 });
    expect(pickFrames([Number.NaN, -5], 36).ms).toBe(200);
  });
  it('is never longer than a template may be', () => {
    const { at, ms } = pickFrames(same(300, 200), 36);
    expect(ms).toBe(12_000);
    expect(at.at(-1)).toBeGreaterThan(290);
  });
  it('knows a film of one frame as a still', () => {
    expect(pickFrames([100], 36)).toEqual({ at: [0], ms: 100 });
    expect(pickFrames([], 36).at).toEqual([]);
  });
  it('makes only what a template accepts', () => {
    for (const delays of [same(2, 20), same(36, 33), same(999, 20), [20, 9000]]) {
      const { at, ms } = pickFrames(delays, MOVING.frames);
      expect(cleanOwn({ id: '~0123456789a', w: 640, h: 480, slots: [], frames: at.length, ms })).toMatchObject({ frames: at.length, ms });
      expect(at.every((i) => i >= 0 && i < delays.length)).toBe(true);
    }
  });
});

describe('the sheet of a moving picture', () => {
  it('is laid out the way the drawing reads it', () => {
    for (const n of [2, 3, 5, 12, 35, 36]) {
      const p = planSheet(800, 600, n, 400);
      expect(p.cols).toBe(columnsOf(n));
      expect(p.rows).toBe(Math.ceil(n / p.cols));
      expect(p.cols * p.rows).toBeGreaterThanOrEqual(n);
    }
  });
  it('has frames near the wanted size, on whole blocks of the encoder', () => {
    expect(planSheet(800, 600, 36, 400)).toEqual({ cols: 6, rows: 6, w: 400, h: 304 });
    const small = planSheet(800, 600, 36, 400, 0.5);
    expect([small.w % 16, small.h % 16]).toEqual([0, 0]);
    expect(small.w).toBeLessThan(220);
  });
  it('does not enlarge small films by more than the rounding', () => {
    expect(planSheet(64, 64, 4, 400)).toEqual({ cols: 2, rows: 2, w: 64, h: 64 });
    expect(planSheet(20, 9, 4, 400)).toEqual({ cols: 2, rows: 2, w: 32, h: 16 });
  });
});

describe('making it small enough', () => {
  /** A picture whose file grows with its area and quality. */
  const encoder = (full: number) => {
    const asked: [number, number][] = [];
    return { asked, make: async (scale: number, q: number) => (asked.push([scale, q]), 'x'.repeat(Math.round(full * scale * scale * q))) };
  };
  it('keeps the best quality when it fits', async () => {
    const e = encoder(1000);
    expect(await shrink(e.make, 5000)).not.toBeNull();
    expect(e.asked).toHaveLength(1);
    expect(e.asked[0]![0]).toBe(1);
  });
  it('lowers quality first and the size after that', async () => {
    const e = encoder(1700);
    expect((await shrink(e.make, 1000))!.length).toBeLessThanOrEqual(1000);
    expect(e.asked.every(([scale]) => scale === 1)).toBe(true);
    const f = encoder(9000);
    expect((await shrink(f.make, 1000))!.length).toBeLessThanOrEqual(1000);
    expect(f.asked.at(-1)![0]).toBeLessThan(1);
    expect(f.asked.length).toBeLessThan(12);
  });
  it('gives up on what never fits', async () => {
    expect(await shrink(async () => 'x'.repeat(5000), 1000)).toBeNull();
    expect(await shrink(async () => null, 1000)).toBeNull();
  });
});

describe('what a file is', () => {
  const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const chunk = (name: string, n: number): number[] => [0, 0, 0, n, ...[...name].map((c) => c.charCodeAt(0)), ...same(n, 0), 0, 0, 0, 0];
  it('goes by its first bytes, not by its name', () => {
    expect(sniff(bytes('GIF89a')).kind).toBe('gif');
    expect(sniff(bytes('GIF87a'), 'video/mp4').kind).toBe('gif');
    expect(sniff(bytes([0xff, 0xd8, 0xff, 0xe1]), 'image/gif').kind).toBe('still');
    expect(sniff(bytes([0x1a, 0x45, 0xdf, 0xa3])).kind).toBe('film');
    expect(sniff(bytes([0, 0, 0, 24], 'ftypisom')).kind).toBe('film');
    expect(sniff(bytes([0, 0, 0, 24], 'ftypavif')).kind).toBe('still');
    expect(sniff(bytes([0, 0, 0, 24], 'ftypheic')).kind).toBe('still');
    expect(sniff(bytes([0, 0, 0, 24], 'ftypavis'))).toEqual({ kind: 'moving', type: 'image/avif' });
  });
  it('tells moving PNG and WebP from still ones', () => {
    expect(sniff(bytes(PNG, chunk('IHDR', 13), chunk('acTL', 8), chunk('IDAT', 4)))).toEqual({ kind: 'moving', type: 'image/png' });
    expect(sniff(bytes(PNG, chunk('IHDR', 13), chunk('IDAT', 4), chunk('acTL', 8))).kind).toBe('still');
    expect(sniff(bytes('RIFF', [9, 9, 9, 9], 'WEBPVP8X', [10, 0, 0, 0, 0b10, 0, 0, 0]))).toEqual({ kind: 'moving', type: 'image/webp' });
    expect(sniff(bytes('RIFF', [9, 9, 9, 9], 'WEBPVP8X', [10, 0, 0, 0, 0b10000, 0, 0, 0])).kind).toBe('still');
    expect(sniff(bytes('RIFF', [9, 9, 9, 9], 'WEBPVP8 ')).kind).toBe('still');
  });
  it('believes the browser about films it does not know itself', () => {
    expect(sniff(bytes('????'), 'video/quicktime').kind).toBe('film');
    expect(sniff(bytes('????'), '').kind).toBe('still');
    expect(sniff(new Uint8Array()).kind).toBe('still');
    // A broken chunk length must not keep anybody busy.
    expect(sniff(bytes(PNG, [0xff, 0xff, 0xff, 0xff], 'IHDR')).kind).toBe('still');
  });
});
