import type { Slices } from '../../rendering/slices';
import { BiomeRegistry } from '../../world/biomes/registry';
import { hills, luck } from '../../world/chance';
import { beyondAt, breachAt, covered, roofedAt } from '../../world/beyond';
import { liftAt } from '../../world/ground';
import { gridHeight } from '../../world/outline';
import { CELL, DX, DZ, VOID, type Place } from '../../world/plan';
import { CAP } from '../../world/reliefCraft';
import { crag } from './crags';
import type { Craft } from './lands';
import type { Mass } from './mass';
import { along, runsOf, type Run } from './run';
import { clamp, ease, lerp, Steps, zoneOf, type Yard } from './site';
import { hew, U, V, type Cut, type Plane } from './stone';
import { bare, masonry, type Edge } from './walls';

/** A metre from point to point: vaults are far away. */
const GRID = 1;
/** So far from its walls a vault has reached its height. */
const SPAN = 6.5;

/** Where the ceiling is over every point: it springs from the walls and is highest in the middle of a room. */
export class Ceiling {
  readonly w: number;
  readonly d: number;
  /** Metres to the nearest wall, up to SPAN. Below zero: no ceiling. */
  readonly far: Float32Array;

  constructor(private readonly p: Place) {
    const per = CELL / GRID;
    [this.w, this.d] = [p.w * per + 1, p.d * per + 1];
    const { w, d } = this;
    this.far = new Float32Array(w * d).fill(-1);
  }
  *measure(y: Yard): Slices {
    const { p, w, d } = this;
    const per = CELL / GRID;
    const { r } = y;
    const skip = GRID / 0.5;
    const roof = new Uint8Array(p.kind.length);
    for (let c = 0; c < roof.length; c++) roof[c] = p.kind[c] !== VOID && covered(p, c) ? 1 : 0;
    const under = (q: number, o: number): boolean => q >= 0 && o >= 0 && q < p.w && o < p.d && roof[o * p.w + q] === 1;
    for (let k = 0; k < d; k++) for (let i = 0; i < w; i++) {
      const wall = r.wall[k * skip * r.w + i * skip]!;
      if (wall < -1.2) continue;
      const q = Math.floor(i / per);
      const o = Math.floor(k / per);
      const c = r.own[Math.min(r.d - 2, k * skip) * (r.w - 1) + Math.min(r.w - 2, i * skip)]!;
      if (!under(q, o) && !(c >= 0 && roof[c]) && !(i % per === 0 && under(q - 1, o)) && !(k % per === 0 && (under(q, o - 1) || (i % per === 0 && under(q - 1, o - 1))))) continue;
      this.far[k * w + i] = Math.max(0, Math.min(wall, 2.9));
    }
    yield;
    // Beyond three metres the relief knows no distances: go on from there.
    const { far } = this;
    const near = (c: number, e: number, by: number): void => {
      if (far[e]! >= 0 && far[c]! > 2.8 && far[e]! + by < far[c]!) far[c] = far[e]! + by;
    };
    for (let c = 0; c < far.length; c++) if (far[c]! > 2.8) far[c] = 99;
    for (let go = 0; go < 2; go++) {
      for (let k = 1; k < d - 1; k++) {
        for (let i = 1; i < w - 1; i++) {
          const c = k * w + i;
          near(c, c - 1, 1);
          near(c, c - w, 1);
          near(c, c - w - 1, 1.414);
          near(c, c - w + 1, 1.414);
        }
        if (k % 60 === 59) yield;
      }
      for (let k = d - 2; k > 0; k--) {
        for (let i = w - 2; i > 0; i--) {
          const c = k * w + i;
          near(c, c + 1, 1);
          near(c, c + w, 1);
          near(c, c + w + 1, 1.414);
          near(c, c + w - 1, 1.414);
        }
        if (k % 60 === 59) yield;
      }
    }
  }
  /** Metres to the wall, between the points. */
  reach(x: number, z: number): number {
    const [u, v] = [clamp(x / GRID, 0, this.w - 1.001), clamp(z / GRID, 0, this.d - 1.001)];
    const [i, k] = [Math.floor(u), Math.floor(v)];
    const c = k * this.w + i;
    const [s, t] = [u - i, v - k];
    const f = (q: number): number => Math.max(0, this.far[q]!);
    return (f(c) * (1 - s) + f(c + 1) * s) * (1 - t) + (f(c + this.w) * (1 - s) + f(c + this.w + 1) * s) * t;
  }
  /** The vault over a cell, at a point. */
  over(cell: number, x: number, z: number): number {
    return this.of(cell, this.reach(x, z), x, z);
  }
  of(cell: number, far: number, x: number, z: number): number {
    const { p } = this;
    const h = p.high[cell]!;
    if (cave(p, cell)) return h + 1.5 * ease(0, 5, far) + 2.6 * (hills(x * 0.13, z * 0.13, 511) - 0.35) * ease(0.3, 3, far) + 0.9 * (hills(x * 0.41, z * 0.41, 512) - 0.5);
    return h + (p.room[cell]! >= 0 && !roofedAt(p, cell) ? rise(far, SPAN, 2.9) : rise(far, 2.7, 1.5));
  }
}
/** Where the ceiling is nothing but rock. */
const cave = (p: Place, c: number): boolean => {
  const land = BiomeRegistry[p.zone[c] ? p.from! : p.biome];
  return land.kin === 'woods' && !land.open;
};
/** A pointed curve: steep at the wall, flat above the middle. */
const rise = (far: number, span: number, tall: number): number => {
  const t = 1 - clamp(far / span, 0, 1);
  return tall * Math.sqrt(Math.max(0, 1 - t * t * (0.35 + 0.65 * t)));
};

