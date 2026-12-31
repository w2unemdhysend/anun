import type { Slices } from '../../rendering/slices';
import { BiomeRegistry } from '../../world/biomes/registry';
import { hills, luck } from '../../world/chance';
import { gridHeight } from '../../world/outline';
import { bankAt, beyondAt, covered } from '../../world/beyond';
import { PIT } from '../../world/plan';
import { CAP } from '../../world/reliefCraft';
import { liftAt } from '../../world/ground';
import type { Bay } from '../../world/plan';
import type { Craft } from './lands';
import { along, runsOf, spot, type Run } from './run';
import { clamp, ease, lerp, Steps, zoneOf, type Yard } from './site';
import { crag } from './crags';
import { hew, U, V, type Cut, type Plane } from './stone';

/** How thick a wall is, from its face to its back. */
export const THICK = 1.25;
/** How far the mortar lies behind the stones. */
const MORTAR = 0.03;

const plane: Plane = { ox: 0, oy: 0, oz: 0, ux: 0, uy: 0, uz: 0, vx: 0, vy: 1, vz: 0 };
const cut: Cut = { out: 0, tu: 0, tv: 0, bevel: 0, sink: 0, edge: 0.6, foot: 0.2, low: true };

/** A hole in a wall for something that stands in it. */
interface Hole {
  a: number;
  b: number;
  y0: number;
  y1: number;
}
const NONE: readonly Hole[] = [];
export const NICHE = { wide: 1.5, high: 2.75, from: 0.55, deep: 0.5 } as const;

export type Edge = (s: number) => number;
interface Sheet {
  /** From where to where it goes at a point of the run. */
  lo: Edge;
  hi: Edge;
  steps: Steps;
  long: readonly [number, number];
  craft: Craft;
  holes?: readonly Hole[];
  /** Metres behind the line. */
  back?: number;
  /** The ground it stands on is dark; what hangs is not. */
  stands?: boolean;
  high?: boolean;
}

/** A wall of hewn stones along a run. */
export function* masonry(y: Yard, run: Run, o: Sheet): Slices {
  const { p, fine } = y;
  const { steps, craft, lo, hi, back = 0 } = o;
  const zone = zoneOf(p, run.cell[0]!);
  let [low, top] = [Infinity, -Infinity];
  for (let s = 0; ; s += 0.5) {
    const at = Math.min(s, run.long);
    low = Math.min(low, lo(at));
    top = Math.max(top, hi(at));
    if (s >= run.long) break;
  }
  if (!(top - low > 0.05)) return;
  spot.j = 0;
  mortar(y, run, o, zone);
  if (fine < 2) return;
  const seed = p.seed + run.id * 131;
  for (let q = steps.below(low); q < steps.many && steps.line(q) < top; q++) {
    const [y0, y1] = [steps.line(q), steps.line(q + 1)];
    spot.j = 0;
    // Corners are held together by long and short stones in turn.
    let s = 0;
    for (let n = 0; s < run.long - 0.02; n++) {
      const g = luck(q, n, seed);
      let len = lerp(o.long[0], o.long[1], g * g * 0.4 + g * 0.6);
      if (!n) len = run.bend0 ? ((q + run.id) & 1 ? o.long[1] * 0.86 : o.long[0] * 1.05) : len * lerp(0.35, 1, luck(q, 91, seed));
      let e = s + len;
      if (run.long - e < o.long[0] * 0.75) e = run.long;
      // Where masonry ends and bare rock goes on, its last stones stand in teeth.
      if (e === run.long && run.torn && !run.bend1) e += luck(q, 92, seed) * 0.6;
      stone(y, run, o, zone, s, e, y0, y1, luck(q, n + 40, seed), luck(q, n + 80, seed), craft, back, fine);
      s = e;
      if (++cutAlready % 60 === 0) yield;
    }
  }
}
let cutAlready = 0;

