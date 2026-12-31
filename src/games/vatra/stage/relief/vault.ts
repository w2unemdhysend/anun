import type { Slices } from '../../rendering/slices';
import { BiomeRegistry } from '../../world/biomes/registry';
import { hills, luck } from '../../world/chance';
import { beyondAt, breachAt, covered, roofedAt } from '../../world/beyond';
import { liftAt } from '../../world/ground';
import { gridHeight } from '../../world/outline';
import { CELL, DX, DZ, VOID, type Place, type RoomPlan } from '../../world/plan';
import { CAP } from '../../world/reliefCraft';
import { shaft, wellsOf, face } from '../../rendering/skylightParallax';
import { baysOf, groin, level, rocky, wild, type Bays } from './bays';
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
  readonly bays: (Bays | null)[];
  private readonly rooms: (RoomPlan | undefined)[] = [];

  constructor(private readonly p: Place) {
    this.bays = baysOf(p);
    for (const r of p.rooms) this.rooms[r.id] = r;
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
      if (i === w - 1 && k % 24 === 23) yield;
    }
    yield;
    // Where a wall runs aslant or in a curve its squares would end before it: one more point into the stone, or one would see out there. In a rounded corner the room itself reaches over cells nobody walks on.
    for (let go = 0; go < 4; go++) {
      const was = this.far.slice();
      for (let k = 1; k < d - 1; k++) for (let i = 1; i < w - 1; i++) {
        const c = k * w + i;
        if (was[c]! >= 0) continue;
        const wall = r.wall[k * skip * r.w + i * skip]!;
        if (go && wall < 0) continue;
        if (wall >= 0 && p.kind[Math.min(p.d - 1, Math.floor(k / per)) * p.w + Math.min(p.w - 1, Math.floor(i / per))] !== VOID) continue;
        if (was[c - 1]! >= 0 || was[c + 1]! >= 0 || was[c - w]! >= 0 || was[c + w]! >= 0) this.far[c] = Math.max(0, Math.min(wall, 2.9));
      }
      yield;
    }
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
    const room = p.room[cell]!;
    // Under a gallery or in a low hall it is the vault of the hall all the same. Only in open country is a low roof a tunnel.
    const own = room >= 0 && !(roofedAt(p, cell) && BiomeRegistry[p.zone[cell] ? p.from! : p.biome].open);
    const w = this.raw(cell, x, z);
    const b = own ? this.bays[room] : null;
    let v = w > 0 ? rocky(h, own ? this.rooms[room]!.high : 5.5, far, x, z) : 0;
    if (w < 1) v = lerp(h + (b ? b.tall * groin(b, x, z) : own ? rise(far, SPAN, 2.9) : rise(far, 2.7, 1.5)), v, w);
    const wells = p.breaches.length ? wellsOf(p) : [];
    for (let i = 0; i < wells.length; i++) {
      const k = level(p.breaches[i]!, x, z);
      if (k > 0) v = lerp(v, wells[i]!.y, k);
    }
    return v;
  }
  /** Whether somewhere along the side between two cells the vault of the second, which lies in the direction nx, nz, is higher than that of the first. */
  above(c: number, n: number, nx: number, nz: number): boolean {
    const { p } = this;
    const more = p.high[n]! - p.high[c]!;
    if (Math.abs(more) > 4.5) return more > 0;
    if (p.room[c] === p.room[n] && p.zone[c] === p.zone[n] && !more) return false;
    const [x, z] = [((c % p.w) + 0.5 + nx * 0.5) * CELL, (Math.floor(c / p.w) + 0.5 + nz * 0.5) * CELL];
    for (let s = -2; s <= 2; s++) if (this.over(n, x + nz * s, z - nx * s) > this.over(c, x + nz * s, z - nx * s) + 0.1) return true;
    return false;
  }
  /** How much of the vault is bare rock, 0 to 1. */
  raw(cell: number, x: number, z: number): number {
    if (cave(this.p, cell)) return 1;
    const room = this.p.room[cell]!;
    return room >= 0 ? wild(this.rooms[room], x, z) : 0;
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
        // Its stones end in straight lines and an arch does not: they go on behind it, where nobody looks.
        return top.over(run.cell[e.j]!, e.x + e.nx * 0.2, e.z + e.nz * 0.2) + (top.bays[p.room[run.cell[e.j]!]!] ? 1.2 : 0.4);
      };
      // A column of rock is as high as its middle asks for. Where the next cell lies higher it goes on up to the vault of that one, or there would be a hole above it.
      const half = craft.crag.wide[1] * (y.fine < 2 ? 1.3 : 0.76) + 0.1;
      const rock: Edge = (q) => Math.max(hi(q), hi(Math.max(0, q - half)), hi(Math.min(run.long, q + half)));
      if (bare(p, run)) yield* crag(y, run, { lo, hi: rock, out: (yy, q) => -0.3 + 0.5 * hills(q * 0.4 + run.id, yy * 0.3, 421) + 0.1 * Math.max(0, yy - lo(q)), ao: () => 0.85, size: 1.5, deep: 0.8, hangs: true });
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
    // Where the rock has given way: whose ground it is there, or whoever is beside it.
    const own = r.own[(k * (GRID / 0.5) + 1) * (r.w - 1) + i * (GRID / 0.5) + 1]!;
    if (own >= 0 && p.kind[own] !== VOID && covered(p, own)) return own;
    const [a, b] = [(i % per) * 2 < per - 1 ? -1 : 1, (k % per) * 2 < per - 1 ? -1 : 1];
    for (const [e, f] of [[a, 0], [0, b], [a, b], [-a, 0], [0, -b]] as const) {
      const n = c + e + f * p.w;
      if (q + e >= 0 && o + f >= 0 && q + e < p.w && o + f < p.d && p.kind[n] !== VOID && covered(p, n)) return n;
    }
    return -1;
  };
  let [cell, laid] = [-1, 0];
  /** Whose vault each square is part of. */
  const whom = new Int32Array(w * d).fill(-1);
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
    const raw = top.raw(cell, a * GRID, b * GRID);
    const bays = raw < 1 && p.room[cell]! >= 0 ? top.bays[p.room[cell]!] : null;
    m.built = 1 - raw;
    m.rock = raw;
    m.seed = 0;
    m.wet = 0.3 * hills(a * 0.3, b * 0.3, 502);
    m.moss = 0;
    m.tint = 0.4;
    whose[q] = m;
    high[q] = h;
    return (ids[q] = m.v(a * GRID, h, b * GRID, gx * s, -s, gz * s, bays ? lerp(0.5, 0.95, (h - bays.low) / bays.tall) : lerp(0.55, 0.85, ease(0, 3, far[q]!))));
  };
  for (let k = 0; k < d - 1; k++) {
    for (let i = 0; i < w - 1; i++) {
      const c = k * w + i;
      if (i === w - 2 && k % 6 === 5) yield;
      if (far[c]! < 0 || far[c + 1]! < 0 || far[c + w]! < 0 || far[c + w + 1]! < 0) continue;
      if (++laid % 60 === 0) yield;
      cell = owner(i, k);
      if (cell < 0) continue;
      whom[c] = cell;
      const x = (i + 0.5) * GRID;
      const z = (k + 0.5) * GRID;
      m = masses.at(x, z, zoneOf(p, cell), true);
      rock = top.raw(cell, x, z) > 0.5;
      const hole = p.breaches.length ? breachAt(p, x, z) : 9;
      // Near a hole it is cut finer, along the line where it has broken.
      if (hole < 0.95) {
        torn(p, m, i * GRID, k * GRID, [top.of(cell, far[c]!, i * GRID, k * GRID), top.of(cell, far[c + 1]!, (i + 1) * GRID, k * GRID), top.of(cell, far[c + w]!, i * GRID, (k + 1) * GRID), top.of(cell, far[c + w + 1]!, (i + 1) * GRID, (k + 1) * GRID)], rock, y.fine > 1 ? 5 : 2);
        continue;
      }
      // Two triangles meet where two arches do, so that the edge between them is a line.
      const bays = p.room[cell]! >= 0 ? top.bays[p.room[cell]!] : null;
      if (bays && across(bays, x, z)) m.q(corner(i + 1, k), corner(i + 1, k + 1), corner(i, k + 1), corner(i, k));
      else m.q(corner(i, k), corner(i + 1, k), corner(i + 1, k + 1), corner(i, k + 1));
    }
  }
  // In a rounded corner the vault of a hall and that of a tunnel meet beside the line on which the opening between them stands: there the step from one to the other is closed as well.
  const empty = (i: number, k: number): boolean => p.kind[Math.floor(k / per) * p.w + Math.floor(i / per)] === VOID;
  for (let k = 0; k < d - 1; k++) {
    for (let i = 0; i < w - 1; i++) {
      const c = k * w + i;
      if (whom[c]! < 0) continue;
      for (const [e, f] of [[1, 0], [0, 1]] as const) {
        const n = whom[c + e + f * w]!;
        if (n < 0 || n === whom[c] || !(empty(i, k) || empty(i + e, k + f))) continue;
        const [x0, z0, x1, z1] = [(i + e) * GRID, (k + f) * GRID, (i + 1) * GRID, (k + 1) * GRID];
        const height = (cell: number, a: number, b: number): number => top.of(cell, far[b * w + a]!, a * GRID, b * GRID);
        const [a0, a1, b0, b1] = [height(whom[c]!, i + e, k + f), height(whom[c]!, i + 1, k + 1), height(n, i + e, k + f), height(n, i + 1, k + 1)];
        if (Math.max(Math.abs(a0 - b0), Math.abs(a1 - b1)) < 0.03) continue;
        // It looks towards the higher one.
        const s = a0 + a1 > b0 + b1 ? -1 : 1;
        m = masses.at(x0, z0, zoneOf(p, n), true);
        const raw = top.raw(n, x0, z0);
        m.built = 1 - raw;
        m.rock = raw;
        m.seed = m.wet = m.moss = 0;
        m.tint = 0.4;
        const at = (x: number, h: number, z: number): number => m.v(x, h, z, e * s, 0, f * s, 0.6);
        const [p0, p1, q0, q1] = [at(x0, Math.min(a0, b0), z0), at(x1, Math.min(a1, b1), z1), at(x0, Math.max(a0, b0), z0), at(x1, Math.max(a1, b1), z1)];
        if (e * s > 0 || f * s < 0) m.q(p1, p0, q0, q1);
        else m.q(p0, p1, q1, q0);
      }
    }
    if (k % 24 === 23) yield;
  }
  yield* ribs(y, top);
  yield* groins(y, top);
  yield* arches(y, top);
  // Over every hole a shaft goes up. Weak machines see a piece of sky there.
  if (y.fine > 0) for (const [i, b] of p.breaches.entries()) {
    const c = Math.floor(b.z / CELL) * p.w + Math.floor(b.x / CELL);
    yield* shaft(p, b, wellsOf(p)[i]!, masses.at(b.x, b.z, zoneOf(p, c), true), top.raw(c, b.x, b.z) > 0.5, (x, z) => top.over(c, x, z), y.fine);
    yield;
  }
}

