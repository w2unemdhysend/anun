import { ClampToEdgeWrapping, DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, Vector4, type Texture } from 'three';
import type { Oval } from './furniture';

/**
 * Noise for grounds that are more than one surface: water over stone, snow over stone. It is worked out once, here, and kept
 * in a small endless picture, so that a pixel of the floor looks it up instead of rolling dice of its own.
 */

/** Side of the picture. */
export const SIDE = 256;

const roll = (x: number, y: number, n: number): number => {
  const s = Math.sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
const ease = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
export const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Adds one layer of hills to `to`: `n` of them from edge to edge, so the last one meets the first. */
function hills(to: Float32Array, n: number, power: number, seed: number): void {
  const lean = Float32Array.from({ length: n * n * 2 }, (_, i) => {
    const a = roll((i >> 1) % n, Math.floor((i >> 1) / n), seed) * Math.PI * 2;
    return i % 2 ? Math.sin(a) : Math.cos(a);
  });
  for (let j = 0; j < SIDE; j++) {
    const y = ((j + 0.5) / SIDE) * n;
    const cy = Math.floor(y);
    const v = y - cy;
    const down = ease(v);
    const row = cy * n;
    const under = ((cy + 1) % n) * n;
    for (let i = 0; i < SIDE; i++) {
      const x = ((i + 0.5) / SIDE) * n;
      const cx = Math.floor(x);
      const u = x - cx;
      const k = ease(u);
      const next = (cx + 1) % n;
      const a = (row + cx) * 2;
      const b = (row + next) * 2;
      const c = (under + cx) * 2;
      const d = (under + next) * 2;
      const top = (lean[a]! * u + lean[a + 1]! * v) * (1 - k) + (lean[b]! * (u - 1) + lean[b + 1]! * v) * k;
      const low = (lean[c]! * u + lean[c + 1]! * (v - 1)) * (1 - k) + (lean[d]! * (u - 1) + lean[d + 1]! * (v - 1)) * k;
      to[j * SIDE + i]! += power * (top * (1 - down) + low * down);
    }
  }
}

/** Stretches a layer so that it uses the whole range from 0 to 1, but for a few peaks. */
function level(a: Float32Array): Float32Array {
  const few = a.filter((_, i) => i % 13 === 0).sort();
  const [low, high] = [few[Math.round(few.length * 0.002)]!, few[Math.round(few.length * 0.996)]!];
  return a.map((v) => Math.min(1, Math.max(0, (v - low) / (high - low))));
}

export interface Weave {
  /** Red and green: how soft waves lean. Blue: height with a fine grain. Alpha: the net of light that water throws on its bed. */
  px: Uint8ClampedArray<ArrayBuffer>;
  /** The blue part anywhere, as the graphics card would read it. */
  high: (u: number, v: number) => number;
}

/** Grounds are worked out in small pieces, because a game may be going on meanwhile. This does all of them at once. */
export function whole<T>(pieces: Generator<void, T>): T {
  let step = pieces.next();
  while (!step.done) step = pieces.next();
  return step.value;
}
/** Rows of a picture that make one piece. */
const ROWS = 32;

let made: Weave | null = null;
export const weave = (): Weave => made ?? whole(weaving());

export function* weaving(): Generator<void, Weave> {
  if (made) return made;
  const n = SIDE * SIDE;
  const grain = new Float32Array(n);
  for (const [i, cells] of [4, 8, 16, 32, 64].entries()) {
    hills(grain, cells, 0.56 ** i, 3 + i);
    yield;
  }
  const waves = new Float32Array(n);
  for (const [i, [cells, power]] of ([[5, 1], [9, 0.6], [16, 0.34]] as const).entries()) {
    hills(waves, cells, power, 11 + i);
    yield;
  }
  const g = level(grain);
  const px = new Uint8ClampedArray(n * 4);
  const cell = (x: number, y: number): number => ((y + SIDE) % SIDE) * SIDE + ((x + SIDE) % SIDE);
  // Light gathers between uneven cells: thin lines where one ends and the next begins.
  const NET = 6;
  const seeds = Float32Array.from({ length: NET * NET * 2 }, (_, i) => 0.15 + 0.7 * roll((i >> 1) % NET, Math.floor((i >> 1) / NET), 31 + (i % 2)));
  for (let y = 0; y < SIDE; y++) {
    if (y % ROWS === 0) yield;
    for (let x = 0; x < SIDE; x++) {
      const i = y * SIDE + x;
      const sx = waves[cell(x + 1, y)]! - waves[cell(x - 1, y)]!;
      const sy = waves[cell(x, y + 1)]! - waves[cell(x, y - 1)]!;
      const u = ((x + 0.5) / SIDE) * NET + waves[i]! * 0.55;
      const v = ((y + 0.5) / SIDE) * NET + waves[cell(x + 90, y + 40)]! * 0.55;
      let near = 9;
      let next = 9;
      for (let cy = Math.floor(v) - 1; cy <= Math.floor(v) + 1; cy++) {
        for (let cx = Math.floor(u) - 1; cx <= Math.floor(u) + 1; cx++) {
          const k = (((cy + NET) % NET) * NET + ((cx + NET) % NET)) * 2;
          const dx = cx + seeds[k]! - u;
          const dy = cy + seeds[k + 1]! - v;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < near) {
            next = near;
            near = d;
          } else if (d < next) next = d;
        }
      }
      px[i * 4] = 127.5 + sx * 850;
      px[i * 4 + 1] = 127.5 + sy * 850;
      px[i * 4 + 2] = g[i]! * 255;
      px[i * 4 + 3] = 255 * (1 - smooth(0, 0.42, next - near)) ** 2;
    }
  }
  const at = (x: number, y: number): number => px[cell(x, y) * 4 + 2]! / 255;
  const high = (u: number, v: number): number => {
    const [x, y] = [(u - Math.floor(u)) * SIDE - 0.5, (v - Math.floor(v)) * SIDE - 0.5];
    const [i, j] = [Math.floor(x), Math.floor(y)];
    return mix(mix(at(i, j), at(i + 1, j), x - i), mix(at(i, j + 1), at(i + 1, j + 1), x - i), y - j);
  };
  return (made = { px, high });
}