const plane: Plane = { ox: 0, oy: 0, oz: 0, ux: 0, uy: 0, uz: 0, vx: 0, vy: 0, vz: 0 };
const cut: Cut = { out: 0, tu: 0, tv: 0, bevel: 0.04, sink: 0.1, edge: 0.7, foot: 0.4 };

/** Everything above the crest of the walls, for whoever stands in a hall: the walls go on, and a ribbed vault closes them. */
export function* vaults(y: Yard, first: number): Slices {
  const { p, r, masses } = y;
  const inside = (c: number): boolean => covered(p, c);
  let any = false;
  for (let c = 0; c < p.kind.length && !any; c++) any = p.kind[c] !== VOID && inside(c);
  if (!any) return;
  const top = new Ceiling(p);
  yield* top.measure(y);
  const steps = new Map<Craft, Steps>();
  let id = first;
  let work = 0;
  for (const l of r.lines) {
    if (l.kind !== 'wall') continue;
    for (const run of runsOf(p, l, false, id)) {
      id = run.id + 1;
      if (!inside(run.cell[0]!)) continue;
      const craft = y.craft(zoneOf(p, run.cell[0]!));
      let s = steps.get(craft);
      if (!s) steps.set(craft, (s = new Steps(-40, 70, craft.course[1] * 1.1, craft.course[1] * 1.8, p.seed + 4)));
      const lo: Edge = (q) => {
        const e = along(run, q);
        return gridHeight(p, run.cell[e.j]!, e.x + e.nx * 0.1, e.z + e.nz * 0.1) + (run.pit ? 0 : liftAt(p, e.x + e.nx * 0.3, e.z + e.nz * 0.3)) + (run.pit ? p.deep : 0) + CAP - 0.05;
      };
      const hi: Edge = (q) => {
        const e = along(run, q);
        return top.over(run.cell[e.j]!, e.x + e.nx * 0.2, e.z + e.nz * 0.2) + 0.25;
      };
      if (bare(p, run)) yield* crag(y, run, { lo, hi, out: (yy, q) => -0.3 + 0.5 * hills(q * 0.4 + run.id, yy * 0.3, 421) + 0.1 * Math.max(0, yy - lo(q)), ao: () => 0.85, size: 1.5, deep: 0.8 });
      else yield* masonry(y, run, { lo, hi, steps: s, long: [craft.stone[1] * 0.9, craft.stone[1] * 1.7], craft, back: 0.05, stands: false });
      if (++work % 3 === 0) yield;
    }
  }

  yield* fronts(y, top, id);

  // The vault itself, looking down. Every cell has its own height; where two differ there is a wall between them.
  const { w, d, far } = top;
  const ids = new Int32Array(w * d).fill(-1);
  const whose = new Array<unknown>(w * d);
  const high = new Float32Array(w * d);
  const per = CELL / GRID;
  const owner = (i: number, k: number): number => {
    const [q, o] = [Math.floor(i / per), Math.floor(k / per)];
    const c = o * p.w + q;
    if (p.kind[c] !== VOID && covered(p, c)) return c;
    // Where the rock has given way: whoever is beside it.
    const [a, b] = [(i % per) * 2 < per - 1 ? -1 : 1, (k % per) * 2 < per - 1 ? -1 : 1];
    for (const [e, f] of [[a, 0], [0, b], [a, b], [-a, 0], [0, -b]] as const) {
      const n = c + e + f * p.w;
      if (q + e >= 0 && o + f >= 0 && q + e < p.w && o + f < p.d && p.kind[n] !== VOID && covered(p, n)) return n;
    }
    return -1;
  };
  let cell = -1;
  let m!: Mass;
  let rock = false;
  const at = (q: number, a: number, b: number, h: number): number => (a < 0 || b < 0 || a >= w || b >= d ? h : top.of(cell, Math.max(0, far[q]!), a * GRID, b * GRID));
  const corner = (a: number, b: number): number => {
    const q = b * w + a;
    const h = top.of(cell, far[q]!, a * GRID, b * GRID);
    if (ids[q]! >= 0 && whose[q] === m && Math.abs(high[q]! - h) < 0.05) return ids[q]!;
    const gx = (at(q + 1, a + 1, b, h) - at(q - 1, a - 1, b, h)) / 2;
    const gz = (at(q + w, a, b + 1, h) - at(q - w, a, b - 1, h)) / 2;
    const s = 1 / Math.sqrt(1 + gx * gx + gz * gz);
    m.built = rock ? 0 : 1;
    m.rock = rock ? 1 : 0;
    m.seed = 0;
    m.wet = 0.3 * hills(a * 0.3, b * 0.3, 502);
    m.moss = 0;
    m.tint = 0.4;
    whose[q] = m;
    high[q] = h;
    return (ids[q] = m.v(a * GRID, h, b * GRID, gx * s, -s, gz * s, lerp(0.55, 0.85, ease(0, 3, far[q]!))));
  };
  for (let k = 0; k < d - 1; k++) {
    for (let i = 0; i < w - 1; i++) {
      const c = k * w + i;
      if (far[c]! < 0 || far[c + 1]! < 0 || far[c + w]! < 0 || far[c + w + 1]! < 0) continue;
      cell = owner(i, k);
      if (cell < 0) continue;
      const x = (i + 0.5) * GRID;
      const z = (k + 0.5) * GRID;
      m = masses.at(x, z, zoneOf(p, cell), true);
      rock = cave(p, cell);
      const hole = p.breaches.length ? breachAt(p, x, z) : 9;
      // Near a hole it is cut finer, along the line where it has broken.
      if (hole < 0.95) {
        torn(p, m, i * GRID, k * GRID, [top.of(cell, far[c]!, i * GRID, k * GRID), top.of(cell, far[c + 1]!, (i + 1) * GRID, k * GRID), top.of(cell, far[c + w]!, i * GRID, (k + 1) * GRID), top.of(cell, far[c + w + 1]!, (i + 1) * GRID, (k + 1) * GRID)], rock, y.fine > 1 ? 5 : 2);
        continue;
      }
      m.q(corner(i, k), corner(i + 1, k), corner(i + 1, k + 1), corner(i, k + 1));
    }
    if (k % 6 === 5) yield;
  }
  yield* ribs(y, top);
}