/** Whether the edge between two arches runs from one corner of a square to the other the second way. */
const across = (b: Bays, x: number, z: number): boolean => {
  const half = (list: readonly number[], u: number): boolean => {
    let i = 0;
    while (i < list.length - 2 && u >= list[i + 1]!) i++;
    return u - list[i]! > (list[i + 1]! - list[i]!) / 2;
  };
  return half(b.x, x - b.x0) !== half(b.z, z - b.z0);
};

/** Ribs along the lines of a high vault and across each of its bays, a carved stone where they meet, and one that hangs where no column carries them. */
function* groins(y: Yard, top: Ceiling): Slices {
  const { p } = y;
  for (const b of top.bays) {
    if (!b) continue;
    const wide = 0.14 + 0.011 * b.room.high;
    const step = y.fine > 2 ? 0.45 : y.fine > 1 ? 0.62 : 1.15;
    const id = b.room.id;
    /** What of a straight way lies under this vault, and is whole. */
    const draw = (ax: number, az: number, bx: number, bz: number, size: number, half = false): void => {
      const n = Math.max(2, Math.round(Math.hypot(bx - ax, bz - az) / step));
      let way: number[] = [];
      const done = (): void => {
        if (way.length > 5) rib(y, way, bx - ax, bz - az, size);
        way = [];
      };
      for (let j = 0; j <= n; j++) {
        // Steep where it springs, at both ends or at one: there its stones lie closer.
        const t = half ? (j / n) ** 2 : 0.5 - 0.5 * Math.cos((j / n) * Math.PI);
        const [x, z] = [b.x0 + lerp(ax, bx, t), b.z0 + lerp(az, bz, t)];
        const c = Math.floor(clamp(z, b.z0 + 0.01, b.z0 + b.room.d * CELL - 0.01) / CELL) * p.w + Math.floor(clamp(x, b.x0 + 0.01, b.x0 + b.room.w * CELL - 0.01) / CELL);
        const far = top.far[Math.round(z / GRID) * top.w + Math.round(x / GRID)] ?? -1;
        if (p.room[c] !== id || far < 0 || top.raw(c, x, z) > 0.5 || (p.breaches.length && breachAt(p, x, z) < wide + 0.3)) done();
        else way.push(x, top.of(c, far, x, z) - 0.01, z);
      }
      done();
    };
    const free = (u: number, v: number, r: number): boolean => {
      const [x, z] = [b.x0 + u, b.z0 + v];
      const c = Math.floor(z / CELL) * p.w + Math.floor(x / CELL);
      return p.room[c] === id && top.reach(x, z) > r && top.raw(c, x, z) < 0.5 && !p.breaches.some((h) => Math.hypot(h.x - x, h.z - z) < h.r + 2.4);
    };
    for (let k = 0; k < b.z.length - 1; k++) {
      for (let i = 0; i < b.x.length - 1; i++) {
        const [x0, x1, z0, z1] = [b.x[i]!, b.x[i + 1]!, b.z[k]!, b.z[k + 1]!];
        if (i) draw(x0, z0, x0, z1, wide * 1.12);
        if (k) draw(x0, z0, x1, z0, wide * 1.12);
        const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
        for (const [u, v] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as const) draw(u, v, mx, mz, wide, true);
        yield;
        if (free(mx, mz, 0.6)) boss(y, b.x0 + mx, b.low + b.tall, b.z0 + mz, wide * 2.3, 0.42);
        // A pendant: it hangs lower than the ribs that end in it.
        if (i && k && !b.held[k * b.x.length + i] && free(x0, z0, 0.6)) boss(y, b.x0 + x0, b.low + b.tall * 0.36 + 0.1, b.z0 + z0, wide * 2.5, 1.15);
        yield;
      }
    }
  }
}

