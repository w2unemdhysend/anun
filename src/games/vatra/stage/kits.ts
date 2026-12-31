import { BufferAttribute, BufferGeometry } from 'three';
import type { Kit } from '../art/plan';
import { STANDS } from '../world/furnish';
import type { BiomeId } from '../world/plan';
import { CARD } from './leaves';
import { CUT, DARK, GLOW, GOLD, IRON, Mason, range, ROUGH, TRIM, WOOD, type Fine, type V } from './pieces';
import { rack } from './rack';

/**
 * Everything a place is dressed with that is not a wall: trees, rocks, ice, mushrooms, boilers, fronts of houses, lamps. Sizes come
 * from world/furnish.ts: what one runs into is as thick as it looks. All stand on y = 0.
 */
const { PI, cos, sin, min, max, exp, hypot, sqrt } = Math;
const S = 2;

/** Dice that always fall the same. */
function dice(seed: number): (a?: number, b?: number) => number {
  let s = seed;
  return (a = 0, b = 1) => a + ((((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 8) / 16777216) * (b - a));
}
const at3 = (x: number, y: number, z: number): number => {
  const s = sin(x * 127.1 + y * 269.5 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
/** Soft bumps, -1 to 1. */
function bump(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const s = (t: number): number => t * t * (3 - 2 * t);
  const [u, v, w] = [s(x - i), s(y - j), s(z - k)];
  const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
  const q = (a: number, b: number): number => mix(at3(i, j + a, k + b), at3(i + 1, j + a, k + b), u);
  return mix(mix(q(0, 0), q(1, 0), v), mix(q(0, 1), q(1, 1), v), w) * 2 - 1;
}
const round = (n: number): number[] => Array.from({ length: n }, (_, i) => (i / n) * PI * 2);
/** The face where a round thing is cut, seen from above. */
const stub = (m: Mason, r: number, n: number, x = 0, z = 0): Mason => m.disc(x, z, r, n);

/* ------------------------------------------------------------ trees */

/** How a tree of size 1 grows: height of its trunk, and where the ends of its boughs are. */
const LIMBS: readonly (readonly [number, number, number])[] = [[2.5, 6.9, 0.7], [-1.5, 7.7, 2], [-0.8, 7, -2.4], [0.5, 9, 0.2]];

export function trunk(fine: Fine, land: BiomeId): BufferGeometry {
  const m = new Mason();
  const n = [6, 9, 13][fine]!;
  const r = STANDS.trunk.r;
  const pine = land === 'pinewood';
  const broad = land === 'jungle';
  const roots = broad ? 5 : 4;
  const tall = pine ? 15.6 : broad ? 9.6 : 4.5;
  const steps = [5, 8, 12][fine]!;
  const rows = range(steps).map((t): V[] => {
    const y = t ** (pine ? 1.5 : 1.7) * tall;
    const thin = pine ? r * (0.92 - 0.86 * (y / tall)) : broad ? r * (0.9 - 0.42 * (y / tall)) : r * (0.88 - 0.3 * (y / tall));
    const [bx, bz] = pine ? [0, 0] : [bump(1.3, y * 0.2, 0.4) * min(1, y * 0.2) * 0.5, bump(7.3, y * 0.2, 4.4) * min(1, y * 0.2) * 0.5];
    return round(n).map((a) => {
      // Roots run out at the foot of it.
      const root = max(0, cos(a * roots + 0.6)) ** 3 * exp(-y * (broad ? 1.05 : 2.4)) * (broad ? 1.05 : 0.6);
      const q = thin * (1 + root) + bump(cos(a) * 1.6, y * 0.7, sin(a) * 1.6) * 0.07;
      return [bx + cos(a) * q, y - 0.12, bz + sin(a) * q];
    });
  });
  m.hull(rows);
  stub(m, r * 0.82, n);
  if (land === 'ashwood')
    for (const [x, y, z] of LIMBS) {
      const top = rows.at(-1)!;
      const [cx, cz] = [top.reduce((q, v) => q + v[0], 0) / n, top.reduce((q, v) => q + v[2], 0) / n];
      m.hull(range(fine + 2).map((t): V[] => {
        const w = r * (0.5 - 0.4 * t);
        const [px, py, pz] = [cx + (x - cx) * t ** 1.3, tall - 0.5 + (y - tall + 0.5) * t, cz + (z - cz) * t ** 1.3];
        return round(max(4, n - 5)).map((a) => [px + cos(a) * w, py - (cos(a) * x + sin(a) * z) * 0.1, pz + sin(a) * w]);
      }));
    }
  if (broad && fine)
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26 + 0.4;
      m.hull(range(3).map((t): V[] => {
        const w = 0.2 - 0.14 * t;
        const [q, y] = [0.2 + t * 2.4, 7.4 + t * 2.1 + (i % 2) * 0.5];
        return round(5).map((b) => [cos(a) * q + cos(b) * w, y, sin(a) * q + sin(b) * w]);
      }));
    }
  return m.done();
}

/** Lies along x: its middle at the origin, as long as the four posts it is made of (world/furnish.ts). */
export function log(fine: Fine): BufferGeometry {
  const m = new Mason();
  const r = STANDS.log.r * 0.95;
  const n = [6, 9, 14][fine]!;
  const ends = 2.35;
  const rows = range([3, 6, 10][fine]!).map((t): V[] => {
    const x = -ends + 2 * ends * t;
    return round(n).map((a) => {
      const q = r * (1 - 0.12 * t) + bump(x * 0.9, cos(a) * 1.7, sin(a) * 1.7) * 0.06;
      return [x, max(-0.1, r * 0.86 + sin(a) * q), cos(a) * q];
    });
  });
  m.hull(rows);
  // Broken ends show the wood.
  for (const [row, s] of [[rows[0]!, -1], [rows.at(-1)!, 1]] as const) {
    const c: V = [row[0]![0] - s * 0.16, r * 0.86, 0];
    for (let i = 0; i < n; i++) {
      const [a, b] = [row[i]!, row[(i + 1) % n]!];
      m.tri(c, s > 0 ? b : a, s > 0 ? a : b, WOOD);
    }
  }
  if (fine) for (const [x, a] of [[-1.2, 0.5], [0.7, -0.7]] as const) m.hull(range(2).map((t): V[] => round(5).map((b) => [x + cos(b) * (0.13 - 0.08 * t) + t * 0.3, r * 1.3 + t * 0.62, sin(b) * (0.13 - 0.08 * t) + a * (0.4 + t * 0.5)])));
  return m.done();
}

/** Cards with leaves: a corner of each, two sides of it, which picture of the sheet, and where up is for the light. */
class Leaves {
  private readonly p: number[] = [];
  private readonly n: number[] = [];
  private readonly u: number[] = [];
  private readonly k: number[] = [];
  private readonly x: number[] = [];
  shape = 0;

  /** The foot of a card is `at`; it is `wide` along `a` and grows along `b`. `bow` bends its middle, `cut` leaves out the lower part of the picture. */
  card(at: V, a: V, b: V, cell: number, normal: V, bow: V = [0, 0, 0], halves = 1): this {
    const i = this.p.length / 3;
    const l = hypot(...normal) || 1;
    for (let r = 0; r <= halves; r++) {
      const t = r / halves;
      const k = 4 * t * (1 - t);
      for (const s of [-0.5, 0.5]) {
        this.p.push(at[0] + a[0] * s + b[0] * t + bow[0] * k, at[1] + a[1] * s + b[1] * t + bow[1] * k, at[2] + a[2] * s + b[2] * t + bow[2] * k);
        this.n.push(normal[0] / l, normal[1] / l, normal[2] / l);
        this.u.push(((cell & 1) + 0.015 + 0.97 * (s + 0.5)) / 2, ((cell >> 1) + 0.985 - 0.97 * t) / 2);
        this.k.push(this.shape);
      }
      if (r) this.x.push(i + r * 2 - 2, i + r * 2 - 1, i + r * 2, i + r * 2, i + r * 2 - 1, i + r * 2 + 1);
    }
    return this;
  }
  done(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.u), 2));
    g.setAttribute('aShape', new BufferAttribute(new Float32Array(this.k), 1));
    g.setIndex(this.x);
    return g;
  }
}

/** The crown of a tree of size 1, on the trunk that belongs to it. */
export function crown(fine: Fine, land: BiomeId): BufferGeometry {
  const l = new Leaves();
  const rnd = dice(77);
  if (land === 'pinewood') {
    const tiers = [6, 9, 13][fine]!;
    for (let t = 0; t < tiers; t++) {
      const k = t / (tiers - 1);
      const y = 3.3 + 12.3 * k ** 0.92;
      const long = 3.5 * (1 - k) ** 0.82 + 0.55;
      const n = max(3, Math.round(([5, 6, 7][fine]! + (fine ? 1 : 0)) * (1 - 0.42 * k)));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * PI * 2 + t * 1.9 + rnd(-0.2, 0.2);
        const q = long * rnd(0.82, 1.08);
        const roll = (i % 2 ? 1 : -1) * rnd(0.35, 0.75);
        const [c, s] = [cos(a), sin(a)];
        const w = q * 0.86 + 0.3;
        l.card([c * 0.12, y + rnd(-0.2, 0.2), s * 0.12], [-s * w * cos(roll), sin(roll) * w, c * w * cos(roll)], [c * q, -q * (0.34 + 0.16 * (1 - k)), s * q], CARD.bough, [c * 0.55, 1, s * 0.55], [0, q * 0.13, 0], fine ? 2 : 1);
      }
    }
    // The tip.
    for (const a of [0.3, 1.87]) l.card([0, 14.4, 0], [cos(a) * 0.9, 0, sin(a) * 0.9], [0, 2.4, 0], CARD.bough, [cos(a + 1.57), 0.6, sin(a + 1.57)]);
    return l.done();
  }
  const broad = land === 'jungle';
  const lobes: [number, number, number, number][] = broad
    ? [[0, 10.9, 0, 2.6], ...round(5).map((a, i): [number, number, number, number] => [cos(a + 0.4) * 2.7, 9.6 + (i % 2) * 0.8, sin(a + 0.4) * 2.7, 2])]
    : [...LIMBS.map(([x, y, z]): [number, number, number, number] => [x, y + 0.4, z, 1.75]), [0.2, 7.7, -0.4, 1.7]];
  const many = [4, 9, 15][fine]!;
  const size = (broad ? 3.1 : 2.3) * [1.45, 1.12, 1][fine]!;
  for (const [x, y, z, r] of lobes)
    for (let i = 0; i < many; i++) {
      // Evenly over a ball, thinner below.
      const h = 1 - (1.6 * (i + 0.5)) / many;
      const a = i * 2.4 + x * 3;
      const q = sqrt(max(0, 1 - h * h));
      const d: V = [cos(a) * q, h, sin(a) * q];
      const c: V = [x + d[0] * r * 0.72, y + d[1] * r * 0.5, z + d[2] * r * 0.72];
      // The card stands across the way out, and a little askew.
      const t = rnd(0, PI * 2);
      const side: V = [-sin(a), 0, cos(a)];
      const up: V = [-cos(a) * h, q, -sin(a) * h];
      const w = size * rnd(0.82, 1.12);
      const tilt = rnd(-0.5, 0.5);
      const e: V = [side[0] * cos(t) + up[0] * sin(t) + d[0] * tilt, side[1] * cos(t) + up[1] * sin(t) + d[1] * tilt, side[2] * cos(t) + up[2] * sin(t) + d[2] * tilt];
      const f: V = [up[0] * cos(t) - side[0] * sin(t), up[1] * cos(t) - side[1] * sin(t), up[2] * cos(t) - side[2] * sin(t)];
      l.card([c[0] - f[0] * w * 0.5, c[1] - f[1] * w * 0.5, c[2] - f[2] * w * 0.5], [e[0] * w, e[1] * w, e[2] * w], [f[0] * w, f[1] * w, f[2] * w], CARD.bough, [d[0] * 0.8, d[1] * 0.7 + 0.45, d[2] * 0.8]);
    }
  return l.done();
}

