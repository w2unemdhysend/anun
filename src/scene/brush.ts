import { LIVES, ROOM, type Life, type Wheel } from './alive';

/**
 * Pixel art, drawn by hand in code. Nothing here is a scaled-down smooth picture: every pixel is set on one grid, belongs to
 * a material, and is lit in steps by the lamps that are painted into the scene.
 *
 * The surroundings are measured in table units: y up, 0 at the table top, x along the wall from its middle.
 */
export const WIDE = 32;
export const LOW = -2.6;
export const HIGH = 2.9;
/** Pixels in one table unit, the same for walls and people. */
export const GRID = 24;

/** Alpha of a painted pixel, and of one that shines by itself. */
export const LIT = 204;
export const LAMP = 255;
/** The highest a pixel can stand out of its picture, in pixels. */
export const TALL = 16;

/** Pixels of one frame of a sprite, square. The feet stand a little above its lower edge, in its middle. */
export const CELL = 48;
export const FLOOR = 4;
/** Resting, blinking, two steps of being glad, and breathing out with open eyes: the numbers the drawings know them by. */
export const POSES = [0, 1, 2, 3, 5] as const;
export const FRAMES = POSES.length;

export type Point = readonly [x: number, y: number];
export type Stuff = 'flat' | 'smooth' | 'brick' | 'stone' | 'planks' | 'wood' | 'tiles' | 'leaves' | 'cloth' | 'metal' | 'snow' | 'plaster' | 'glass' | 'water' | 'rock' | 'mist';
/** Several colours from one height to another; the steps between them are dithered. */
export interface Fade {
  y0: number;
  y1: number;
  stops: readonly string[];
}
export type Paint = string | Fade;

interface Lamp {
  x: number;
  y: number;
  r: number;
  tone: readonly [number, number, number];
  a: number;
}

type RGB = readonly [number, number, number];
type Inside = (x: number, y: number) => boolean;

/** The order in which a 4 x 4 block fills up. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const grain = (x: number, y: number): number => BAYER[(y & 3) * 4 + (x & 3)]!;
const hash = (x: number, y: number): number => {
  const h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  const k = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((k ^ (k >>> 16)) >>> 0) / 4294967296;
};
/** Soft noise over cells of `k` pixels. */
const cloudy = (x: number, y: number, kx: number, ky = kx): number => {
  const [fx, fy] = [x / kx, y / ky];
  const [ix, iy] = [Math.floor(fx), Math.floor(fy)];
  const [u, v] = [fx - ix, fy - iy].map((t) => t * t * (3 - 2 * t)) as [number, number];
  return (hash(ix, iy) * (1 - u) + hash(ix + 1, iy) * u) * (1 - v) + (hash(ix, iy + 1) * (1 - u) + hash(ix + 1, iy + 1) * u) * v;
};