/** In a way an arch goes from every pier across to the other side, under its vault. */
export function* arches(y: Yard, top: Ceiling): Slices<number> {
  const { p } = y;
  const STEP = y.fine > 1 ? 0.35 : 0.7;
  const done: { x: number; z: number }[] = [];
  let many = 0;
  for (const b of p.bays) {
    if (b.kind !== 'pier' || b.room >= 0) continue;
    const [nx, nz] = [Math.sin(b.turn), Math.cos(b.turn)];
    const c = Math.floor((b.z + nz) / CELL) * p.w + Math.floor((b.x + nx) / CELL);
    if (p.kind[c] === undefined || p.kind[c] === VOID || !covered(p, c) || cave(p, c)) continue;
    // From the pier on the other side it has been drawn already.
    if (done.some((e) => Math.hypot(e.x - b.x, e.z - b.z) < 1.3)) continue;
    const way: number[] = [];
    let end = 0;
    for (let s = 0; s < 10 && !end; s += STEP) {
      const [x, z] = [b.x + nx * s, b.z + nz * s];
      const e = Math.floor(z / CELL) * p.w + Math.floor(x / CELL);
      const far = top.reach(x, z);
      if (s > 1.6 && far < 0.12) end = s;
      // Only where one vault goes from side to side.
      else if (s > 0.5 && (p.kind[e] === VOID || p.room[e] !== p.room[c] || Math.abs(p.high[e]! - p.high[c]!) > 0.3)) break;
      way.push(x, top.of(c, far, x, z) - 0.01, z);
    }
    yield;
    if (!end) continue;
    done.push({ x: b.x + nx * end, z: b.z + nz * end });
    rib(y, way, nx, nz, 0.2);
    many++;
    yield;
  }
  return many;
}