export const SPRIG = { bush: 0, tuft: 1, vine: 2 } as const;
/** Bush, tuft and vine in one: every one shows only its own shape. */
export function sprig(fine: Fine): BufferGeometry {
  const l = new Leaves();
  const rnd = dice(31);
  l.shape = SPRIG.bush;
  const n = [3, 5, 7][fine]!;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2;
    const [c, s] = [cos(a), sin(a)];
    const lean = rnd(0.2, 0.62);
    const w = rnd(1.4, 1.9);
    l.card([c * 0.16, -0.08, s * 0.16], [-s * w, 0, c * w], [c * lean, rnd(1, 1.35), s * lean], CARD.bush, [c * 0.5, 1, s * 0.5], [c * 0.06, 0.05, s * 0.06], fine > 1 ? 2 : 1);
  }
  l.shape = SPRIG.tuft;
  for (let i = 0; i < (fine ? 3 : 2); i++) {
    const a = i * 1.05 + 0.3;
    l.card([0, -0.03, 0], [cos(a) * 1.1, 0, sin(a) * 1.1], [rnd(-0.1, 0.1), 0.8, rnd(-0.1, 0.1)], CARD.tuft, [0, 1, 0]);
  }
  l.shape = SPRIG.vine;
  // Hangs down from y = 0. The picture grows upwards, so its card stands on its head.
  for (const a of fine ? [0, 1.2] : [0]) l.card([0, 0, 0], [cos(a) * 1.9, 0, sin(a) * 1.9], [0, -3.4, 0], CARD.vine, [sin(a), 0.5, cos(a)]);
  return l.done();
}

/* ------------------------------------------------------------ rock and ice */

/** A boulder one metre wide to every side and one metre high. The number of its corners grows fourfold with every step. */
export function rock(fine: Fine): BufferGeometry {
  const m = new Mason();
  const [rows, n] = [[3, 7], [6, 11], [9, 16]][fine]! as [number, number];
  const skin = range(rows).map((t): V[] => {
    const h = -0.36 + 1.36 * sin((t * PI) / 2) ** 0.92;
    const q = sqrt(max(0, 1 - max(0, h) ** 2.4)) * (t === 1 ? 0.02 : 1);
    return round(n).map((a) => {
      const [x, y, z] = [cos(a) * q, h, sin(a) * q];
      // Flat faces with edges: every point is held back by a few planes.
      let k = 1.08 + bump(x * 1.7 + 3, y * 1.7, z * 1.7) * 0.16;
      for (const [u, v, w, d] of [[0.8, 0.5, 0.3, 0.82], [-0.5, 0.7, 0.5, 0.86], [-0.7, 0.2, -0.68, 0.8], [0.3, 0.55, -0.77, 0.84], [0.05, 0.98, 0.1, 0.9], [0.5, 0.05, 0.86, 0.84]] as const) {
        const s = x * u + y * v + z * w;
        if (s > 0) k = min(k, d / s);
      }
      return [x * k, y * k, z * k];
    });
  });
  return m.hull(skin).done();
}

/** Six-sided pillars of basalt that lean on each other. */
export function stack(fine: Fine): BufferGeometry {
  const m = new Mason();
  const rnd = dice(5);
  const { r, y } = STANDS.stack;
  const spots: [number, number, number][] = [[0, 0, 1]];
  for (let i = 0; i < 6; i++) spots.push([cos(i * 1.047 + 0.3) * 0.95, sin(i * 1.047 + 0.3) * 0.95, rnd(0.5, 0.95)]);
  if (fine) for (let i = 0; i < (fine > 1 ? 9 : 5); i++) spots.push([cos(i * (fine > 1 ? 0.7 : 1.26)) * rnd(1.4, 1.62), sin(i * (fine > 1 ? 0.7 : 1.26)) * rnd(1.4, 1.62), rnd(0.14, 0.52)]);
  for (const [x, z, k] of spots) {
    const w = (fine ? 0.6 : 0.75) * rnd(0.86, 1.08);
    const h = y * k;
    m.prism(x * (r / 1.75), z * (r / 1.75), fine > 1 ? [[-0.2, w], [h * 0.4, w * 0.97], [h * 0.4 + 0.05, w * 0.92], [h - 0.09, w * 0.94], [h, w * 0.84]] : [[-0.2, w], [h, w * 0.9]], 6, ROUGH, { turn: 0.3 });
  }
  return m.done();
}

/** Needles of ice. */
export function spire(fine: Fine): BufferGeometry {
  const m = new Mason();
  const rnd = dice(9);
  const { r, y } = STANDS.spire;
  const list: [number, number, number, number][] = [[0, 0, 1.02, 0.66]];
  for (let i = 0; i < [3, 5, 8][fine]!; i++) {
    const a = i * 2.4;
    const q = r * rnd(0.5, 0.86);
    list.push([cos(a) * q, sin(a) * q, rnd(0.24, 0.66), rnd(0.26, 0.42)]);
  }
  for (const [x, z, k, w] of list) {
    const h = y * k;
    m.prism(x, z, [[-0.2, w], [h * 0.58, w * 0.8], [h * 0.8, w * 0.44], [h, 0.02]], fine ? 6 : 5, ROUGH, { turn: x * 3, lean: [x * 0.09, z * 0.09] });
  }
  return m.done();
}

/** Signs nobody has ever read: short strokes inside a square of one metre. Made up for this game. */
const SIGNS: readonly (readonly (readonly [number, number, number, number])[])[] = [
  [[0.2, 0.1, 0.2, 0.62], [0.2, 0.62, 0.55, 0.9], [0.55, 0.9, 0.8, 0.55], [0.42, 0.3, 0.8, 0.12]],
  [[0.5, 0.05, 0.5, 0.42], [0.24, 0.42, 0.76, 0.42], [0.24, 0.42, 0.14, 0.86], [0.76, 0.42, 0.66, 0.9]],
  [[0.16, 0.2, 0.62, 0.06], [0.62, 0.06, 0.84, 0.44], [0.3, 0.52, 0.84, 0.44], [0.3, 0.52, 0.4, 0.92]],
];
function sign(m: Mason, which: number, x: number, y: number, z: number, size: number, turn: number, mat: number): void {
  const [c, s] = [cos(turn), sin(turn)];
  for (const [x0, y0, x1, y1] of SIGNS[which % SIGNS.length]!) {
    const l = hypot(x1 - x0, y1 - y0);
    const [ux, uy] = [((x1 - x0) / l) * 0.036, ((y1 - y0) / l) * 0.036];
    const v = (a: number, b: number): V => [x + c * (a - 0.5) * size, y + b * size, z - s * (a - 0.5) * size];
    m.quad(v(x0 - ux + uy, y0 - uy - ux), v(x1 + ux + uy, y1 + uy - ux), v(x1 + ux - uy, y1 + uy + ux), v(x0 - ux - uy, y0 - uy + ux), mat);
  }
}

/** Four sides, a gilded point, and a column of signs. */
export function obelisk(fine: Fine): BufferGeometry {
  const m = new Mason();
  const { r, y } = STANDS.obelisk;
  const w = r * 1.12;
  m.prism(0, 0, [[-0.3, w * 1.18], [0.5, w * 1.18], [0.62, w * 1.04]], 4, TRIM, { turn: PI / 4 });
  m.prism(0, 0, [[0.62, w * 0.98], [y * 0.86, w * 0.7]], 4, ROUGH, { turn: PI / 4 });
  m.prism(0, 0, [[y * 0.86, w * 0.73], [y * 0.875, w * 0.73], [y, 0.02]], 4, GOLD, { turn: PI / 4 });
  if (fine)
    for (let side = 0; side < 4; side++) {
      const a = (side * PI) / 2;
      for (let i = 0; i < 4; i++) {
        const h = 1.2 + i * 1.12;
        const d = (w * (0.98 - 0.28 * ((h + 0.4 - 0.62) / (y * 0.86 - 0.62)))) / Math.SQRT2 + 0.012;
        sign(m, i + side, sin(a) * d, h, cos(a) * d, 0.72, a, DARK);
      }
    }
  return m.done();
}

/* ------------------------------------------------------------ mushrooms */

/** A dome with gills under it. Pairs of height and radius go around the edge from the top of the dome back to the stem. */
function cap(m: Mason, y: number, r: number, high: number, n: number, seed: number, top = ROUGH, under = GLOW, wave = 0.12): void {
  const line: [number, number, number][] = [[0, 1, top], [0.3, 0.95, top], [0.62, 0.76, top], [0.86, 0.45, top], [0.97, 0.18, top], [1, 0, top]];
  const ring = (k: number, h: number, low = 1): V[] => round(n).map((a) => [cos(a) * r * k * (1 + bump(cos(a) * 1.3 + seed, 0, sin(a) * 1.3) * wave), y + high * h * low + bump(cos(a) * 1.2, seed, sin(a) * 1.2) * high * 0.18 * k, sin(a) * r * k * (1 + bump(cos(a) * 1.3 + seed, 0, sin(a) * 1.3) * wave)]);
  // Hull goes from below to above, so from the edge to the top.
  m.hull([...line].reverse().map(([k, h]) => ring(k, h)), top);
  m.hull([ring(0.16, 0.16), ring(0.55, 0.1), ring(0.9, -0.02), ring(1, 0)], under);
}

/** A giant one: a leg as thick as a man and a roof six metres wide. Bark is what the leg is made of, growth the cap. */
export function shroom(fine: Fine): BufferGeometry {
  const m = new Mason();
  const n = [7, 11, 16][fine]!;
  const r = STANDS.shroom.r;
  m.hull(range([3, 5, 8][fine]!).map((t): V[] => {
    const y = t * 6.4;
    const q = r * (0.94 - 0.36 * sin(t * PI * 0.62) + 0.42 * exp(-y * 1.6) + 0.5 * max(0, t - 0.86));
    return round(n).map((a) => [cos(a) * q + bump(0.5, y * 0.25, 3) * 0.35 * t + bump(cos(a) * 2, y, sin(a) * 2) * 0.03, y - 0.1, sin(a) * q + bump(4.5, y * 0.25, 1) * 0.35 * t]);
  }), TRIM);
  // A torn skirt under the cap.
  if (fine) m.hull([[4.35, 1.04], [4.75, 0.7], [5, 0.42]].map(([y, q]): V[] => round(n).map((a) => [cos(a) * q! * (1 + 0.16 * bump(cos(a) * 3, 2, sin(a) * 3)), y! + 0.2 * bump(cos(a) * 3, 5, sin(a) * 3), sin(a) * q!])), TRIM);
  cap(m, 5.7, 3.15, 1.95, n + (fine ? 6 : 1), 3);
  return stub(m, r * 0.72, n).done();
}

