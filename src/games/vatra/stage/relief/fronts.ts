import type { Slices } from '../../rendering/slices';
import { beyondAt, type Mouth } from '../../world/beyond';
import { hills, luck } from '../../world/chance';
import { wallAt } from '../../world/ground';
import type { Craft } from './lands';
import type { Mass } from './mass';
import type { Run } from './run';
import { clamp, ease, lerp, Steps, zoneOf, type Yard } from './site';
import { hew, U, V, type Cut, type Plane } from './stone';

/** What all gateways are built from: a frame before a mouth, faces, arches, roots and single boulders. */

/** From here on an arch leans over the way: nobody walks into it. */
export const SPRING = 3.1;
/** How far the front stands before the mouth. */
export const FRONT = 0.4;

const plane: Plane = { ox: 0, oy: 0, oz: 0, ux: 0, uy: 0, uz: 0, vx: 0, vy: 1, vz: 0 };
const cut: Cut = { out: 0, tu: 0, tv: 0, bevel: 0.05, sink: 0.6, edge: 0.65, foot: 0.3 };

export type At = (a: number, b: number) => number;
/** A mouth, and the ways along its front (a) and out of it (b). */
export interface Frame {
  y: Yard;
  g: Mouth;
  X: At;
  Z: At;
  zone: 0 | 1;
  craft: Craft;
  steps: Steps;
  /** Where the way is open, along the front. */
  left: number;
  right: number;
  mid: number;
  half: number;
  /** How far behind the front that was measured. */
  deep: number;
  seed: number;
  /** The mountain behind it. */
  hill: (a: number) => number;
  /** A number of its own for every wall. */
  next: () => number;
}

export function frameOf(y: Yard, g: Mouth, next: () => number): Frame {
  const { p } = y;
  const zone = zoneOf(p, g.cell);
  const craft = y.craft(zone);
  const [tx, tz] = [g.nz, -g.nx];
  const X: At = (a, b) => g.x + tx * a + g.nx * b;
  const Z: At = (a, b) => g.z + tz * a + g.nz * b;
  // The wall beside it may lie a little further back than the mouth: there one measures how wide it is.
  let [left, right] = gap(y, g, X, Z);
  let deep = 0;
  while (right - left > g.wide + 1.6 && deep > -3) [left, right] = gap(y, g, X, Z, (deep -= 0.5));
  const hill = (a: number): number => {
    // Whoever comes near does not see the mountain behind it either.
    let most = -Infinity;
    for (let b = 1.6; b < 16; b += 2.4) {
      const h = beyondAt(p, X(a, -b), Z(a, -b)) - 0.22 * (b - 1.6);
      if (h > most) most = h;
    }
    return most > -Infinity ? Math.min(most, g.top + 6.5) : g.top + 2.4;
  };
  return {
    y, g, X, Z, zone, craft, steps: new Steps(-40, 70, craft.course[0], craft.course[1], p.seed + 3), left, right, mid: (left + right) / 2, half: (right - left) / 2, deep,
    seed: p.seed + Math.round(g.x * 7 + g.z * 13), hill, next,
  };
}

/** From where to where the way is open in front of a mouth. */
export function gap(y: Yard, g: Mouth, X: At, Z: At, by = 0): [number, number] {
  const end = (side: -1 | 1): number => {
    for (let a = g.wide / 2 + 2.4; a > 1; a -= 0.1) for (const b of [-0.5, 0, 0.5]) if (wallAt(y.p, X(a * side, by + b), Z(a * side, by + b)) > 0.02) return a * side;
    return side;
  };
  return [end(-1), end(1)];
}
/** Whether nobody can walk within a piece of the front, from one point to another. */
export function solid({ y, X, Z }: Pick<Frame, 'y' | 'X' | 'Z'>, a0: number, a1: number, b0: number, b1: number, by = 0.12): boolean {
  for (let q = 0; q <= 1; q += 0.25) for (let e = 0; e <= 1; e += 0.5) if (wallAt(y.p, X(lerp(a0, a1, q), lerp(b0, b1, e)), Z(lerp(a0, a1, q), lerp(b0, b1, e))) > by) return false;
  return true;
}
/** How far out of the front something may stand there without being in the way. */
export function room(f: Frame, a0: number, a1: number, list: readonly number[] = [1.5, 1.2, 0.9, 0.6], least = 0.2): number {
  for (const far of list) if (solid(f, a0, a1, far * 0.5, far)) return far;
  return least;
}

