import type { Slices } from '../../rendering/slices';
import { BiomeRegistry } from '../../world/biomes/registry';
import { hills, luck } from '../../world/chance';
import { floorAt, liftAt, pitAt, wallAt } from '../../world/ground';
import { gridHeight } from '../../world/outline';
import { CELL, DX, DZ, PIT } from '../../world/plan';
import { brimOf } from '../liquid';
import { face } from './fronts';
import { along, runsOf, spot, type Run } from './run';
import { clamp, ease, lerp, zoneOf, type Yard } from './site';
import { hew, U, V, type Cut, type Plane } from './stone';
import type { Edge } from './walls';

const plane: Plane = { ox: 0, oy: 0, oz: 0, ux: 0, uy: 0, uz: 0, vx: 0, vy: 1, vz: 0 };
const cut: Cut = { out: 0, tu: 0, tv: 0, bevel: 0, sink: 0, edge: 0.62, foot: 0.16 };

export interface Crag {
  lo: Edge;
  hi: Edge;
  /** How far the rock stands out at a height, from the line. */
  out: (y: number, s: number) => number;
  /** The same without its bulges: what is behind the cracks follows it, and meets its neighbour at the corner. */
  mean?: (y: number, s: number) => number;
  /** How open it lies there. */
  ao: (y: number, s: number) => number;
  /** Its blocks are so many times as large as those of a wall. */
  size?: number;
  deep?: number;
  built?: number;
  high?: boolean;
  /** The cap of moss and earth begins so far below its top. */
  mossy?: number;
  /** Whether one can see its stones from behind: over the mouth of a cave they hang lower than what is behind them. */
  back?: boolean;
  /** It hangs over something open, and one sees it from below. */
  hangs?: boolean;
  /** The ground goes on level over it. */
  flush?: boolean;
  /** How far the dark behind it goes on where it ends. */
  lap?: number;
  /** Whether a lower one goes on at its start and at its end: there it stops right at the corner, and one sees its side. */
  alone?: readonly [boolean, boolean];
}

/** Metres that the dark behind a run goes on behind the next one. */
const LAP = 0.6;
/**
 * Bare rock along a run: columns of broken blocks, every one a little forward or back, as rock looks that has split along its layers.
 * Two columns share the crack between them, so nothing shines through. Behind them it is dark.
 */