/** The noise as a picture of its own. Whoever asks for it has to give it back. */
export function weaveMap(): Texture {
  const t = new DataTexture(weave().px, SIDE, SIDE);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** A piece of the ground: its middle and half its size, in table units. */
export interface Region {
  x: number;
  z: number;
  w: number;
  d: number;
}

/** All of the ground that can be seen around a table, with some to spare. */
export const regionOf = ({ x, z }: Oval): Region => {
  const [back, front] = [-z - 11, z + 7];
  return { x: 0, z: (back + front) / 2, w: x + 11, d: (front - back) / 2 };
};
export const asVector = ({ x, z, w, d }: Region): Vector4 => new Vector4(x, z, w, d);

/** A map of that ground: `at` says four things about every place, each from 0 to 1. */
export function* laid({ x, z, w, d }: Region, cols: number, rows: number, at: (x: number, z: number) => readonly number[]): Generator<void, DataTexture> {
  const px = new Uint8ClampedArray(cols * rows * 4);
  for (let j = 0; j < rows; j++) {
    if (j % ROWS === 0) yield;
    for (let i = 0; i < cols; i++) {
      const all = at(x + (((i + 0.5) / cols) * 2 - 1) * w, z + (((j + 0.5) / rows) * 2 - 1) * d);
      for (let k = 0; k < 4; k++) px[(j * cols + i) * 4 + k] = all[k]! * 255;
    }
  }
  const t = new DataTexture(px, cols, rows);
  t.wrapS = t.wrapT = ClampToEdgeWrapping;
  t.magFilter = t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}
