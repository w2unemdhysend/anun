import { blow, PI } from '../../stage/posing';
import type { Joint } from '../../stage/poses';
import type { Mover } from '../mover';
import type { Row } from '../pack';
import type { M } from '../skeleton';

/**
 * What a body has besides its bones: something heavy on a chain or a rope, a shield that stays upright whatever the arm does, an arm that is
 * led somewhere after everything else is known. All of it is worked out in `after` of a breed. Joints are twelve numbers in the space of
 * the figure (y up, it looks to +z, its left is +x, metres of the world); a model is built with x to its left, -y to the front and z up.
 */
export type V = [number, number, number];
const { sin, cos, max, min, exp, sqrt, ceil, abs } = Math;
export const fresh = (): M => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
export const jointOf = (m: Mover, name: Joint): M => (m.joints[name] ??= fresh());

/** A place of a model in the space of the figure. x, y, z as the model was built. */
export const spotOf = (j: M, x: number, y: number, z: number): V => [
  j[0]! * x + j[1]! * z - j[2]! * y + j[3]!, j[4]! * x + j[5]! * z - j[6]! * y + j[7]!, j[8]! * x + j[9]! * z - j[10]! * y + j[11]!,
];

/** From the figure to the world and back. */
export interface Stood {
  x: number;
  y: number;
  z: number;
  c: number;
  s: number;
}
export const stood = (m: Mover): Stood => {
  const turn = PI / 2 - m.yaw.x;
  return { x: m.x, y: m.high.x, z: m.z, c: cos(turn), s: sin(turn) };
};
export const toWorld = (w: Stood, p: V, way = false): V => [(way ? 0 : w.x) + w.c * p[0] + w.s * p[2], (way ? 0 : w.y) + p[1], (way ? 0 : w.z) - w.s * p[0] + w.c * p[2]];
export const toFigure = (w: Stood, p: V, way = false): V => {
  const [x, y, z] = way ? p : [p[0] - w.x, p[1] - w.y, p[2] - w.z];
  return [w.c * x - w.s * z, y, w.s * x + w.c * z];
};

/** A joint out of the turn at `q` of a pose (HELD or BOW), at a place in the space of the figure. */
export function turnedAs(p: Row, q: number, at: V, size: number, o: M): M {
  const [x, y, z, w] = [p[q]!, p[q + 1]!, p[q + 2]!, p[q + 3]!];
  // Its three axes as the pose counts them (x right of the picture, -y ahead, z up).
  const [ax, ay, az] = [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)];
  const [bx, by, bz] = [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)];
  const [cx, cy, cz] = [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)];
  o[0] = ax * size; o[1] = cx * size; o[2] = -bx * size; o[3] = at[0];
  o[4] = az * size; o[5] = cz * size; o[6] = -bz * size; o[7] = at[1];
  o[8] = -ay * size; o[9] = -cy * size; o[10] = by * size; o[11] = at[2];
  return o;
}

/** A joint that hangs from `at` along `down`, its own x as near as can be to `side`. Everything in one space. */
export function hangs(at: V, down: V, side: V, size: number, o: M): M {
  const l = sqrt(down[0] ** 2 + down[1] ** 2 + down[2] ** 2) || 1;
  const [ux, uy, uz] = [-down[0] / l, -down[1] / l, -down[2] / l];
  const d = side[0] * ux + side[1] * uy + side[2] * uz;
  let [x, y, z] = [side[0] - ux * d, side[1] - uy * d, side[2] - uz * d];
  let n = sqrt(x * x + y * y + z * z);
  if (n < 1e-4) {
    [x, y, z] = abs(uy) < 0.9 ? [-uz, 0, ux] : [1, 0, 0];
    n = sqrt(x * x + y * y + z * z);
  }
  [x, y, z] = [x / n, y / n, z / n];
  o[0] = x * size; o[1] = ux * size; o[2] = (y * uz - z * uy) * size; o[3] = at[0];
  o[4] = y * size; o[5] = uy * size; o[6] = (z * ux - x * uz) * size; o[7] = at[1];
  o[8] = z * size; o[9] = uz * size; o[10] = (x * uy - y * ux) * size; o[11] = at[2];
  return o;
}

