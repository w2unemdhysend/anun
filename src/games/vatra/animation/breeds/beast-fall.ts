import type { Joint } from '../../stage/poses';
import { exp, max, min, sqrt, type M, type V } from './beast-bones';
import type { Built } from './beast-four';

/**
 * A beast that no longer holds itself up. Its skin is one piece, so its joints cannot fly apart like the bones of the common dead: here they hang
 * together as in animation/doll.ts, only with other bones. Points with weight, rods between them, and every joint goes along with three of the points.
 */
export interface Bones {
  /** A joint, a place of the model that it carries, and how thick the body is there. */
  points: readonly (readonly [Joint, V, number])[];
  /** Two points that keep their distance, and how stiffly: 1 as a bone. A fourth number: what of that distance is left in the end. */
  rods: readonly (readonly [number, number, number, number?])[];
  /** And two that never come nearer than this part of what they were apart. */
  apart: readonly (readonly [number, number, number])[];
  /** From one point to another, and a third that says how it is turned. */
  joints: Partial<Record<Joint, readonly [number, number, number]>>;
}

/** Somebody on four legs. `more` hangs on it: its points begin at `FIRST`. */
export const FIRST = 25;
export function fourBones(b: Built, more?: Partial<Bones>, skull = true): Bones {
  const m = (v: V): V => [-v[0], v[1], v[2]];
  const [f, h, neck, tail] = [b.fore, b.hind, b.neck, b.tail];
  const back = b.back[1][1];
  const tall = f[0][1];
  const at = (k: number, up: number, z: number): V => [k, up, z];
  const end = neck[neck.length - 1]!;
  const tip: V = [0, end[1] - 0.05 * tall, end[2] + 0.36 * tall];
  const last = tail[tail.length - 1] ?? at(0, back, h[0][2] - 0.1);
  const mid = tail[1] ?? last;
  const thin = 0.055 * tall;
  const points: (readonly [Joint, V, number])[] = [
    ['s1', f[0], 0.11 * tall], ['s1', m(f[0]), 0.11 * tall], ['s4', h[0], 0.13 * tall], ['s4', m(h[0]), 0.13 * tall],
    ['s1', at(0, back + 0.03 * tall, f[0][2] - 0.05), 0.12 * tall], ['s4', at(0, back + 0.02 * tall, h[0][2]), 0.13 * tall], ['s1', at(0, back - 0.42 * tall, f[0][2] - 0.16 * tall), 0.12 * tall],
    [skull ? 'head' : 's1', skull ? end : at(0, back, f[0][2] + 0.1), 0.07 * tall], [skull ? 'head' : 's1', skull ? tip : at(0, back, f[0][2] + 0.2), 0.05 * tall], [skull ? 's6' : 's1', skull ? neck[1]! : at(0, back, f[0][2]), 0.07 * tall],
  ];
  for (const [n, l] of [['l2', f], ['l1', f.map(m)], ['l4', h], ['l3', h.map(m)]] as [string, readonly V[]][]) points.push([`${n}b` as Joint, l[1]!, thin], [`${n}c` as Joint, l[2]!, thin], [`${n}d` as Joint, l[4]!, thin * 0.6]);
  points.push(['t2', mid, thin * 0.6], ['t3', tail[2] ?? last, thin * 0.5], ['t4', [0, last[1] * 2 - (tail[2] ?? mid)[1], last[2] * 2 - (tail[2] ?? mid)[2]], thin * 0.4]);
  const rods: (readonly [number, number, number])[] = [[0, 1, 1], [0, 4, 1], [1, 4, 1], [0, 6, 1], [1, 6, 1], [4, 6, 1], [2, 3, 1], [2, 5, 1], [3, 5, 1], [4, 5, 1], [0, 2, 0.6], [1, 3, 0.6], [6, 2, 0.25], [6, 3, 0.25], [4, 9, 1], [9, 7, 1], [7, 8, 1], [0, 9, 0.12], [1, 9, 0.12], [9, 8, 0.1], [5, 22, 1], [22, 23, 1], [23, 24, 1]];
  const apart: (readonly [number, number, number])[] = [[7, 6, 0.8], [8, 6, 0.8], [8, 4, 0.8], [22, 4, 0.9], [6, 5, 0.8]];
  for (const [i, top, other] of [[10, 0, 1], [13, 1, 0], [16, 2, 3], [19, 3, 2]] as const) {
    rods.push([top, i, 1], [i, i + 1, 1], [i + 1, i + 2, 1]);
    apart.push([top, i + 1, 0.55], [i, i + 2, 0.6], [top, i + 2, 0.5], [i, other, 0.9], [i, i < 16 ? 6 : 5, 0.7], [i, i < 16 ? 4 : 6, 0.6], [i + 1, i < 16 ? 6 : 5, 0.55]);
  }
  apart.push([10, 13, 0.6], [16, 19, 0.6], [11, 14, 0.5], [17, 20, 0.5]);
  const [chest, hips] = [[0, 1, 4], [2, 3, 5]] as const;
  const joints: Bones['joints'] = { s1: chest, s2: chest, s3: hips, s4: hips, s5: [4, 9, 0], s6: [9, 7, 0], t1: [5, 22, 2], t2: [22, 23, 2], t3: [23, 24, 2], t4: [23, 24, 2], t5: [23, 24, 2], t6: [23, 24, 2] };
  if (skull) for (const j of ['head', 'jaw', 'ear_r', 'ear_l'] as const) joints[j] = [7, 8, 0];
  for (const [n, i, top, other] of [['l2', 10, 0, 1], ['l1', 13, 1, 0], ['l4', 16, 2, 3], ['l3', 19, 3, 2]] as const) {
    joints[`${n}a` as Joint] = [top, i, other];
    joints[`${n}b` as Joint] = [i, i + 1, other];
    joints[`${n}c` as Joint] = joints[`${n}d` as Joint] = [i + 1, i + 2, other];
  }
  return { points: [...points, ...(more?.points ?? [])], rods: [...rods, ...(more?.rods ?? [])], apart: [...apart, ...(more?.apart ?? [])], joints: { ...joints, ...more?.joints } };
}