/** What one bounces on: low, wide, elastic. */
export function pad(fine: Fine): BufferGeometry {
  const m = new Mason();
  const n = [9, 15, 22][fine]!;
  m.hull([[-0.1, 0.62], [0.16, 0.5], [0.3, 0.56]].map(([y, q]): V[] => round(n).map((a) => [cos(a) * q!, y!, sin(a) * q!])), TRIM);
  cap(m, 0.2, 1.55, 0.42, n, 8, ROUGH, GLOW, 0.05);
  if (fine) for (let i = 0; i < 9; i++) {
    const [a, q] = [i * 2.4, 0.42 + 0.11 * i];
    const y = 0.2 + 0.42 * sqrt(max(0, 1 - (q / 1.55) ** 2)) - 0.02;
    m.hull([[0, 0.15], [0.035, 0.1], [0.045, 0]].map(([h, w]): V[] => round(7).map((b) => [cos(a) * q + cos(b) * w!, y + h!, sin(a) * q + sin(b) * w!])), GLOW);
  }
  return m.done();
}

/** A few small ones together. They are a lamp. */
export function glowcap(fine: Fine): BufferGeometry {
  const m = new Mason();
  const rnd = dice(21);
  const n = [5, 8, 11][fine]!;
  for (let i = 0; i < [4, 6, 9][fine]!; i++) {
    const [a, q] = [i * 2.4, i ? rnd(0.18, 0.52) : 0];
    const h = i ? rnd(0.24, 0.8) : 1.02;
    const w = i ? rnd(0.12, 0.24) : 0.36;
    const [x, z] = [cos(a) * q, sin(a) * q];
    m.hull([[-0.05, 0.075], [h * 0.5, 0.045], [h, 0.05]].map(([y, r]): V[] => round(5).map((b) => [x + cos(b) * r!, y!, z + sin(b) * r!])), TRIM);
    const ring = (k: number, y: number): V[] => round(n).map((b) => [x + cos(b) * w * k, h + y * w, z + sin(b) * w * k]);
    m.hull([ring(1, -0.12), ring(0.94, 0.24), ring(0.68, 0.56), ring(0.3, 0.76), ring(0, 0.8)], i % 3 === 1 ? ROUGH : GLOW);
    m.hull([ring(0.2, 0.02), ring(1, -0.12)], GLOW);
  }
  return m.done();
}

/** A pod full of spores: a bulb held by leaves. */
export function pod(fine: Fine): BufferGeometry {
  const m = new Mason();
  const n = [6, 9, 13][fine]!;
  const ring = (y: number, r: number, k = 0): V[] => round(n).map((a) => [cos(a) * r * (1 + k * cos(a * 5)), y, sin(a) * r * (1 + k * cos(a * 5))]);
  m.hull([ring(0.08, 0.2), ring(0.26, 0.38, 0.05), ring(0.5, 0.42, 0.06), ring(0.74, 0.3, 0.05), ring(0.88, 0.1), ring(0.9, 0)], GLOW);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257;
    const [c, s] = [cos(a), sin(a)];
    const p = (q: number, y: number, w: number): [V, V] => [[c * q - s * w, y, s * q + c * w], [c * q + s * w, y, s * q - c * w]];
    const rows = [p(0.14, 0, 0.14), p(0.48, 0.2, 0.2), p(0.5, 0.52, 0.13), p(0.66, 0.78, 0.01)];
    for (let k = 1; k < rows.length; k++) m.quad(rows[k - 1]![0], rows[k - 1]![1], rows[k]![1], rows[k]![0], ROUGH).quad(rows[k - 1]![1], rows[k - 1]![0], rows[k]![0], rows[k]![1], ROUGH);
  }
  return m.done();
}

/* ------------------------------------------------------------ iron and brass */

/** A tank held by hoops. Its pipe goes up into the dark. */
export function boiler(fine: Fine): BufferGeometry {
  const m = new Mason();
  const n = [8, 14, 22][fine]!;
  const { r, y } = STANDS.boiler;
  m.turned(0, 0, [[-0.05, r], [0.24, r], [0.3, r * 0.94], [3, r * 0.94], [3.5, r * 0.78], [3.86, r * 0.42], [y - 0.1, r * 0.3]], n, 0, PI * 2, ROUGH);
  for (const h of fine ? [0.34, 1.3, 2.3, 2.94] : [1.3, 2.5]) m.turned(0, 0, [[h, r * 0.94], [h, r * 0.99], [h + 0.15, r * 0.99], [h + 0.15, r * 0.94]], n, 0, PI * 2, GOLD);
  m.turned(0, 0, [[y - 0.12, 0.42], [y - 0.12, 0.5], [y + 0.06, 0.5], [y + 0.06, 0.32], [16, 0.32]], min(n, 12), 0, PI * 2, TRIM);
  stub(m, 0.32, min(n, 12));
  m.disc(0, 0, r * 0.8, n);
  // The mouth of the fire: a slit with a lid of bars.
  const z = r * 0.94;
  m.box(-0.46, 0.55, z - 0.24, 0.46, 1.2, z + 0.07, GOLD, 'rludf').quad([-0.36, 0.63, z + 0.08], [0.36, 0.63, z + 0.08], [0.36, 1.12, z + 0.08], [-0.36, 1.12, z + 0.08], GLOW);
  if (fine) for (let i = 0; i < 5; i++) m.box(-0.33 + i * 0.15, 0.63, z + 0.08, -0.27 + i * 0.15, 1.12, z + 0.13, TRIM, 'rlf');
  if (fine) {
    // Pipes that come out and go in again.
    for (const s of [1, -1]) {
      const x = s * r * 0.9;
      m.hull(range(6).map((t): V[] => {
        const a = t * PI;
        const [cx, cy] = [x + s * sin(a) * 0.34, 2.75 - 2.2 * t];
        return round(7).map((b) => [cx + cos(b) * 0.11, cy, sin(b) * 0.11 + 0.1]).reverse() as V[];
      }), GOLD);
    }
  }
  return m.done();
}

/** A bay of a wall of steel: ribs, pipes in front of plates, a band of brass. As wide and high as `wall`. */
export function plate(fine: Fine): BufferGeometry {
  const m = new Mason();
  const top = 10.6;
  m.quad([-S, 0, 0], [S, 0, 0], [S, top, 0], [-S, top, 0]);
  for (const x of [-S, S]) m.box(x - 0.24, 0, 0, x + 0.24, top, 0.26, TRIM, 'rlf');
  if (!fine) return m.done();
  m.strip([[0, 0.2], [0.62, 0.2], [0.72, 0.1], [0.72, 0]], -S, S);
  m.strip([[2.96, 0], [2.96, 0.09], [3.14, 0.09], [3.14, 0]], -S, S, GOLD);
  for (const x of [-S, S]) for (const y of [1.2, 2.2, 3.5, 4.6]) m.box(x - 0.31, y, 0, x + 0.31, y + 0.14, 0.33, GOLD, 'rludf');
  const pipe = (y: number, z: number, r: number, mat: number) => {
    const k = fine > 1 ? 8 : 5;
    for (let i = 0; i < k; i++) {
      const [a, b] = [(i / k) * PI * 2, ((i + 1) / k) * PI * 2];
      const v = (x: number, q: number): V => [x, y + sin(q) * r, z + cos(q) * r];
      m.quad(v(-S, b), v(-S, a), v(S, a), v(S, b), mat);
    }
  };
  pipe(5.2, 0.34, 0.19, ROUGH);
  pipe(5.66, 0.3, 0.1, GOLD);
  pipe(1.74, 0.16, 0.075, TRIM);
  for (const x of [-0.9, 1.1]) m.box(x - 0.05, 4.94, 0, x + 0.05, 5.8, 0.56, TRIM, 'rludf');
  // A hatch with a wheel on it.
  m.box(-0.62, 1.02, 0, 0.62, 2.62, 0.07, TRIM, 'rludf');
  if (fine > 1) for (const x of [-0.5, 0.5]) for (const y of [1.14, 2.5]) m.box(x - 0.05, y - 0.05, 0.07, x + 0.05, y + 0.05, 0.12, GOLD, 'rludf');
  return m.done();
}

/** A wheel of radius one, even with the ground. The collar around it does not turn, see SPIN in the shader. */
export function gear(fine: Fine): BufferGeometry {
  const m = new Mason();
  const n = [18, 30, 48][fine]!;
  const line = (list: readonly (readonly [number, number])[], mat: number) => m.turned(0, 0, [...list].map(([y, r]) => [y, r] as const), n, 0, PI * 2, mat);
  line([[-0.02, 1.075], [0.045, 1.07], [0.05, 1.012], [-0.03, 1.008]], TRIM);
  line([[0.006, 0.985], [0.008, 0]], DARK);
  // Teeth, a rim, spokes, a hub.
  const teeth = fine ? 28 : 18;
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * PI * 2;
    const [c, s] = [cos(a), sin(a)];
    const v = (r: number, w: number, y: number): V => [c * r - s * w, y, s * r + c * w];
    const [w0, w1, h] = [0.058 * (28 / teeth), 0.04 * (28 / teeth), 0.03];
    m.quad(v(0.9, w0, h), v(0.985, w1, h), v(0.985, -w1, h), v(0.9, -w0, h), GOLD).quad(v(0.985, w1, 0), v(0.985, -w1, 0), v(0.985, -w1, h), v(0.985, w1, h), GOLD);
  }
  line([[0, 0.905], [0.034, 0.9], [0.036, 0.78], [0.01, 0.775]], GOLD);
  line([[0.01, 0.44], [0.03, 0.435], [0.032, 0.37], [0.01, 0.365]], GOLD);
  line([[0.01, 0.2], [0.05, 0.19], [0.058, 0]], TRIM);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2;
    const [c, s] = [cos(a), sin(a)];
    const v = (r: number, w: number, y: number): V => [c * r - s * w, y, s * r + c * w];
    m.quad(v(0.16, 0.055, 0.028), v(0.8, 0.075, 0.028), v(0.8, -0.075, 0.028), v(0.16, -0.055, 0.028), i % 2 ? GOLD : TRIM);
    if (fine > 1) for (const r of [0.5, 0.66]) m.quad(v(r - 0.03, 0.03, 0.034), v(r + 0.03, 0.03, 0.034), v(r + 0.03, -0.03, 0.034), v(r - 0.03, -0.03, 0.034), DARK);
  }
  return m.done();
}