/** Light and shade a material has by itself, around 0. Coordinates are pixels, y down. */
const STUFF: Record<Stuff, (x: number, y: number) => number> = {
  flat: () => 0,
  // Closes over whatever is painted already, and has no surface of its own.
  mist: () => 0,
  smooth: () => 0,
  brick: (x, y) => {
    const row = Math.floor(y / 4);
    const at = x + (row & 1) * 4;
    if (y % 4 === 3 || at % 8 === 7) return -0.24;
    const own = (hash(Math.floor(at / 8), row) - 0.5) * 0.26;
    return own + (y % 4 === 0 ? 0.09 : 0) - (y % 4 === 2 && hash(x, y) > 0.7 ? 0.09 : 0);
  },
  stone: (x, y) => {
    const row = Math.floor(y / 6);
    const at = x + Math.floor(hash(row, 5) * 11);
    const w = 9 + Math.floor(hash(row, 9) * 4);
    if (y % 6 === 5 || at % w === 0) return -0.27;
    const own = (hash(Math.floor(at / w), row) - 0.5) * 0.3;
    return own + (y % 6 === 0 || at % w === 1 ? 0.12 : 0) + (hash(x, y) > 0.9 ? -0.1 : 0);
  },
  planks: (x, y) => {
    const w = 7;
    if (x % w === 0) return -0.28;
    const board = Math.floor(x / w);
    const end = (y + Math.floor(hash(board, 3) * 40)) % 40;
    return (hash(board, 1) - 0.5) * 0.2 + (cloudy(x * 3, y, 3, 9) - 0.5) * 0.26 + (x % w === 1 ? 0.1 : 0) - (end === 0 ? 0.24 : 0);
  },
  wood: (x, y) => (cloudy(x, y * 3, 13, 4) - 0.5) * 0.34 + (hash(Math.floor(x / 9), y) > 0.86 ? -0.12 : 0),
  tiles: (x, y) => {
    const row = Math.floor(y / 4);
    const at = (x + (row & 1) * 3) % 6;
    return [0.14, 0.04, -0.04, -0.22][y % 4]! + (at === 0 ? -0.16 : 0) + (hash(Math.floor((x + (row & 1) * 3) / 6), row) - 0.5) * 0.2;
  },
  leaves: (x, y) => {
    const n = cloudy(x + Math.floor(y / 2), y, 3.2);
    const m = cloudy(x + 40, y + 9, 7);
    return (n > 0.62 ? 0.2 : n > 0.42 ? 0.02 : -0.2) + (m - 0.5) * 0.24;
  },
  cloth: (x, y) => Math.sin(x * 0.85 + Math.sin(y * 0.12) * 0.9) * 0.15 + (hash(x, y) > 0.94 ? 0.05 : 0),
  metal: (x, y) => (cloudy(x, y, 17, 5) - 0.5) * 0.2 + (hash(x, y) > 0.965 ? 0.16 : 0) + (hash(x + 7, y) > 0.96 ? -0.14 : 0),
  snow: (x, y) => (cloudy(x, y, 9, 4) - 0.4) * 0.2 + (hash(x, y) > 0.975 ? 0.2 : 0),
  plaster: (x, y) => (cloudy(x, y, 11, 8) - 0.5) * 0.17 + (hash(x, y) > 0.985 ? -0.13 : 0),
  glass: (x, y) => ((x + y) % 13 < 2 ? 0.2 : (x + y) % 13 === 4 ? 0.1 : 0),
  water: (x, y) => (cloudy(x, y * 4, 8, 4) > 0.62 ? 0.18 : 0) - (cloudy(x + 31, y * 4, 9, 4) > 0.66 ? 0.12 : 0),
  rock: (x, y) => {
    const n = cloudy(x + y * 0.6, y - x * 0.35, 6, 4.4);
    return (n > 0.6 ? 0.17 : n > 0.4 ? 0 : -0.19) + (hash(x, y) > 0.93 ? -0.08 : 0);
  },
};
/** How a material feels: how far its own pattern stands out, how many pixels its edges are rounded over, and how it shines. */
const FEEL: Record<Stuff, readonly [bump: number, round: number, gloss: number]> = {
  flat: [0, 0, 0.15],
  mist: [0, 0, 0.05],
  smooth: [0, 6, 0.3],
  brick: [5.5, 1.5, 0.1],
  stone: [6, 2, 0.18],
  planks: [4.5, 1.5, 0.28],
  wood: [4, 3.5, 0.28],
  tiles: [6, 1.5, 0.42],
  leaves: [7, 7, 0.12],
  cloth: [6, 4, 0.08],
  metal: [2.4, 4, 0.95],
  snow: [4, 5, 0.45],
  plaster: [3, 1.5, 0.08],
  glass: [0, 2, 1],
  water: [5, 0, 0.9],
  rock: [9, 6, 0.18],
};
/** Where the light of a place comes from: over the left shoulder of whoever looks. Right, up, towards the viewer. */
const KEY = [-0.48, 0.66, 0.58] as const;

/** These have a surface of their own up to the rim: no polished edge. */
const RAGGED: ReadonlySet<Stuff> = new Set<Stuff>(['leaves', 'snow', 'flat', 'mist']);

const known = new Map<string, readonly [RGB, number]>();
function parse(paint: string): readonly [RGB, number] {
  let v = known.get(paint);
  if (!v) {
    if (paint.startsWith('#')) v = [[1, 3, 5].map((i) => parseInt(paint.slice(i, i + 2), 16)) as unknown as RGB, 1];
    else {
      const [r = 0, g = 0, b = 0, a = 1] = paint.replace(/[^\d.,]/g, '').split(',').map(Number);
      v = [[r, g, b], a];
    }
    known.set(paint, v);
  }
  return v;
}
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** Steps of light a colour can take, from its deepest shade to its brightest. An even number: then the colour itself is one of them. */
const STEPS = 8;
/**
 * The seams between two steps are dithered. An even surface must not lie on such a seam, or all of it is chequered: the light
 * of the whole picture moves aside by a hair.
 */