function stone(y: Yard, run: Run, o: Sheet, zone: 0 | 1, s0: number, s1: number, y0: number, y1: number, a: number, b: number, craft: Craft, back: number, fine: number): void {
  if (o.holes) for (const h of o.holes) {
    if (y1 <= h.y0 + 0.04 || y0 >= h.y1 - 0.04 || s1 <= h.a || s0 >= h.b) continue;
    // What stands in the hole's way is cut to its edge.
    if (s0 < h.a - 0.1) stone(y, run, { ...o, holes: NONE }, zone, s0, h.a, y0, y1, a, b, craft, back, fine);
    if (s1 > h.b + 0.1) stone(y, run, { ...o, holes: NONE }, zone, h.b, s1, y0, y1, b, a, craft, back, fine);
    return;
  }
  const gap = 0.008 + craft.bevel * 0.12;
  // Around a corner it goes on until it meets the face of the other wall.
  const [u0, u1] = [s0 <= 0 && run.bend0 < -0.2 ? -0.02 : gap, s1 >= run.long && run.bend1 < -0.2 ? 0.02 : -gap];
  const p0 = along(run, s0);
  const [x0, z0] = [p0.x, p0.z];
  const p1 = along(run, s1);
  const [x1, z1] = [p1.x, p1.z];
  const len = Math.hypot(x1 - x0, z1 - z0);
  if (len < 0.12) return;
  const [t0, t1] = [Math.min(y1, o.hi(s0)), Math.min(y1, o.hi(s1))];
  const [f0, f1] = [Math.max(y0, o.lo(s0) - 0.12), Math.max(y0, o.lo(s1) - 0.12)];
  if (t0 - f0 < 0.07 && t1 - f1 < 0.07) return;
  const [ux, uz] = [(x1 - x0) / len, (z1 - z0) / len];
  const [nx, nz] = [-uz, ux];
  const mid = (s0 + s1) / 2;
  const [mx, my, mz] = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
  const m = y.masses.at(mx - nx * 0.1, mz - nz * 0.1, zone, o.high);
  plane.ox = x0 - nx * back;
  plane.oy = y0;
  plane.oz = z0 - nz * back;
  plane.ux = ux;
  plane.uz = uz;
  // Old walls are never quite even.
  const lean = (hills(mid * 0.45 + run.id * 9, my * 0.5, 311) - 0.5) * craft.out * 1.1;
  cut.out = a < craft.lost ? -0.012 : Math.max(0, lean + b * craft.out);
  cut.tu = (a - 0.5) * 0.03;
  cut.tv = (luck(Math.round(mid * 50), Math.round(my * 50), 5) - 0.5) * 0.04;
  cut.bevel = craft.bevel * lerp(0.6, 1.5, b);
  // No deeper than the mortar, or from behind one would see their sides stick out of the dark.
  cut.sink = MORTAR + 0.004;
  cut.low = true;
  cut.edge = 0.62;
  cut.foot = 0.3;
  const foot = o.lo(mid);
  let ao = o.stands === false ? 0.9 : lerp(0.52, 1, ease(-0.05, 1.1, my - foot));
  for (const [bend, far] of [[run.bend0, mid], [run.bend1, run.long - mid]] as const) if (bend > 0.3) ao *= lerp(0.62, 1, ease(0, 1.1, far));
  m.built = 1;
  m.rock = 0;
  m.seed = a * 0.98 + 0.01;
  m.tint = 0.5 * lerp(0.76, 1.2, luck(Math.round(mid * 31), Math.round(my * 37), 9)) * (a < craft.lost ? 0.75 : 1);
  m.wet = 0.7 * ease(0.62, 0.85, hills(mid * 0.4 + run.id, my * 0.12, 77));
  m.moss = clamp(craft.mossy * (ease(1.3, 0, my - foot) * 0.75 + ease(0.52, 0.85, hills(mid * 0.33 + run.id * 3, my * 0.4, 78))) - 0.15, 0, 1);
  let n = 0;
  const put = (u: number, v: number): void => {
    U[n] = u;
    V[n++] = v;
  };
  // Cut to nothing at one end it is a wedge: it stops where its foot and its top meet.
  const [d0, d1] = [t0 - f0 - gap * 2, t1 - f1 - gap * 2];
  if (d0 <= 0.01 || d1 <= 0.01) {
    if (d0 <= 0.01 && d1 <= 0.01) return;
    const k = clamp(d0 / (d0 - d1), 0, 1);
    const tip = (): void => put(lerp(u0, len + u1, k), lerp(f0, f1, k) - y0 + gap);
    if (d0 <= 0.01) {
      tip();
      put(len + u1, f1 - y0 + gap);
      put(len + u1, t1 - y0 - gap);
    } else {
      put(u0, f0 - y0 + gap);
      tip();
      put(u0, t0 - y0 - gap);
    }
    return void hew(m, n, plane, cut, ao);
  }
  put(u0, f0 - y0 + gap);
  put(len + u1, f1 - y0 + gap);
  // A corner that has broken off.
  const chip = fine > 2 && b > 0.72 ? 0.05 + 0.12 * luck(Math.round(mid * 17), Math.round(my * 23), 11) : 0;
  if (chip && a > 0.5) {
    put(len + u1, t1 - y0 - gap - chip * 0.8);
    put(len + u1 - chip, t1 - y0 - gap);
  } else put(len + u1, t1 - y0 - gap);
  if (chip && a <= 0.5) {
    put(u0 + chip * 0.9, t0 - y0 - gap);
    put(u0, t0 - y0 - gap - chip);
  } else put(u0, t0 - y0 - gap);
  hew(m, n, plane, cut, ao);
}