/** Leads a hand to a place in the space of the figure, with the elbow to the side of `pole`. Upper arm, forearm, hand and the sleeve go along. */
export function reach(m: Mover, side: 'r' | 'l', to: V, pole: V): void {
  const { size, grown } = m.frame;
  const [arm, fore, hand, sleeve] = [jointOf(m, `arm_${side}`), jointOf(m, `fore_${side}`), jointOf(m, `hand_${side}`), jointOf(m, `sleeve_${side}`)];
  const a: V = [arm[3]!, arm[7]!, arm[11]!];
  const [one, two] = [size.ua * grown, size.fa * grown];
  let [ux, uy, uz] = [to[0] - a[0], to[1] - a[1], to[2] - a[2]];
  const far = sqrt(ux * ux + uy * uy + uz * uz) || 1e-6;
  const n = max(abs(one - two) * 1.02 + 0.02, min((one + two) * 0.985, far));
  [ux, uy, uz] = [ux / far, uy / far, uz / far];
  const along = (one * one - two * two + n * n) / (2 * n);
  const off = sqrt(max(0, one * one - along * along));
  const d = pole[0] * ux + pole[1] * uy + pole[2] * uz;
  let [px, py, pz] = [pole[0] - ux * d, pole[1] - uy * d, pole[2] - uz * d];
  const l = sqrt(px * px + py * py + pz * pz) || 1;
  [px, py, pz] = [px / l, py / l, pz / l];
  const k: V = [a[0] + ux * along + px * off, a[1] + uy * along + py * off, a[2] + uz * along + pz * off];
  const e: V = [a[0] + ux * n, a[1] + uy * n, a[2] + uz * n];
  // The elbow is a hinge: both halves turn about the same axis. Built with the elbow to +y, which is -z here.
  const hinge = (from: V, down: V, o: M): void => {
    const q = sqrt(down[0] ** 2 + down[1] ** 2 + down[2] ** 2) || 1;
    const [vx, vy, vz] = [-down[0] / q, -down[1] / q, -down[2] / q];
    const w = px * vx + py * vy + pz * vz;
    let [bx, by, bz] = [-(px - vx * w), -(py - vy * w), -(pz - vz * w)];
    const r = sqrt(bx * bx + by * by + bz * bz) || 1;
    [bx, by, bz] = [bx / r, by / r, bz / r];
    // x = y cross z
    o[0] = (vy * bz - vz * by) * grown; o[1] = vx * grown; o[2] = bx * grown; o[3] = from[0];
    o[4] = (vz * bx - vx * bz) * grown; o[5] = vy * grown; o[6] = by * grown; o[7] = from[1];
    o[8] = (vx * by - vy * bx) * grown; o[9] = vz * grown; o[10] = bz * grown; o[11] = from[2];
  };
  hinge(a, [k[0] - a[0], k[1] - a[1], k[2] - a[2]], arm);
  hinge(k, [e[0] - k[0], e[1] - k[1], e[2] - k[2]], fore);
  for (let i = 0; i < 12; i++) {
    hand[i] = fore[i]!;
    sleeve[i] = i % 4 === 3 ? fore[i]! + fore[i - 2]! * size.ua : fore[i]!;
  }
  [hand[3], hand[7], hand[11]] = e;
}

export interface Pull {
  /** Which way it is swung, in the world, and how firmly, per second: 0 it only hangs. */
  way?: V;
  firm?: number;
  /** How quickly it comes to rest, per second, instead of what the rope was made with. */
  air?: number;
  /** The ground, and how thick what hangs at its end is. */
  floor?: number;
  thick?: number;
  /** How high above the ground the beginning of the last piece is kept by what sticks out of it: the stock of an anchor. */
  props?: number;
  /** An upright pillar nothing of it goes through: the legs of whoever carries it. */
  legs?: { x: number; z: number; r: number };
}
/**
 * A chain with something heavy at its end. Points in the world, each at its distance from the one above; the last one weighs much more than the
 * others, so it swings as a pendulum does, flies out when it is swung round, and drags over the ground.
 */
export class Rope {
  readonly at: Float64Array;
  private readonly v: Float64Array;
  /** Which way each piece is turned about itself. */
  private readonly side: Float64Array;
  known = false;
  readonly n: number;
  /** From the hold to each point, metres of the world. */
  private readonly along: number[] = [0];

  constructor(
    /** Metres of the world from one point to the next. */
    readonly pieces: readonly number[],
    private readonly o: { fall?: number; air?: number; heavy?: number; holds?: number } = {},
  ) {
    const n = (this.n = pieces.length + 1);
    for (let i = 1; i < n; i++) this.along[i] = this.along[i - 1]! + pieces[i - 1]!;
    this.at = new Float64Array(n * 3);
    this.v = new Float64Array(n * 3);
    this.side = new Float64Array(n * 3);
  }
  lose(): void {
    this.known = false;
  }
  point(i: number): V {
    return [this.at[i * 3]!, this.at[i * 3 + 1]!, this.at[i * 3 + 2]!];
  }
  speed(): number {
    const o = (this.n - 1) * 3;
    return sqrt(this.v[o]! ** 2 + this.v[o + 1]! ** 2 + this.v[o + 2]! ** 2);
  }
  push(x: number, y: number, z: number): void {
    for (let i = 1; i < this.n; i++) [this.v[i * 3], this.v[i * 3 + 1], this.v[i * 3 + 2]] = [this.v[i * 3]! + x, this.v[i * 3 + 1]! + y, this.v[i * 3 + 2]! + z];
  }