/** How thick a vault is where one sees its edge. */
export const THICK = 0.55;
/** One square of a vault beside a hole, or what is left of it, and the broken stone around the hole. `h`: its height in the four corners. */
function torn(p: Place, m: Mass, x0: number, z0: number, h: readonly [number, number, number, number], rock: boolean, finer: number): void {
  const each = GRID / finer;
  // As flat as its big neighbours, so that no light comes in between them.
  const high = (x: number, z: number): number => {
    const [s, t] = [(x - x0) / GRID, (z - z0) / GRID];
    return lerp(lerp(h[0], h[1], s), lerp(h[2], h[3], s), t);
  };
  const [gx, gz] = [(h[1] - h[0] + h[3] - h[2]) / 2 / GRID, (h[2] - h[0] + h[3] - h[1]) / 2 / GRID];
  const l = 1 / Math.hypot(gx, 1, gz);
  const face = (): void => {
    m.built = rock ? 0 : 1;
    m.rock = rock ? 1 : 0;
    m.seed = m.moss = m.wet = 0;
    m.tint = 0.4;
  };
  for (let k = 0; k < finer; k++) for (let i = 0; i < finer; i++) {
    const q = [[i, k], [i + 1, k], [i + 1, k + 1], [i, k + 1]].map(([a, b]) => {
      const [x, z] = [x0 + a! * each, z0 + b! * each];
      return { x, z, open: breachAt(p, x, z) };
    });
    // What of the square lies outside of the hole, and where its edge goes through.
    const left: { x: number; z: number }[] = [];
    const edge: { x: number; z: number }[] = [];
    for (let n = 0; n < 4; n++) {
      const [a, b] = [q[n]!, q[(n + 1) % 4]!];
      if (a.open >= 0) left.push(a);
      if (a.open >= 0 === b.open >= 0) continue;
      const t = a.open / (a.open - b.open);
      const at = { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t) };
      left.push(at);
      edge.push(at);
    }
    if (left.length < 3) continue;
    face();
    const ids = left.map((e) => m.v(e.x, high(e.x, e.z), e.z, gx * l, -l, gz * l, 0.85));
    for (let n = 2; n < ids.length; n++) m.t(ids[0]!, ids[n - 1]!, ids[n]!);
    if (edge.length !== 2) continue;
    let [a, b] = [edge[0]!, edge[1]!];
    // It looks into the hole, where the numbers fall.
    let [nx, nz] = [b.z - a.z, a.x - b.x];
    const s = Math.hypot(nx, nz);
    if (s < 1e-4) continue;
    [nx, nz] = [nx / s, nz / s];
    const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    if (breachAt(p, mid.x + nx * 0.1, mid.z + nz * 0.1) > breachAt(p, mid.x - nx * 0.1, mid.z - nz * 0.1)) [nx, nz, a, b] = [-nx, -nz, b, a];
    m.built = 0;
    m.rock = 1;
    m.tint = 0.62;
    const tall = (e: { x: number; z: number }): number => high(e.x, e.z) + THICK * (0.75 + 0.5 * hills(e.x * 1.9, e.z * 1.9, 503));
    m.q(m.v(b.x, high(b.x, b.z), b.z, nx, 0, nz, 0.9, 0.7), m.v(a.x, high(a.x, a.z), a.z, nx, 0, nz, 0.9, 0.7), m.v(a.x, tall(a), a.z, nx, 0, nz, 1), m.v(b.x, tall(b), b.z, nx, 0, nz, 1));
  }
}