/** A straight face from one point to another, looking to the left of the way there. */
export function face(f: Pick<Frame, 'X' | 'Z' | 'next'>, cell: number, a0: number, b0: number, a1: number, b1: number, bend0 = 0, bend1 = 0): Run {
  const [x0, z0, x1, z1] = [f.X(a0, b0), f.Z(a0, b0), f.X(a1, b1), f.Z(a1, b1)];
  const long = Math.hypot(x1 - x0, z1 - z0);
  const [dx, dz] = [(x1 - x0) / long, (z1 - z0) / long];
  const [nx, nz] = [-dz, dx];
  const way = (turn: number): [number, number] => {
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    return [nx * c - nz * s, nx * s + nz * c];
  };
  const [ax, az] = way(-bend0 / 2);
  const [bx, bz] = way(bend1 / 2);
  const run: Run = { x: [], z: [], s: [], cell: [], low: [], long, rock: 0, pit: false, bend0, bend1, ax, az, bx, bz, closed: false, torn: false, id: f.next() };
  const many = Math.max(1, Math.ceil(long / 0.8));
  for (let q = 0; q <= many; q++) {
    const s = (q / many) * long;
    run.x.push(x0 + dx * s);
    run.z.push(z0 + dz * s);
    run.s.push(s);
    run.cell.push(cell);
    run.low.push(-1);
  }
  return run;
}
const BENT = -Math.PI / 2;
/** The sides of a box that are seen, with their corners: from the left one over the front to the right one, and the back when it is asked for. */
export function box(f: Pick<Frame, 'X' | 'Z' | 'next' | 'g'>, a0: number, a1: number, b0: number, b1: number, back = false): Run[] {
  const c = f.g.cell;
  const end = back ? BENT : 0;
  const list = [face(f, c, a0, b0, a0, b1, end, BENT), face(f, c, a0, b1, a1, b1, BENT, BENT), face(f, c, a1, b1, a1, b0, BENT, end)];
  if (back) list.push(face(f, c, a1, b0, a0, b0, BENT, BENT));
  return list;
}

/** Heights of an arch over a stretch: from its feet to its crown. `sharp`: it comes to a point. */
export const archOf = (mid: number, half: number, foot: number, rise: number, sharp = false) => (a: number): number => {
  const e = Math.min(1, Math.abs(a - mid) / half);
  return foot + rise * Math.sqrt(Math.max(0, 1 - e * e * (sharp ? 0.4 + 0.6 * e : 1)));
};