export function* crag(y: Yard, run: Run, o: Crag): Slices {
  const { p, fine } = y;
  const zone = zoneOf(p, run.cell[0]!);
  const craft = y.craft(zone);
  const { wide, tall } = craft.crag;
  const size = (o.size ?? 1) * (fine < 2 ? 1.7 : 1);
  const seed = p.seed + run.id * 211;
  const beds = craft.crag.beds ?? 0;
  /** How far the crack at s has wandered at a height. Corners stay where they are. */
  const crack = (s: number, yy: number): number => {
    if ((s < 0.01 && run.bend0) || (s > run.long - 0.01 && run.bend1)) return 0;
    const lean = (hills(s * 0.09 + run.id, 3, 441) - 0.5) * 0.36;
    return (lean * (((yy * 0.31) % 2) - 1) + (hills(s * 3.1 + run.id, yy * 1.1, 442) - 0.5) * 0.34) * size * craft.crag.wild;
  };
  const list = joints(run, wide, size, seed);
  for (let n = 0; n < list.length - 1; n++) {
    const [from, to] = [list[n]!, list[n + 1]!];
    const [s, e, x0, z0, x1, z1] = [from.s, to.s, from.x, from.z, to.x, to.z];
    const len = Math.hypot(x1 - x0, z1 - z0);
    const mid = (s + e) / 2;
    const [ux, uz] = [(x1 - x0) / len, (z1 - z0) / len];
    const [nx, nz] = [-uz, ux];
    const [lo, hi] = [Math.min(o.lo(s), o.lo(e)) - 0.15, o.hi(mid)];
    // Beside a flight its edge climbs with the steps.
    const [hs, he] = o.flush ? [o.hi(s) - hi, o.hi(e) - hi] : [0, 0];
    const m = y.masses.at((x0 + x1) / 2, (z0 + z1) / 2, zone, o.high);
    plane.ux = ux;
    plane.uz = uz;
    plane.ox = x0;
    plane.oy = 0;
    plane.oz = z0;
    const over = 0.03;
    // In an inner corner it goes on until it is behind its neighbour. That one may be lower: above it there would be nothing before the side of this one.
    const kerb = (j: Joint, way: number, end: boolean): number => {
      if (!end || run.closed || o.hangs || j.reach < 0.2) return Infinity;
      const g = floorAt(p, j.x + (ux * way - nx) * 0.35, j.z + (uz * way - nz) * 0.35);
      return g < hi - 0.4 ? g : Infinity;
    };
    const [k0, k1] = [kerb(from, -1, s < 0.01), kerb(to, 1, e > run.long - 0.01)];
    const kerbs = [k0, k1].filter((g) => g < Infinity && g > lo + 0.3);
    let top = hi;
    // From the top down, or the uppermost block would be a sliver.
    for (let q = 0; top > lo + 0.05 && q < 40; q++) {
      const f = luck(n, q + 10, seed);
      let low = top - lerp(tall[0], tall[1], f * f * 0.5 + f * 0.5) * size;
      // Where rock lies in layers their joints go through.
      if (beds) low = Math.round((low - 0.06 * s) / beds) * beds + 0.06 * s + (hills(s * 0.2, Math.round(low / beds), 443) - 0.5) * beds * 0.4;
      if (low > top - tall[0] * 0.5 * size) low = top - tall[0] * 0.7 * size;
      if (low - lo < tall[0] * size * 0.6) low = lo;
      // So a joint is there where that one ends.
      for (const g of kerbs) if (low < g - 0.05 && top > g + 0.25) low = g;
      const my = (top + low) / 2;
      const h = top - low;
      const broad = hills(mid * 0.5 + run.id * 5, my * 0.42, 401);
      const own = luck(n, q + 50, seed);
      cut.out = o.out(my, mid) + ((broad - 0.5) * 0.8 + (luck(n, 3, seed) - 0.6) * 1.15 + (own - 0.6) * 0.6) * craft.crag.out;
      cut.knob = fine > 1 ? craft.crag.out * lerp(0.1, 0.42, luck(n, q + 240, seed)) * Math.min(1, h * 1.2, len * 1.2) : 0;
      cut.at = own;
      cut.tu = (luck(n, q + 90, seed) - 0.5) * 0.34;
      cut.tv = (luck(n, q + 130, seed) - 0.6) * 0.26;
      // The face leans around the middle of the block and not around the foot of the wall.
      cut.out -= cut.tv * my + cut.tu * len * 0.5;
      cut.bevel = lerp(0.04, 0.16, own * own) * size * craft.crag.round;
      // The ground of a terrace goes down again behind its rim: what lies right under it is not so deep that it would come through there.
      cut.sink = o.flush && !q ? (fine < 2 ? 0.3 : 0.55) : (o.deep ?? 0.7) - o.out(my, mid) * 0.5;
      cut.low = fine < 2;
      cut.back = o.back;
      // Its front stands a little over the ground. Its back is dark, and lies under it.
      cut.dip = 0;
      if (o.flush && !q) for (const j of [from, to]) {
        // Where a wall stands behind it, the ground before that counts.
        const g = [cut.sink, 0.3, 0.1].map((d) => floorAt(p, j.x - j.nx * d, j.z - j.nz * d)).find((h) => h < Infinity) ?? top;
        const by = top + (j === from ? hs : he) + 0.08 - g;
        if (by < 0.6) cut.dip = Math.max(cut.dip, by);
      }
      const slip = (w: number): number => (luck(n * 8 + w, q + 170, seed) - 0.5) * 0.09 * size * craft.crag.wild;
      const tip = (luck(n, q + 230, seed) - 0.5) * 0.16 * Math.min(1, len) * craft.crag.wild;
      // Nor do they stand on end.
      const lid = (by: number): number => top + (o.flush && !q ? Math.min(0.02, by) : by);
      // Where the wall bends around the room, what lies further back has to reach further to meet its neighbour.
      const back = Math.max(0, 0.1 + craft.crag.out * 0.8 - o.out(my, mid));
      const [xl, xr] = [my > k0 || (s < 0.01 && o.alone?.[0]) ? 0 : back * from.reach, my > k1 || (e > run.long - 0.01 && o.alone?.[1]) ? 0 : back * to.reach];
      const [l0, l1, r0, r1] = [crack(s, low) - xl, crack(s, top) - xl, crack(e, low) + xr, crack(e, top) + xr];
      let k = 0;
      const put = (u: number, v: number): void => {
        U[k] = u;
        V[k++] = v;
      };
      put(l0 - over, low + slip(2) - 0.02);
      put(len + r0 + over, low + slip(4) - 0.02);
      if (h > 1.3 && fine > 1) put(len + crack(e, my) + xr + over, my);
      if (own > 0.62 && q) {
        const w = 0.08 + 0.16 * luck(n, q + 200, seed);
        put(len + r1 + over, top - Math.min(h * 0.4, w));
        put(len + r1 + over - Math.min(len * 0.4, w), lid(slip(5)));
      } else put(len + r1 + over, lid(slip(6) + tip * 0.5) + (q ? 0 : he));
      if (own < 0.3 && q) {
        const w = 0.08 + 0.16 * luck(n, q + 210, seed);
        put(l1 - over + Math.min(len * 0.4, w), lid(slip(7)));
        put(l1 - over, top - Math.min(h * 0.4, w));
      } else put(l1 - over, lid(slip(8) - tip * 0.5) + (q ? 0 : hs));
      if (h > 1.3 && fine > 1) put(crack(s, my) - xl - over, my);
      m.built = o.built ?? 0;
      m.rock = 1 - m.built;
      m.seed = own * 0.98 + 0.01;
      m.tint = 0.5 * lerp(0.74, 1.18, luck(n, q + 220, seed));
      m.wet = 0.8 * ease(0.6, 0.85, hills(mid * 0.4 + run.id * 2, my * 0.1, 402));
      m.moss = clamp(craft.mossy * ease(0.5, 0.82, hills(mid * 0.4 + 9, my * 0.5 + run.id, 403)) * ease(-2.5, 0, my - hi + 1.6), 0, 1);
      // High up it stands far back: its sides end behind its face even there, or they would be turned inside out. At the foot it comes forward instead, for one looks down behind it there.
      let face = Infinity;
      for (let i = 0; i < k; i++) face = Math.min(face, cut.out + cut.tu * U[i]! + cut.tv * V[i]!);
      const short = Math.max(0, cut.bevel * 0.8 + 0.05 - face - cut.sink);
      if (low === lo) cut.out += short;
      else cut.sink += short;
      hew(m, k, plane, cut, o.ao(my, mid));
      top = low;
    }
    // What one sees through the cracks.
    m.built = 0;
    m.rock = 1;
    m.seed = m.moss = m.wet = 0;
    m.tint = 0.17;
    const far = craft.crag.out * 1.1 + 0.12;
    const mean = o.mean ?? (() => -0.15);
    // At an outer corner the end goes inwards aslant: farther than the column is wide and it would cross the other one. A slight bend is no danger, and there both sides have to meet.
    const least = (bend: number): number => (bend < -0.6 ? (-0.42 * len) / Math.tan(-bend / 2) : -Infinity);
    const deep = (yy: number, q: number): number => Math.max(q < 0.01 ? least(run.bend0) : q > run.long - 0.01 ? least(run.bend1) : -Infinity, mean(yy, q) - far);
    const [d0, d1, d2, d3] = [deep(lo, s), deep(lo, e), deep(hi, e), deep(hi, s)];
    // Where the run ends another one goes on at a slightly different angle: it reaches behind that one, or there would be a slit between them.
    // Where two terraces meet at a corner, both of them lie deep: only as far on as that they come together. It has to be under the ground there, though.
    const lap = (j: Joint, d: number, way: number, top: number, bend: number): number => {
      // Two pieces that go on almost straight are no corner, on whichever side of zero the bend is.
      if (run.closed || bend < -0.3 || o.alone?.[way < 0 ? 0 : 1]) return 0;
      const by = o.lap ?? Math.max(LAP, 0.15 - d);
      const [a, b] = [j.x + j.nx * d + ux * by * way, j.z + j.nz * d + uz * by * way];
      return o.lap || (floorAt(p, a, b) > top - 0.3 && pitAt(p, a, b) > 0.2) ? by : bend < 0 ? 0 : LAP;
    };
    const [g0, g1] = [s < 0.01 ? -lap(from, Math.min(d0, d3), -1, hi + hs, run.bend0) : 0, e > run.long - 0.01 ? lap(to, Math.min(d1, d2), 1, hi + he, run.bend1) : 0];
    // Another line may turn the corner there, with its own rock: up to its full height it ends behind that one, and only what is under the lower ground goes on.
    const upTo = (j: Joint, d: number, g: number, top: number): number => {
      const way = Math.sign(g);
      if (!way || o.hangs) return g;
      let f = Math.abs(g);
      while (f > -Math.min(0.6, len * 0.5) && floorAt(p, j.x + j.nx * d + ux * (f + 0.3) * way, j.z + j.nz * d + uz * (f + 0.3) * way) < top - 0.3) f -= 0.15;
      return f * way;
    };
    const [h0, h1] = [upTo(from, d3, g0, hi + hs), upTo(to, d2, g1, hi + he)];
    const [t0, t1] = [hi + hs - 0.1, hi + he - 0.1];
    /** A piece of the sheet, from so far beyond one joint to so far beyond the other, and up to these heights: it leans, so its foot and its top are not over each other. */
    const spread = (u0: number, u1: number, y0: number, y1: number): void => {
      const all = len + g1 - g0;
      const at = (u: number, h: number, ao: number): number => {
        // Where it ends at a joint, it lies behind that; in between it is even.
        const k = (u - g0) / all;
        const v = clamp((h - lo) / Math.max(0.01, lerp(t0, t1, clamp(u / len, 0, 1)) - lo), 0, 1);
        const [a, b] = [lerp(d0, d3, v), lerp(d1, d2, v)];
        return m.v(lerp(x0 + from.nx * a + ux * g0, x1 + to.nx * b + ux * g1, k), h, lerp(z0 + from.nz * a + uz * g0, z1 + to.nz * b + uz * g1, k), nx, 0, nz, ao);
      };
      m.q(at(u0, lo, 0.1), at(u1, lo, 0.1), at(u1, y1, 0.15), at(u0, y0, 0.15));
    };
    /** The ground over it need not be as even as its upper edge, at the foot of a flight least of all: it stays below that. */
    const under = (u: number, most: number): number => {
      const h = lerp(t0, t1, clamp(u / len, 0, 1));
      if (o.hangs) return h;
      const k = (u - g0) / (len + g1 - g0);
      const g = floorAt(p, lerp(x0 + from.nx * d3 + ux * g0, x1 + to.nx * d2 + ux * g1, k), lerp(z0 + from.nz * d3 + uz * g0, z1 + to.nz * d2 + uz * g1, k)) - 0.06;
      return h > g && h < g + most ? g : h;
    };
    const [u0, u1] = [h0, len + h1];
    const many = Math.max(1, Math.ceil((u1 - u0) / 0.35));
    const tops = Array.from({ length: many + 1 }, (_, i) => under(lerp(u0, u1, i / many), 1.3));
    if (tops.every((h, i) => Math.abs(h - lerp(tops[0]!, tops[many]!, i / many)) < 0.02)) spread(u0, u1, tops[0]!, tops[many]!);
    else for (let i = 0; i < many; i++) spread(lerp(u0, u1, i / many), lerp(u0, u1, (i + 1) / many), tops[i]!, tops[i + 1]!);
    for (const [a, b] of [[g0, u0], [u1, len + g1]] as const) {
      if (b - a < 0.05) continue;
      const low = Math.min(...[0, 0.25, 0.5, 0.75, 1].map((t) => under(lerp(a, b, t), Infinity)));
      if (low > lo + 0.1) spread(a, b, low, low);
    }
    // And where it ends beside masonry, whose back lies less deep, a cheek closes what is between the two.
    const cheek = (j: Joint, q: number, foot: number, high: number, top: number): void => {
      const [f, g] = [mean(lo, q) + 0.12, mean(hi, q) + 0.12];
      // Where the ground on that side is lower, it ends under it: there is nothing above it that it could close. In a wall there is.
      if (!o.hangs) for (const t of [0, 0.3, 0.6, 0.85]) {
        const by = lerp(high, g, t);
        const [x, z] = [j.x + j.nx * by, j.z + j.nz * by];
        if (wallAt(p, x, z) > 0.1) top = Math.min(top, floorAt(p, x, z) - 0.06);
      }
      if (top < lo + 0.05) return;
      // Its edge may come out between two stones: it is a stone like them.
      m.tint = 0.44;
      m.f(
        m.v(j.x + j.nx * foot, lo, j.z + j.nz * foot, -nz, 0, nx, 0.1), m.v(j.x + j.nx * f, lo, j.z + j.nz * f, -nz, 0, nx, 0.7),
        m.v(j.x + j.nx * g, top, j.z + j.nz * g, -nz, 0, nx, 0.7), m.v(j.x + j.nx * high, top, j.z + j.nz * high, -nz, 0, nx, 0.1),
      );
      m.tint = 0.17;
    };
    if (!run.closed && s < 0.01) cheek(from, s, d0, d3, hi + hs - 0.1);
    if (!run.closed && e > run.long - 0.01) cheek(to, e, d1, d2, hi + he - 0.1);
    // It stands on something: whoever looks down into a crack beside its foot sees that, and not the void behind the end of the ground. What hangs over a mouth is looked at from below.
    const up = o.hangs ? -1 : 1;
    const [a0, a1] = o.hangs ? [0.6, 0.35] : [0.15, 0.1];
    if (o.hangs) m.tint = 0.42;
    const front = (q: number): number => mean(lo, q) + (o.hangs ? -0.1 : 0.3);
    const sole = [
      m.v(x0 + from.nx * front(s) + ux * g0, lo, z0 + from.nz * front(s) + uz * g0, 0, up, 0, a0), m.v(x1 + to.nx * front(e) + ux * g1, lo, z1 + to.nz * front(e) + uz * g1, 0, up, 0, a0),
      m.v(x1 + to.nx * d1 + ux * g1, lo, z1 + to.nz * d1 + uz * g1, 0, up, 0, a1), m.v(x0 + from.nx * d0 + ux * g0, lo, z0 + from.nz * d0 + uz * g0, 0, up, 0, a1),
    ] as const;
    if (o.hangs) {
      m.f(sole[3], sole[2], sole[1], sole[0]);
      // Up there the vault ends before the back of the cracks.
      const lid = (q: number): number => mean(hi, q) + 0.1;
      m.f(
        m.v(x0 + from.nx * d3 + ux * g0, hi + hs - 0.1, z0 + from.nz * d3 + uz * g0, 0, -1, 0, 0.15), m.v(x1 + to.nx * d2 + ux * g1, hi + he - 0.1, z1 + to.nz * d2 + uz * g1, 0, -1, 0, 0.15),
        m.v(x1 + to.nx * lid(e) + ux * g1, hi + he - 0.1, z1 + to.nz * lid(e) + uz * g1, 0, -1, 0, 0.3), m.v(x0 + from.nx * lid(s) + ux * g0, hi + hs - 0.1, z0 + from.nz * lid(s) + uz * g0, 0, -1, 0, 0.3),
      );
    }
    else m.f(...sole);
    if (n % 5 === 4) yield;
  }
}

