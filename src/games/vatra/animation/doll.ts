import type { Joint } from '../stage/poses';
import type { M, Solved } from './skeleton';

/**
 * Somebody who no longer holds themselves up: thirteen points with weight, held together by bones. The joints of the figure go
 * along with the bone they belonged to. All in metres of the world, y up.
 */
const { sqrt, max, exp, hypot, min } = Math;
const [HIP_R, HIP_L, SH_R, SH_L, HEAD, EL_R, EL_L, HA_R, HA_L, KN_R, KN_L, FT_R, FT_L] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
const N = 13;
/** Bones: they keep their length. */
const RODS: readonly (readonly [number, number])[] = [
  [HIP_R, HIP_L], [SH_R, SH_L], [HIP_R, SH_R], [HIP_L, SH_L], [HIP_R, SH_L], [HIP_L, SH_R], [HEAD, SH_R], [HEAD, SH_L],
  [SH_R, EL_R], [EL_R, HA_R], [SH_L, EL_L], [EL_L, HA_L], [HIP_R, KN_R], [KN_R, FT_R], [HIP_L, KN_L], [KN_L, FT_L],
];
/** And these never come nearer to each other than this part of what they were apart: nobody folds up like paper. */
const APART: readonly (readonly [number, number, number])[] = [
  [HEAD, HIP_R, 0.8], [HEAD, HIP_L, 0.8], [FT_R, HIP_R, 0.6], [FT_L, HIP_L, 0.6], [HA_R, SH_R, 0.5], [HA_L, SH_L, 0.5], [KN_R, KN_L, 0.75], [KN_R, SH_R, 0.62], [KN_L, SH_L, 0.62], [EL_R, HIP_R, 0.4], [EL_L, HIP_L, 0.4], [FT_R, KN_L, 0.5], [FT_L, KN_R, 0.5],
];
/** Which bone a joint goes with: from, to, and a third point that says how it is turned. */
type Bone = readonly [number, number, number];
const LOWER: Bone = [HIP_R, HIP_L, SH_R];
const UPPER: Bone = [SH_R, SH_L, HIP_R];
const SKULL: Bone = [HEAD, SH_R, SH_L];
const LIMB: Partial<Record<Joint, Bone>> = {
  hips: LOWER, robe: LOWER, robe_r: LOWER, robe_l: LOWER, hem_r: LOWER, hem_l: LOWER, tab: LOWER, tab1: LOWER, root: LOWER, rags: LOWER,
  chest: UPPER, waist: UPPER, cloak: UPPER, cloak1: UPPER, cloak2: LOWER, cloak3: LOWER, pad_r: UPPER, pad_l: UPPER, heart: UPPER,
  head: SKULL, neck: SKULL, tail: SKULL, tail1: SKULL,
  arm_r: [SH_R, EL_R, SH_L], arm_l: [SH_L, EL_L, SH_R], fore_r: [EL_R, HA_R, SH_R], sleeve_r: [EL_R, HA_R, SH_R], fore_l: [EL_L, HA_L, SH_L], sleeve_l: [EL_L, HA_L, SH_L],
  hand_r: [EL_R, HA_R, SH_R], hand_l: [EL_L, HA_L, SH_L], weapon: [EL_R, HA_R, SH_R], bow: [EL_L, HA_L, SH_L], off: [EL_L, HA_L, SH_L], shaft: [EL_R, HA_R, SH_R],
  thigh_r: [HIP_R, KN_R, HIP_L], thigh_l: [HIP_L, KN_L, HIP_R], shin_r: [KN_R, FT_R, HIP_L], knee_r: [KN_R, FT_R, HIP_L], shin_l: [KN_L, FT_L, HIP_R], knee_l: [KN_L, FT_L, HIP_R], foot_r: [KN_R, FT_R, HIP_L], foot_l: [KN_L, FT_L, HIP_R],
};
const FROM: readonly (readonly [number, Joint])[] = [[HIP_R, 'thigh_r'], [HIP_L, 'thigh_l'], [SH_R, 'arm_r'], [SH_L, 'arm_l'], [HEAD, 'head'], [EL_R, 'fore_r'], [EL_L, 'fore_l'], [HA_R, 'hand_r'], [HA_L, 'hand_l'], [KN_R, 'shin_r'], [KN_L, 'shin_l'], [FT_R, 'foot_r'], [FT_L, 'foot_l']];
/** Whether somebody has all the bones for it. */
export const canFall = (s: Solved): boolean => FROM.every(([, j]) => !!s[j]);