/** What is behind and between the stones. */
function mortar(y: Yard, run: Run, o: Sheet, zone: 0 | 1): void {
  const plain = y.fine < 2;
  const back = (o.back ?? 0) + (plain ? 0 : MORTAR);
  const n = run.x.length;
  // Its points, pushed back along the line that halves each corner: there it meets the next piece without a gap.
  const [qx, qz] = [new Float64Array(n), new Float64Array(n)];
  const side = (j: number): [number, number] => {
    const [dx, dz] = [run.x[j + 1]! - run.x[j]!, run.z[j + 1]! - run.z[j]!];
    const long = Math.hypot(dx, dz) || 1;
    return [-dz / long, dx / long];
  };
  for (let j = 0; j < n; j++) {
    const a = side(Math.max(0, j - 1));
    const b = side(Math.min(n - 2, j));
    let [mx, mz] = [a[0] + b[0], a[1] + b[1]];
    if (!j && run.bend0) [mx, mz] = [run.ax, run.az];
    else if (j === n - 1 && run.bend1) [mx, mz] = [run.bx, run.bz];
    const long = Math.hypot(mx, mz) || 1;
    const by = back / Math.max(0.35, (mx * b[0] + mz * b[1]) / long) / long;
    [qx[j], qz[j]] = [run.x[j]! - mx * by, run.z[j]! - mz * by];
  }
  for (let j = 0; j < n - 1; j++) {
    const [xa, za, xb, zb] = [run.x[j]!, run.z[j]!, run.x[j + 1]!, run.z[j + 1]!];
    const len = Math.hypot(xb - xa, zb - za);
    if (len < 0.01) continue;
    const [nx, nz] = [-(zb - za) / len, (xb - xa) / len];
    const cuts = [run.s[j]!, run.s[j + 1]!];
    for (const h of o.holes ?? []) for (const s of [h.a, h.b]) if (s > run.s[j]! + 0.02 && s < run.s[j + 1]! - 0.02) cuts.push(s);
    cuts.sort((a, b) => a - b);
    for (let w = 0; w < cuts.length - 1; w++) {
      const [s0, s1] = [cuts[w]!, cuts[w + 1]!];
      const hole = o.holes?.find((h) => (s0 + s1) / 2 > h.a && (s0 + s1) / 2 < h.b);
      const [ta, tb] = [(s0 - run.s[j]!) / len, (s1 - run.s[j]!) / len];
      const [ax, az, bx, bz] = [lerp(qx[j]!, qx[j + 1]!, ta), lerp(qz[j]!, qz[j + 1]!, ta), lerp(qx[j]!, qx[j + 1]!, tb), lerp(qz[j]!, qz[j + 1]!, tb)];
      const m = y.masses.at((ax + bx) / 2, (az + bz) / 2, zone, o.high);
      m.built = plain ? 1 : 0.35;
      m.rock = 0;
      m.seed = 0;
      m.tint = plain ? 0.5 : 0.24;
      m.moss = plain ? o.craft.mossy * 0.4 : 0.2;
      m.wet = 0;
      const quad = (l0: number, l1: number, h0: number, h1: number): void => {
        if (h0 - l0 < 0.02 && h1 - l1 < 0.02) return;
        // It ends in a point where its foot meets its top.
        if (h0 - l0 < 0.02 || h1 - l1 < 0.02) {
          const ao = plain ? 0.95 : 0.3;
          const [a, b] = [m.v(ax, h0 - l0 < 0.02 ? (h0 + l0) / 2 : l0, az, nx, 0, nz, ao), m.v(bx, h1 - l1 < 0.02 ? (h1 + l1) / 2 : l1, bz, nx, 0, nz, ao)];
          return void m.t(a, b, h0 - l0 < 0.02 ? m.v(bx, h1, bz, nx, 0, nz, ao) : m.v(ax, h0, az, nx, 0, nz, ao));
        }
        if (!plain) return void m.q(m.v(ax, l0, az, nx, 0, nz, 0.3), m.v(bx, l1, bz, nx, 0, nz, 0.3), m.v(bx, h1, bz, nx, 0, nz, 0.3), m.v(ax, h0, az, nx, 0, nz, 0.3));
        // It is darker at its foot.
        const dark = o.stands === false ? 0.95 : 0.5;
        const [m0, m1] = [Math.min(h0, l0 + 1.2), Math.min(h1, l1 + 1.2)];
        const [c, d] = [m.v(bx, m1, bz, nx, 0, nz, 0.95), m.v(ax, m0, az, nx, 0, nz, 0.95)];
        m.q(m.v(ax, l0, az, nx, 0, nz, dark), m.v(bx, l1, bz, nx, 0, nz, dark), c, d);
        if (h0 > m0 || h1 > m1) m.q(d, c, m.v(bx, h1, bz, nx, 0, nz, 1), m.v(ax, h0, az, nx, 0, nz, 1));
      };
      const [l0, l1, h0, h1] = [o.lo(s0) - 0.2, o.lo(s1) - 0.2, o.hi(s0), o.hi(s1)];
      if (!hole) quad(l0, l1, h0, h1);
      else {
        quad(l0, l1, hole.y0, hole.y0);
        quad(hole.y1, hole.y1, h0, h1);
      }
    }
  }
}