/** Stones one behind the other along a way under a vault: x, y, z of every joint. hx, hz: where it goes. */
function rib(y: Yard, way: readonly number[], hx: number, hz: number, wide: number): void {
  const n = way.length / 3;
  const long = Math.hypot(hx, hz);
  const [dx, dz] = [hx / long, hz / long];
  const deep = wide * 1.55;
  const shape: readonly (readonly [number, number])[] = y.fine > 1 ? [[-wide, -0.12], [-wide, wide * 0.45], [-wide * 0.42, deep], [wide * 0.42, deep], [wide, wide * 0.45], [wide, -0.12]] : [[-wide, -0.12], [-wide * 0.7, deep], [wide * 0.7, deep], [wide, -0.12]];
  /** A corner of the profile at a joint, and which way is out there. */
  const at = (j: number, a: number, d: number): [number, number, number] => {
    const [o, e] = [Math.max(0, j - 1) * 3, Math.min(n - 1, j + 1) * 3];
    const [u, v] = [Math.hypot(way[e]! - way[o]!, way[e + 2]! - way[o + 2]!), way[e + 1]! - way[o + 1]!];
    const l = Math.hypot(u, v) || 1;
    const [c, s] = [u / l, v / l];
    return [way[j * 3]! - dz * a + s * dx * d, way[j * 3 + 1]! - c * d, way[j * 3 + 2]! + dx * a + s * dz * d];
  };
  for (let j = 0; j < n - 1; j++) {
    const [x, h, z] = [way[j * 3]!, way[j * 3 + 1]!, way[j * 3 + 2]!];
    const cell = Math.floor(z / CELL) * y.p.w + Math.floor(x / CELL);
    const m = y.masses.at(x, z, zoneOf(y.p, y.p.kind[cell] === undefined || y.p.kind[cell] === VOID ? Math.floor((z - 0.1) / CELL) * y.p.w + Math.floor((x - 0.1) / CELL) : cell), true);
    const g = luck(Math.round(x * 6), Math.round(z * 6) + Math.round(h * 5) * 7, y.p.seed);
    m.built = 1;
    m.rock = m.moss = m.wet = 0;
    m.seed = g * 0.98 + 0.01;
    m.tint = 0.5 * lerp(0.98, 1.34, g);
    const out = 1 + (g - 0.5) * 0.09;
    for (let i = 0; i < shape.length - 1; i++) {
      const [[a, d], [a2, d2]] = [shape[i]!, shape[i + 1]!];
      const c = [at(j, a, d * out), at(j + 1, a, d * out), at(j + 1, a2, d2 * out), at(j, a2, d2 * out)] as const;
      const mid = at(j, 0, 0);
      const end = at(j + 1, 0, 0);
      let nx = (c[1][1] - c[0][1]) * (c[3][2] - c[0][2]) - (c[1][2] - c[0][2]) * (c[3][1] - c[0][1]);
      let ny = (c[1][2] - c[0][2]) * (c[3][0] - c[0][0]) - (c[1][0] - c[0][0]) * (c[3][2] - c[0][2]);
      let nz = (c[1][0] - c[0][0]) * (c[3][1] - c[0][1]) - (c[1][1] - c[0][1]) * (c[3][0] - c[0][0]);
      const l = Math.hypot(nx, ny, nz);
      if (l < 1e-7) continue;
      const [px, py, pz] = [0, 1, 2].map((k) => (c[0][k]! + c[1][k]! + c[2][k]! + c[3][k]!) / 4 - (mid[k]! + end[k]!) / 2) as [number, number, number];
      const s = nx * px + ny * py + nz * pz < 0 ? -1 : 1;
      [nx, ny, nz] = [(nx / l) * s, (ny / l) * s, (nz / l) * s];
      face(m, c, nx, ny, nz, i === 0 || i === shape.length - 2 ? 0.72 : 0.97, 0.45);
    }
  }
}