/** Where two columns meet: the point, the way out of the rock halfway between them (so long that both reach it), and how much further each has to go for a metre it lies back. */
interface Joint {
  s: number;
  x: number;
  z: number;
  nx: number;
  nz: number;
  reach: number;
}
function joints(run: Run, wide: readonly [number, number], size: number, seed: number): Joint[] {
  const out: Joint[] = [];
  spot.j = 0;
  const put = (s: number): void => {
    const q = along(run, s);
    out.push({ s, x: q.x, z: q.z, nx: q.nx, nz: q.nz, reach: 0 });
  };
  put(0);
  for (let n = 0, s = 0; s < run.long - 0.02; n++) {
    const g = luck(n, 1, seed);
    let e = s + lerp(wide[0], wide[1], g * g * 0.5 + g * 0.5) * size;
    if (run.long - e < wide[0] * size * 0.8) e = run.long;
    put(e);
    // Two points on top of each other are one.
    if (Math.hypot(out.at(-1)!.x - out.at(-2)!.x, out.at(-1)!.z - out.at(-2)!.z) < 0.08) out.splice(out.length - 2, 1);
    s = e;
  }
  const last = out.length - 1;
  const way = (i: number): [number, number] => {
    const [a, b] = [out[i]!, out[i + 1]!];
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return [-(b.z - a.z) / l, (b.x - a.x) / l];
  };
  for (let i = 0; i <= last && last > 0; i++) {
    const q = out[i]!;
    let half = i ? run.bend1 / 2 : run.bend0 / 2;
    if (!i && !run.closed) [q.nx, q.nz] = run.bend0 ? [run.ax, run.az] : way(0);
    else if (i === last && !run.closed) [q.nx, q.nz] = run.bend1 ? [run.bx, run.bz] : way(last - 1);
    else {
      const [a, b] = [way(i ? i - 1 : last - 1), way(i === last ? 0 : i)];
      half = Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]) / 2;
      const l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1;
      [q.nx, q.nz] = [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
    }
    const k = 1 / Math.max(0.35, Math.cos(half));
    q.nx *= k;
    q.nz *= k;
    q.reach = Math.tan(clamp(half, 0, 1.2));
  }
  return out;
}