/** A row of flat stones along the top of a wall or the edge of a terrace. */
interface Crest {
  top: Edge;
  /** Where none lies, because what was under it has fallen. */
  gone?: (s: number) => boolean;
  deep: number;
  over: number;
  long: readonly [number, number];
  thick: number;
  /** How uneven they lie. */
  wild: number;
  craft: Craft;
  rock?: boolean;
  tint: number;
  /** Split into two rows here and there. */
  twice?: boolean;
  high?: boolean;
}
export function* crest(y: Yard, run: Run, o: Crest): Slices {
  const zone = zoneOf(y.p, run.cell[0]!);
  const seed = y.p.seed + run.id * 57 + 9;
  let s = 0;
  spot.j = 0;
  /** The way back from the front edge: at corners towards the point where both walls end. */
  const most = Math.min(o.deep, run.long * 0.48);
  const back = (at: number, deep: number): [number, number] => {
    const q = along(run, clamp(at, 0, run.long));
    let [bx, bz] = [-q.nx * deep, -q.nz * deep];
    for (const [bend, far, ax, az] of [[run.bend0, at, run.ax, run.az], [run.bend1, run.long - at, run.bx, run.bz]] as const) {
      if (Math.abs(bend) < 0.05) continue;
      const reach = Math.max(0.6, bend < 0 ? 2 * most : 1.4);
      const t = ease(reach, 0, far) * (bend < 0 && most < o.deep ? 0.9 : 1);
      if (t <= 0) continue;
      const k = Math.min(1.5, 1 / Math.max(0.35, Math.cos(bend / 2))) * deep;
      bx = lerp(bx, -ax * k, t);
      bz = lerp(bz, -az * k, t);
    }
    return [bx, bz];
  };
  for (let n = 0; s < run.long - 0.02; n++) {
    let e = s + lerp(o.long[0], o.long[1], luck(n, 3, seed)) * (y.fine < 2 ? 1.8 : 1);
    if (run.long - e < o.long[0] * 0.7) e = run.long;
    const q0 = along(run, s);
    const [x0, z0, nx0, nz0] = [q0.x, q0.z, q0.nx, q0.nz];
    const q1 = along(run, e);
    const [x1, z1, nx1, nz1] = [q1.x, q1.z, q1.nx, q1.nz];
    const len = Math.hypot(x1 - x0, z1 - z0) || 1;
    const [ux, uz] = [(x1 - x0) / len, (z1 - z0) / len];
    if (o.gone?.((s + e) / 2)) {
      s = e;
      continue;
    }
    let [h0, h1] = [o.top(s), o.top(e)];
    // Where the edge breaks off no stone lies aslant: a block stands there that fills the step.
    const jump = Math.abs(h1 - h0) > 0.45 * len + 0.08 ? Math.abs(h1 - h0) : 0;
    if (jump) h0 = h1 = Math.max(h0, h1);
    const split = o.twice && y.fine > 1 && luck(n, 5, seed) < 0.55 ? lerp(0.35, 0.6, luck(n, 6, seed)) : 0;
    const m = y.masses.at((x0 + x1) / 2 - nx0 * 0.1, (z0 + z1) / 2 - nz0 * 0.1, zone, o.high);
    for (const [d0, d1, w] of split ? ([[0, split, 0], [split, 1, 1]] as const) : ([[0, 1, 0]] as const)) {
      const g = luck(n * 2 + w, 8, seed);
      const [f0, f1] = [back(s, o.deep * d0), back(e, o.deep * d0)];
      const [b0, b1] = [back(s, o.deep * d1 * lerp(0.94, 1.06, g)), back(e, o.deep * d1 * lerp(0.94, 1.06, luck(n * 2 + w, 9, seed)))];
      const over = w ? 0 : o.over * lerp(0.5, 1.3, g);
      // On the plane of the ground: u along the wall, v out of it.
      plane.ox = x0;
      plane.oy = h0;
      plane.oz = z0;
      plane.ux = ux;
      plane.uz = uz;
      const [vx, vz] = [-uz, ux];
      const [oldX, oldY, oldZ] = [plane.vx, plane.vy, plane.vz];
      plane.vx = -vx;
      plane.vy = 0;
      plane.vz = -vz;
      const gap = 0.014;
      // Seen from above against the clock: u runs along the wall, v into the stone.
      const px = [x0 + nx0 * over + f0[0], x1 + nx1 * over + f1[0], x1 + b1[0], x0 + b0[0]];
      const pz = [z0 + nz0 * over + f0[1], z1 + nz1 * over + f1[1], z1 + b1[1], z0 + b0[1]];
      for (let i = 0; i < 4; i++) {
        const [dx, dz] = [px[i]! - x0, pz[i]! - z0];
        U[i] = dx * ux + dz * uz + (i === 0 || i === 3 ? gap : -gap);
        V[i] = -(dx * vx + dz * vz) + (i < 2 ? (w ? gap : 0) : -gap);
      }
      cut.out = (g - 0.45) * o.wild;
      cut.tu = (h1 - h0) / len + (luck(n * 2 + w, 10, seed) - 0.5) * o.wild * 0.5;
      cut.tv = (luck(n * 2 + w, 11, seed) - 0.5) * o.wild * 0.5;
      cut.bevel = o.craft.bevel * lerp(1, 2, g);
      cut.low = y.fine < 2;
      cut.sink = o.thick * lerp(0.85, 1.15, g) + jump;
      cut.edge = 0.85;
      cut.foot = 0.4;
      m.built = o.rock ? 0 : 1;
      m.rock = o.rock ? 1 : 0;
      m.seed = g * 0.98 + 0.01;
      m.tint = 0.5 * o.tint * lerp(0.75, 1.2, luck(n * 2 + w, 12, seed));
      m.wet = 0;
      m.moss = o.craft.mossy * 0.5 * luck(n * 2 + w, 13, seed);
      hew(m, 4, plane, cut, 1);
      plane.vx = oldX;
      plane.vy = oldY;
      plane.vz = oldZ;
    }
    s = e;
    if (n % 30 === 29) yield;
  }
}

