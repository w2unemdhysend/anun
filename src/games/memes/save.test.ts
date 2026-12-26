import { afterEach, describe, expect, it, vi } from 'vitest';
import { ALL_TEMPLATES } from './catalog';
import type { Meme, OwnTemplate } from './meme';
import { kindsFor, momentsOf, nameOf, sizeOf, steady } from './save';

const still: OwnTemplate = { id: 'drake', w: 640, h: 480, slots: [] };
const moving: OwnTemplate = { ...still, ms: 1200 };
const meme: Meme = { tpl: 'drake', sheet: 'over', boxes: [{ s: 'Оленка Петренко', x: 0.5, y: 0.5, w: 0.8, a: 0, z: 0.1, f: 'classic', c: '#ffffff', k: 'outline', al: 'c' }] };

afterEach(() => vi.unstubAllGlobals());

describe('kinds of files', () => {
  it('are a picture for what stands still', () => {
    expect(kindsFor(still)).toEqual(['png']);
    // A film of a single picture.
    expect(kindsFor({ ...moving, id: '~00000000000', frames: 1 })).toEqual(['png']);
  });

  it('are none for a film that another site only shows', () => {
    const film = ALL_TEMPLATES.find((t) => t.src.endsWith('.mp4'))!;
    const loop = ALL_TEMPLATES.find((t) => t.src.endsWith('.gif'))!;
    expect(kindsFor(film)).toEqual([]);
    // An album keeps what was known when the meme was made.
    expect(kindsFor({ id: film.id, w: film.w, h: film.h, ms: film.ms, slots: [] })).toEqual([]);
    expect(kindsFor(loop)).toEqual(['png', 'gif']);
  });

  it('are a picture and a GIF for what moves, and a video only where one can be recorded', () => {
    expect(kindsFor(moving)).toEqual(['png', 'gif']);
    const canvas = class {
      captureStream(): void {}
    };
    vi.stubGlobal('HTMLCanvasElement', canvas);
    vi.stubGlobal('MediaRecorder', { isTypeSupported: () => false });
    expect(kindsFor(moving)).toEqual(['png', 'gif']);
    vi.stubGlobal('MediaRecorder', { isTypeSupported: (t: string) => t.startsWith('video/webm') });
    expect(kindsFor(moving)).toEqual(['png', 'gif', 'video']);
    vi.stubGlobal('HTMLCanvasElement', class {});
    expect(kindsFor(moving)).toEqual(['png', 'gif']);
  });
});

describe('the name of a file', () => {
  const day = new Date(2026, 11, 6, 23, 59);

  it('is a date and a short number', () => {
    expect(nameOf(meme, 'image/png', day)).toMatch(/^meme-2026-12-06-\d{4}\.png$/);
    expect(nameOf(meme, 'image/gif', day)).toMatch(/\.gif$/);
    expect(nameOf(meme, 'video/mp4;codecs=avc1.640028', day)).toMatch(/\.mp4$/);
    expect(nameOf(meme, 'video/webm', day)).toMatch(/\.webm$/);
  });

  it('is the same for all files of one meme, and another for another meme', () => {
    const number = (m: Meme): string => nameOf(m, 'image/png', day).slice(-8, -4);
    expect(number(structuredClone(meme))).toBe(number(meme));
    expect(number({ ...meme, sheet: 'top' })).not.toBe(number(meme));
  });
});

describe('the frames of a film', () => {
  it('make a loop of exactly the right length, 12 to 16 in a second', () => {
    for (let ms = 900; ms <= 3200; ms += 50) {
      const { moments, delays } = momentsOf({ ...moving, ms });
      expect(delays.reduce((a, b) => a + b)).toBeCloseTo(ms, 6);
      expect(moments).toHaveLength(delays.length);
      expect(moments[0]).toBe(0);
      expect(moments.at(-1)).toBeLessThan(1);
      const each = (moments.length / ms) * 1000;
      expect(each).toBeGreaterThanOrEqual(12);
      expect(each).toBeLessThanOrEqual(16);
    }
  });

  it('all stay equally long where the loop allows it', () => {
    expect(momentsOf(moving).delays).toEqual(Array(15).fill(80));
  });

  it('are the pictures of a film that somebody has brought, each of them once', () => {
    const { moments, delays } = momentsOf({ ...moving, id: '~00000000000', ms: 900, frames: 6 });
    expect(moments.map((t) => Math.floor(t * 6))).toEqual([0, 1, 2, 3, 4, 5]);
    expect(delays).toEqual(Array(6).fill(150));
  });

  it('are not more than a phone can hold', () => {
    expect(momentsOf({ ...moving, ms: 60_000 }).moments.length).toBeLessThanOrEqual(60);
    expect(momentsOf({ ...moving, ms: 6000, frames: 150 }).moments.length).toBeLessThanOrEqual(100);
  });
});

describe('a film that trembles', () => {
  it('stands still where almost nothing changes, and moves where something does', () => {
    const was = new Uint8ClampedArray([100, 100, 100, 255, 100, 100, 100, 255]);
    const now = new Uint8ClampedArray([103, 98, 100, 255, 103, 98, 120, 255]);
    steady(now, was);
    expect([...now]).toEqual([100, 100, 100, 255, 103, 98, 120, 255]);
  });

  it('does not lose a slow change', () => {
    let was = new Uint8ClampedArray([0, 0, 0, 255]);
    for (let v = 1; v <= 60; v++) {
      const now = new Uint8ClampedArray([v, v, v, 255]);
      steady(now, was);
      expect(Math.abs(now[0]! - v)).toBeLessThanOrEqual(5);
      was = now;
    }
  });
});

describe('the size of a file', () => {
  it('goes by the longer side, whichever that is', () => {
    expect(sizeOf(meme, still, 1280)).toEqual([1280, 960]);
    expect(sizeOf({ ...meme, sheet: 'over' }, { ...still, w: 480, h: 640 }, 1280)).toEqual([960, 1280]);
    const [w, h] = sizeOf({ ...meme, sheet: 'poster' }, still, 640);
    expect(Math.max(w, h)).toBe(640);
  });

  it('is even for videos, or they could not be packed', () => {
    for (const h of [361, 377, 480, 501]) for (const v of sizeOf(meme, { ...still, h }, 1080, 2)) expect(v % 2).toBe(0);
  });
});