  step(dt: number, hold: V, p: Pull = {}): void {
    const { at, v, n, pieces, along } = this;
    const { fall = 13, air = 0.9, heavy = 7, holds = 0.1 } = this.o;
    const gone = this.known ? Math.hypot(at[0]! - hold[0], at[1]! - hold[1], at[2]! - hold[2]) : 99;
    if (gone > 2.5) {
      this.known = true;
      const w = p.way && (p.firm ?? 0) > 1 ? p.way : ([0, -1, 0] as V);
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < 3; k++) at[i * 3 + k] = hold[k]! + w[k]! * along[i]!;
        if (p.floor !== undefined) at[i * 3 + 1] = max(p.floor + (p.thick ?? 0.02), at[i * 3 + 1]!);
        this.side[i * 3] = 1;
      }
      v.fill(0);
    }
    if (dt <= 0) return;
    const many = min(8, ceil(dt * 120));
    const h = dt / many;
    const keeps = exp(-(p.air ?? air) * h);
    const pull = 1 - exp(-(p.firm ?? 0) * h);
    const from: V = [at[0]!, at[1]!, at[2]!];
    const was = scratch.length >= n * 3 ? scratch : (scratch = new Float64Array(n * 3));
    for (let q = 1; q <= many; q++) {
      for (let i = 0; i < n * 3; i++) was[i] = at[i]!;
      for (let k = 0; k < 3; k++) at[k] = from[k]! + ((hold[k]! - from[k]!) * q) / many;
      for (let i = 1; i < n; i++)
        for (let k = 0; k < 3; k++) {
          const o = i * 3 + k;
          v[o] = v[o]! * keeps - (k === 1 ? fall * h : 0);
          at[o] = at[o]! + v[o]! * h;
          if (pull && p.way) at[o] = at[o]! + (at[k]! + p.way[k]! * along[i]! - at[o]!) * pull;
        }
      for (let r = 0; r < 7; r++) {
        for (let i = 1; i < n; i++) {
          const [a, b] = [(i - 1) * 3, i * 3];
          const [dx, dy, dz] = [at[b]! - at[a]!, at[b + 1]! - at[a + 1]!, at[b + 2]! - at[a + 2]!];
          const l = sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
          const [wa, wb] = [i === 1 ? 0 : 1, i === n - 1 ? 1 / heavy : 1];
          const k = (l - pieces[i - 1]!) / l / (wa + wb);
          at[a] = at[a]! + dx * k * wa; at[a + 1] = at[a + 1]! + dy * k * wa; at[a + 2] = at[a + 2]! + dz * k * wa;
          at[b] = at[b]! - dx * k * wb; at[b + 1] = at[b + 1]! - dy * k * wb; at[b + 2] = at[b + 2]! - dz * k * wb;
        }
        for (let i = 1; i < n; i++) {
          const o = i * 3;
          const thick = i === n - 1 ? (p.thick ?? 0.02) : i === n - 2 ? (p.props ?? 0.02) : 0.02;
          if (p.legs) {
            const [x, z] = [at[o]! - p.legs.x, at[o + 2]! - p.legs.z];
            const d = Math.hypot(x, z) || 1e-6;
            const rr = p.legs.r + thick;
            if (d < rr) {
              at[o] = p.legs.x + (x / d) * rr;
              at[o + 2] = p.legs.z + (z / d) * rr;
            }
          }
          if (p.floor !== undefined && at[o + 1]! < p.floor + thick) at[o + 1] = p.floor + thick;
        }
      }
      for (let i = 1; i < n; i++) {
        const o = i * 3;
        // What lies on the ground is held by it.
        if (p.floor !== undefined && at[o + 1]! < p.floor + (i === n - 1 ? (p.thick ?? 0.02) : 0.02) + 0.004) {
          const k = i === n - 1 ? holds : 0.05;
          at[o] = at[o]! - (at[o]! - was[o]!) * k;
          at[o + 2] = at[o + 2]! - (at[o + 2]! - was[o + 2]!) * k;
        }
        for (let k = 0; k < 3; k++) v[o + k] = max(-26, min(26, (at[o + k]! - was[o + k]!) / h));
      }
    }
  }

  /** The joint of the piece `i`, in the space of the figure: it hangs from its own beginning. `side`: where its breadth would like to look. */
  piecesOf(w: Stood, i: number, side: V, size: number, o: M): M {
    const [a, b] = [this.point(i), this.point(i + 1)];
    const q = i * 3;
    const s = toWorld(w, side, true);
    // As it was turned a moment ago, and slowly to where it should be: it never flips over.
    const near: V = [this.side[q]! + s[0] * 0.12, this.side[q + 1]! + s[1] * 0.12, this.side[q + 2]! + s[2] * 0.12];
    const down: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    hangs(a, down, near, 1, o);
    [this.side[q], this.side[q + 1], this.side[q + 2]] = [o[0]!, o[4]!, o[8]!];
    const [at, dn, sd] = [toFigure(w, a), toFigure(w, down, true), toFigure(w, [o[0]!, o[4]!, o[8]!], true)];
    return hangs(at, dn, sd, size, o);
  }
}
let scratch = new Float64Array(30);