/** What a wall is like from behind and on top below its last stones: dark, and only so that nobody looks through it. */
function bulk(y: Yard, run: Run, lo: Edge, hi: Edge, deep: number): void {
  const zone = zoneOf(y.p, run.cell[0]!);
  const n = run.x.length;
  const pts: [number, number, number, number][] = [];
  for (let j = 0; j < n; j++) {
    const first = j === 0;
    const last = j === n - 1;
    const seg = Math.min(j, n - 2);
    const len = Math.hypot(run.x[seg + 1]! - run.x[seg]!, run.z[seg + 1]! - run.z[seg]!) || 1;
    let [nx, nz] = [-(run.z[seg + 1]! - run.z[seg]!) / len, (run.x[seg + 1]! - run.x[seg]!) / len];
    let k = 1;
    if (first && run.bend0) [nx, nz, k] = [run.ax, run.az, Math.min(1.45, 1 / Math.max(0.35, Math.cos(run.bend0 / 2)))];
    if (last && run.bend1) [nx, nz, k] = [run.bx, run.bz, Math.min(1.45, 1 / Math.max(0.35, Math.cos(run.bend1 / 2)))];
    const d = Math.min(deep, run.long * 0.45) * k;
    pts.push([run.x[j]!, run.z[j]!, run.x[j]! - nx * d, run.z[j]! - nz * d]);
  }
  for (let j = 0; j < n - 1; j++) {
    const [a, b] = [pts[j]!, pts[j + 1]!];
    const m = y.masses.at((a[2] + b[2]) / 2, (a[3] + b[3]) / 2, zone);
    m.built = 0;
    m.rock = 1;
    m.seed = m.moss = m.wet = 0;
    m.tint = 0.2;
    const [ha, hb] = [hi(run.s[j]!) - 0.16, hi(run.s[j + 1]!) - 0.16];
    const len = Math.hypot(b[2] - a[2], b[3] - a[3]) || 1;
    const [nx, nz] = [(b[3] - a[3]) / len, -(b[2] - a[2]) / len];
    const [la, lb] = [lo(run.s[j]!) - 0.3, lo(run.s[j + 1]!) - 0.3];
    m.q(m.v(b[2], lb, b[3], nx, 0, nz, 0.4), m.v(a[2], la, a[3], nx, 0, nz, 0.4), m.v(a[2], ha, a[3], nx, 0, nz, 0.7), m.v(b[2], hb, b[3], nx, 0, nz, 0.7));
    m.q(m.v(a[0], ha, a[1], 0, 1, 0, 0.3), m.v(b[0], hb, b[1], 0, 1, 0, 0.3), m.v(b[2], hb, b[3], 0, 1, 0, 0.3), m.v(a[2], ha, a[3], 0, 1, 0, 0.3));
  }
}