/** What stands above an opening, where a low vault meets a higher one or the open sky. */
function* fronts(y: Yard, top: Ceiling, first: number): Slices {
  const { p } = y;
  let id = first;
  const at = (i: number, k: number): number => (i < 0 || k < 0 || i >= p.w || k >= p.d || p.kind[k * p.w + i] === VOID ? -1 : k * p.w + i);
  for (let dir = 0; dir < 4; dir++) {
    const [nx, nz] = [DX[dir]!, DZ[dir]!];
    // Seen from the low side the higher one lies in this direction.
    const faces = (c: number, n: number): boolean => c >= 0 && n >= 0 && covered(p, c) && (!covered(p, n) || p.high[n]! > p.high[c]! + 0.25);
    const [tx, tz] = [nz, -nx];
    for (let k = 0; k < p.d; k++) for (let i = 0; i < p.w; i++) {
      const c = at(i, k);
      if (!faces(c, at(i + nx, k + nz)) || faces(at(i - Math.abs(tx), k - Math.abs(tz)), at(i - Math.abs(tx) + nx, k - Math.abs(tz) + nz))) continue;
      let many = 1;
      while (faces(at(i + Math.abs(tx) * many, k + Math.abs(tz) * many), at(i + Math.abs(tx) * many + nx, k + Math.abs(tz) * many + nz))) many++;
      const forth = tx + tz > 0;
      const run: Run = { x: [], z: [], s: [], cell: [], low: [], long: many * CELL, rock: 0, pit: false, bend0: 0, bend1: 0, ax: nx, az: nz, bx: nx, bz: nz, closed: false, torn: false, id: id++ };
      const [ex, ez] = [(i + (nx > 0 ? 1 : 0)) * CELL, (k + (nz > 0 ? 1 : 0)) * CELL];
      // The walls beside it are not straight: it goes on behind them on both sides.
      const WING = 2;
      run.long += 2 * WING;
      for (let s = 0; s <= run.long; s++) {
        const q = (forth ? s : run.long - s) - WING;
        run.x.push(ex + Math.abs(tx) * q);
        run.z.push(ez + Math.abs(tz) * q);
        run.s.push(s);
        const n = Math.max(0, Math.min(many - 1, Math.floor((q + (forth ? 0.5 : -0.5)) / CELL)));
        run.cell.push(at(i + Math.abs(tx) * n, k + Math.abs(tz) * n));
      }
      const sky = !covered(p, at(i + nx, k + nz));
      // Under the sky a gatehouse stands there (gates.ts).
      if (sky && /^(grove|cliff)$/.test(BiomeRegistry[zoneOf(p, at(i + nx, k + nz)) ? p.from! : p.biome].rim)) continue;
      const craft = y.craft(zoneOf(p, c));
      const lo: Edge = (s) => {
        const e = along(run, s);
        return top.over(run.cell[e.j]!, e.x - nx * 0.4, e.z - nz * 0.4) - 0.04;
      };
      const hi: Edge = (s) => {
        const e = along(run, s);
        if (!sky) {
          // Behind the higher vault, so that no light comes in between the two.
          const next = run.cell[e.j]! + nx + nz * p.w;
          return Math.max(p.high[next]! + 1.4, top.over(next, e.x + nx * 0.4, e.z + nz * 0.4) + 0.3);
        }
        const h = beyondAt(p, e.x - nx * 1.5, e.z - nz * 1.5);
        return Math.max(p.high[c]! + 3.2, h === h ? h + 0.5 : 0);
      };
      if (cave(p, c)) yield* crag(y, run, { lo, hi, out: () => 0.05, ao: () => 0.7, size: 1.5, deep: 0.8 });
      else yield* masonry(y, run, { lo, hi, steps: new Steps(-40, 70, craft.course[1] * 1.1, craft.course[1] * 1.8, p.seed + 4), long: craft.stone, craft, stands: false });
      yield;
    }
  }
}

