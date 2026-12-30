import type { Joint } from '../../stage/poses';
import type { Solved } from '../skeleton';

/**
 * Bones of whoever is no human one. A model of ours is built in one piece, standing, and every joint shares its space (y up, it looks to +z, metres).
 * So a joint at rest is the identity, and one that has turned is only a turn `R` and where its pivot is now: x -> R (x - pivot at rest) + pivot now.
 * +x is its left. A nod down is a plus, a turn to its left is a plus, a roll that lifts its left side is a plus. Radians.
 */
export type M = number[];
export type V = [number, number, number];
export const { sin, cos, PI, max, min, sqrt, abs, atan2, hypot, exp, acos, pow, floor } = Math;
export const DEG = PI / 180;
export const wrap = (a: number): number => atan2(sin(a), cos(a));
export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
/** 0 before a, 1 after b, soft at both ends. */
export const soft = (a: number, b: number, v: number): number => {
  const u = clamp((v - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
};
/** Up from a to b, down again from c to d. */
export const hump = (a: number, b: number, c: number, d: number, v: number): number => soft(a, b, v) * (1 - soft(c, d, v));
export const frac = (v: number): number => v - floor(v);

export const bone = (out: Solved, name: string): M => (out[name as Joint] ??= [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);

/** Its turn: to the left, then down, then over. */
export function turned(o: M, yaw: number, pitch: number, roll: number): M {
  const [sy, cy, sp, cp, sr, cr] = [sin(yaw), cos(yaw), sin(pitch), cos(pitch), sin(roll), cos(roll)];
  o[0] = cy * cr + sy * sp * sr;
  o[1] = -cy * sr + sy * sp * cr;
  o[2] = sy * cp;
  o[4] = cp * sr;
  o[5] = cp * cr;
  o[6] = -sp;
  o[8] = -sy * cr + cy * sp * sr;
  o[9] = sy * sr + cy * sp * cr;
  o[10] = cy * cp;
  return o;
}
/** o = the turn of a, and then further in its own space. o is not a. */
export function further(o: M, a: M, yaw: number, pitch: number, roll: number): M {
  turned(t, yaw, pitch, roll);
  for (let r = 0; r < 12; r += 4) {
    const [x, y, z] = [a[r]!, a[r + 1]!, a[r + 2]!];
    o[r] = x * t[0]! + y * t[4]! + z * t[8]!;
    o[r + 1] = x * t[1]! + y * t[5]! + z * t[9]!;
    o[r + 2] = x * t[2]! + y * t[6]! + z * t[10]!;
  }
  return o;
}
const t: M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
/** Its pivot, at rest in p, is now at a place. */
export function seat(o: M, x: number, y: number, z: number, p: Readonly<V>): M {
  o[3] = x - o[0]! * p[0] - o[1]! * p[1] - o[2]! * p[2];
  o[7] = y - o[4]! * p[0] - o[5]! * p[1] - o[6]! * p[2];
  o[11] = z - o[8]! * p[0] - o[9]! * p[1] - o[10]! * p[2];
  return o;
}
/** Its pivot hangs on the bone a. */
export function hang(o: M, a: M, p: Readonly<V>): M {
  return seat(o, a[0]! * p[0] + a[1]! * p[1] + a[2]! * p[2] + a[3]!, a[4]! * p[0] + a[5]! * p[1] + a[6]! * p[2] + a[7]!, a[8]! * p[0] + a[9]! * p[1] + a[10]! * p[2] + a[11]!, p);
}
/** Where a point of the bone is now. */
export function spot(o: V, a: M, x: number, y: number, z: number): V {
  o[0] = a[0]! * x + a[1]! * y + a[2]! * z + a[3]!;
  o[1] = a[4]! * x + a[5]! * y + a[6]! * z + a[7]!;
  o[2] = a[8]! * x + a[9]! * y + a[10]! * z + a[11]!;
  return o;
}
/** And which point of the bone is there now. */
export function back(o: V, a: M, x: number, y: number, z: number): V {
  x -= a[3]!;
  y -= a[7]!;
  z -= a[11]!;
  const [p, q, r] = [a[0]! * x + a[4]! * y + a[8]! * z, a[1]! * x + a[5]! * y + a[9]! * z, a[2]! * x + a[6]! * y + a[10]! * z];
  o[0] = p;
  o[1] = q;
  o[2] = r;
  return o;
}
export function same(o: M, a: M): M {
  for (let i = 0; i < 12; i++) o[i] = a[i]!;
  return o;
}

/** o = first b, then a. Both are turns with a place. o is neither. */
export function into(o: M, a: M, b: M): M {
  for (let r = 0; r < 12; r += 4) {
    const [x, y, z] = [a[r]!, a[r + 1]!, a[r + 2]!];
    o[r] = x * b[0]! + y * b[4]! + z * b[8]!;
    o[r + 1] = x * b[1]! + y * b[5]! + z * b[9]!;
    o[r + 2] = x * b[2]! + y * b[6]! + z * b[10]!;
    o[r + 3] = x * b[3]! + y * b[7]! + z * b[11]! + a[r + 3]!;
  }
  return o;
}
/** A turn around an axis (of length 1), in radians. */
export function around(o: M, a: Readonly<V>, angle: number): M {
  const [c, s] = [cos(angle), sin(angle)];
  const k = 1 - c;
  const [x, y, z] = a;
  o[0] = c + x * x * k;
  o[1] = x * y * k - z * s;
  o[2] = x * z * k + y * s;
  o[4] = y * x * k + z * s;
  o[5] = c + y * y * k;
  o[6] = y * z * k - x * s;
  o[8] = z * x * k - y * s;
  o[9] = z * y * k + x * s;
  o[10] = c + z * z * k;
  return o;
}
/** The other way round: around which axis m turns, and how far (0 to half a round). */
export function axisOf(a: V, m: M): number {
  const angle = acos(clamp((m[0]! + m[5]! + m[10]! - 1) / 2, -1, 1));
  a[0] = m[9]! - m[6]!;
  a[1] = m[2]! - m[8]!;
  a[2] = m[4]! - m[1]!;
  if (a[0] * a[0] + a[1] * a[1] + a[2] * a[2] < 1e-6) {
    // None, or exactly half a round.
    if (angle < 1) return ((a[0] = 1), (a[1] = a[2] = 0));
    a[0] = sqrt(max(0, (m[0]! + 1) / 2));
    a[1] = sqrt(max(0, (m[5]! + 1) / 2)) * (m[1]! < 0 ? -1 : 1);
    a[2] = sqrt(max(0, (m[10]! + 1) / 2)) * (m[2]! < 0 ? -1 : 1);
  }
  unit(a);
  return angle;
}

/**
 * Many springs in one: every number has its goal in `to`, how stiff it is in `fast`, and never swings past the goal by itself.
 * Whatever a beast does only moves goals, so one movement always goes over into the next with the speed it has.
 */
export class Springs {
  readonly x: Float64Array;
  readonly v: Float64Array;
  readonly to: Float64Array;
  readonly fast: Float64Array;
  constructor(readonly n: number, fast = 12) {
    this.x = new Float64Array(n);
    this.v = new Float64Array(n);
    this.to = new Float64Array(n);
    this.fast = new Float64Array(n).fill(fast);
  }
  step(dt: number): void {
    const { x, v, to, fast } = this;
    let [was, e] = [NaN, 0];
    for (let i = 0; i < this.n; i++) {
      const f = fast[i]!;
      if (f !== was) e = exp(-(was = f) * dt);
      const d = x[i]! - to[i]!;
      const c = v[i]! + f * d;
      x[i] = to[i]! + (d + c * dt) * e;
      v[i] = (v[i]! - f * c * dt) * e;
    }
  }
  /** At its goals at once. */
  settle(): void {
    this.x.set(this.to);
    this.v.fill(0);
  }
}

/**
 * One leg of four bones: a from the body to the elbow or knee, b to the wrist or heel, c to the foot, d the foot itself. It is worked out in the plane that
 * goes through the hip and the foot, so an elbow never jumps to the other side.
 * hind: a and c stay parallel, as the tendons of a dog and a deer make them do. fore: c goes on where b ends, until the wrist folds.
 */
export class Leg {
  /** Where every bone begins, and the tip of the foot. */
  readonly at: readonly V[];
  /** The point of the foot that stands on the ground, and from there to where the foot begins. */
  readonly ball: V;
  /** Straight it is so long. */
  readonly long: number;
  private readonly u: V;
  private readonly e: V;
  private readonly n: V;
  /** Along the plane: how far down and how far ahead the bones go, and how far they stand out of it. */
  private readonly w: [number, number][] = [];
  private readonly c: [number, number];
  private readonly r: [number, number, number];
  readonly now: [M, M, M, M];

  /** `at`: x to the left, y up, z ahead. `heel`: where the ball of the foot is between where it begins (0) and its tip (1). */
  constructor(readonly name: string, readonly fore: boolean, at: readonly V[], out: Solved, heel = 0.8) {
    this.at = at;
    const [h, , , f, tip] = at as [V, V, V, V, V];
    this.ball = [lerp(f[0], tip[0], heel), 0, lerp(f[2], tip[2], heel)];
    const u: V = [f[0] - h[0], f[1] - h[1], f[2] - h[2]];
    unit(u);
    const n: V = [1 - u[0] * u[0], -u[0] * u[1], -u[0] * u[2]];
    unit(n);
    const e: V = [u[1] * n[2] - u[2] * n[1], u[2] * n[0] - u[0] * n[2], u[0] * n[1] - u[1] * n[0]];
    this.u = u;
    this.e = e;
    this.n = n;
    const d = (p: V, q: V): number => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    const rel = at.slice(0, 4).map((p): V => [p[0] - h[0], p[1] - h[1], p[2] - h[2]]);
    for (let i = 0; i < 3; i++) this.w.push([d(rel[i + 1]!, u) - d(rel[i]!, u), d(rel[i + 1]!, e) - d(rel[i]!, e)]);
    this.c = [d(rel[1]!, n), d(rel[2]!, n)];
    this.r = [atan2(this.w[0]![1], this.w[0]![0]), atan2(this.w[1]![1], this.w[1]![0]), atan2(this.w[2]![1], this.w[2]![0])];
    const [w0, w1, w2] = this.w as [[number, number], [number, number], [number, number]];
    this.long = fore ? hypot(...w0) + hypot(w1[0] + w2[0], w1[1] + w2[1]) : hypot(w0[0] + w2[0], w0[1] + w2[1]) + hypot(...w1);
    this.now = ['a', 'b', 'c', 'd'].map((q) => bone(out, name + q)) as [M, M, M, M];
  }

  /**
   * `h`: where the hip is, `p`: where the foot should begin, `side`: the bone whose left is its left. `fold`: how far the wrist (or, less, the heel) is folded.
   * The turn of the foot has to be in now[3] already. How much of the way it could not reach comes back.
   */
  solve(h: V, p: V, side: M, fold: number): number {
    let [ux, uy, uz] = [p[0] - h[0], p[1] - h[1], p[2] - h[2]];
    const far = sqrt(ux * ux + uy * uy + uz * uz) || 1e-6;
    ux /= far;
    uy /= far;
    uz /= far;
    const [lx, ly, lz] = [side[0]!, side[4]!, side[8]!];
    let k = lx * ux + ly * uy + lz * uz;
    let [nx, ny, nz] = [lx - ux * k, ly - uy * k, lz - uz * k];
    k = sqrt(nx * nx + ny * ny + nz * nz) || 1e-6;
    nx /= k;
    ny /= k;
    nz /= k;
    const [ex, ey, ez] = [uy * nz - uz * ny, uz * nx - ux * nz, ux * ny - uy * nx];
    const [w0, w1, w2] = this.w as [[number, number], [number, number], [number, number]];
    const [r0, r1] = this.r;
    let [da, db, dc] = [0, 0, 0];
    // The two sides of the triangle: the one from the hip and the one to the foot.
    let [ax, ay, bx, by] = [0, 0, 0, 0];
    const [cf, sf] = [cos(fold), sin(fold)];
    if (this.fore) {
      [ax, ay] = w0;
      bx = w1[0] + cf * w2[0] + sf * w2[1];
      by = w1[1] - sf * w2[0] + cf * w2[1];
    } else {
      ax = w0[0] + cf * w2[0] + sf * w2[1];
      ay = w0[1] - sf * w2[0] + cf * w2[1];
      [bx, by] = w1;
    }
    const [la, lb] = [sqrt(ax * ax + ay * ay), sqrt(bx * bx + by * by)];
    const all = la + lb;
    // Near its end it gives way softly and never snaps straight, nor does it fold up like paper.
    const last = all * 0.972;
    let d = far > last ? last + (all * 0.9985 - last) * (1 - exp(-(far - last) / (all * 0.0265))) : far;
    d = max(d, abs(la - lb) * 1.03 + 1e-3, all * 0.2);
    const angle = acos(clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1));
    const now = (ay >= 0 ? 1 : -1) * angle;
    const first = now - atan2(ay, ax);
    const [vx, vy] = [cos(now) * la, sin(now) * la];
    const second = atan2(-vy, d - vx) - atan2(by, bx);
    if (this.fore) {
      da = first;
      db = second;
      dc = second - fold;
    } else {
      da = first;
      dc = first - fold;
      db = second;
    }
    this.lay(0, da, ux, uy, uz, ex, ey, ez, nx, ny, nz, h[0], h[1], h[2], this.at[0]!);
    const [a1, b1] = [r0 + da, r1 + db];
    const [l0, l1] = [hypot(w0[0], w0[1]), hypot(w1[0], w1[1])];
    let [q, w, c] = [cos(a1) * l0, sin(a1) * l0, this.c[0]];
    this.lay(1, db, ux, uy, uz, ex, ey, ez, nx, ny, nz, h[0] + ux * q + ex * w + nx * c, h[1] + uy * q + ey * w + ny * c, h[2] + uz * q + ez * w + nz * c, this.at[1]!);
    q += cos(b1) * l1;
    w += sin(b1) * l1;
    c = this.c[1];
    this.lay(2, dc, ux, uy, uz, ex, ey, ez, nx, ny, nz, h[0] + ux * q + ex * w + nx * c, h[1] + uy * q + ey * w + ny * c, h[2] + uz * q + ez * w + nz * c, this.at[2]!);
    hang(this.now[3], this.now[2], this.at[3]!);
    return max(0, far - d);
  }
  private lay(i: 0 | 1 | 2, a: number, ux: number, uy: number, uz: number, ex: number, ey: number, ez: number, nx: number, ny: number, nz: number, x: number, y: number, z: number, p: V): void {
    const [c, s] = [cos(a), sin(a)];
    const [px, py, pz] = [ux * c + ex * s, uy * c + ey * s, uz * c + ez * s];
    const [qx, qy, qz] = [ex * c - ux * s, ey * c - uy * s, ez * c - uz * s];
    const [u, e, n, o] = [this.u, this.e, this.n, this.now[i]];
    o[0] = px * u[0] + qx * e[0] + nx * n[0];
    o[1] = px * u[1] + qx * e[1] + nx * n[1];
    o[2] = px * u[2] + qx * e[2] + nx * n[2];
    o[4] = py * u[0] + qy * e[0] + ny * n[0];
    o[5] = py * u[1] + qy * e[1] + ny * n[1];
    o[6] = py * u[2] + qy * e[2] + ny * n[2];
    o[8] = pz * u[0] + qz * e[0] + nz * n[0];
    o[9] = pz * u[1] + qz * e[1] + nz * n[1];
    o[10] = pz * u[2] + qz * e[2] + nz * n[2];
    seat(o, x, y, z, p);
  }
}
export function unit(v: V): V {
  const l = sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
  v[0] /= l;
  v[1] /= l;
  v[2] /= l;
  return v;
}