/** Where a wall ends and a lower one goes on, one sees how thick it is. */
function cheek(y: Yard, run: Run, end: 0 | 1, from: number, to: number, craft: Craft): void {
  const zone = zoneOf(y.p, run.cell[0]!);
  const s = end ? run.long : 0;
  spot.j = 0;
  const q = along(run, s);
  // Its plane looks along the run: away from the end.
  const [dx, dz] = end ? [q.nz, -q.nx] : [-q.nz, q.nx];
  const m = y.masses.at(q.x - q.nx * 0.2, q.z - q.nz * 0.2, zone);
  let v = from - 0.1;
  for (let n = 0; v < to - 0.05; n++) {
    const h = Math.min(to - v, lerp(craft.course[0], craft.course[1], luck(n, run.id, 71)));
    // Seen from outside its long side goes to the right.
    const [ux, uz] = [dz, -dx];
    const start = ux * q.nx + uz * q.nz > 0 ? THICK : 0;
    plane.ox = q.x - q.nx * start;
    plane.oz = q.z - q.nz * start;
    plane.oy = v;
    plane.ux = ux;
    plane.uz = uz;
    const half = lerp(0.3, 0.7, luck(n, run.id, 72)) * THICK;
    for (const [a, b] of [[0, half], [half, THICK]] as const) {
      [U[0], V[0], U[1], V[1], U[2], V[2], U[3], V[3]] = [a + 0.01, 0.01, b - 0.01, 0.01, b - 0.01, h - 0.01, a + 0.01, h - 0.01];
      Object.assign(cut, { out: 0.03 * luck(n, run.id, a ? 73 : 74), tu: 0, tv: 0, bevel: craft.bevel, sink: 0.2, low: false, edge: 0.7, foot: 0.3 });
      m.built = 1;
      m.rock = 0;
      m.seed = luck(n, run.id, a ? 75 : 76) * 0.98 + 0.01;
      m.tint = 0.44;
      m.moss = craft.mossy * 0.3;
      m.wet = 0;
      hew(m, 4, plane, cut, 0.85);
    }
    v += h;
  }
}