/** Where steam comes out of the floor: bars over a hole. */
export function grate(fine: Fine): BufferGeometry {
  const m = new Mason();
  const n = [10, 16, 24][fine]!;
  m.turned(0, 0, [[0, 1.12], [0.055, 1.08], [0.06, 0.92], [0.012, 0.9]], n, 0, PI * 2, GOLD);
  m.turned(0, 0, [[0.012, 0.92], [0.014, 0]], n, 0, PI * 2, DARK);
  for (let i = -4; i <= 4; i++) {
    const x = i * 0.2;
    const h = sqrt(max(0, 0.9 ** 2 - x * x));
    m.box(x - 0.045, 0.012, -h, x + 0.045, 0.05, h, TRIM, fine ? 'rlu' : 'u');
  }
  if (fine) m.box(-0.9, 0.012, -0.05, 0.9, 0.056, 0.05, TRIM, 'ufb');
  return m.done();
}

/* ------------------------------------------------------------ lamps and signs */

/** A post with a cage for a light on it. The flame is at 2.15. */
export function lantern(fine: Fine): BufferGeometry {
  const m = new Mason();
  m.prism(0, 0, [[-0.05, 0.3], [0.16, 0.3], [0.26, 0.17]], fine ? 6 : 4, TRIM);
  m.prism(0, 0, [[0.2, 0.1], [1.84, 0.075]], fine ? 6 : 4, WOOD);
  m.prism(0, 0, [[1.84, 0.12], [1.9, 0.22], [1.94, 0.22]], 6, GOLD);
  for (let i = 0; i < (fine ? 6 : 4); i++) {
    const a = (i / (fine ? 6 : 4)) * PI * 2;
    const [x, z] = [cos(a) * 0.19, sin(a) * 0.19];
    m.box(x - 0.014, 1.94, z - 0.014, x + 0.014, 2.42, z + 0.014, GOLD, 'rlfb');
  }
  m.prism(0, 0, [[2.42, 0.25], [2.46, 0.25], [2.62, 0.1], [2.76, 0.03]], 6, GOLD);
  // Its hook and a rope with a charm of straw, the only soft things about it.
  if (fine > 1) m.box(-0.02, 1.42, 0.08, 0.02, 1.46, 0.3, GOLD).box(-0.05, 1.12, 0.24, 0.05, 1.42, 0.28, WOOD);
  return m.done();
}

export function crystal(fine: Fine): BufferGeometry {
  const m = new Mason();
  const rnd = dice(14);
  for (let i = 0; i < [4, 7, 10][fine]!; i++) {
    const [a, q] = [i * 2.4, i ? rnd(0.16, 0.44) : 0];
    const h = i ? rnd(0.32, 0.9) : 1.42;
    const w = i ? rnd(0.07, 0.14) : 0.19;
    const [x, z] = [cos(a) * q, sin(a) * q];
    m.prism(x, z, [[-0.05, w * 0.8], [h * 0.7, w], [h, 0.01]], fine ? 6 : 4, i % 4 === 3 ? ROUGH : GLOW, { turn: i, lean: [x * 0.7, z * 0.7] });
  }
  m.prism(0, 0, [[-0.1, 0.62], [0.08, 0.5], [0.15, 0.28]], fine ? 9 : 6, ROUGH, { turn: 0.4 });
  return m.done();
}

/** A stone that somebody has hewn long ago. In its niche a sign glows. */
export function shrine(fine: Fine): BufferGeometry {
  const m = new Mason();
  m.box(-0.66, -0.1, -0.5, 0.66, 0.16, 0.5, TRIM, 'rlufb').box(-0.54, 0.16, -0.38, 0.54, 0.3, 0.38, ROUGH, 'rlufb');
  // The slab: straight sides, a broken gable.
  const [z0, z1] = [-0.24, 0.24];
  const line: [number, number][] = [[-0.46, 0.3], [0.46, 0.3], [0.42, 1.72], [0.2, 2.02], [0.05, 1.94], [-0.14, 2.12], [-0.42, 1.76]];
  const n = line.length;
  for (let i = 0; i < n; i++) {
    const [[ax, ay], [bx, by]] = [line[i]!, line[(i + 1) % n]!];
    if (i) m.quad([ax, ay, z1], [ax, ay, z0], [bx, by, z0], [bx, by, z1], TRIM);
  }
  for (const [z, s] of [[z1, 1], [z0, -1]] as const) for (let i = 1; i < n - 1; i++) {
    const [a, b, c] = [line[0]!, line[i]!, line[i + 1]!].map(([x, y]): V => [x, y, z]) as [V, V, V];
    if (s > 0) m.tri(a, b, c, ROUGH);
    else m.tri(a, c, b, ROUGH);
  }
  for (const [z, turn] of [[z1 + 0.012, 0], [z0 - 0.012, PI]] as const) {
    const s = turn ? -1 : 1;
    if (fine) for (const [x0, y0, x1, y1] of [[-0.31, 0.72, -0.27, 1.62], [0.27, 0.72, 0.31, 1.62], [-0.31, 1.62, 0.31, 1.66], [-0.31, 0.68, 0.31, 0.72]] as const) m.box(x0, y0, min(z, z + 0.03 * s), x1, y1, max(z, z + 0.03 * s), GOLD);
    sign(m, 0, 0, 0.84, z + 0.004 * s, 0.68, turn, GLOW);
  }
  return m.done();
}

/* ------------------------------------------------------------ cities */

interface Hole {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** `mouth`: open, with nothing behind it. */
  what: 'door' | 'window' | 'niche' | 'mouth';
}
/** A wall with holes in it: `z` is its face. Doors are shut, windows look into the dark. */
function pierced(m: Mason, x0: number, x1: number, y0: number, y1: number, holes: readonly Hole[], fine: Fine): void {
  const xs = [...new Set([x0, x1, ...holes.flatMap((h) => [h.x0, h.x1])])].sort((a, b) => a - b);
  const ys = [...new Set([y0, y1, ...holes.flatMap((h) => [h.y0, h.y1])])].sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++)
    for (let k = 1; k < ys.length; k++) {
      const [a, b, c, d] = [xs[i - 1]!, xs[i]!, ys[k - 1]!, ys[k]!];
      if (!holes.some((h) => a >= h.x0 && b <= h.x1 && c >= h.y0 && d <= h.y1)) m.quad([a, c, 0], [b, c, 0], [b, d, 0], [a, d, 0]);
    }
  for (const h of holes) {
    const deep = h.what === 'niche' ? -0.2 : -0.3;
    const { x0: a, x1: b, y0: c, y1: d } = h;
    if (h.what !== 'mouth') m.quad([a, c, deep], [b, c, deep], [b, d, deep], [a, d, deep], h.what === 'door' ? WOOD : h.what === 'niche' ? ROUGH : DARK);
    // Its sides are there for everybody: without them one looks past what is behind it, out into the sky.
    m.quad([a, c, 0], [a, c, deep], [a, d, deep], [a, d, 0], TRIM).quad([b, c, deep], [b, c, 0], [b, d, 0], [b, d, deep], TRIM).quad([a, d, deep], [b, d, deep], [b, d, 0], [a, d, 0], TRIM);
    if (c > 0.1) m.quad([a, c, 0], [b, c, 0], [b, c, deep], [a, c, deep], TRIM);
    if (h.what === 'mouth' || !fine) continue;
    // A frame, a sill, a lintel.
    const f = 0.13;
    m.box(a - f, d, 0, b + f, d + 0.2, 0.07, TRIM, 'rludf').box(a - f, c, 0, a, d, 0.05, TRIM, 'rlf').box(b, c, 0, b + f, d, 0.05, TRIM, 'rlf');
    if (h.what !== 'door') m.box(a - f - 0.05, c - 0.14, 0, b + f + 0.05, c, 0.13, TRIM, 'rludf');
    if (h.what === 'window' && fine > 1) {
      // One shutter hangs open, the other one is long gone or shut.
      m.box(b + 0.02, c + 0.02, 0.05, b + 0.05 + (b - a) * 0.48, d - 0.02, 0.1, WOOD, 'rludf');
      m.box(a + 0.02, c + 0.02, -0.12, a + (b - a) * 0.46, d - 0.02, -0.08, WOOD, 'rf');
    }
    if (h.what === 'door' && fine > 1) for (const y of [c + 0.4, d - 0.45]) m.box(a + 0.06, y, deep, b - 0.06, y + 0.09, deep + 0.03, GOLD, 'udf');
  }
}
/** Six metres high, four wide. Shapes 0 to 3 are whole fronts, 4 and 5 low ones of three metres, 6 a bare wall that can be as high as it wants, 7 one with the mouth of a hidden room. */
export const FRONTS = { tall: 4, low: 2, bare: 6, mouth: 7 } as const;
export function front(fine: Fine): BufferGeometry {
  const m = new Mason();
  const top = 6;
  const dress = (y: number, base = true) => {
    // It is closed above for everybody: from a gallery and from above one looks down on it.
    if (!fine) return m.strip([[y - 0.3, 0], [y - 0.24, 0.12], [y, 0.16]], -S, S).quad([-S, y, 0.16], [S, y, 0.16], [S, y, -0.3], [-S, y, -0.3], TRIM);
    m.strip([[y - 0.46, 0], [y - 0.4, 0.07], [y - 0.28, 0.09], [y - 0.2, 0.2], [y - 0.05, 0.24], [y, 0.22]], -S, S);
    m.quad([-S, y, 0.22], [S, y, 0.22], [S, y, -0.3], [-S, y, -0.3], TRIM);
    if (base) m.strip([[0, 0.1], [0.62, 0.1], [0.72, 0]], -S, S);
    return m;
  };
  const belt = () => fine && m.strip([[3.02, 0], [3.06, 0.08], [3.2, 0.09], [3.26, 0]], -S, S);
  m.as(0);
  pierced(m, -S, S, 0, top, [{ x0: -1.2, x1: 0.1, y0: 0, y1: 2.5, what: 'door' }, { x0: 0.75, x1: 1.45, y0: 1.2, y1: 2.3, what: 'window' }, { x0: -1.05, x1: -0.15, y0: 3.7, y1: 5.1, what: 'window' }, { x0: 0.65, x1: 1.55, y0: 3.7, y1: 5.1, what: 'window' }], fine);
  belt();
  dress(top);
  m.as(1);
  pierced(m, -S, S, 0, top, [{ x0: -1.4, x1: -0.6, y0: 1.15, y1: 2.35, what: 'window' }, { x0: 0.5, x1: 1.3, y0: 1.15, y1: 2.35, what: 'window' }, { x0: -0.55, x1: 0.45, y0: 3.6, y1: 5.15, what: 'window' }], fine);
  belt();
  dress(top);
  // A balcony of wood.
  m.as(2);
  pierced(m, -S, S, 0, top, [{ x0: -0.65, x1: 0.65, y0: 0, y1: 2.45, what: 'door' }, { x0: -0.55, x1: 0.55, y0: 3.35, y1: 5.2, what: 'window' }], fine);
  m.box(-1.3, 3.06, 0, 1.3, 3.2, 0.95, WOOD, 'rludf');
  if (fine) {
    for (const x of [-1.2, 1.12]) m.box(x, 2.5, 0, x + 0.1, 3.06, 0.12, WOOD, 'rlf').box(x, 2.94, 0, x + 0.1, 3.06, 0.8, WOOD, 'rldf');
    for (let i = 0; i <= 8; i++) m.box(-1.27 + i * 0.3, 3.2, 0.87, -1.2 + i * 0.3, 3.86, 0.93, WOOD, 'rlf');
    m.box(-1.3, 3.86, 0.84, 1.3, 3.94, 0.96, WOOD, 'rludf');
  }
  dress(top);
  // A tall blind arch, like the ones the city was proud of.
  m.as(3);
  pierced(m, -S, S, 0, top, [{ x0: -1.15, x1: 1.15, y0: 0.72, y1: 4.7, what: 'niche' }], fine);
  if (fine) for (const x of [-1.72, 1.4]) m.box(x, 0, 0, x + 0.32, top - 0.46, 0.13, TRIM, 'rlf');
  dress(top);
  // Low ones, as high as the roof one can stand on.
  m.as(4);
  pierced(m, -S, S, 0, 2.98, [{ x0: -0.6, x1: 0.6, y0: 0, y1: 2.15, what: 'door' }], fine);
  dress(2.98);
  m.as(5);
  pierced(m, -S, S, 0, 2.98, [{ x0: -1.35, x1: -0.55, y0: 1.05, y1: 2.05, what: 'window' }, { x0: 0.55, x1: 1.35, y0: 1.05, y1: 2.05, what: 'window' }], fine);
  dress(2.98);
  m.as(6);
  m.quad([-S, 0, 0], [S, 0, 0], [S, top, 0], [-S, top, 0]);
  if (fine) dress(top, false);
  m.as(7);
  pierced(m, -S, S, 0, top, [{ x0: -1.45, x1: 1.45, y0: 0, y1: 3.77, what: 'mouth' }, { x0: -0.5, x1: 0.5, y0: 4.25, y1: 5.2, what: 'window' }], fine);
  dress(top, false);
  if (fine) for (const [a, b] of [[-S, -1.45], [1.45, S]] as const) m.strip([[0, 0.1], [0.62, 0.1], [0.72, 0]], a, b);
  return m.done();
}
/** The top of a house, and a parapet on each side (shapes 1 to 4: east, south, west, north) that is there when iEdge says so. */
export function roof(fine: Fine): BufferGeometry {
  const m = new Mason();
  m.as(0).quad([-S, 0, S], [S, 0, S], [S, 0, -S], [-S, 0, -S]);
  const [t, h] = [0.32, 0.55];
  const side = (a: number, x0: number, z0: number, x1: number, z1: number) => {
    m.as(a).box(x0, 0, z0, x1, h, z1, ROUGH, 'rlfb').quad([x0 - 0.04, h, z1 + 0.04], [x1 + 0.04, h, z1 + 0.04], [x1 + 0.04, h, z0 - 0.04], [x0 - 0.04, h, z0 - 0.04], TRIM);
  };
  side(1, S - t, -S, S, S);
  side(2, -S, S - t, S, S);
  side(3, -S, -S, -S + t, S);
  side(4, -S, -S, S, -S + t);
  if (fine > 1) m.as(0).box(0.5, 0, 0.3, 1.2, 0.9, 1, ROUGH, 'rlfb').quad([0.45, 0.9, 1.05], [1.25, 0.9, 1.05], [1.25, 0.9, 0.25], [0.45, 0.9, 0.25], TRIM);
  return m.done();
}