/** A turned stone with leaves cut into it, whose lower end is `long` metres under y. */
function boss(y: Yard, x: number, h: number, z: number, r: number, long: number): void {
  const sides = y.fine > 1 ? 16 : 8;
  const cell = Math.floor(z / CELL) * y.p.w + Math.floor(x / CELL);
  const m = y.masses.at(x, z, zoneOf(y.p, cell), true);
  const g = luck(Math.round(x), Math.round(z), y.p.seed + 5);
  m.built = 1;
  m.rock = m.moss = m.wet = 0;
  m.seed = g * 0.98 + 0.01;
  m.tint = 0.5 * lerp(1.05, 1.3, g);
  const rings: readonly (readonly [number, number, number])[] = long > 0.8
    ? [[-0.25, 0.95, 0], [-0.08, 1.05, 0.05], [0.08, 1.05, 0.05], [0.14, 0.82, 0], [0.42, 0.78, 0.1], [0.62, 0.92, 0.16], [0.8, 0.6, 0.12], [0.86, 0.36, 0], [0.95, 0.4, 0], [1, 0.05, 0]]
    : [[-0.2, 0.9, 0], [0.35, 1.05, 0.12], [0.6, 1, 0.16], [0.72, 0.66, 0.05], [0.78, 0.42, 0], [1, 0.32, 0], [1.02, 0.02, 0]];
  const at = (n: number, i: number): [number, number, number] => {
    const [d, w, lobes] = rings[n]!;
    const a = (i / sides) * Math.PI * 2;
    const q = r * w * (1 + lobes * Math.cos(a * (sides / 2)));
    return [x + Math.cos(a) * q, h + 0.12 - d * long, z + Math.sin(a) * q];
  };
  for (let n = 1; n < rings.length; n++) for (let i = 0; i < sides; i++) {
    const c = [at(n - 1, i), at(n - 1, i + 1), at(n, i + 1), at(n, i)] as const;
    const a = ((i + 0.5) / sides) * Math.PI * 2;
    const [w0, w1] = [rings[n - 1]![1] * r, rings[n]![1] * r];
    const drop = (rings[n]![0] - rings[n - 1]![0]) * long;
    const l = Math.hypot(drop, w0 - w1) || 1;
    face(m, c, (Math.cos(a) * drop) / l, -(w0 - w1) / l, (Math.sin(a) * drop) / l, n < 2 ? 0.6 : 0.95, 0.5);
  }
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
    const [tx, tz] = [nz, -nx];
    const faces = (c: number, n: number): boolean => c >= 0 && n >= 0 && covered(p, c) && (!covered(p, n) || top.above(c, n, nx, nz));
    for (let k = 0; k < p.d; k++) for (let i = 0; i < p.w; i++) {
      if (!i && k % 8 === 7) yield;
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
          return Math.max(p.high[next]! + 1.4, top.over(next, e.x + nx * 0.4, e.z + nz * 0.4) + 1.3);
        }
        const h = beyondAt(p, e.x - nx * 1.5, e.z - nz * 1.5);
        return Math.max(p.high[c]! + 3.2, h === h ? h + 0.5 : 0);
      };
      // A column of rock is as high as its middle asks for, and the vault behind it rises away from the walls: every column goes up to the highest point within its width.
      const half = craft.crag.wide[1] * (y.fine < 2 ? 1.3 : 0.76) + 0.1;
      const rock: Edge = (s) => Math.max(hi(s), hi(Math.max(0, s - half)), hi(Math.min(run.long, s + half)));
      if (cave(p, c)) {
        yield* crag(y, run, { lo, hi: rock, out: () => 0.05, ao: () => 0.7, size: 1.5, deep: 0.8, hangs: true });
        // The columns lean apart here and there and stand further back than the edge of the higher vault: that one goes on over them as far as a wall behind them, or a steep look would pass between them.
        const BACK = 0.7;
        const m = y.masses.at((run.x[0]! + run.x[run.x.length - 1]!) / 2, (run.z[0]! + run.z[run.z.length - 1]!) / 2, zoneOf(p, c), true);
        m.built = 0;
        m.rock = 1;
        m.seed = m.wet = m.moss = 0;
        m.tint = 0.4;
        let last: readonly number[] | null = null;
        for (let s = 0; s <= run.long; s++) {
          const e = along(run, s);
          const [x, z] = [e.x - nx * BACK, e.z - nz * BACK];
          const h = top.over(run.cell[e.j]! + nx + nz * p.w, e.x + nx * 0.01, e.z + nz * 0.01);
          const next = [m.v(x, top.over(run.cell[e.j]!, x, z) - 0.04, z, nx, 0, nz, 0.35), m.v(x, h, z, nx, 0, nz, 0.35), m.v(x, h, z, 0, -1, 0, 0.35), m.v(e.x, h, e.z, 0, -1, 0, 0.6)];
          if (last) {
            m.f(last[0]!, next[0]!, next[1]!, last[1]!);
            m.f(last[2]!, next[2]!, next[3]!, last[3]!);
          }
          last = next;
        }
      }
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
    if ((b.kind !== 'corner-out' && b.kind !== 'corner-in') || b.room < 0 || top.bays[b.room]) continue;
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