/** The walls around the open cells: hewn stone or bare rock, with their crest and what is behind them. */
export function* walls(y: Yard): Slices {
  const { p, r } = y;
  let id = 1;
  const steps = new Map<Craft, [Steps, Steps]>();
  const stepsOf = (c: Craft): [Steps, Steps] => {
    let s = steps.get(c);
    if (!s) steps.set(c, (s = [new Steps(-40, 60, c.course[0], c.course[1], p.seed + 3), new Steps(-40, 60, c.course[1] * 1.15, c.course[1] * 1.9, p.seed + 4)]));
    return s;
  };
  const niches = p.bays.filter((b) => b.kind === 'niche');
  for (const l of r.lines) {
    if (l.kind !== 'wall') continue;
    const runs = [...runsOf(p, l, false, id)];
    id += runs.length;
    const tops = runs.map((run) => {
      const ground: Edge = (s) => {
        const q = along(run, s);
        const c = run.cell[q.j]!;
        return gridHeight(p, c, q.x + q.nx * 0.1, q.z + q.nz * 0.1) + (run.pit ? 0 : liftAt(p, q.x + q.nx * 0.3, q.z + q.nz * 0.3));
      };
      if (rimOf(p, run) === 'bank')
        return { ground, top: (s: number): number => {
          const q = along(run, s);
          return ground(s) + (run.pit ? p.deep : 0) + bankAt(q.x - q.nx * 0.6, q.z - q.nz * 0.6) + 0.04;
        } };
      // Over a pit it stands on the bottom, and is as high as beside it. Fronts of houses begin at the height of the ground: below them it ends there.
      const over = (rimOf(p, run) === 'foot' ? 0.02 : CAP) + (run.pit ? p.deep : 0);
      return { ground, top: (s: number) => ground(s) + over };
    });
    for (const [n, run] of runs.entries()) {
      const { ground, top } = tops[n]!;
      const zone = zoneOf(p, run.cell[0]!);
      const kindOf = rimOf(p, run);
      // Fronts of houses stand there (art/), or nothing at all.
      if (kindOf === 'none') continue;
      const craft = y.craft(zone);
      const [low, big] = stepsOf(craft);
      const holes = run.pit || run.rock ? [] : hollows(run, niches);
      if (bare(p, run)) {
        yield* crag(y, run, {
          lo: ground, hi: (s) => top(s) - (kindOf === 'bank' ? 0.02 : 0.1),
          out: (yy, s) => -0.2 + 0.2 * hills(s * 0.7 + run.id, yy * 0.3, 411) - 0.1 * ease(0.4, 0, yy - ground(s)),
          mean: () => -0.12,
          ao: (yy, s) => lerp(0.5, 1, ease(-0.1, 1.2, yy - ground(s))), size: 0.85, deep: 0.6,
        });
        if (kindOf === 'wall') yield* crest(y, run, { top: (s) => top(s) - 0.12 + 0.3 * (hills(s * 0.6 + run.id, 0, 412) - 0.4), deep: THICK, over: -0.02, long: [0.6, 1.7], thick: 0.5, wild: 0.24, craft, tint: 0.85, twice: true, rock: true });
      } else {
        yield* masonry(y, run, { lo: ground, hi: top, steps: low, long: craft.stone, craft, ...(holes.length ? { holes } : {}) });
        yield* crest(y, run, { top, deep: THICK, over: 0.07, long: [0.7, 1.6], thick: 0.24, wild: 0.09, craft, tint: 0.95, twice: true });
      }
      // From below a cliff goes on far above the height at which it is cut off for the eye above.
      if (kindOf === 'wall' && bare(p, run) && !covered(p, run.cell[0]!))
        yield* crag(y, run, {
          lo: (s) => top(s) - 0.4,
          hi: (s) => {
            const q = along(run, s);
            const h = beyondAt(p, q.x - q.nx * 1.2, q.z - q.nz * 1.2);
            return Math.max(top(s), h === h ? h + 0.12 : top(s)) + 0.5 * hills(s * 0.8 + run.id, 1, 431);
          },
          out: (yy, s) => -0.42 - 0.16 * Math.max(0, yy - top(s)) + 0.7 * hills(s * 0.3 + run.id, yy * 0.22, 432),
          mean: (yy, s) => -0.2 - 0.16 * Math.max(0, yy - top(s)), ao: () => 0.95, size: 1.7, deep: 1.4,
        });
      if (kindOf === 'wall') bulk(y, run, ground, top, THICK * 0.96);
      // Beside a lower wall one sees its side.
      for (const end of [0, 1] as const) {
        const other = tops[(n + (end ? 1 : -1) + runs.length) % runs.length];
        if (!other || runs.length < 2) continue;
        const o = runs[(n + (end ? 1 : -1) + runs.length) % runs.length]!;
        const [mine, theirs] = [top(end ? run.long : 0), other.top(end ? 0 : o.long)];
        if (mine - theirs > 0.35 && !bare(p, run)) cheek(y, run, end, theirs, mine, craft);
      }
      void big;
      yield;
    }
  }
}