/** Something each body of a breed has for itself. It is forgotten with the body. */
export function owned<T>(make: (m: Mover) => T): (m: Mover) => T {
  const all = new WeakMap<Mover, T>();
  return (m) => {
    let o = all.get(m);
    if (!o) all.set(m, (o = make(m)));
    return o;
  };
}

/** The middle of a closed fist, from the wrist, metres of the model. */
const FIST = [-0.03, -0.047] as const;
/**
 * A second weapon: the left hand closes around what `q` (BOW) of the pose says, as the right one does around what it holds. The wrist stays where the
 * arm has put it. Writes the hand and `name`, the joint of the weapon.
 */
export function clasped(m: Mover, q: number, name: Joint): M {
  const { grown } = m.frame;
  const [hand, fore, o] = [jointOf(m, 'hand_l'), jointOf(m, 'fore_l'), jointOf(m, name)];
  turnedAs(m.pose, q, [0, 0, 0], 1, o);
  const [wx, wy, wz] = [o[1]!, o[5]!, o[9]!];
  // Its back lies along the arm as well as it can.
  let [zx, zy, zz] = [fore[1]! / grown - fore[2]! * 0.07 / grown, fore[5]! / grown - fore[6]! * 0.07 / grown, fore[9]! / grown - fore[10]! * 0.07 / grown];
  const d = zx * wx + zy * wy + zz * wz;
  [zx, zy, zz] = [zx - wx * d, zy - wy * d, zz - wz * d];
  const l = sqrt(zx * zx + zy * zy + zz * zz) || 1;
  [zx, zy, zz] = [zx / l, zy / l, zz / l];
  const [yx, yy, yz] = [zy * wz - zz * wy, zz * wx - zx * wz, zx * wy - zy * wx];
  hand[0] = wx * grown; hand[1] = zx * grown; hand[2] = -yx * grown;
  hand[4] = wy * grown; hand[5] = zy * grown; hand[6] = -yy * grown;
  hand[8] = wz * grown; hand[9] = zz * grown; hand[10] = -yz * grown;
  const [a, b] = [FIST[0] * grown, FIST[1] * grown];
  return turnedAs(m.pose, q, [hand[3]! + yx * a + zx * b, hand[7]! + yy * a + zy * b, hand[11]! + yz * a + zz * b], grown, o);
}

/** Sits on `j` at a place of it, turned by `a` about its x (what hangs goes back) and then by `b` about its y (it goes to its right). Radians. */
export function onto(j: M, x: number, y: number, z: number, a: number, b: number, o: M): M {
  const [px, py, pz] = spotOf(j, x, y, z);
  const [ca, sa, cb, sb] = [cos(a), sin(a), cos(b), sin(b)];
  const axes: readonly V[] = [[cb, 0, -sb], [ca * sb, -sa, ca * cb], [-sa * sb, -ca, -sa * cb]];
  for (let k = 0; k < 3; k++) {
    const [u, v, w] = axes[k]!;
    for (let r = 0; r < 3; r++) o[r * 4 + k] = j[r * 4]! * u - j[r * 4 + 2]! * v + j[r * 4 + 1]! * w;
  }
  [o[3], o[7], o[11]] = [px, py, pz];
  return o;
}

/** The way of a blow, 0 to 1, that is already under way when it begins, `early` of its time, and still begins where the drawing back has ended. */
export function struck(t: number, early: number, hit: number, quick: number): number {
  const from = blow(early, hit, quick);
  return (blow(t + early, hit, quick) - from) / (1 - from);
}