export interface Ring {
  mid: number;
  half: number;
  arch: (a: number) => number;
  /** How long its stones are, how far before the frame they stand, and how far they go into the wall. */
  wide: number;
  out: number;
  deep: number;
  seed: number;
  /** Seen from the other side; `out` is measured that way too. */
  back?: boolean;
  /** From where to where its stones have fallen, 0 to 1 along it. */
  gone?: readonly [number, number];
  tint?: number;
}
/** The stones of an arch, standing out of the front a little; what goes into the wall is its underside. */
export function* ring({ y, g, X, Z, zone, craft }: Pick<Frame, 'y' | 'g' | 'X' | 'Z' | 'zone' | 'craft'>, r: Ring): Slices {
  const { arch, half, seed } = r;
  const sx = r.back ? -1 : 1;
  const mid = r.mid * sx;
  const pts: [number, number][] = [];
  // Evenly along the curve and not along the ground.
  const N = 240;
  let sum = 0;
  const way: number[] = [0];
  const P = (q: number): [number, number] => {
    const a = mid - half * Math.cos((q / N) * Math.PI);
    return [a, arch(a * sx)];
  };
  for (let q = 1; q <= N; q++) {
    const [a, b] = [P(q - 1), P(q)];
    way.push((sum += Math.hypot(b[0] - a[0], b[1] - a[1])));
  }
  const many = Math.max(3, Math.round(sum / (y.fine < 2 ? 1.1 : 0.52)) | 1);
  for (let n = 0, q = 0; n <= many; n++) {
    const s = (n / many) * sum;
    while (q < N - 1 && way[q + 1]! < s) q++;
    const t = clamp((s - way[q]!) / Math.max(1e-6, way[q + 1]! - way[q]!), 0, 1);
    const [a, b] = [P(q), P(q + 1)];
    pts.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]);
  }
  /** The way out of the arch at joint n. */
  const from = (n: number): [number, number] => {
    const [a, b] = [pts[Math.max(0, n - 1)]!, pts[Math.min(many, n + 1)]!];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return n === 0 ? [-1, 0] : n === many ? [1, 0] : [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
  };
  for (let n = 0; n < many; n++) {
    // The same stone is missing on both sides.
    const own = r.back ? many - 1 - n : n;
    const at = (own + 0.5) / many;
    if (r.gone && at > r.gone[0] && at < r.gone[1]) continue;
    const [a, b] = [pts[n]!, pts[n + 1]!];
    const [u, v] = [from(n), from(n + 1)];
    const key = n === many >> 1 && !r.gone;
    const w = r.wide * (key ? 1.3 : lerp(0.92, 1.1, luck(own, seed, 657)));
    const o = [a[0], b[1] < a[1] ? b[1] : a[1]];
    const by = r.out * sx;
    const [ox, oz] = [X(o[0]! * sx, by), Z(o[0]! * sx, by)];
    const m = y.masses.at(ox, oz, zone);
    [plane.ux, plane.uz] = [g.nz * sx, -g.nx * sx];
    [plane.ox, plane.oy, plane.oz] = [ox, o[1]!, oz];
    const g0 = 0.012;
    const list: [number, number][] = [[a[0] + g0, a[1]], [b[0] - g0, b[1]], [b[0] + v[0] * w - g0, b[1] + v[1] * w], [a[0] + u[0] * w + g0, a[1] + u[1] * w]];
    for (let i = 0; i < 4; i++) [U[i], V[i]] = [list[i]![0] - o[0]!, list[i]![1] - o[1]!];
    Object.assign(cut, { out: (key ? 0.1 : 0) + 0.05 * luck(own, seed, 658), tu: (luck(own, seed, 659) - 0.5) * 0.04, tv: 0, bevel: craft.bevel * 1.2, sink: r.deep, low: false, edge: 0.7, foot: 0.45 });
    stony(m, luck(own, seed, 660), 0.5 * (r.tint ?? 1) * lerp(0.9, 1.25, luck(own, seed, 661)), craft.mossy * 0.35 * luck(own, seed, 662));
    hew(m, 4, plane, cut, 0.9);
    if (n % 20 === 19) yield;
  }
}
/** The next stones are hewn ones, or broken rock. */
export function stony(m: Mass, own: number, tint: number, moss: number, rock = 0): void {
  m.built = 1 - rock;
  m.rock = rock;
  m.wet = 0;
  m.seed = own * 0.98 + 0.01;
  m.tint = tint;
  m.moss = moss;
}