export class Fall {
  private readonly at: Float64Array;
  private readonly was: Float64Array;
  private readonly rods: Float64Array;
  private readonly apart: Float64Array;
  private readonly rest: { bone: readonly [number, number, number]; m: M }[];
  /** Every joint in the world, in the order of the names. */
  readonly out: M[];
  /** Seconds it has lain still. */
  still = 0;
  private last = 1 / 60;
  private readonly stiff: readonly (readonly [number, number, number, number?])[];

  /** `names` and `world`: the joints of the model and how they stand in the world. `frozen`: it topples over as it stands. */
  constructor(private readonly b: Bones, names: readonly Joint[], world: readonly (readonly number[])[], throwAt: (i: number, x: number, y: number, z: number) => readonly [number, number, number], private readonly size = 1, frozen = false) {
    const n = b.points.length;
    const at = (this.at = new Float64Array(n * 3));
    this.was = new Float64Array(n * 3);
    b.points.forEach(([j, p], i) => {
      const w = world[max(0, names.indexOf(j))]!;
      for (let q = 0; q < 3; q++) at[i * 3 + q] = w[q * 4]! * p[0] + w[q * 4 + 1]! * p[1] + w[q * 4 + 2]! * p[2] + w[q * 4 + 3]!;
    });
    for (let i = 0; i < n; i++) {
      const v = throwAt(i, at[i * 3]!, at[i * 3 + 1]!, at[i * 3 + 2]!);
      for (let q = 0; q < 3; q++) this.was[i * 3 + q] = at[i * 3 + q]! - v[q]! / 60;
    }
    const far = (i: number, k: number): number => sqrt((at[i * 3]! - at[k * 3]!) ** 2 + (at[i * 3 + 1]! - at[k * 3 + 1]!) ** 2 + (at[i * 3 + 2]! - at[k * 3 + 2]!) ** 2);
    const all: [number, number, number][] = [];
    if (frozen) for (let i = 0; i < n; i++) for (let k = i + 1; k < n; k += 3) all.push([i, k, 0.5]);
    this.stiff = [...b.rods, ...all];
    this.rods = Float64Array.from(this.stiff, ([i, k, , left]) => far(i, k) * (frozen ? 1 : (left ?? 1)));
    this.apart = Float64Array.from(b.apart, ([i, k, m]) => far(i, k) * m);
    this.rest = names.map((j, i) => {
      const bone = b.joints[j] ?? b.joints.s1!;
      triad(at, bone, fa);
      const w = world[i]!;
      const m: M = Array<number>(12).fill(0);
      for (let c = 0; c < 4; c++) {
        const [x, y, z] = [w[c]! - (c === 3 ? fa[3]! : 0), w[4 + c]! - (c === 3 ? fa[7]! : 0), w[8 + c]! - (c === 3 ? fa[11]! : 0)];
        for (let r = 0; r < 3; r++) m[r * 4 + c] = fa[r]! * x + fa[4 + r]! * y + fa[8 + r]! * z;
      }
      return { bone, m };
    });
    this.out = world.map((w) => [...w]);
  }
  shift(x: number, y: number, z: number): void {
    for (const a of [this.at, this.was]) for (let i = 0; i < a.length; i += 3) [a[i], a[i + 1], a[i + 2]] = [a[i]! + x, a[i + 1]! + y, a[i + 2]! + z];
    for (const m of this.out) [m[3], m[7], m[11]] = [m[3]! + x, m[7]! + y, m[11]! + z];
  }
  step(dt: number, under: (x: number, z: number) => number): void {
    if (dt <= 0) return;
    const many = min(3, Math.ceil(dt * 70));
    for (let k = 0; k < many; k++) this.go(dt / many, under);
    this.settle();
  }
  private go(h: number, under: (x: number, z: number) => number): void {
    const { at, was, rods, apart, b, stiff, size } = this;
    const n = b.points.length;
    const keep = (h / this.last) * exp(-h * 0.8);
    this.last = h;
    let moved = 0;
    for (let i = 0; i < n * 3; i++) {
      const p = at[i]!;
      const v = (p - was[i]!) * keep;
      was[i] = p;
      at[i] = p + v - (i % 3 === 1 ? 17 * h * h : 0);
      moved = max(moved, (v * v) / (h * h));
    }
    this.still = moved < 0.05 ? this.still + h : 0;
    for (let k = 0; k < 6; k++) {
      for (let r = 0; r < stiff.length; r++) this.pull(stiff[r]![0], stiff[r]![1], rods[r]!, stiff[r]![2], false);
      for (let r = 0; r < b.apart.length; r++) this.pull(b.apart[r]![0], b.apart[r]![1], apart[r]!, 1, true);
      if (k & 1)
        for (let i = 0; i < n; i++) {
          const q = i * 3;
          const f = under(at[q]!, at[q + 2]!);
          if (!Number.isFinite(f)) continue;
          const thick = b.points[i]![2] * size;
          if (f - at[q + 1]! > 0.9) {
            at[q] = was[q]!;
            at[q + 2] = was[q + 2]!;
          } else if (at[q + 1]! < f + thick) {
            at[q + 1] = f + thick;
            // What lies there drags.
            was[q] = was[q]! + (at[q]! - was[q]!) * 0.2;
            was[q + 2] = was[q + 2]! + (at[q + 2]! - was[q + 2]!) * 0.2;
            if (was[q + 1]! < at[q + 1]!) was[q + 1] = at[q + 1]!;
          }
        }
    }
  }
  private pull(i: number, k: number, long: number, hard: number, only: boolean): void {
    const { at } = this;
    const [p, q] = [i * 3, k * 3];
    const [x, y, z] = [at[q]! - at[p]!, at[q + 1]! - at[p + 1]!, at[q + 2]! - at[p + 2]!];
    const l = sqrt(x * x + y * y + z * z) || 1e-5;
    if (only && l >= long) return;
    const s = ((l - long) / l) * 0.5 * hard;
    at[p] = at[p]! + x * s;
    at[p + 1] = at[p + 1]! + y * s;
    at[p + 2] = at[p + 2]! + z * s;
    at[q] = at[q]! - x * s;
    at[q + 1] = at[q + 1]! - y * s;
    at[q + 2] = at[q + 2]! - z * s;
  }
  private settle(): void {
    let last: readonly number[] | null = null;
    for (let i = 0; i < this.rest.length; i++) {
      const { bone, m } = this.rest[i]!;
      if (bone !== last) triad(this.at, (last = bone) as [number, number, number], fb);
      const o = this.out[i]!;
      for (let r = 0; r < 12; r += 4) {
        const [x, y, z] = [fb[r]!, fb[r + 1]!, fb[r + 2]!];
        for (let q = 0; q < 4; q++) o[r + q] = x * m[q]! + y * m[4 + q]! + z * m[8 + q]! + (q === 3 ? fb[r + 3]! : 0);
      }
    }
  }
}
const [fa, fb] = [new Float64Array(12), new Float64Array(12)];
/** Its first axis from one point to the other, the second as near as can be to the third point. */
function triad(at: Float64Array, b: readonly [number, number, number], o: Float64Array): void {
  const [p, q, r] = [b[0] * 3, b[1] * 3, b[2] * 3];
  let [ax, ay, az] = [at[q]! - at[p]!, at[q + 1]! - at[p + 1]!, at[q + 2]! - at[p + 2]!];
  let l = sqrt(ax * ax + ay * ay + az * az) || 1;
  ax /= l; ay /= l; az /= l;
  let [cx, cy, cz] = [at[r]! - at[p]!, at[r + 1]! - at[p + 1]!, at[r + 2]! - at[p + 2]!];
  const d = cx * ax + cy * ay + cz * az;
  cx -= ax * d; cy -= ay * d; cz -= az * d;
  l = sqrt(cx * cx + cy * cy + cz * cz);
  if (l < 1e-4) {
    [cx, cy, cz] = Math.abs(ay) < 0.9 ? [-ax * ay, 1 - ay * ay, -az * ay] : [1 - ax * ax, -ay * ax, -az * ax];
    l = sqrt(cx * cx + cy * cy + cz * cz) || 1;
  }
  cx /= l; cy /= l; cz /= l;
  o[0] = ax; o[1] = cx; o[2] = ay * cz - az * cy; o[3] = at[p]!;
  o[4] = ay; o[5] = cy; o[6] = az * cx - ax * cz; o[7] = at[p + 1]!;
  o[8] = az; o[9] = cz; o[10] = ax * cy - ay * cx; o[11] = at[p + 2]!;
}