const [fa, fb] = [new Float64Array(12), new Float64Array(12)];
function frame(at: Float32Array, b: Bone, o: Float64Array): void {
  const [p, q, r] = [b[0] * 3, b[1] * 3, b[2] * 3];
  let [ax, ay, az] = [at[q]! - at[p]!, at[q + 1]! - at[p + 1]!, at[q + 2]! - at[p + 2]!];
  let l = sqrt(ax * ax + ay * ay + az * az) || 1;
  ax /= l; ay /= l; az /= l;
  let [cx, cy, cz] = [at[r]! - at[p]!, at[r + 1]! - at[p + 1]!, at[r + 2]! - at[p + 2]!];
  const d = cx * ax + cy * ay + cz * az;
  cx -= ax * d; cy -= ay * d; cz -= az * d;
  l = sqrt(cx * cx + cy * cy + cz * cz);
  if (l < 1e-4) { [cx, cy, cz] = Math.abs(ay) < 0.9 ? [-ax * ay, 1 - ay * ay, -az * ay] : [1 - ax * ax, -ay * ax, -az * ax]; l = sqrt(cx * cx + cy * cy + cz * cz) || 1; }
  cx /= l; cy /= l; cz /= l;
  const [ex, ey, ez] = [ay * cz - az * cy, az * cx - ax * cz, ax * cy - ay * cx];
  o[0] = ax; o[1] = cx; o[2] = ex; o[3] = at[p]!;
  o[4] = ay; o[5] = cy; o[6] = ey; o[7] = at[p + 1]!;
  o[8] = az; o[9] = cz; o[10] = ez; o[11] = at[p + 2]!;
}

export class Doll {
  private readonly at = new Float32Array(N * 3);
  private readonly was = new Float32Array(N * 3);
  private readonly rods: Float32Array;
  private readonly apart: Float32Array;
  /** Each joint as it stands against its bone. */
  private readonly rest: { bone: Bone; m: number[] }[];
  readonly out: M[];
  /** Seconds it has lain still. */
  still = 0;
  private last = 1 / 60;

  /** `joints` with their matrices in the world. `size`: how large it is against a man. */
  constructor(names: readonly Joint[], world: readonly (readonly number[])[], points: Solved, private readonly size: number, throwAt: (i: number, x: number, y: number, z: number) => readonly [number, number, number]) {
    const { at, was } = this;
    for (const [i, j] of FROM) {
      const m = points[j]!;
      // The top of the head, not the neck.
      const up = i === HEAD ? 0.2 : i === HA_R || i === HA_L ? -0.05 : 0;
      at[i * 3] = m[3]! + m[1]! * up;
      at[i * 3 + 1] = m[7]! + m[5]! * up;
      at[i * 3 + 2] = m[11]! + m[9]! * up;
    }
    for (let i = 0; i < N; i++) {
      const v = throwAt(i, at[i * 3]!, at[i * 3 + 1]!, at[i * 3 + 2]!);
      for (let q = 0; q < 3; q++) was[i * 3 + q] = at[i * 3 + q]! - v[q]! / 60;
    }
    const far = (a: number, b: number): number => hypot(at[a * 3]! - at[b * 3]!, at[a * 3 + 1]! - at[b * 3 + 1]!, at[a * 3 + 2]! - at[b * 3 + 2]!);
    this.rods = Float32Array.from(RODS, ([a, b]) => far(a, b));
    this.apart = Float32Array.from(APART, ([a, b, k]) => max(far(a, b), 0.3 * size) * k);
    this.rest = names.map((j, k) => {
      const bone = LIMB[j] ?? LOWER;
      frame(at, bone, fa);
      const w = world[k]!;
      const m = Array<number>(12);
      for (let c = 0; c < 4; c++) {
        const [x, y, z] = [w[c]! - (c === 3 ? fa[3]! : 0), w[4 + c]! - (c === 3 ? fa[7]! : 0), w[8 + c]! - (c === 3 ? fa[11]! : 0)];
        for (let r = 0; r < 3; r++) m[r * 4 + c] = fa[r]! * x + fa[4 + r]! * y + fa[8 + r]! * z;
      }
      return { bone, m };
    });
    this.out = names.map((_, k) => [...world[k]!]);
  }