/** One row of stones that stands out of the front. */
export function band({ y, g, X, Z, zone, craft }: Frame, from: number, to: number, at: number, tall: number, out = 0.16, lost = 0.12, by = FRONT): void {
  const seed = y.p.seed + 71 + Math.round(at * 10);
  let a = from;
  for (let n = 0; a < to - 0.05; n++) {
    let e = a + lerp(0.7, 1.5, luck(n, 4, seed));
    if (to - e < 0.6) e = to;
    const [x, z] = [X(a, by), Z(a, by)];
    const m = y.masses.at(x, z, zone);
    [plane.ux, plane.uz] = [g.nz, -g.nx];
    [plane.ox, plane.oy, plane.oz] = [x, at, z];
    [U[0], V[0], U[1], V[1], U[2], V[2], U[3], V[3]] = [0.01, 0, e - a - 0.01, 0, e - a - 0.01, tall, 0.01, tall];
    Object.assign(cut, { out: out + 0.03 * luck(n, 5, seed), tu: 0, tv: -0.12, bevel: craft.bevel * 1.3, sink: 0.2, low: false, edge: 0.75, foot: 0.35 });
    stony(m, luck(n, 6, seed), 0.55, craft.mossy * 0.6 * luck(n, 7, seed));
    // Some of them have fallen.
    if (luck(n, 8, seed) > lost) hew(m, 4, plane, cut, 1);
    a = e;
  }
}

/** The underside of an arch between two planes of the front, with the sides that go down from its feet. */
export function soffit({ y, X, Z, zone }: Pick<Frame, 'y' | 'X' | 'Z' | 'zone'>, arch: (a: number) => number, a0: number, a1: number, b0: number, b1: number, down = 0): void {
  const many = Math.max(6, Math.round((a1 - a0) * (y.fine > 1 ? 3 : 1.5)));
  const pts: [number, number][] = [];
  if (down) pts.push([a0, arch(a0) - down]);
  for (let n = 0; n <= many; n++) {
    const a = (a0 + a1) / 2 - ((a1 - a0) / 2) * Math.cos((n / many) * Math.PI);
    pts.push([a, arch(a)]);
  }
  if (down) pts.push([a1, arch(a1) - down]);
  for (let n = 0; n < pts.length - 1; n++) {
    const [[a, h], [e, i]] = [pts[n]!, pts[n + 1]!];
    const l = Math.hypot(e - a, i - h);
    if (l < 1e-3) continue;
    const m = y.masses.at(X((a + e) / 2, (b0 + b1) / 2), Z((a + e) / 2, (b0 + b1) / 2), zone);
    stony(m, 0, 0.36, 0.1);
    m.seed = 0;
    // Down and inwards.
    const [na, nh] = [(i - h) / l, -(e - a) / l];
    const [nx, nz] = [X(na, 0) - X(0, 0), Z(na, 0) - Z(0, 0)];
    const v = (at: number, high: number, b: number): number => m.v(X(at, b), high, Z(at, b), nx, nh, nz, 0.5);
    m.q(v(a, h, b0), v(e, i, b0), v(e, i, b1), v(a, h, b1));
  }
}