/** Ribs from every pilaster and corner up and across, until they meet those of the other side. */
function* ribs(y: Yard, top: Ceiling): Slices {
  const { p } = y;
  let work = 0;
  for (const b of p.bays) {
    if ((b.kind !== 'corner-out' && b.kind !== 'corner-in') || b.room < 0) continue;
    const craft = y.craft(b.zone);
    const cell = Math.floor(b.z / CELL + Math.cos(b.turn) * 0.1) * p.w + Math.floor(b.x / CELL + Math.sin(b.turn) * 0.1);
    if (p.kind[cell] === undefined || p.kind[cell] === VOID || !covered(p, cell) || cave(p, cell)) continue;
    const wide = 0.17;
    const [nx, nz] = [Math.sin(b.turn), Math.cos(b.turn)];
    let [px, pz] = [b.x + nx * 0.1, b.z + nz * 0.1];
    let py = top.over(cell, px, pz) - 0.12;
    let was = -1;
    for (let n = 1; n < 22; n++) {
      const [x, z] = [b.x + nx * (0.1 + n * 0.62), b.z + nz * (0.1 + n * 0.62)];
      const q = Math.round(z / GRID) * top.w + Math.round(x / GRID);
      const far = top.far[q] ?? -1;
      // Beyond the middle it belongs to the other side.
      if (far < 0 || far < was - 0.45) break;
      was = Math.max(was, far);
      const here = Math.floor(z / CELL) * p.w + Math.floor(x / CELL);
      if (Math.abs(p.high[here]! - p.high[cell]!) > 0.2 || p.breaches.some((h) => Math.hypot(h.x - x, h.z - z) < h.r + 0.3)) break;
      const h = top.over(cell, x, z) - 0.12;
      const [dx, dy, dz] = [x - px, h - py, z - pz];
      const len = Math.hypot(dx, dy, dz);
      const m = y.masses.at((x + px) / 2, (z + pz) / 2, b.zone, true);
      // Its lower side: u goes along, v across, and out of it down into the hall.
      [plane.ux, plane.uy, plane.uz] = [dx / len, dy / len, dz / len];
      [plane.vx, plane.vy, plane.vz] = [-nz, 0, nx];
      const down = plane.uz * plane.vx - plane.ux * plane.vz;
      if (down > 0) [plane.vx, plane.vz] = [nz, -nx];
      [plane.ox, plane.oy, plane.oz] = [px, py, pz];
      const g = luck(n, Math.round(b.x * 8) + Math.round(b.z * 8) * 977, p.seed);
      [U[0], V[0], U[1], V[1], U[2], V[2], U[3], V[3]] = [0.006, -wide, len - 0.006, -wide, len - 0.006, wide, 0.006, wide];
      cut.out = 0.16 + (g - 0.5) * 0.02;
      cut.tu = cut.tv = 0;
      cut.bevel = 0.07;
      cut.sink = 0.2;
      cut.low = false;
      m.built = 1;
      m.rock = 0;
      m.moss = m.wet = 0;
      m.seed = g * 0.98 + 0.01;
      m.tint = 0.5 * lerp(0.85, 1.15, g);
      void craft;
      hew(m, 4, plane, cut, 0.9);
      [px, py, pz] = [x, h, z];
    }
    if (++work % 12 === 0) yield;
  }
}
export type { Run };