/** Under the open sky a column carries what is left of an arcade. Shape 0 is a column, 1 a square jamb of three metres. */
export const COLUMN = 6.2;
export function shaft(fine: Fine): BufferGeometry {
  const m = new Mason();
  const n = [7, 12, 20][fine]!;
  const r = STANDS.column.r;
  m.as(0).turned(0, 0, [[-0.05, r], [0.3, r], [0.36, r * 0.9], [0.5, r * 0.94], [0.62, r * 0.78], [0.72, r * 0.72]], n);
  // Drums, each a little off.
  const drums = fine ? 5 : 1;
  for (let i = 0; i < drums; i++) {
    const [a, b] = [0.72 + (i * 4.5) / drums, 0.72 + ((i + 1) * 4.5) / drums];
    const w = r * (0.7 - 0.02 * i);
    m.turned(bump(i * 3.1, 1, 2) * 0.04, bump(i * 2.7, 5, 1) * 0.04, [[a, w - 0.03], [a + 0.04, w], [b - 0.04, w], [b, w - 0.03]], n);
  }
  m.turned(0, 0, [[5.2, r * 0.62], [5.3, r * 0.76], [5.4, r * 0.66], [5.75, r * 0.98], [5.8, r * 1.08]], n);
  m.box(-r * 1.02, 5.8, -r * 1.02, r * 1.02, COLUMN, r * 1.02, TRIM, 'rludfb');
  stub(m, r * 0.68, n);
  m.as(1).box(-0.62, -0.05, -0.62, 0.62, 0.36, 0.62, TRIM, 'rlufb').box(-0.5, 0.36, -0.5, 0.5, 2.7, 0.5, ROUGH, 'rlfb').box(-0.62, 2.7, -0.62, 0.62, 3, 0.62, TRIM, 'rludfb');
  m.quad([-0.5, 2, 0.5], [0.5, 2, 0.5], [0.5, 2, -0.5], [-0.5, 2, -0.5], CUT);
  return m.done();
}
/** Half of a round arch: it springs at the left, at y = 0, and meets the other half at the right edge. On its back lies rubble. Shape 1 has broken off. */
export function bow(fine: Fine): BufferGeometry {
  const m = new Mason();
  const n = [4, 7, 11][fine]!;
  const [thick, wide] = [0.46, 2 * S];
  for (const [shape, end] of [[0, 1], [1, 0.4]] as const) {
    m.as(shape);
    const pts = range(n).map((t) => {
      const a = (t * end * PI) / 2;
      return [-S + wide * (1 - cos(a)), 2.9 * sin(a)] as const;
    });
    const back = (i: number): number => {
      const [x, y] = pts[i]!;
      const lip = 0.72 + (shape || i % 3 === 1 ? bump(x * 1.7, shape * 5, 2) * 0.22 : 0);
      return shape ? max(y + lip, 2.5 - (x + S) * 0.55 + bump(x * 2.3, 9, 4) * 0.4) : max(y + lip, min(3.5, 1.5 + (x + S) * 0.8));
    };
    for (const s of [1, -1]) {
      const face = (a: V, b: V, c: V, d: V, mat: number) => (s > 0 ? m.quad(a, b, c, d, mat) : m.quad(b, a, d, c, mat));
      for (let i = 1; i <= n; i++) {
        const [[ax, ay], [bx, by]] = [pts[i - 1]!, pts[i]!];
        face([ax, ay, s * thick], [bx, by, s * thick], [bx, back(i), s * thick], [ax, back(i - 1), s * thick], ROUGH);
        if (!fine) continue;
        const q = s * (thick + 0.06);
        const lift = (i2: number): V => {
          const [x, y] = pts[i2]!;
          const t = ((i2 / n) * end * PI) / 2;
          return [x - cos(t) * 0.4 * 1.1, y + sin(t) * 0.42 + 0.05, q];
        };
        face([ax, ay, q], [bx, by, q], lift(i), lift(i - 1), TRIM);
      }
    }
    for (let i = 1; i <= n; i++) {
      const [[ax, ay], [bx, by]] = [pts[i - 1]!, pts[i]!];
      m.quad([bx, by, thick], [ax, ay, thick], [ax, ay, -thick], [bx, by, -thick], TRIM);
      m.quad([ax, back(i - 1), thick], [bx, back(i), thick], [bx, back(i), -thick], [ax, back(i - 1), -thick], ROUGH);
    }
    const [ex, ey] = pts[n]!;
    m.quad([ex, ey, thick], [ex, ey, -thick], [ex, back(n), -thick], [ex, back(n), thick], ROUGH);
    m.quad([-S, 0, -thick], [-S, 0, thick], [-S, back(0), thick], [-S, back(0), -thick], ROUGH);
  }
  return m.done();
}

/** The edge of a bridge: a low curb and a post at each end. Nobody is kept from falling. */
export function parapet(fine: Fine): BufferGeometry {
  const m = new Mason();
  m.box(-S, 0, -0.34, S, 0.2, -0.04, TRIM, 'ufb');
  for (const x of [-S, 0]) {
    const h = x ? 0.86 : 0.52;
    m.box(x + (x ? 0 : -0.16), 0, -0.36, x + (x ? 0.34 : 0.16), h, -0.02, ROUGH, 'rlfb');
    if (fine && x) m.box(x - 0.04, h, -0.4, x + 0.38, h + 0.11, 0.02, TRIM, 'rludfb');
    else m.quad([x + (x ? 0 : -0.16), h, -0.02], [x + (x ? 0.34 : 0.16), h, -0.02], [x + (x ? 0.34 : 0.16), h, -0.36], [x + (x ? 0 : -0.16), h, -0.36], TRIM);
  }
  return m.done();
}

/** The edge of something that hangs in the air: hewn stone above, then rock that gets less and less. Its top is y = 0, it looks to +z. */
export function brink(fine: Fine): BufferGeometry {
  const m = new Mason();
  if (fine) m.strip([[-0.36, 0], [-0.3, 0.06], [-0.05, 0.08], [0.004, 0.05]], -S, S).quad([-S, 0.004, 0.05], [S, 0.004, 0.05], [S, 0.002, -0.3], [-S, 0.002, -0.3], TRIM);
  m.quad([-S, -1.2, 0], [S, -1.2, 0], [S, fine ? -0.36 : 0, 0], [-S, fine ? -0.36 : 0, 0]);
  const [cols, rows] = [[3, 3], [6, 4], [10, 6]][fine]! as [number, number];
  const p = (i: number, k: number): V => {
    const [u, v] = [i / cols, k / rows];
    const edge = min(1, min(u, 1 - u) * 6);
    const x = -S + 4 * u;
    const y = -1.2 - v * (4.6 + 2.2 * bump(u * 3.1, 2, 7) * edge);
    return [x + bump(u * 5, v * 4, 1) * 0.2 * edge * v, y, -(v ** 1.35) * 1.9 + bump(u * 4, v * 3.4, 3) * 0.42 * edge * min(1, v * 4)];
  };
  for (let i = 0; i < cols; i++) for (let k = 0; k < rows; k++) m.quad(p(i, k + 1), p(i + 1, k + 1), p(i + 1, k), p(i, k));
  return m.done();
}

/* ------------------------------------------------------------ the ground beyond */