/** A block that stands on a wall by itself, with a flat stone on it that is a little wider: one of a row of battlements. Its foot is not closed. */
export function merlon({ y, X, Z, zone }: Pick<Frame, 'y' | 'X' | 'Z' | 'zone'>, a0: number, a1: number, b0: number, b1: number, low: number, high: number, own: number, moss: number): void {
  const m = y.masses.at(X((a0 + a1) / 2, (b0 + b1) / 2), Z((a0 + a1) / 2, (b0 + b1) / 2), zone);
  const [ox, oz] = [X(0, 0), Z(0, 0)];
  const side = (p: readonly (readonly [number, number, number])[], na: number, nh: number, nb: number, ao: readonly [number, number], worn: number): void => {
    const [nx, nz] = [X(na, nb) - ox, Z(na, nb) - oz];
    const [q, r, s, t] = p.map(([a, h, b], i) => m.v(X(a, b), h, Z(a, b), nx, nh, nz, ao[i > 1 ? 1 : 0], worn));
    m.q(q!, r!, s!, t!);
  };
  const around = (a0: number, a1: number, b0: number, b1: number, l: number, h: number, ao: readonly [number, number], worn: number): void => {
    for (const [a, b, e, c, na, nb] of [[a0, b1, a1, b1, 0, 1], [a1, b1, a1, b0, 1, 0], [a1, b0, a0, b0, 0, -1], [a0, b0, a0, b1, -1, 0]] as const) side([[a, l, b], [e, l, c], [e, h, c], [a, h, b]], na, 0, nb, ao, worn);
  };
  stony(m, own, 0.44, moss * 0.5);
  around(a0, a1, b0, b1, low, high - 0.14, [0.7, 1], 0);
  const [e, r] = [0.055, 0.045];
  stony(m, (own * 7.3) % 1, 0.5, moss);
  around(a0 - e, a1 + e, b0 - e, b1 + e, high - 0.14, high - r, [0.8, 1], 0.6);
  // Its upper edge is worn round.
  const [c0, c1, d0, d1] = [a0 - e + r, a1 + e - r, b0 - e + r, b1 + e - r];
  for (const [a, b, i, c, a2, b2, i2, c2, na, nb] of [[a0 - e, b1 + e, a1 + e, b1 + e, c0, d1, c1, d1, 0, 1], [a1 + e, b1 + e, a1 + e, b0 - e, c1, d1, c1, d0, 1, 0], [a1 + e, b0 - e, a0 - e, b0 - e, c1, d0, c0, d0, 0, -1], [a0 - e, b0 - e, a0 - e, b1 + e, c0, d0, c0, d1, -1, 0]] as const) side([[a, high - r, b], [i, high - r, c], [i2, high, c2], [a2, high, b2]], na * 0.707, 0.707, nb * 0.707, [1, 1], 0.9);
  side([[c0, high, d1], [c1, high, d1], [c1, high, d0], [c0, high, d0]], 0, 1, 0, [1, 1], 0.3);
  // From below one sees that the flat stone is wider.
  side([[a0 - e, high - 0.14, b0 - e], [a1 + e, high - 0.14, b0 - e], [a1 + e, high - 0.14, b1 + e], [a0 - e, high - 0.14, b1 + e]], 0, -1, 0, [0.4, 0.4], 0);
}
/** A row of them over a stretch, two thirds stone and one third gap. Here and there one has gone. `at`: how high the wall is there. */
export function battlements(f: Pick<Frame, 'y' | 'X' | 'Z' | 'zone' | 'craft'>, a0: number, a1: number, b0: number, b1: number, at: (a: number) => number, seed: number): void {
  const along = Math.abs(a1 - a0) >= Math.abs(b1 - b0);
  const [from, to] = along ? [a0, a1] : [b0, b1];
  const many = Math.max(1, Math.round((to - from) / 1.35));
  const w = (to - from) / many;
  for (let n = 0; n < many; n++) {
    if (many > 2 && luck(seed, n, 663) < 0.17) continue;
    const [s, e] = [from + w * (n + 0.17), from + w * (n + 0.83)];
    const low = at((s + e) / 2);
    const high = low + (luck(seed, n, 664) < 0.2 ? 0.45 : 0.78) + 0.05 * luck(seed, n, 665);
    if (along) merlon(f, s, e, b0, b1, low - 0.1, high, luck(seed, n, 666), f.craft.mossy * luck(seed, n, 667));
    else merlon(f, a0, a1, s, e, low - 0.1, high, luck(seed, n, 666), f.craft.mossy * luck(seed, n, 667));
  }
}

/** A level plate of stone on top of something, so that nobody looks into it from a high place. */
export function lid({ y, X, Z, zone }: Pick<Frame, 'y' | 'X' | 'Z' | 'zone'>, a0: number, a1: number, b0: number, b1: number, high: number): void {
  const m = y.masses.at(X((a0 + a1) / 2, (b0 + b1) / 2), Z((a0 + a1) / 2, (b0 + b1) / 2), zone);
  stony(m, 0, 0.42, 0.25);
  m.seed = 0;
  const v = (a: number, b: number): number => m.v(X(a, b), high, Z(a, b), 0, 1, 0, 0.8);
  m.q(v(a0, b0), v(a0, b1), v(a1, b1), v(a1, b0));
}

/** Twelve corners and twenty sides: what a boulder is made of. */
const G = (1 + Math.sqrt(5)) / 2;
const CORNERS = [[-1, G, 0], [1, G, 0], [-1, -G, 0], [1, -G, 0], [0, -1, G], [0, 1, G], [0, -1, -G], [0, 1, -G], [G, 0, -1], [G, 0, 1], [-G, 0, -1], [-G, 0, 1]].map((c) => c.map((q) => q / Math.hypot(1, G)));
const SIDES = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]] as const;