/** The faces of pits, down to where nobody sees them any more, and the stones along their rims. */
export function* pits(y: Yard, first: number): Slices {
  const { p, r } = y;
  let id = first;
  let work = 0;
  for (const l of r.lines) {
    if (l.kind !== 'pit') continue;
    for (const run of runsOf(p, l, true, id)) {
      id = run.id + 1;
      const land = BiomeRegistry[p.zone[run.cell[0]!] ? p.from! : p.biome];
      const hi: Edge = (s) => {
        const q = along(run, s);
        const c = run.cell[q.j]!;
        return gridHeight(p, c, q.x - q.nx * 0.1, q.z - q.nz * 0.1) + liftAt(p, q.x - q.nx * 0.2, q.z - q.nz * 0.2);
      };
      const lo: Edge = (s) => {
        const q = along(run, s);
        const c = run.low[q.j]!;
        return gridHeight(p, c, q.x, q.z);
      };
      const rock = run.rock === 1;
      const deep = p.deep;
      // Further down it comes forward, in ledges.
      yield* crag(y, run, {
        lo: (s) => Math.max(lo(s) - 0.3, hi(s) - 16), hi: (s) => hi(s) - 0.1, built: rock || land.pit !== 'deep' ? 0 : 1,
        out: (yy, s) => {
          const down = hi(s) - yy;
          const ledge = Math.floor(down / 1.7 + hills(s * 0.3 + run.id, 0, 404) * 1.5);
          return -0.12 + Math.min(1.5, down * 0.1) + (luck(ledge, Math.floor(s / 3.1) + run.id * 7, 405) - 0.3) * 0.42 * ease(0.5, 2, down);
        },
        mean: (yy, s) => -0.12 + Math.min(1.5, (hi(s) - yy) * 0.1),
        ao: (yy, s) => lerp(1, 0.35, ease(0.3, Math.min(deep, 7), hi(s) - yy)),
        // Nobody comes near to the lower half of an abyss.
        size: deep > 10 ? 1.5 : 1.05, deep: 0.9,
        // Its rim ends where a wall begins, and the two do not know of each other. What reaches too far lies under the ground there.
        lap: 2,
      });
      if (++work % 2 === 0) yield;
    }
  }
  yield* sills(y, id);
}