/** A piece of open ground, four metres wide. The heights of its corners come with every one of them, see BANK in the shader. */
export function bank(fine: Fine): BufferGeometry {
  const m = new Mason();
  const n = [2, 4, 6][fine]!;
  const q = (i: number): number => -S + (4 * i) / n;
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) m.quad([q(i), 0, q(k + 1)], [q(i + 1), 0, q(k + 1)], [q(i + 1), 0, q(k)], [q(i), 0, q(k)]);
  return m.done();
}
/** The same, looked at from below. */
export function cave(fine: Fine): BufferGeometry {
  const m = new Mason();
  const n = [2, 4, 6][fine]!;
  const q = (i: number): number => -S + (4 * i) / n;
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) m.quad([q(i), 0, q(k)], [q(i + 1), 0, q(k)], [q(i + 1), 0, q(k + 1)], [q(i), 0, q(k + 1)]);
  return m.done();
}
/** Darkness over a vault, seen only from below: without it the sky would shine through between the ribs. */
export function lid(): BufferGeometry {
  const m = new Mason();
  const s = S + 0.12;
  m.quad([-s, 0, -s], [s, 0, -s], [s, 0, s], [-s, 0, s], DARK);
  return m.done();
}
/** Where everything is light: a ring on the ground (z = 0), and dust that rises (z: a number of its own, from 1 on). */
export function eddy(fine: Fine): BufferGeometry {
  const [p, x]: [number[], number[]] = [[], []];
  for (let n = 0; n <= [10, 22, 40][fine]!; n++) {
    p.push(-1, -1, n, 1, -1, n, 1, 1, n, -1, 1, n);
    x.push(n * 4, n * 4 + 1, n * 4 + 2, n * 4, n * 4 + 2, n * 4 + 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  g.setIndex(x);
  return g;
}
/** The face of a cliff: y goes from 0, its foot, to 1, wherever its top is. */
export function skirt(fine: Fine): BufferGeometry {
  const m = new Mason();
  const [n, k] = [[2, 3], [4, 6], [6, 11]][fine]! as [number, number];
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) {
    const [a, b, c, d] = [-S + (4 * i) / n, -S + (4 * (i + 1)) / n, j / k, (j + 1) / k];
    m.quad([a, c, 0], [b, c, 0], [b, d, 0], [a, d, 0]);
  }
  return m.done();
}

/** What stands there while a sculpted shape is missing: the same size and the same purpose, and no more than that. */
export function plain(kit: Kit, fine: Fine): BufferGeometry {
  const m = new Mason();
  const n = [6, 9, 14][fine]!;
  const base: [number, number][] = [[0, 0.6], [0.3, 0.6], [0.4, 0.5], [0.55, 0.42]];
  const back = { from: -0.2, to: Math.PI + 0.2 };
  switch (kit) {
    case 'column':
    case 'corner':
      return m.turned(0, 0, [...base, [2.7, 0.34], [3, 0.5], [3.3, 0.56], [3.56, 0.58], [3.561, 0]], n, back.from, back.to).done();
    case 'pillar':
      return m.turned(0, 0, [...base.map(([y, r]) => [y, r * 1.4] as [number, number]), [2.7, 0.5], [3, 0.7], [3.56, 0.8], [3.561, 0]], n).done();
    case 'shaft':
      return m.turned(0, 0, [[0, 0.4], [3, 0.4]], n).done();
    case 'halfshaft':
      return m.turned(0, 0, [[0, 0.28], [3, 0.28]], n, back.from, back.to).done();
    case 'crown':
      return m.turned(0, 0, [[0, 0.4], [0.6, 0.66], [0.9, 0.72]], n).done();
    case 'halfcrown':
      return m.turned(0, 0, [[0, 0.28], [0.6, 0.5], [0.86, 0.54]], n, back.from, back.to).done();
    case 'arch':
    case 'archbroken': {
      const whole = kit === 'arch';
      for (const s of whole ? [-1, 1] : [-1]) {
        m.box(s < 0 ? -2 : 1.46, 0, -0.36, s < 0 ? -1.46 : 2, 3.56, 0.36, TRIM);
        const steps = [3, 5, 8][fine]!;
        for (let i = 0; i < (whole ? steps : Math.ceil(steps / 2)); i++) {
          const at = (t: number): V => [s * 1.46 * (1 - Math.sin((t * PI) / 2) ** 1.3), 1.62 + 1.7 * Math.sin((t * PI) / 2), 0.34];
          const [a, b] = [at(i / steps), at((i + 1) / steps)];
          const up = (v: V): V => [v[0], 3.56, v[2]];
          const flip = (v: V): V => [v[0], v[1], -v[2]];
          const row = [a, b, up(b), up(a)] as const;
          if (s < 0) m.quad(...row).quad(flip(b), flip(a), flip(up(a)), flip(up(b))).quad(flip(a), flip(b), b, a);
          else m.quad(b, a, up(a), up(b)).quad(flip(a), flip(b), flip(up(b)), flip(up(a))).quad(a, b, flip(b), flip(a));
        }
      }
      return m.done();
    }
    case 'niche':
      for (const s of [-1, 1]) m.box(s < 0 ? -1 : 0.78, 0.4, -0.1, s < 0 ? -0.78 : 1, 2.6, 0.16, TRIM, 'rluf');
      return m.box(-1, 0.33, -0.1, 1, 0.52, 0.22, TRIM, 'rludf').done();
    case 'keeper':
    case 'mourner':
    case 'warden':
      return m.turned(0, 0, [[0, 0.36], [0.19, 0.36], [0.2, 0.3], [1, 0.22], [1.35, 0.25], [1.5, 0.12], [1.62, 0.12], [1.8, 0.1], [1.88, 0]], n).done();
    case 'balustrade':
    case 'balustrade-broken':
    case 'stairrail': {
      const to = kit === 'balustrade-broken' ? 0.1 : 1;
      m.box(-1, 0, -0.17, 1, 0.18, 0.17, TRIM, 'rlufb').box(-1, 0.78, -0.17, to, 0.95, 0.17, TRIM);
      for (let x = -0.8; x < to; x += 0.4) m.turned(x, 0, [[0.18, 0.08], [0.4, 0.12], [0.6, 0.06], [0.78, 0.1]], Math.min(n, 8));
      return m.done();
    }
    case 'brazier':
    case 'tripod':
      m.box(-0.26, 0, -0.26, 0.26, 0.9, 0.26, TRIM, 'rlfb').box(-0.33, 0.85, -0.33, 0.33, 0.93, 0.33, TRIM);
      return m.turned(0, 0, [[0.93, 0.12], [1, 0.22], [1.12, 0.29], [1.22, 0.31]], n, 0, PI * 2, IRON).turned(0, 0, [[1.12, 0.28], [1.16, 0]], n, 0, PI * 2, GLOW).done();
    case 'sconce':
      return m.box(-0.04, -0.52, -0.01, 0.04, -0.2, 0.03, IRON).box(-0.02, -0.4, 0.02, 0.02, -0.36, 0.22, IRON).turned(0, 0.24, [[-0.62, 0.02], [-0.2, 0.035], [0, 0.05], [0.001, 0]], n, 0, PI * 2, WOOD).done();
    case 'rubble':
    case 'remains':
    case 'heap':
    case 'debris': {
      const [r, d] = [kit === 'debris' ? 0.12 : 0.34, dice(kit.length)];
      for (let i = 0; i < 9; i++) {
        const [x, z, s] = [d(-0.8, 0.8), kit === 'rubble' ? d(0.2, 0.9) : d(-0.7, 0.7), r * d(0.5, 1)];
        m.box(x - s, -0.05, z - s * 0.7, x + s, s * d(0.6, 1.4), z + s * 0.7, TRIM, 'rlufb');
      }
      return m.done();
    }
    case 'block':
      return m.box(-0.34, -0.03, -0.2, 0.34, 0.34, 0.2, TRIM, 'rlufb').done();
    case 'stump':
      return m.turned(0, 0, [[0, 0.7], [0.2, 0.7], [0.3, 0.5], [1.3, 0.47], [1.5, 0]], n).done();
    case 'drums':
      return m.box(-1.5, 0, -0.42, 1.4, 0.84, 0.42, TRIM, 'rlufb').done();
    case 'window':
      return m.box(-0.4, 1.05, 0, 0.4, 2.5, 0.09, TRIM, 'rludf').quad([-0.26, 1.18, 0.095], [0.26, 1.18, 0.095], [0.26, 2.2, 0.095], [-0.26, 2.2, 0.095], DARK).done();
    case 'carving':
    case 'carvingup':
      return m.quad([-1.3, 0.3, 0.09], [1.3, 0.3, 0.09], [1.3, 2.9, 0.09], [-1.3, 2.9, 0.09], ROUGH).box(-1.55, 0, 0, 1.55, 0.33, 0.2, TRIM, 'rludf').box(-1.55, 2.87, 0, 1.55, 3.2, 0.2, TRIM, 'rludf').box(-1.55, 0.33, 0, -1.27, 2.87, 0.2, TRIM, 'rlf').box(1.27, 0.33, 0, 1.55, 2.87, 0.2, TRIM, 'rlf').done();
    case 'tracery':
      return m.box(-1.45, 0, 0, 1.45, 3.4, 0.09, TRIM, 'rludf').quad([-1.2, 0.15, 0.095], [1.2, 0.15, 0.095], [1.2, 2.6, 0.095], [-1.2, 2.6, 0.095], DARK).done();
    case 'dado':
      return m.box(-1, 0, 0, 1, 1.3, 0.12, TRIM, 'uf').done();
    case 'swag':
    case 'links':
    case 'chain':
    case 'chandelier':
      // Thin iron nobody misses.
      if (kit === 'chandelier') m.turned(0, 0, [[-1.46, 0.69], [-1.38, 0.71]], n, 0, PI * 2, IRON);
      else if (kit === 'links' || kit === 'chain') m.box(-0.012, -2, -0.012, 0.012, 0, 0.012, IRON, 'rlfb');
      else m.box(-0.01, -0.01, -0.01, 0.01, 0.01, 0.01, IRON);
      return m.done();
    case 'fluted':
    case 'flutedup':
    case 'drumcolumn':
    case 'lotus':
      return m.box(-0.5, 0, -0.5, 0.5, 0.16, 0.5, TRIM).turned(0, 0, [[0.16, 0.44], [0.4, 0.38], [2.9, 0.33], [3.3, 0.48]], n).box(-0.5, 3.3, -0.5, 0.5, 3.56, 0.5, TRIM, 'rludfb').done();
    case 'fluted-broken':
    case 'lotus-broken':
      return m.box(-0.5, 0, -0.5, 0.5, 0.16, 0.5, TRIM).turned(0, 0, [[0.16, 0.44], [0.4, 0.38], [1.8, 0.35], [2.05, 0]], n).done();
    case 'ironpost':
    case 'ironup':
      return m.box(-0.36, 0, -0.36, 0.36, 3.4, 0.36, IRON, 'rlfb').box(-0.58, 3.4, -0.58, 0.58, 3.56, 0.58, IRON, 'rludfb').done();
    case 'roundarch':
    case 'roundarch-broken':
    case 'lintel':
    case 'lintel-broken':
    case 'ironarch':
    case 'gate': {
      const [a, b, d, mat] = kit === 'gate' ? [2.3, 4, 1.1, TRIM] : [1.34, 2, 0.5, kit === 'ironarch' ? IRON : TRIM];
      for (const s of [-1, 1]) m.box(s < 0 ? -b : a, 0, -d, s < 0 ? -a : b, kit === 'gate' ? 3.56 : 2.7, d, mat, kit === 'gate' ? 'rlufb' : 'rlfb');
      return kit === 'gate' ? m.done() : m.box(-b, 2.7, -d, kit.endsWith('broken') ? -0.6 : b, 3.56, d, mat, 'rludfb').done();
    }
    case 'gatehead':
      return m.box(-4, 2.6, -0.8, 4, 3.4, 0.8, TRIM, 'rludfb').done();
    case 'alcove':
      return m.box(-0.95, 0.3, 0, 0.95, 3.3, 0.12, TRIM, 'rludf').quad([-0.5, 0.72, 0.125], [0.5, 0.72, 0.125], [0.5, 2.6, 0.125], [-0.5, 2.6, 0.125], DARK).done();
    case 'signs':
    case 'mask':
    case 'grille':
      return m.box(-1.1, 0, 0, 1.1, 2.6, 0.3, TRIM, 'rluf').done();
    case 'pipes':
    case 'cogs':
      return m.box(-1.2, 1.4, 0.1, 1.2, 1.7, 0.36, IRON, 'rludf').box(-0.9, 0, 0.1, -0.64, 2.9, 0.36, IRON, 'rluf').done();
    case 'boiler':
      return m.turned(0, 0, [[0, 1], [0.3, 1], [0.31, 0.86], [2.4, 0.86], [2.9, 0.3], [3.5, 0.3], [3.501, 0]], n, 0, PI * 2, IRON).done();
    case 'fountain':
      return m.turned(0, 0, [[0, 1.8], [0.7, 1.8], [0.71, 1.5], [0.5, 1.5], [0.5, 0.3], [1.7, 0.2], [2.2, 0]], n).done();
    case 'obelisk':
      return m.box(-0.88, 0, -0.88, 0.88, 0.7, 0.88, TRIM, 'rlufb').turned(0, 0, [[0.7, 0.6], [4.6, 0.4], [5.3, 0]], 4).done();
    case 'span':
    case 'span-broken':
      for (const s of [-1, 1]) m.box(s < 0 ? -2.8 : 1.95, 0, -0.8, s < 0 ? -1.95 : 2.8, 7, 0.8, TRIM, 'rlfbu');
      return kit === 'span' ? m.box(-2.8, 9.6, -0.8, 2.8, 11.6, 0.8, TRIM, 'rludfb').done() : m.done();
    case 'gable':
    case 'gable-broken':
      return m.quad([-2.2, 0, 2.3], [2.2, 0, 2.3], [2.2, 1.4, 0], [-2.2, 1.4, 0], ROUGH).quad([2.2, 0, -2.3], [-2.2, 0, -2.3], [-2.2, 1.4, 0], [2.2, 1.4, 0], ROUGH).done();
    case 'tower':
      return m.box(-2.6, 0, -2.6, 2.6, 15, 2.6, TRIM, 'rlufb').done();
    case 'pylon':
      for (const s of [-1, 1]) m.box(s < 0 ? -3.8 : 1.45, 0, -0.9, s < 0 ? -1.45 : 3.8, 6.2, 0.9, TRIM, 'rlufb');
      return m.box(-1.5, 3.4, -0.7, 1.5, 4.6, 0.7, TRIM, 'udfb').done();
    case 'colossus':
      return m.turned(0, 0, [[-0.1, 1.2], [0.8, 1.25], [1.6, 0.8], [2, 0]], n).done();
    case 'cornice':
      return m.box(-1, 0.02, -0.1, 1, 0.3, 0.16, TRIM, 'rludf').box(-1, 0.3, -0.1, 1, 0.46, 0.28, TRIM, 'rludf').done();
    case 'triforium':
      m.box(-2, 0.05, -0.1, 2, 0.9, 0.4, TRIM, 'rludf').box(-2, 2.7, -0.1, 2, 3.45, 0.36, TRIM, 'rludf').quad([-2, 0.9, 0.02], [2, 0.9, 0.02], [2, 2.7, 0.02], [-2, 2.7, 0.02], DARK);
      for (const x of [-2, -0.75, 0.55, 1.8]) m.box(x, 0.9, 0, x + 0.2, 2.7, 0.34, TRIM, 'rlf');
      return m.done();
    case 'blind':
    case 'stonedoor':
    case 'shutdoor':
    case 'rockdoor':
    case 'furnace': {
      const [w, h, mat, in_] = kit === 'blind' ? [1, 4.1, TRIM, ROUGH] : kit === 'rockdoor' ? [1.66, 4, TRIM, DARK] : kit === 'furnace' ? [1.15, 3.5, IRON, GLOW] : [1.15, 3.44, TRIM, ROUGH];
      const low = kit === 'blind' ? 0.05 : 0;
      for (const s of [-1, 1]) m.box(s < 0 ? -w : w - 0.3, low, -0.05, s < 0 ? 0.3 - w : w, h - 0.5, 0.2, mat, 'rldf');
      return m.box(-w, h - 0.5, -0.05, w, h, 0.2, mat, 'rludf').quad([-w, low, 0.03], [w, low, 0.03], [w, h - 0.4, 0.03], [-w, h - 0.4, 0.03], in_).done();
    }
    case 'roundel':
      return m.box(-0.84, -0.84, -0.05, 0.84, 0.84, 0.12, TRIM, 'rludf').done();
    case 'bench':
      return m.box(-1.1, 0.34, 0, 1.1, 0.48, 0.56, TRIM, 'rludf').box(-0.9, 0, 0, -0.6, 0.34, 0.46, TRIM, 'rlf').box(0.6, 0, 0, 0.9, 0.34, 0.46, TRIM, 'rlf').done();
    case 'ossuary':
      m.quad([-1.1, 0, 0.03], [1.1, 0, 0.03], [1.1, 2.4, 0.03], [-1.1, 2.4, 0.03], DARK);
      for (const y of [0.1, 0.9, 1.6, 2.4]) m.box(-1.15, y - 0.1, 0, 1.15, y, 0.44, TRIM, 'rludf');
      return m.done();
    case 'bones':
      return m.box(-0.3, -0.02, -0.02, 0.3, 0.04, 0.02, CUT, 'rluf').box(-0.1, 0, 0.1, 0.06, 0.16, 0.28, CUT, 'rlufb').done();
    case 'pierfoot':
      return m.box(-0.58, 0, -1.1, 0.58, 0.48, 0.1, TRIM, 'rluf').done();
    case 'pierhead':
      return m.box(-0.62, -0.5, -1.1, 0.62, 0.05, 0.14, TRIM, 'rldf').done();
    case 'balcony':
      return m.box(-1.16, -0.2, 0, 1.16, 0, 0.98, TRIM, 'rludf').box(-1.16, 0, 0.84, 1.16, 0.86, 0.96, TRIM, 'rlufb').done();
    case 'lantern':
      return m.box(-0.03, 0.4, 0, 0.03, 0.46, 0.66, IRON, 'rludf').box(-0.12, -0.2, 0.5, 0.12, 0.2, 0.74, GLOW).done();
    case 'spout':
      return m.box(-0.8, 0, -0.05, 0.8, 2.3, 0.14, TRIM, 'rluf').box(-0.75, 0.08, 0.1, 0.75, 0.66, 0.7, TRIM, 'rludf').done();
    case 'hooks':
      m.box(-1.2, 2.26, 0, 1.2, 2.38, 0.14, IRON, 'rludf');
      for (const x of [-0.8, -0.1, 0.6]) m.box(x - 0.02, 0.9, 0.18, x + 0.02, 2.3, 0.22, IRON, 'rlf');
      return m.done();
    case 'irons':
      for (let i = 0; i < 8; i++) m.box(-0.18, 0.34 + i * 0.44, 0, 0.18, 0.38 + i * 0.44, 0.17, IRON, 'rludf');
      return m.done();
    case 'roots':
      for (const [x, y] of [[-0.9, -1.8], [-0.4, -2.7], [0.1, -1.6], [0.6, -2.4], [1.05, -1.4]] as const) m.box(x - 0.05, y, 0.05, x + 0.05, 0.1, 0.16, WOOD, 'rlfb');
      return m.done();
    case 'crystals':
      return m.turned(0, 0, [[-0.18, 1.1], [0.2, 0.7], [0.3, 0]], n).turned(0, 0, [[0.1, 0.2], [1.6, 0.22], [2.1, 0]], 6, 0, PI * 2, GLOW).done();
    case 'altar':
      return m.box(-1.36, 0, -0.55, 1.36, 0.2, 0.86, TRIM, 'rlufb').box(-1.1, 0.2, -0.3, 1.1, 1.12, 0.66, TRIM, 'rlufb').box(-1.3, 0.2, -0.58, 1.3, 2.7, -0.3, TRIM, 'rlufb').done();
    case 'throne':
      return m.box(-1.18, 0, -0.88, 1.18, 0.4, 1.36, TRIM, 'rlufb').box(-0.9, 0.4, -0.7, 0.9, 1.1, 0.7, TRIM, 'rlufb').box(-0.9, 1.1, -0.8, 0.9, 3.8, -0.48, TRIM, 'rlufb').done();
    case 'well':
      return m.turned(0, 0, [[0, 1.24], [0.2, 1.1], [0.9, 1.14], [0.91, 0.75], [0.45, 0.75], [0.44, 0]], n).box(-1.13, 0.1, -0.1, -0.96, 2.7, 0.1, WOOD, 'rlfb').box(0.96, 0.1, -0.1, 1.13, 2.7, 0.1, WOOD, 'rlfb').box(-1.22, 2.5, -0.1, 1.22, 2.75, 0.1, WOOD).done();
    case 'bell':
      return m.turned(0, 0, [[-0.3, 1.2], [0.4, 1], [1.6, 0.66], [2.2, 0.1], [2.21, 0]], n, 0, PI * 2, GOLD).done();
    case 'fallen':
      return m.box(-2.7, -0.04, -0.9, 0.6, 1.5, 0.9, TRIM, 'rlufb').box(0.8, -0.04, -0.7, 2.7, 1, 0.7, TRIM, 'rlufb').done();
    case 'ladle':
      return m.turned(0, 0, [[0.36, 0.6], [0.4, 0.72], [1.98, 0.98], [1.99, 0.84], [1.75, 0.8]], n, 0, PI * 2, IRON).turned(0, 0, [[1.74, 0.8], [1.75, 0]], n, 0, PI * 2, GLOW).box(-1.3, 0, -0.5, -1.16, 1.4, 0.5, IRON).box(1.16, 0, -0.5, 1.3, 1.4, 0.5, IRON).done();
    case 'hammer':
      return m.box(-1.7, 0, -0.4, -0.9, 0.7, 0.4, TRIM, 'rlufb').box(-1.6, 1.3, -0.25, -1.1, 1.98, 0.25, IRON).box(-1.1, 1.45, -0.11, 1.7, 1.72, 0.11, WOOD).box(0.26, 0, -0.5, 0.56, 2.8, 0.5, WOOD, 'rlufb').done();
    case 'orrery':
      return m.turned(0, 0, [[0, 0.78], [0.3, 0.6], [0.6, 0.32], [1.1, 0.5], [1.2, 0]], n).turned(0, 0, [[2.08, 0], [2.34, 0.26], [2.6, 0]], n, 0, PI * 2, GLOW).turned(0, 0, [[2.28, 1.2], [2.4, 1.2]], n, 0, PI * 2, GOLD).done();
    case 'bowl':
      return m.turned(0, 0, [[-0.6, 0.02], [-0.44, 0.12], [-0.3, 0.52], [0.07, 0.86], [0.08, 0.78], [0, 0.74]], n, 0, PI * 2, IRON).turned(0, 0, [[0, 0.74], [0.01, 0]], n, 0, PI * 2, GLOW).done();
    case 'bowl-torn':
      return m.box(-0.9, -0.1, -0.6, 0.3, 0.3, 0.6, IRON, 'rlufb').done();
    case 'coil':
      return m.turned(0, 0, [[0, 0.34], [0.18, 0.2], [0.19, 0]], n, 0, PI * 2, IRON).done();
    case 'weight':
      return m.box(-0.15, -0.6, -0.15, 0.15, -0.2, 0.15, IRON).box(-0.02, -0.2, -0.02, 0.02, 0, 0.02, IRON, 'rlfb').done();
    case 'crane':
      return m.box(-0.6, 0, -0.42, -0.48, 1.7, -0.3, IRON, 'rlufb').box(-0.56, 1.52, -0.36, 0.04, 1.6, -0.28, IRON).box(-0.04, 1.52, -0.36, 0.04, 1.6, 0.78, IRON).done();
    case 'tympan':
      // One metre of courses, two metres long: as many of them as a wall is wide and high.
      m.box(-1, 0, -0.5, 1, 1, -0.03, ROUGH);
      if (fine)
        for (const [y0, y1, joints] of [[0, 0.53, [-1, -0.28, 0.44, 1]], [0.53, 1, [-1, -0.62, 0.1, 0.72, 1]]] as const)
          for (let i = 1; i < joints.length; i++) {
            const [a, b, out] = [joints[i - 1]! + (i > 1 ? 0.012 : 0), joints[i]! - (i < joints.length - 1 ? 0.012 : 0), [0.012, 0.034, 0.02, 0.041][(i * 3 + (y0 ? 2 : 0)) % 4]!];
            m.box(a, y0 + 0.012, -0.03, b, y1 - 0.012, out, ROUGH, 'rludf');
          }
      return m.done();
    case 'nook': {
      // The room behind the front of a house, seen from inside.
      const [w, h, d] = [1.98, 4.4, -4];
      m.quad([-w, 0, d], [w, 0, d], [w, h, d], [-w, h, d], ROUGH).quad([-w, 0, -0.3], [-w, 0, d], [-w, h, d], [-w, h, -0.3], ROUGH).quad([w, 0, d], [w, 0, -0.3], [w, h, -0.3], [w, h, d], ROUGH);
      return m.quad([-w, h, d], [w, h, d], [w, h, -0.3], [-w, h, -0.3], ROUGH).done();
    }
    case 'slab': {
      // A mouth that somebody has walled up with whatever stones lay about, and what has cracked in it since then.
      const [w, h, far] = [1.66, 3.86, fine === 0];
      m.box(-w, 0, -0.5, w, h, -0.06, DARK, 'rlufb');
      let own = 7;
      const next = (): number => (own = (own * 16807) % 2147483647) / 2147483647;
      for (let y = 0; y < h - 0.1; ) {
        const tall = Math.min(h - y, 0.36 + 0.26 * next());
        for (let x = -w; x < w - 0.1; ) {
          const long = w - x < 1.1 ? w - x : 0.42 + 0.5 * next();
          const out = -0.05 + 0.09 * next();
          m.box(x + 0.014, y + 0.012, -0.12, x + long - 0.014, y + tall - 0.012, out, ROUGH, far ? 'f' : 'rludf');
          x += long;
        }
        y += tall;
      }
      if (!far)
        for (const [x, y, a, long] of [[0.86, 3.1, 0.6, 0.8], [-0.9, 2.5, 2.7, 0.9], [0.95, 1.5, -0.35, 0.75], [-0.88, 0.9, 3.7, 0.95], [0.2, 3.5, 1.3, 0.34]] as const) {
          let [u, v] = [x as number, y as number];
          const steps = 6;
          for (let n = 0; n < steps; n++) {
            const [p, q] = [u, v];
            const turn = a + (next() - 0.5) * 1.5;
            u += (Math.cos(turn) * long) / steps;
            v += (Math.sin(turn) * long) / steps;
            const [i, j] = [0.03 * (1 - n / steps) + 0.004, 0.03 * (1 - (n + 1) / steps) + 0.004];
            const [cx, cy] = [-Math.sin(a), Math.cos(a)];
            m.quad([p - cx * i, q - cy * i, 0.045], [u - cx * j, v - cy * j, 0.045], [u + cx * j, v + cy * j, 0.045], [p + cx * i, q + cy * i, 0.045], DARK);
          }
        }
      return m.done();
    }
    case 'crag':
    case 'brow': {
      // Boulders on top of each other, wider than the mouth, so that their ends lie in the living rock. In the middle there is room for what stands before it.
      const [w, h] = kit === 'crag' ? [2.5, 4] : [2.5, 5.2];
      m.box(-w, 0, -0.9, w, h, -0.3, DARK, 'rlufb');
      let own = kit === 'crag' ? 11 : 29;
      const next = (): number => (own = (own * 16807) % 2147483647) / 2147483647;
      for (let y = 0, row = 0; y < h - 0.1; row++) {
        const tall = h - y < 1.2 ? h - y : 0.6 + 0.6 * next();
        for (let x = -w; x < w - 0.1; ) {
          const long = w - x < 1.6 ? w - x : 0.7 + 0.9 * next();
          const middle = kit === 'crag' && x + long > -1.2 && x < 1.2;
          const at = (u: number, v: number): [number, number, number] => [u + 0.09 * (next() - 0.5), v + 0.09 * (next() - 0.5), middle ? -0.06 - 0.07 * next() : -0.12 + 0.3 * next()];
          const [a, b, c, d] = [at(x + 0.03, y + 0.02), at(x + long - 0.03, y + 0.02), at(x + long - 0.05, y + tall - 0.04), at(x + 0.05, y + tall - 0.04)];
          const deep = (q: readonly number[]): [number, number, number] => [q[0]! + (q[0]! < x + long / 2 ? -0.05 : 0.05), q[1]! + (q[1]! < y + tall / 2 ? -0.05 : 0.05), -0.5];
          const [e, f, g, i] = [deep(a), deep(b), deep(c), deep(d)];
          m.quad(a, b, c, d, ROUGH).quad(d, c, g, i, ROUGH).quad(b, a, e, f, ROUGH).quad(a, d, i, e, ROUGH).quad(c, b, f, g, ROUGH);
          x += long;
        }
        y += tall;
      }
      return m.done();
    }
    case 'chips':
      return m.box(-1.2, -0.12, -0.05, 1.2, 0.03, 0.3, CUT, 'rludf').done();
    case 'recess': {
      const [w, lo, hi, d] = [0.77, 0.53, 3.32, -0.49];
      // Its back is wider than the hollow, so that nothing shines through the joints beside it.
      m.quad([-1.3, 0.2, d - 0.03], [1.3, 0.2, d - 0.03], [1.3, 3.36, d - 0.03], [-1.3, 3.36, d - 0.03], ROUGH).quad([-w, lo, 0], [-w, lo, d], [-w, hi, d], [-w, hi, 0], ROUGH).quad([w, lo, d], [w, lo, 0], [w, hi, 0], [w, hi, d], ROUGH);
      return m.quad([-w, lo, 0], [w, lo, 0], [w, lo, d], [-w, lo, d], ROUGH).quad([-w, hi, d], [w, hi, d], [w, hi, 0], [-w, hi, 0], ROUGH).done();
    }
    case 'chest-iron':
    case 'chest-silver':
    case 'chest-gold': {
      const [w, h, mat] = kit === 'chest-iron' ? [0.45, 0.6, WOOD] : kit === 'chest-silver' ? [0.52, 0.78, IRON] : [0.58, 0.98, GOLD];
      return m.box(-w, 0, -0.29, w, h * 0.68, 0.29, mat, 'rlfb').box(-w + 0.04, h * 0.68, -0.22, w - 0.04, h, 0.22, mat, 'rlufb').done();
    }
    case 'printer':
      for (const s of [-1, 1]) m.box(s * 0.56 - 0.05, 0.9, -0.05, s * 0.56 + 0.05, 1.95, 0.05, IRON, 'rlfb');
      return m.box(-0.56, 0, -0.44, 0.56, 0.92, 0.44, TRIM, 'rlfb').box(-0.52, 0.92, -0.4, 0.52, 1.02, 0.4, IRON, 'rlufb').box(-0.6, 1.85, -0.08, 0.6, 1.98, 0.08, IRON, 'rludfb').quad([-0.2, 0.35, 0.45], [0.2, 0.35, 0.45], [0.2, 0.6, 0.45], [-0.2, 0.6, 0.45], GLOW).done();
    case 'scrapper':
      return m.box(-0.62, 0, -0.46, 0.62, 0.96, 0.46, TRIM, 'rlufb').box(-0.42, 0.96, -0.25, 0.42, 1.06, 0.25, IRON, 'rlufb').done();
    case 'stall':
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) m.box(x * 0.31 - 0.04, 0, z * 0.235 - 0.04, x * 0.31 + 0.04, 0.7, z * 0.235 + 0.04, WOOD, 'rlfb');
      return m.box(-0.42, 0.7, -0.345, 0.42, 0.77, 0.345, WOOD, 'rludfb').done();
    case 'rack':
      return rack(m).done();
    case 'sandheap':
      return m.quad([-1.6, 0, 1.4], [1.6, 0, 1.4], [1.2, 0.5, 0], [-1.2, 0.5, 0], ROUGH).done();
    case 'temple':
    case 'ruin':
      return m.box(-2, 0, -0.3, 2, kit === 'ruin' ? 3.4 : 4.6, 0.6, TRIM, 'rlufb').done();
    case 'ruin-corner':
      return m.box(-0.4, 0, -0.4, 3, 3, 0.4, TRIM, 'rlufb').box(-0.4, 0, -2.5, 0.4, 3.6, -0.4, TRIM, 'rlub').done();
    case 'portal':
      for (const s of [-1, 1]) m.box(s < 0 ? -3.3 : 1.36, 0, -0.62, s < 0 ? -1.36 : 3.3, 4.8, 0.62, TRIM, 'rlufb');
      return m.box(-1.4, 4.8, -0.62, 1.4, 6.2, 0.62, TRIM, 'rludfb').done();
    case 'post':
      return m.box(-0.28, 0, -0.28, 0.28, 1.1, 0.28, TRIM, 'rlfb').box(-0.33, 1.1, -0.33, 0.33, 1.2, 0.33, TRIM).done();
    default:
      return m.box(-0.6, 0, -1.2, 0.6, 0.86, 1.2, TRIM, 'rlfbu').box(-0.68, 0.86, -1.28, kit === 'tomb' ? 0.68 : 0.2, 1.1, 1.28, TRIM).done();
  }
}