/** What stands along a run: a wall as high as CAP, a bank with the wood behind it, a wall from the bottom of a pit up to the house above it, or nothing of mine. */
export function rimOf(p: Yard['p'], run: Run): 'wall' | 'bank' | 'foot' | 'none' {
  const c = run.cell[0]!;
  const land = BiomeRegistry[zoneOf(p, c) ? p.from! : p.biome];
  if (!land.open || covered(p, c)) return 'wall';
  if (land.rim === 'houses') return run.pit ? 'foot' : 'none';
  if (land.rim === 'abyss') return 'none';
  if (p.kind[c] === PIT && land.nature?.shore && p.room[c]! < 0) return 'none';
  return land.rim === 'grove' ? 'bank' : 'wall';
}
/** Whether nobody has built there. */
export const bare = (p: Yard['p'], run: Run): boolean => {
  const kin = BiomeRegistry[zoneOf(p, run.cell[0]!) ? p.from! : p.biome].kin;
  return run.rock === 1 || ((kin === 'woods' || kin === 'wilds') && !(BiomeRegistry[zoneOf(p, run.cell[0]!) ? p.from! : p.biome].open && covered(p, run.cell[0]!)));
};

/** Which niches stand in a run. */
function hollows(run: Run, list: readonly Bay[]): Hole[] {
  const out: Hole[] = [];
  for (const b of list) {
    for (let j = 0; j < run.x.length - 1; j++) {
      const [ax, az, bx, bz] = [run.x[j]!, run.z[j]!, run.x[j + 1]!, run.z[j + 1]!];
      if (Math.abs((ax + bx) / 2 - b.x) + Math.abs((az + bz) / 2 - b.z) > 0.05) continue;
      const mid = (run.s[j]! + run.s[j + 1]!) / 2;
      out.push({ a: mid - NICHE.wide / 2, b: mid + NICHE.wide / 2, y0: b.y + NICHE.from, y1: b.y + NICHE.from + NICHE.high });
    }
  }
  return out;
}