/** Where two pits meet and one of them is higher, what stands in it is held back by a sill of rock. */
function* sills(y: Yard, first: number): Slices {
  const { p } = y;
  let id = first;
  for (let dir = 0; dir < 4; dir++) {
    // It is seen from the lower one, c, and goes on along (ax, az).
    const [nx, nz] = [DX[dir]!, DZ[dir]!];
    const [ax, az] = [Math.abs(nz), Math.abs(nx)];
    const step = ax + az * p.w;
    const drop = (c: number): number => {
      const n = c + nx + nz * p.w;
      if (p.kind[c] !== PIT || p.kind[n] !== PIT || (c % p.w) + nx < 0 || (c % p.w) + nx >= p.w) return 0;
      return BiomeRegistry[zoneOf(p, c) ? p.from! : p.biome].pit === 'abyss' ? 0 : Math.max(0, p.level[n]! - p.level[c]!);
    };
    const same = (c: number, q: number): boolean => drop(c) > 0 && drop(q) === drop(c) && p.level[q] === p.level[c] && zoneOf(p, q) === zoneOf(p, c);
    for (let c = 0; c < p.kind.length; c++) {
      if (!drop(c) || same(c, c - step)) continue;
      let many = 1;
      while (same(c, c + many * step)) many++;
      const [i, k] = [c % p.w, Math.floor(c / p.w)];
      const [x, z] = [(i + (nx > 0 ? 1 : 0)) * CELL, (k + (nz > 0 ? 1 : 0)) * CELL];
      // It ends in the rock on both sides.
      const [a, b] = [-1.4, many * CELL + 1.4];
      const looks = -az * -nx + ax * -nz > 0;
      const f = { X: (s: number): number => x + ax * s, Z: (s: number): number => z + az * s, next: (): number => id++ };
      const run = looks ? face(f, c, a, 0, b, 0) : face(f, c, b, 0, a, 0);
      const [low, high] = [gridHeight(p, c, x - nx * 0.5 + ax, z - nz * 0.5 + az), brimOf(p, c + nx + nz * p.w)];
      yield* crag(y, run, {
        lo: () => low - 0.3, hi: (s) => high + 0.12 + 0.3 * hills(s * 0.7 + run.id, 2, 406),
        out: () => 0.25, ao: (yy) => lerp(0.45, 0.9, ease(low, high, yy)), size: 0.8, deep: 0.9, back: true,
        built: run.rock || BiomeRegistry[zoneOf(p, c) ? p.from! : p.biome].pit !== 'deep' ? 0 : 1,
      });
    }
    yield;
  }
}