const settled = (dusk: number): number => {
  const level = (dusk * STEPS) / 2;
  const off = level - Math.floor(level);
  return off <= 0.3 || off >= 0.7 ? dusk : ((Math.floor(level) + (off < 0.5 ? 0.3 : 0.7)) * 2) / STEPS;
};
const SHADE: RGB = [18, 8, 44];
const SUN: RGB = [255, 240, 200];
/** Shadows lean towards violet and lights towards the sun, as painters of pixels do it. `k` runs from 0 to 1, 0.5 is the colour itself. */
export function tone(base: RGB, k: number): RGB {
  if (k < 0.5) return mix(mix(base, SHADE, 0.4), base, k * 2).map((v) => v * (0.34 + 1.32 * k)) as unknown as RGB;
  return mix(base, SUN, (k - 0.5) * 0.95);
}

export class Brush {
  readonly w: number;
  readonly h: number;
  private readonly rgb: Float32Array;
  private readonly light: Float32Array;
  /** 0 is empty, 1 lit by the scene, 2 shines by itself. */
  private readonly kind: Uint8Array;
  private readonly piece: Uint16Array;
  /** How far every pixel stands out, and how much it shines. */
  private readonly high: Float32Array;
  private readonly gloss: Float32Array;
  /** What a pixel does by itself, which one of its kind it belongs to, how far it is from where that is held, and what was there before it. */
  private readonly life: Uint8Array;
  private readonly phase: Uint8Array;
  private readonly reach: Uint8Array;
  private readonly since: Uint16Array;
  readonly wheels: Wheel[] = [];
  private living = 0;
  private readonly lamps: Lamp[] = [];
  private seed = 7;
  private pieces = 0;
  /** What has been touched since the last thing began. */
  private box = [Infinity, Infinity, -Infinity, -Infinity];

  constructor(
    /** Pixels in one unit. */
    readonly s = GRID,
    wide = WIDE,
    high = HIGH - LOW,
    private readonly x0 = -WIDE / 2,
    private readonly y0 = HIGH,
  ) {
    this.w = Math.round(wide * s);
    this.h = Math.round(high * s);
    const n = this.w * this.h;
    this.rgb = new Float32Array(n * 3);
    this.light = new Float32Array(n);
    this.kind = new Uint8Array(n);
    this.piece = new Uint16Array(n);
    this.high = new Float32Array(n);
    this.gloss = new Float32Array(n);
    this.life = new Uint8Array(n);
    this.phase = new Uint8Array(n);
    this.reach = new Uint8Array(n);
    this.since = new Uint16Array(n);
  }

  /** The highest pixel. */
  get top(): number {
    return this.high.reduce((a, b) => Math.max(a, b), 0);
  }