/** A broken piece of rock. `built`: it was part of a building once and has even sides. */
export function boulder(m: Mass, x: number, yy: number, z: number, r: number, seed: number, built = false, moss = 0, fine = 2): void {
  const flat = [0, 1, 2, 3, 4, 5, 6].map((q) => {
    const [a, b] = [luck(seed, q, 671) * 6.283, luck(seed, q, 672) * 2 - 1];
    const s = Math.sqrt(1 - b * b);
    return built ? [q === 0 ? 1 : q === 1 ? -1 : 0, q === 2 ? 1 : q === 3 ? -1 : 0, q === 4 ? 1 : q === 5 ? -1 : 0, 0.5 + 0.16 * luck(seed, q, 673)] : [Math.cos(a) * s, b, Math.sin(a) * s, 0.66 + 0.24 * luck(seed, q, 673)];
  });
  const [turn, tilt] = [luck(seed, 1, 674) * 6.283, (luck(seed, 2, 674) - 0.5) * 0.9];
  const [ct, st, cl, sl] = [Math.cos(turn), Math.sin(turn), Math.cos(tilt), Math.sin(tilt)];
  const [wx, wy, wz] = [lerp(0.8, 1.35, luck(seed, 3, 674)), lerp(0.7, 1.05, luck(seed, 4, 674)), lerp(0.8, 1.2, luck(seed, 5, 674))];
  const at = (c: readonly number[]): [number, number, number] => {
    // Planes cut away what stands out of them.
    let k = 1;
    for (const [a, b, d, h] of flat as [number, number, number, number][]) {
      const e = c[0]! * a + c[1]! * b + c[2]! * d;
      if (e * k > h) k = h / e;
    }
    const n = built ? 1 : 0.94 + 0.12 * hills(c[0]! * 2 + seed, c[1]! * 2 + c[2]!, 675);
    const [px, py, pz] = [c[0]! * k * n * wx * r, c[1]! * k * n * wy * r, c[2]! * k * n * wz * r];
    const [qx, qy] = [px * cl - py * sl, px * sl + py * cl];
    return [x + qx * ct + pz * st, yy + qy, z - qx * st + pz * ct];
  };
  stony(m, luck(seed, 6, 674), 0.5 * lerp(0.75, 1.2, luck(seed, 7, 674)), moss, built ? 0 : 1);
  const mid = (a: readonly number[], b: readonly number[]): number[] => {
    const q = [a[0]! + b[0]!, a[1]! + b[1]!, a[2]! + b[2]!];
    const l = Math.hypot(q[0]!, q[1]!, q[2]!);
    return q.map((e) => e / l);
  };
  const side = (a: readonly number[], b: readonly number[], c: readonly number[], deep: number): void => {
    if (deep) {
      const [ab, bc, ca] = [mid(a, b), mid(b, c), mid(c, a)];
      side(a, ab, ca, deep - 1);
      side(ab, b, bc, deep - 1);
      side(ca, bc, c, deep - 1);
      side(ab, bc, ca, deep - 1);
      return;
    }
    const [p, q, s] = [at(a), at(b), at(c)];
    const [ux, uy, uz, vx, vy, vz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2], s[0] - p[0], s[1] - p[1], s[2] - p[2]];
    let [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-7) return;
    [nx, ny, nz] = [nx / l, ny / l, nz / l];
    const put = (c0: readonly number[], h: readonly number[]): number => m.v(h[0]!, h[1]!, h[2]!, nx, ny, nz, 0.62 + 0.38 * ease(-0.7, 0.5, c0[1]!), 0.3);
    m.t(put(a, p), put(b, q), put(c, s));
  };
  for (const [a, b, c] of SIDES) side(CORNERS[a]!, CORNERS[b]!, CORNERS[c]!, fine > 2 && r > 0.45 ? 2 : 1);
}