  shift(x: number, y: number, z: number): void {
    for (const a of [this.at, this.was]) for (let i = 0; i < a.length; i += 3) [a[i], a[i + 1], a[i + 2]] = [a[i]! + x, a[i + 1]! + y, a[i + 2]! + z];
    for (const m of this.out) [m[3], m[7], m[11]] = [m[3]! + x, m[7]! + y, m[11]! + z];
  }
  step(dt: number, under: (x: number, z: number) => number): void {
    if (dt <= 0) return;
    const many = min(3, Math.ceil(dt / (1 / 70)));
    const h = dt / many;
    for (let k = 0; k < many; k++) this.go(h, under);
    this.settle();
  }
  private go(h: number, under: (x: number, z: number) => number): void {
    const { at, was, rods, apart, size } = this;
    const keep = (h / this.last) * exp(-h * 0.7);
    this.last = h;
    const thick = 0.085 * size;
    let moved = 0;
    for (let i = 0; i < N * 3; i += 3) {
      const [x, y, z] = [at[i]!, at[i + 1]!, at[i + 2]!];
      const [vx, vy, vz] = [(x - was[i]!) * keep, (y - was[i + 1]!) * keep, (z - was[i + 2]!) * keep];
      was[i] = x;
      was[i + 1] = y;
      was[i + 2] = z;
      at[i] = x + vx;
      at[i + 1] = y + vy - 17 * h * h;
      at[i + 2] = z + vz;
      moved = max(moved, (vx * vx + vy * vy + vz * vz) / (h * h));
    }
    this.still = moved < 0.09 ? this.still + h : 0;
    for (let n = 0; n < 5; n++) {
      for (let r = 0; r < RODS.length; r++) this.hold(RODS[r]![0], RODS[r]![1], rods[r]!, false);
      for (let r = 0; r < APART.length; r++) this.hold(APART[r]![0], APART[r]![1], apart[r]!, true);
      for (let i = 0; i < N * 3; i += 3) {
        const f = under(at[i]!, at[i + 2]!);
        if (!Number.isFinite(f)) continue;
        if (f - at[i + 1]! > 0.9 * size) {
          // A wall or a step higher than that: it does not go in.
          at[i] = was[i]!;
          at[i + 2] = was[i + 2]!;
        } else if (at[i + 1]! < f + thick) {
          at[i + 1] = f + thick;
          // What lies there drags.
          was[i] = was[i]! + (at[i]! - was[i]!) * 0.16;
          was[i + 2] = was[i + 2]! + (at[i + 2]! - was[i + 2]!) * 0.16;
          if (was[i + 1]! < at[i + 1]!) was[i + 1] = at[i + 1]!;
        }
      }
    }
  }
  private hold(a: number, b: number, long: number, only: boolean): void {
    const { at } = this;
    const [p, q] = [a * 3, b * 3];
    const [x, y, z] = [at[q]! - at[p]!, at[q + 1]! - at[p + 1]!, at[q + 2]! - at[p + 2]!];
    const l = sqrt(x * x + y * y + z * z) || 1e-5;
    if (only && l >= long) return;
    const k = ((l - long) / l) * 0.5;
    at[p] = at[p]! + x * k;
    at[p + 1] = at[p + 1]! + y * k;
    at[p + 2] = at[p + 2]! + z * k;
    at[q] = at[q]! - x * k;
    at[q + 1] = at[q + 1]! - y * k;
    at[q + 2] = at[q + 2]! - z * k;
  }
  private settle(): void {
    let last: Bone | null = null;
    for (let k = 0; k < this.rest.length; k++) {
      const { bone, m } = this.rest[k]!;
      if (bone !== last) frame(this.at, (last = bone), fb);
      const o = this.out[k]!;
      for (let r = 0; r < 12; r += 4) {
        const [a, b, c] = [fb[r]!, fb[r + 1]!, fb[r + 2]!];
        for (let q = 0; q < 4; q++) o[r + q] = a * m[q]! + b * m[4 + q]! + c * m[8 + q]! + (q === 3 ? fb[r + 3]! : 0);
      }
    }
  }
}