  sow(seed: number): this {
    this.seed = seed;
    return this;
  }
  rnd(from = 0, to = 1): number {
    this.seed = (this.seed * 16807 + 11) % 2147483647;
    return from + (this.seed / 2147483647) * (to - from);
  }
  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.rnd() * list.length)]!;
  }
  /** x from one end of the wall to the other. */
  across(step: number, fn: (x: number, i: number) => void, from = -WIDE / 2, to = WIDE / 2): void {
    for (let i = 0, x = from; x <= to + 1e-6; i++, x += step) fn(x, i);
  }

  /** Sets every pixel whose middle lies inside. */
  private stamp(x0: number, y0: number, x1: number, y1: number, inside: Inside, paint: Paint, stuff: Stuff): void {
    const { s, w, h } = this;
    const [ax, bx] = [Math.max(0, Math.floor((x0 - this.x0) * s) - 1), Math.min(w - 1, Math.ceil((x1 - this.x0) * s) + 1)];
    const [ay, by] = [Math.max(0, Math.floor((this.y0 - y1) * s) - 1), Math.min(h - 1, Math.ceil((this.y0 - y0) * s) + 1)];
    if (ax > bx || ay > by) return;
    const { box } = this;
    this.box = [Math.min(box[0]!, ax), Math.min(box[1]!, ay), Math.max(box[2]!, bx), Math.max(box[3]!, by)];
    const row = bx - ax + 1;
    const mask = new Uint8Array(row * (by - ay + 1));
    for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) if (inside(this.x0 + (x + 0.5) / s, this.y0 - (y + 0.5) / s)) mask[(y - ay) * row + x - ax] = 1;
    const has = (x: number, y: number): boolean => x >= ax && x <= bx && y >= ay && y <= by && mask[(y - ay) * row + x - ax] === 1;
    const small = Math.min((x1 - x0) * s, (y1 - y0) * s) < 4;
    const bevel = !small && !RAGGED.has(stuff);
    const surface = STUFF[stuff];
    const [bump, soft, gloss] = FEEL[stuff];
    const round = Math.min(soft, Math.min(bx - ax - 1, by - ay - 1) / 2);
    const deep = round >= 1 ? this.inward(mask, row, by - ay + 1) : null;
    // It lies on what is there already, and is seen in front of it.
    let [under, n] = [0, 0];
    if (stuff !== 'flat') for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) if (mask[(y - ay) * row + x - ax]) [under, n] = [under + this.high[y * w + x]!, n + 1];
    const base = (n ? under / n : 0) + 1.5;
    const tall = Math.max(1, by - ay);
    const flat = typeof paint === 'string' ? parse(paint) : null;
    const stops = typeof paint === 'string' ? [] : paint.stops.map((p) => parse(p));
    for (let y = ay; y <= by; y++) {
      for (let x = ax; x <= bx; x++) {
        if (!has(x, y)) continue;
        const i = y * w + x;
        let [c, a] = flat ?? [[0, 0, 0] as RGB, 1];
        if (!flat && typeof paint !== 'string') {
          const at = Math.min(0.9999, Math.max(0, (this.y0 - (y + 0.5) / s - paint.y0) / (paint.y1 - paint.y0))) * (stops.length - 1);
          const k = Math.floor(at);
          // Four steps between two colours, and a dithered seam between two steps.
          const part = Math.min(4, Math.floor((at - k) * 4 + grain(x, y))) / 4;
          const [p, q] = [stops[k]!, stops[k + 1]!];
          c = mix(p[0], q[0], part);
          a = p[1] + (q[1] - p[1]) * (at - k);
        }
        // Paint that is thin covers only some of the pixels.
        if (a < 1 && a < grain(x, y)) continue;
        let k = 0.5 + surface(x, y);
        if (stuff !== 'flat') k += 0.07 - 0.14 * ((y - ay) / tall);
        if (bevel) {
          if (!has(x, y - 1)) k += 0.13;
          else if (!has(x - 1, y)) k += 0.06;
          if (!has(x, y + 1)) k -= 0.14;
          else if (!has(x + 1, y)) k -= 0.07;
        }
        if (stuff === 'flat') {
          // Paint without a body follows what it is painted on.
          this.high[i] = Math.max(1, this.high[i]!);
          if (!this.kind[i]) this.gloss[i] = gloss;
        } else {
          const part = deep ? 1 - Math.min(1, deep[(y - ay) * row + x - ax]! / round) : 0;
          this.high[i] = Math.min(TALL - 0.1, Math.max(0.5, base + surface(x, y) * bump + (deep ? Math.sqrt(1 - part * part) * round * 0.75 : 0)));
          this.gloss[i] = gloss;
        }
        this.rgb.set(c, i * 3);
        this.light[i] = k;
        this.kind[i] = 1;
        this.life[i] = 0;
        this.piece[i] = this.pieces;
      }
    }
  }

  /** How many pixels it is from every pixel of a shape to its edge. */
  private inward(mask: Uint8Array, w: number, h: number): Float32Array {
    const d = Float32Array.from(mask, (v) => (v ? 99 : 0));
    const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? 0 : d[y * w + x]!);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[y * w + x]) d[y * w + x] = Math.min(d[y * w + x]!, at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.4, at(x + 1, y - 1) + 1.4);
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) if (d[y * w + x]) d[y * w + x] = Math.min(d[y * w + x]!, at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.4, at(x - 1, y + 1) + 1.4);
    return d;
  }

  /** Which way a pixel faces: right, up, towards the viewer. */
  private facing(x: number, y: number): RGB {
    const { w, h, high } = this;
    const own = high[y * w + x]!;
    // The picture goes on beyond its frame; where nothing is painted there is an edge.
    const at = (u: number, v: number): number => (u < 0 || v < 0 || u >= w || v >= h ? own : this.kind[v * w + u] ? high[v * w + u]! : own - 2);
    const lean = (a: number, b: number): number => Math.min(2.2, Math.max(-2.2, (b - a) / 2)) * 0.8;
    const [dx, dy] = [lean(at(x - 1, y), at(x + 1, y)), lean(at(x, y - 1), at(x, y + 1))];
    const long = Math.hypot(dx, dy, 1);
    return [-dx / long, dy / long, 1 / long];
  }

  /** The body of the picture as RGBA, from the top: where every pixel faces, how far it stands out, and how it shines, in 16 steps, with its kind of life in between. */
  relief(): Uint8ClampedArray<ArrayBuffer> {
    const { w, h } = this;
    const out = new Uint8ClampedArray(w * h * 4);
    const lives = this.lives();
    for (let i = 0; i < w * h; i++) {
      out[i * 4 + 3] = lives[i * 4]! >> 4;
      const [x, y, z] = this.kind[i] ? this.facing(i % w, Math.floor(i / w)) : [0, 0, 1];
      out[i * 4] = (x + 1) * 127.5;
      out[i * 4 + 1] = (y + 1) * 127.5;
      if (!this.kind[i] || z < 0) continue;
      out[i * 4 + 2] = (this.high[i]! / TALL) * 255;
      out[i * 4 + 3] = Math.round(this.gloss[i]! * 15) * 16 + (lives[i * 4]! >> 4);
    }
    return out;
  }

  /** How dark a place is because of what stands around it: a hollow, or the shadow of something nearer the light. */
  private shaded(): Float32Array {
    const { w, h, high, kind } = this;
    const out = new Float32Array(w * h);
    // Sums over rows and columns give the mean height around a pixel at once.
    const sum = new Float64Array((w + 1) * (h + 1));
    const many = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const [i, k] = [y * w + x, (y + 1) * (w + 1) + x + 1];
        sum[k] = (kind[i] ? high[i]! : 0) + sum[k - 1]! + sum[k - w - 1]! - sum[k - w - 2]!;
        many[k] = (kind[i] ? 1 : 0) + many[k - 1]! + many[k - w - 1]! - many[k - w - 2]!;
      }
    }
    const R = 3;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (kind[i] !== 1) continue;
        const [x0, x1, y0, y1] = [Math.max(0, x - R), Math.min(w, x + R + 1), Math.max(0, y - R), Math.min(h, y + R + 1)];
        const over = (t: Float64Array): number => t[y1 * (w + 1) + x1]! - t[y0 * (w + 1) + x1]! - t[y1 * (w + 1) + x0]! + t[y0 * (w + 1) + x0]!;
        const own = high[i]!;
        out[i] = Math.min(0.2, Math.max(0, over(sum) / over(many) - own) * 0.07);
        for (let s = 1; s <= 11; s++) {
          const [u, v] = [Math.round(x - s * 0.72), y - s];
          if (u < 0 || v < 0) break;
          if (kind[v * w + u] && high[v * w + u]! > own + 0.6 + s * 0.62) {
            out[i] += 0.17;
            break;
          }
        }
      }
    }
    return out;
  }

  fade(y0: number, y1: number, ...stops: string[]): Fade {
    return { y0, y1, stops };
  }
  rect(x: number, y: number, w: number, h: number, fill: Paint, stuff: Stuff = 'smooth'): void {
    const px = 1 / this.s;
    // Nothing is thinner than one pixel, and edges snap to the grid so that equal things look equal.
    const snap = (v: number): number => Math.round(v * this.s) * px;
    const [l, b, r, t] = [snap(x), snap(y), Math.max(snap(x) + px, snap(x + w)), Math.max(snap(y) + px, snap(y + h))];
    this.stamp(l, b, r, t, (u, v) => u > l && u < r && v > b && v < t, fill, stuff);
  }
  round(x: number, y: number, w: number, h: number, r: number, fill: Paint, stuff: Stuff = 'smooth'): void {
    const k = Math.min(r, w / 2, h / 2);
    this.stamp(x, y, x + w, y + h, (u, v) => {
      if (u < x || u > x + w || v < y || v > y + h) return false;
      const [dx, dy] = [Math.max(x + k - u, u - x - w + k, 0), Math.max(y + k - v, v - y - h + k, 0)];
      return dx * dx + dy * dy <= k * k + 1e-9;
    }, fill, stuff);
  }
  poly(points: readonly Point[], fill: Paint, stuff: Stuff = 'smooth'): void {
    const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
    this.stamp(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), (u, v) => {
      let odd = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [a, b] = [points[i]!, points[j]!];
        if (a[1] > v !== b[1] > v && u < ((b[0] - a[0]) * (v - a[1])) / (b[1] - a[1]) + a[0]) odd = !odd;
      }
      return odd;
    }, fill, stuff);
  }
  disc(x: number, y: number, r: number, fill: Paint, ry = r, turn = 0, stuff: Stuff = 'smooth'): void {
    const [a, b] = [Math.max(r, 0.5 / this.s), Math.max(ry, 0.5 / this.s)];
    const [c, d, far] = [Math.cos(turn), Math.sin(turn), Math.max(a, b)];
    this.stamp(x - far, y - far, x + far, y + far, (u, v) => {
      const [p, q] = [((u - x) * c + (v - y) * d) / a, ((v - y) * c - (u - x) * d) / b];
      return p * p + q * q <= 1;
    }, fill, stuff);
  }
  /** A line through all points; `bent` rounds the corners. */
  line(points: readonly Point[], wide: number, stroke: Paint, bent = false, stuff: Stuff = 'flat'): void {
    const way: Point[] = [];
    if (!bent) way.push(...points);
    else {
      way.push(points[0]!);
      for (let i = 1; i < points.length; i++) {
        const [a, p] = [way.at(-1)!, points[i]!];
        const last = i === points.length - 1;
        const q: Point = last ? p : [(p[0] + points[i + 1]![0]) / 2, (p[1] + points[i + 1]![1]) / 2];
        for (let k = 1; k <= 8; k++) {
          const t = k / 8;
          way.push([(1 - t) ** 2 * a[0] + 2 * t * (1 - t) * p[0] + t * t * q[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * p[1] + t * t * q[1]]);
        }
      }
    }
    const r = Math.max(wide / 2, 0.55 / this.s);
    for (let i = 1; i < way.length; i++) {
      const [[ax, ay], [bx, by]] = [way[i - 1]!, way[i]!];
      const [dx, dy] = [bx - ax, by - ay];
      const long = dx * dx + dy * dy || 1e-9;
      this.stamp(Math.min(ax, bx) - r, Math.min(ay, by) - r, Math.max(ax, bx) + r, Math.max(ay, by) + r, (u, v) => {
        const t = Math.min(1, Math.max(0, ((u - ax) * dx + (v - ay) * dy) / long));
        return (u - ax - dx * t) ** 2 + (v - ay - dy * t) ** 2 <= r * r;
      }, stroke, stuff);
    }
  }
  ring(x: number, y: number, r: number, wide: number, stroke: Paint): void {
    const half = Math.max(wide / 2, 0.55 / this.s);
    this.stamp(x - r - half, y - r - half, x + r + half, y + r + half, (u, v) => Math.abs(Math.hypot(u - x, v - y) - r) <= half, stroke, 'flat');
  }
  /** A window or a gate with a round top; `h` is its full height. */
  arch(x: number, y: number, w: number, h: number, fill: Paint, stuff: Stuff = 'smooth'): void {
    const r = w / 2;
    this.stamp(x, y, x + w, y + h, (u, v) => u > x && u < x + w && v > y && (v < y + h - r ? true : (u - x - r) ** 2 + (v - y - h + r) ** 2 < r * r), fill, stuff);
  }
  /** Hills, dunes, tree tops: everything below a wandering line. */
  ridge(y: number, high: number, rough: number, fill: Paint, sharp = false, stuff: Stuff = 'rock'): void {
    const [a, b, d] = [this.rnd(0, 9), this.rnd(0, 9), this.rnd(0, 9)];
    const top = (x: number): number => {
      const n = Math.sin(x * rough + a) * 0.55 + Math.sin(x * rough * 2.3 + b) * 0.3 + Math.sin(x * rough * 5.1 + d) * 0.15;
      return y + high * (sharp ? 1 - Math.abs(n) * 1.7 : n);
    };
    this.stamp(-WIDE / 2, LOW, WIDE / 2, y + high * 1.1, (u, v) => v < top(u), fill, stuff);
  }

  /** A lamp: it lights what is painted around it, in steps. `rgb` is r, g, b. */
  glow(x: number, y: number, r: number, rgb: string, a: number): void {
    this.lamps.push({ x, y, r, tone: parse(`rgb(${rgb})`)[0], a });
  }
  /** Breathing out, as it is drawn in pixels: one row at `y` is taken away, and everything above it sinks. */
  sink(y: number): void {
    const { w } = this;
    const row = Math.round((this.y0 - y) * this.s);
    for (const [list, n] of [[this.rgb, 3], [this.light, 1], [this.kind, 1], [this.piece, 1], [this.high, 1], [this.gloss, 1]] as const) {
      list.copyWithin(w * n, 0, row * w * n);
      list.fill(0, 0, w * n);
    }
  }

  /** The pixels `fn` has painted, all of which belong to the piece `from` or a later one, from the top. */
  private touched(from: number, fn: () => void): number[] {
    const before = this.box;
    this.box = [Infinity, Infinity, -Infinity, -Infinity];
    fn();
    const [ax, ay, bx, by] = this.box as [number, number, number, number];
    this.box = [Math.min(before[0]!, ax), Math.min(before[1]!, ay), Math.max(before[2]!, bx), Math.max(before[3]!, by)];
    const mine: number[] = [];
    // A line around a thing lies one pixel outside.
    for (let y = Math.max(0, ay - 1); y <= Math.min(this.h - 1, by + 1); y++) for (let x = Math.max(0, ax - 1); x <= Math.min(this.w - 1, bx + 1); x++) if (this.piece[y * this.w + x]! >= from) mine.push(y * this.w + x);
    return mine;
  }
  /** Whatever `fn` draws shines by itself: windows, flames, signs. `life` is what it does besides. */
  shine(fn: () => void, life?: Life): void {
    if (life) return this.live(life, () => this.shine(fn));
    const was = ++this.pieces;
    for (const i of this.touched(was, fn)) this.kind[i] = 2;
  }
  /** Whatever `fn` draws moves by itself. It is held at its foot, or hangs from its top; `much` is how freely it moves. */
  live(life: Life, fn: () => void, held: 'foot' | 'top' = 'foot', much = 1): void {
    const { w, piece } = this;
    const from = ++this.pieces;
    const own = ++this.living;
    const mine = this.touched(from, fn);
    // Whatever comes next lies in front of it.
    this.pieces++;
    if (!mine.length) return;
    const [top, foot] = [Math.floor(mine[0]! / w), Math.floor(mine.at(-1)! / w)];
    for (const i of mine) {
      const down = (Math.floor(i / w) - top) / Math.max(1, foot - top);
      this.life[i] = LIVES.indexOf(life);
      // Stars and windows have each their own time, a banner moves as one.
      this.phase[i] = life === 'turn' ? this.wheels.length - 1 : hash(life === 'twinkle' || life === 'window' ? piece[i]! : own, 5) * 255;
      this.reach[i] = (held === 'top' ? down : 1 - down) * much * 255;
      this.since[i] = from;
    }
  }
  /** Whatever `fn` draws turns around x, y, at `speed` radians a second. */
  turn(x: number, y: number, r: number, speed: number, fn: () => void): void {
    this.wheels.push([(x - this.x0) * this.s, (this.y0 - y) * this.s, r * this.s + 1, speed]);
    this.live('turn', fn);
  }

  /** The life of the picture as RGBA, from the top: its kind, its time, its reach, and whether the pixel is its own or only lies in its way. */
  lives(): Uint8ClampedArray<ArrayBuffer> {
    const { w, h, life, kind, piece, since } = this;
    const out = new Uint8ClampedArray(w * h * 4);
    const near = new Uint8Array(w * h).fill(255);
    for (let i = 0; i < w * h; i++) if (life[i]) out.set([life[i]! << 4, this.phase[i]!, this.reach[i]!, 255], i * 4);
    for (let i = 0; i < w * h; i++) {
      const own = LIVES[life[i]!]!;
      const [x, y] = [i % w, Math.floor(i / w)];
      const lend = (u: number, v: number): void => {
        if (u < 0 || v < 0 || u >= w || v >= h) return;
        const j = v * w + u;
        const far = Math.abs(u - x) + Math.abs(v - y);
        // Only what was there before it: it never moves over what stands in front of it.
        if (life[j] || (kind[j] && piece[j]! >= since[i]!) || far >= near[j]!) return;
        near[j] = far;
        out.set([life[i]! << 4, this.phase[i]!, this.reach[i]!, 128], j * 4);
      };
      const room = own === 'screen' ? 0 : ROOM[own];
      if (!room || (life[i - 1] === life[i] && life[i + 1] === life[i] && life[i - w] === life[i] && life[i + w] === life[i])) continue;
      for (let v = y - room; v <= y + room; v++) for (let u = x - room; u <= x + room; u++) lend(u, v);
    }
    this.wheels.forEach(([cx, cy, r], n) => {
      for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(h - 1, cy + r); y++) {
        for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, cx + r); x++) {
          const j = y * w + x;
          if (!out[j * 4] && (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) out.set([LIVES.indexOf('turn') << 4, n, 0, 128], j * 4);
        }
      }
    });
    return out;
  }

  /** Whatever `fn` draws is one thing, and gets a dark line around it: `within` only where something is painted already. */
  thing(fn: () => void, within = false): void {
    const { w, h, box: before } = this;
    const from = ++this.pieces;
    this.box = [Infinity, Infinity, -Infinity, -Infinity];
    fn();
    const [ax, ay, bx, by] = this.box as [number, number, number, number];
    this.box = [Math.min(before[0]!, ax), Math.min(before[1]!, ay), Math.max(before[2]!, bx), Math.max(before[3]!, by)];
    const edge: [number, RGB][] = [];
    const mine = (x: number, y: number): boolean => x >= 0 && x < w && y >= 0 && y < h && this.piece[y * w + x]! >= from;
    for (let y = Math.max(0, ay - 1); y <= Math.min(h - 1, by + 1); y++) {
      for (let x = Math.max(0, ax - 1); x <= Math.min(w - 1, bx + 1); x++) {
        if (mine(x, y) || (within && !this.kind[y * w + x])) continue;
        const k = (mine(x - 1, y) ? y * w + x - 1 : mine(x + 1, y) ? y * w + x + 1 : mine(x, y - 1) ? (y - 1) * w + x : mine(x, y + 1) ? (y + 1) * w + x : -1) * 3;
        if (k < 0) continue;
        edge.push([y * w + x, tone([this.rgb[k]!, this.rgb[k + 1]!, this.rgb[k + 2]!], within ? 0.16 : 0.04)]);
      }
    }
    for (const [i, c] of edge) {
      this.rgb.set(c, i * 3);
      this.light[i] = 0.42;
      this.high[i] = Math.max(0.8, this.kind[i] ? this.high[i]! : 0);
      this.gloss[i] = 0;
      this.kind[i] = 1;
      this.life[i] = 0;
      this.piece[i] = this.pieces;
    }
  }

  /** The finished picture as RGBA, from the top. `dusk` is how much light there is without any lamp. Alpha tells lit things from lamps. */
  develop(dusk = 1): Uint8ClampedArray<ArrayBuffer> {
    const { w, h, s } = this;
    const day = settled(dusk);
    const out = new Uint8ClampedArray(w * h * 4);
    const glow = new Float32Array(w * h * 3);
    const dark = this.shaded();
    const face = new Float32Array(w * h * 3);
    for (let i = 0; i < w * h; i++) if (this.kind[i]) face.set(this.facing(i % w, Math.floor(i / w)), i * 3);
    for (const l of this.lamps) {
      const [cx, cy, r] = [(l.x - this.x0) * s, (this.y0 - l.y) * s, l.r * s];
      for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(h - 1, cy + r); y++) {
        for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(w - 1, cx + r); x++) {
          const [dx, dy] = [cx - x - 0.5, y + 0.5 - cy];
          const d = Math.hypot(dx, dy) / r;
          if (d >= 1) continue;
          const i = (y * w + x) * 3;
          // It hangs a little in front of the wall: what faces it is bright, what turns away is not.
          const long = Math.hypot(dx, dy, 7);
          const facing = (face[i]! * dx + face[i + 1]! * dy + face[i + 2]! * 7) / long;
          const k = l.a * (1 - d) ** 1.7 * Math.min(1.35, Math.max(0.18, 0.4 + 0.8 * facing));
          for (const j of [0, 1, 2] as const) glow[i + j]! += (l.tone[j] / 255) * k;
        }
      }
    }
    for (let i = 0; i < w * h; i++) {
      const kind = this.kind[i]!;
      if (!kind) continue;
      const base: RGB = [this.rgb[i * 3]!, this.rgb[i * 3 + 1]!, this.rgb[i * 3 + 2]!];
      const seam = grain(i % w, Math.floor(i / w));
      const warm = [glow[i * 3]!, glow[i * 3 + 1]!, glow[i * 3 + 2]!];
      const lamp = kind > 1 ? 0 : Math.min(1.1, Math.max(...warm));
      // Light comes in steps, and only the seams between them are dithered.
      const key = (face[i * 3]! * KEY[0] + face[i * 3 + 1]! * KEY[1] + (face[i * 3 + 2]! - 1) * KEY[2]) * 0.42;
      const level = (kind > 1 ? 0.5 + (this.light[i]! - 0.5) * 0.6 : Math.max(0.04, this.light[i]! + key - dark[i]!) * day + lamp * (0.52 - dark[i]!)) * STEPS;
      const step = Math.min(STEPS, Math.max(0, Math.floor(level + 0.32 + seam * 0.36))) / STEPS;
      const c = tone(base, step);
      const bright = Math.floor(lamp * 5 + seam * 0.7) / 5;
      const top = Math.max(0.001, ...warm);
      for (const j of [0, 1, 2] as const) out[i * 4 + j] = c[j] * (1 - bright * 0.35) + (c[j] * 0.5 + base[j] * 0.35 + 46) * (warm[j]! / top) * bright * 0.62;
      out[i * 4 + 3] = kind > 1 ? LAMP : LIT;
    }
    return out;
  }
}