export type Knot = [number, number, number, number];
/** Something round and long through a row of points, each with its thickness: a root. Its ends are closed. */
export function tube(y: Yard, zone: 0 | 1, pts: readonly Knot[], tint: number, moss: number, seed: number): void {
  const n = pts.length;
  if (n < 2) return;
  const sides = y.fine > 2 ? 8 : y.fine > 1 ? 6 : 4;
  const c = pts[n >> 1]!;
  const m = y.masses.at(c[0], c[2], zone);
  stony(m, luck(seed, 1, 681), tint, moss);
  // Neither stone nor rock.
  m.built = 0;
  let was: number[] = [];
  // One frame goes along, turned no more than it has to be.
  let [ax, ay, az] = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const [p, q] = [pts[Math.max(0, i - 1)]!, pts[Math.min(n - 1, i + 1)]!];
    let [dx, dy, dz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const l = Math.hypot(dx, dy, dz) || 1;
    [dx, dy, dz] = [dx / l, dy / l, dz / l];
    if (!i) [ax, ay, az] = Math.abs(dy) < 0.8 ? [0, 1, 0] : [1, 0, 0];
    const e = ax * dx + ay * dy + az * dz;
    [ax, ay, az] = [ax - dx * e, ay - dy * e, az - dz * e];
    const k = Math.hypot(ax, ay, az) || 1;
    [ax, ay, az] = [ax / k, ay / k, az / k];
    const [bx, by, bz] = [dy * az - dz * ay, dz * ax - dx * az, dx * ay - dy * ax];
    const [x, yy, z, r] = pts[i]!;
    const now: number[] = [];
    for (let s = 0; s < sides; s++) {
      const t = (s / sides) * 6.2832;
      const [ct, st] = [Math.cos(t), Math.sin(t)];
      // Not round: it has ribs that go along it.
      const w = r * (0.84 + 0.3 * hills(ct * 1.6 + seed * 3.1, st * 1.6 + i * 0.22, 682));
      const [nx, ny, nz] = [ax * ct + bx * st, ay * ct + by * st, az * ct + bz * st];
      now.push(m.v(x + nx * w, yy + ny * w, z + nz * w, nx, ny, nz, 0.6 + 0.4 * ease(-0.8, 0.6, ny), 0.2));
    }
    if (i) for (let s = 0; s < sides; s++) {
      const o = (s + 1) % sides;
      m.q(was[s]!, was[o]!, now[o]!, now[s]!);
    }
    if (!i || i === n - 1) for (let s = 1; s < sides - 1; s++) i ? m.t(now[0]!, now[s]!, now[s + 1]!) : m.t(now[0]!, now[s + 1]!, now[s]!);
    was = now;
  }
}
/** A line through a few points, as a root grows: smooth, with a wriggle of its own. */
export function grown(pts: readonly Readonly<Knot>[], seed: number, wild: number, step = 0.32): Knot[] {
  const out: Knot[] = [];
  const at = (i: number): Readonly<Knot> => pts[clamp(i, 0, pts.length - 1)]!;
  for (let i = 0; i < pts.length - 1; i++) {
    const [p, a, b, q] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const many = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / step));
    for (let n = i ? 1 : 0; n <= many; n++) {
      const t = n / many;
      const v = [0, 1, 2, 3].map((c) => 0.5 * (2 * a[c]! + (b[c]! - p[c]!) * t + (2 * p[c]! - 5 * a[c]! + 4 * b[c]! - q[c]!) * t * t + (3 * a[c]! - p[c]! - 3 * b[c]! + q[c]!) * t * t * t)) as Knot;
      const far = i + t;
      const k = wild * Math.min(1, far * 2, (pts.length - 1 - far) * 2);
      for (let c = 0; c < 3; c++) v[c] = v[c]! + (hills(far * 1.9 + seed, c * 7.3, 683) - 0.5) * k + (hills(far * 5.1 + seed, c * 3.3, 684) - 0.5) * k * 0.4;
      v[3] = Math.max(0.012, v[3]);
      out.push(v);
    }
  }
  return out;
}
