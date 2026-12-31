import { landAt } from './biomes/registry';
import { LOFT, PIER, TIGHT } from './architecturalPlans';
import { hills, luck } from './chance';
import { CELL, DX, DZ, FLOOR, PIT, RAMP, RISE, VOID, type Place } from './plan';

/**
 * The lines a place is drawn with: walls, rims of pits, steps between two levels. They come from the grid and from the seed, and both the
 * rules (world/reliefCraft.ts) and the picture (stage/relief) are made from the same ones. Middles of cells and the ways between them stay free.
 */
export type Rock = 0 | 1;
export interface Pt {
  x: number;
  z: number;
  /** Into the room, onto firm ground, onto the higher level. */
  nx: number;
  nz: number;
  /** Everything below is about the piece from here to the next point. The cell on the side of n, and the one behind the line, -1 for stone. */
  cell: number;
  low: number;
  rock: Rock;
  /** The line turns sharply here. */
  hard: boolean;
  /** Stands out of the wall: the front of a pilaster, of a pier in a narrow way, a jamb. */
  out?: 'pilaster' | 'pier' | 'jamb';
  /** How far it may be moved from where the grid has it, 0 to 1. */
  free: number;
}
export interface Outline {
  kind: 'wall' | 'pit' | 'step';
  closed: boolean;
  pts: Pt[];
}

/** A line never comes nearer than this to the middle of a cell or to the way from one to the next. */
export const FREE = 1.32;
/** Cells of a round room stay this far inside of its ring, which is made of straight pieces. */
export const RING = 1.5;
const HALF = CELL / 2;

/** Where chance is counted from. The way from one place to the next is the same piece in both. */
export interface Grain {
  seed: number;
  x: number;
  z: number;
}
interface End {
  seed: number;
  i: number;
  k: number;
  w: number;
  d: number;
}
export function grainAt(p: Place, i: number, k: number): Grain {
  for (const e of (p as { ends?: readonly End[] }).ends ?? []) if (i >= e.i - 1 && k >= e.k - 1 && i <= e.i + e.w && k <= e.k + e.d) return { seed: e.seed, x: e.i * CELL, z: e.k * CELL };
  return { seed: p.seed, x: 0, z: 0 };
}

/** How high the ground of a cell is by the grid alone. */
export function gridHeight(p: Place, c: number, x: number, z: number): number {
  const kind = p.kind[c]!;
  if (kind === VOID) return Infinity;
  const base = p.level[c]! * RISE;
  if (kind === PIT) return base - p.deep;
  if (kind !== RAMP) return base;
  const dir = p.dir[c]!;
  const i = c % p.w;
  const k = (c - i) / p.w;
  const u = (dir & 1 ? z / CELL - k : x / CELL - i) * (dir < 2 ? 1 : -1) + (dir < 2 ? 0 : 1);
  return base + RISE * Math.max(0, Math.min(1, u));
}

/** Masonry or bare rock at this point of a cell. */
export function rockAt(p: Place, c: number, x: number, z: number): Rock {
  const i = c % p.w;
  const land = landAt(p, i, (c - i) / p.w);
  const room = p.rooms[p.room[c]!];
  if (room?.style) {
    if (room.style !== 'mixed') return room.style === 'rock' ? 1 : 0;
    const s = room.split;
    return s && (x - s.x) * s.nx + (z - s.z) * s.nz > 0 ? 1 : 0;
  }
  if (land.kin === 'woods' || land.kin === 'wilds') return 1;
  if (land.id !== 'catacombs') return 0;
  const g = grainAt(p, i, (c - i) / p.w);
  return hills((x - g.x) / 17, (z - g.z) / 17, g.seed + 91) > 0.5 ? 1 : 0;
}

interface Unit {
  c: number;
  d: number;
  low: number;
}
interface Chain {
  units: Unit[];
  closed: boolean;
}

/** Edges of cells, one after the other. n of an edge looks into its cell, the next edge is the one with the same cell where there is a choice. */
function chains(p: Place, low: (c: number, d: number) => number): Chain[] {
  const n = p.w * p.d;
  const done = new Uint8Array(n * 4);
  const lows = new Int32Array(n * 4).fill(-2);
  for (let c = 0; c < n; c++) for (let d = 0; d < 4; d++) lows[c * 4 + d] = low(c, d);
  const next = (e: number): number => {
    const c = e >> 2;
    const d = e & 3;
    const r = (d + 1) & 3;
    if (lows[c * 4 + r]! > -2) return c * 4 + r;
    const i = (c % p.w) + DX[r]!;
    const k = Math.floor(c / p.w) + DZ[r]!;
    if (i < 0 || k < 0 || i >= p.w || k >= p.d) return -1;
    const a = k * p.w + i;
    if (lows[a * 4 + d]! > -2) return a * 4 + d;
    const [u, v] = [i + DX[d]!, k + DZ[d]!];
    if (u < 0 || v < 0 || u >= p.w || v >= p.d) return -1;
    const b = (v * p.w + u) * 4 + ((d + 3) & 3);
    return lows[b]! > -2 ? b : -1;
  };
  const first = new Uint8Array(n * 4).fill(1);
  for (let e = 0; e < n * 4; e++) if (lows[e]! > -2) {
    const f = next(e);
    if (f >= 0) first[f] = 0;
  }
  const list: Chain[] = [];
  const follow = (e: number): void => {
    const units: Unit[] = [];
    let at = e;
    while (at >= 0 && !done[at]) {
      done[at] = 1;
      units.push({ c: at >> 2, d: at & 3, low: lows[at]! });
      at = next(at);
    }
    list.push({ units, closed: at === e });
  };
  for (const pass of [1, 0]) for (let e = 0; e < n * 4; e++) if (lows[e]! > -2 && !done[e] && first[e]! >= pass) follow(e);
  return list;
}

/** Where an edge begins, in cells. */
const FROM: readonly (readonly [number, number])[] = [[1, 0], [1, 1], [0, 1], [0, 0]];

/** The nearest point of the ways through the middles of cells, as far as they matter here. */
function spine(p: Place, x: number, z: number, firm: boolean, out: { x: number; z: number; d: number }): void {
  out.d = Infinity;
  const i0 = Math.floor(x / CELL - 0.5);
  const k0 = Math.floor(z / CELL - 0.5);
  for (let k = k0; k <= k0 + 1; k++)
    for (let i = i0; i <= i0 + 1; i++) {
      if (i < 0 || k < 0 || i >= p.w || k >= p.d) continue;
      const c = k * p.w + i;
      const kind = p.kind[c]!;
      if (kind === VOID || (firm && kind === PIT)) continue;
      const mx = (i + 0.5) * CELL;
      const mz = (k + 0.5) * CELL;
      for (let d = 0; d < 5; d++) {
        let [ex, ez] = [mx, mz];
        if (d < 4) {
          const [a, b] = [i + DX[d]!, k + DZ[d]!];
          if (a < 0 || b < 0 || a >= p.w || b >= p.d) continue;
          const q = b * p.w + a;
          if (p.kind[q] === VOID || (firm && p.kind[q] === PIT)) continue;
          ex += DX[d]! * HALF;
          ez += DZ[d]! * HALF;
          if (Math.abs(gridHeight(p, c, ex, ez) - gridHeight(p, q, ex, ez)) > 0.4) continue;
        }
        const [dx, dz] = [ex - mx, ez - mz];
        const t = d < 4 ? Math.max(0, Math.min(1, ((x - mx) * dx + (z - mz) * dz) / (dx * dx + dz * dz))) : 0;
        const far = Math.hypot(mx + dx * t - x, mz + dz * t - z);
        if (far < out.d) {
          out.d = far;
          out.x = mx + dx * t;
          out.z = mz + dz * t;
        }
      }
    }
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** The number of a quarter of a metre. A little aside, so that no corner of the grid lies between two of them: the same piece counts the same wherever it is. */
const near4 = (q: number): number => Math.round(q * 4 + 0.013);
/** How far bare rock comes forward (-) or falls back (+) at a point. */
export function shift(g: Grain, x: number, z: number, n: number, into: number, back: number): number {
  const [u, v] = [x - g.x, z - g.z];
  const t = hills(u * 0.27, v * 0.27, g.seed + n) * 0.62 + hills(u * 0.83, v * 0.83, g.seed + n + 1) * 0.38;
  return mix(-into, back, Math.max(0, Math.min(1, (t - 0.5) * 1.75 + 0.5)));
}

/** All the lines of a place. */
/** Pauses after each of them. */
export function* outline(p: Place): Generator<void, Outline[]> {
  const cell = (c: number, d: number): number => {
    const [i, k] = [(c % p.w) + DX[d]!, Math.floor(c / p.w) + DZ[d]!];
    return i < 0 || k < 0 || i >= p.w || k >= p.d ? -1 : k * p.w + i;
  };
  const straight = !p.rooms.length;
  const made: Outline[] = [];
  const isGate = new Set<number>();
  for (const g of [...p.gates, ...p.pass]) isGate.add(g.k * p.w + g.i);

  /** Rims of pits are torn, whoever laid the floor. Only canals have a bank that somebody built. */
  const rough = (c: number, x: number, z: number): Rock => {
    if (kindNow !== 'pit') return rockAt(p, c, x, z);
    const land = landAt(p, c % p.w, Math.floor(c / p.w));
    return land.pit === 'deep' && land.rim === 'houses' ? 0 : land.pit === 'abyss' && p.room[c]! >= 0 && !torn(p, c, x, z) ? rockAt(p, c, x, z) : 1;
  };
  let kindNow: Outline['kind'] = 'wall';

  /** Around a corner of the grid: 0 where nothing may move. */
  const still = (vi: number, vk: number, kind: Outline['kind']): number => {
    let [lo, hi, gate] = [Infinity, -Infinity, false];
    const round: number[] = [];
    for (const [a, b] of [[0, 0], [-1, 0], [-1, -1], [0, -1]] as const) {
      const [i, k] = [vi + a, vk + b];
      if (i < 0 || k < 0 || i >= p.w || k >= p.d) continue;
      const c = k * p.w + i;
      // Between the two sides of a shaft one kicks from wall to wall: they have to be upright as far as the corner.
      if (isGate.has(c) || shaft(p, c)) gate = true;
      const what = p.kind[c]!;
      if (what === VOID) {
        if (kind === 'step') return 0;
        continue;
      }
      if (what === PIT) {
        if (kind === 'step') return 0;
        // The master of the depth is the rim: its level counts, not its bottom.
        lo = Math.min(lo, p.level[c]! * RISE);
        hi = Math.max(hi, p.level[c]! * RISE);
        continue;
      }
      if (what === RAMP) return 0;
      const h = p.level[c]! * RISE;
      round.push(h);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
    if (gate) return 0;
    // Where the edge of one terrace ends at that of another both have to come to the same point, or there would be no wall between them.
    if (kind === 'step' && new Set(round).size > 2) return 0;
    return kind !== 'step' && hi - lo > 0.1 ? 0 : 1;
  };

  const build = (kind: Outline['kind'], chain: Chain): void => {
    kindNow = kind;
    const { units, closed } = chain;
    const n = units.length;
    const at = (j: number): Unit | undefined => (closed ? units[(j + n) % n] : units[j]);
    const start = (u: Unit): [number, number] => [(u.c % p.w) + FROM[u.d]![0], Math.floor(u.c / p.w) + FROM[u.d]![1]];
    const end = (u: Unit): [number, number] => {
      const [a, b] = start(u);
      return [a - DZ[u.d]!, b + DX[u.d]!];
    };
    // +1: the corner of a room, -1: stone that juts into it.
    const turn = (j: number): number => {
      const [a, b] = [at(j), at(j + 1)];
      if (!a || !b) return 0;
      const q = (b.d - a.d + 4) & 3;
      return q === 1 ? 1 : q === 3 ? -1 : 0;
    };
    const turns = units.map((_, j) => turn(j));
    /** How many edges it is from a corner to the next one. */
    const run = (j: number, way: 1 | -1): number => {
      let len = 1;
      for (let q = way > 0 ? j + 1 : j; len < 9; len++, q += way) {
        const e = way > 0 ? q : q - 1;
        if (!closed && (e < 0 || e >= n)) return len + 4;
        if (turns[(e + n) % n] !== 0) return len;
      }
      return len;
    };
    let pts: Pt[] = [];
    const put = (x: number, z: number, u: Unit, rock: Rock, hard: boolean, free: number, out?: Pt['out']): void => {
      const last = pts.at(-1);
      if (last && Math.hypot(last.x - x, last.z - z) < 0.12) {
        last.free = Math.min(last.free, free);
        last.hard ||= hard;
        last.cell = u.c;
        last.low = u.low;
        last.rock = rock;
        if (out) last.out = out;
        else delete last.out;
        return;
      }
      pts.push({ x, z, nx: 0, nz: 0, cell: u.c, low: u.low, rock, hard, free, ...(out ? { out } : {}) });
    };
    const near = { x: 0, z: 0, d: 0 };
    /** Not too near to where one walks. */
    const keep = (x: number, z: number): [number, number] => {
      for (let go = 0; go < 2; go++) {
        spine(p, x, z, kind !== 'wall', near);
        const far = kind === 'pit' ? FREE + 0.14 : FREE;
        if (near.d >= far || near.d < 1e-6) break;
        x = near.x + ((x - near.x) * far) / near.d;
        z = near.z + ((z - near.z) * far) / near.d;
      }
      return [x, z];
    };
    /** Bare rock is broken into short pieces that come forward and fall back, and masonry leans a little. */
    const tear = (old: Pt[], ring: boolean): Pt[] => {
      const m = old.length;
      const fine: Pt[] = [];
      for (let j = 0; j < m; j++) {
        const q = old[j]!;
        fine.push(q);
        const e = old[(j + 1) % m]!;
        if (!q.rock || (!ring && j === m - 1)) continue;
        const len = Math.hypot(e.x - q.x, e.z - q.z);
        const parts = Math.round(len / (kind === 'pit' ? 0.95 : 1.25));
        for (let w = 1; w < parts; w++) {
          const g = grainAt(p, q.cell % p.w, Math.floor(q.cell / p.w));
          const [bx, bz] = [mix(q.x, e.x, w / parts), mix(q.z, e.z, w / parts)];
          const t = (w + (luck(near4(bx - g.x), near4(bz - g.z), g.seed + 5) - 0.5) * 0.55) / parts;
          fine.push({ ...q, x: mix(q.x, e.x, t), z: mix(q.z, e.z, t), hard: false, free: mix(q.free, e.free, t) });
        }
      }
      normals(fine, ring);
      for (const q of fine) {
        if (!q.free || q.out) continue;
        const g = grainAt(p, q.cell % p.w, Math.floor(q.cell / p.w));
        let off: number;
        if (q.rock) off = shift(g, q.x, q.z, kind === 'wall' ? 11 : kind === 'pit' ? 23 : 37, kind === 'wall' ? 0.6 : 0.8, kind === 'wall' ? 1.2 : 0.8) + (luck(near4((q.x - g.x) * 2), near4((q.z - g.z) * 2), g.seed + 6) - 0.5) * (kind === 'pit' ? 0.5 : 0.3);
        else if (kind === 'wall' && landAt(p, q.cell % p.w, Math.floor(q.cell / p.w)).rim === 'houses') continue;
        else off = (luck(near4((q.x - g.x) / 2), near4((q.z - g.z) / 2), g.seed + 3) - 0.5) * (kind === 'wall' ? 0.22 : 0.1);
        [q.x, q.z] = keep(q.x - q.nx * off * q.free, q.z - q.nz * off * q.free);
      }
      // No folds, and no slivers.
      for (let j = 0; j < fine.length && fine.length > 4; ) {
        const q = fine[j]!;
        const [a, b] = [fine[j - 1] ?? (ring ? fine.at(-1) : undefined), fine[j + 1] ?? (ring ? fine[0] : undefined)];
        if (a && b && q.rock && !q.out && q.free) {
          const [ax, az, bx, bz] = [q.x - a.x, q.z - a.z, b.x - q.x, b.z - q.z];
          const [la, lb] = [Math.hypot(ax, az), Math.hypot(bx, bz)];
          if (la < 0.3 || (Math.min(la, lb) < 0.6 && ax * bx + az * bz < -0.35 * la * lb)) {
            fine.splice(j, 1);
            j = Math.max(0, j - 1);
            continue;
          }
        }
        j++;
      }
      // Between two points, too, a line stays away from where one walks.
      const least = (kind === 'pit' ? FREE + 0.14 : FREE) - 0.1;
      const whole: Pt[] = [];
      fine.forEach((q, j) => {
        whole.push(q);
        const e = fine[j + 1] ?? (ring ? fine[0] : undefined);
        if (!e || kind === 'step' || !(q.free || e.free)) return;
        let [worst, wx, wz] = [least, 0, 0];
        for (const t of [0.25, 0.5, 0.75]) {
          const [x, z] = [mix(q.x, e.x, t), mix(q.z, e.z, t)];
          spine(p, x, z, kind !== 'wall', near);
          if (near.d < worst && near.d > 1e-6) [worst, wx, wz] = [near.d, x, z];
        }
        if (worst < least) {
          const [x, z] = keep(wx, wz);
          if (Math.hypot(x - q.x, z - q.z) > 0.2 && Math.hypot(x - e.x, z - e.z) > 0.2) whole.push({ ...q, x, z, hard: q.hard && !q.rock, free: 1 });
        }
      });
      // A thorn without any width has no inside and no outside: everything behind its tip would count as rock.
      for (let j = 0; j < whole.length && whole.length > 4; ) {
        const q = whole[j]!;
        const [a, b] = [whole[j - 1] ?? (ring ? whole.at(-1) : undefined), whole[j + 1] ?? (ring ? whole[0] : undefined)];
        if (a && b && !q.out && q.free) {
          const [ax, az, bx, bz] = [q.x - a.x, q.z - a.z, b.x - q.x, b.z - q.z];
          if (ax * bx + az * bz < -0.8 * Math.hypot(ax, az) * Math.hypot(bx, bz)) {
            whole.splice(j, 1);
            j = Math.max(0, j - 1);
            continue;
          }
        }
        j++;
      }
      return whole.map((q) => (q.out ? q : { ...q }));
    };
    const cuts = units.map((u, j) => {
      const t = turns[j]!;
      const [vi, vk] = end(u);
      const calm = still(vi, vk, kind);
      if (!t || !calm || straight) return { cut: 0, arc: 0 };
      const next = at(j + 1)!;
      const [a, b] = [run(j, -1), run(j, 1)];
      const zig = (a === 1 && turn(j - 1) === -t) || (b === 1 && turn(j + 1) === -t);
      const land = landAt(p, u.c % p.w, Math.floor(u.c / p.w));
      const [x, z] = [vi * CELL, vk * CELL];
      const rock = rough(u.c, x, z);
      const houses = land.rim === 'houses' && kind === 'wall';
      const g = grainAt(p, vi, vk);
      const chance = luck(near4((x - g.x) / 4), near4((z - g.z) / 4), g.seed + 7);
      const most = Math.min(a, b) * HALF;
      if (zig && !houses) return { cut: HALF, arc: 0 };
      if (rock) return { cut: Math.min(most, mix(1.2, 2, chance)), arc: t > 0 ? 2 : 1 };
      if (houses) return { cut: 0, arc: 0 };
      const room = p.rooms[p.room[u.c]!];
      const other = p.rooms[p.room[next.c]!];
      if (room !== other && t < 0) return { cut: 0, arc: 0 };
      if (kind !== 'wall') return { cut: t > 0 ? 0.9 : 0.4, arc: 0 };
      if (t < 0) return { cut: 0.35, arc: 0 };
      const how = room?.corners ?? 'square';
      if (how === 'round') return { cut: Math.min(most > HALF ? CELL : HALF, a > 1 && b > 1 ? CELL : HALF), arc: 3 };
      return { cut: how === 'cut' ? Math.min(most, 1.9) : 0.1, arc: 0 };
    });
    for (let j = 0; j < n; j++) {
      const u = units[j]!;
      const [si, sk] = start(u);
      const [ei, ek] = end(u);
      const [tx, tz] = [-DZ[u.d]!, DX[u.d]!];
      const [nx, nz] = [-tz, tx];
      const from = closed || j ? cuts[(j - 1 + n) % n]! : { cut: 0, arc: 0 };
      const to = cuts[j]!;
      const [a0, a1] = straight ? [0, 0] : [still(si, sk, kind), still(ei, ek, kind)];
      const land = landAt(p, u.c % p.w, Math.floor(u.c / p.w));
      const houses = land.rim === 'houses' && kind === 'wall';
      const [x0, z0] = [si * CELL, sk * CELL];
      if (!closed && j === 0) {
        // The end of a rim goes on into the wall.
        const q = into(si, sk, tx, tz, -1);
        if (q) put(x0 + q[0], z0 + q[1], u, 1, false, 0);
        put(x0, z0, u, rough(u.c, x0, z0), true, a0);
      } else if (closed && j === 0 && turns[n - 1] === 0) {
        put(x0, z0, u, rough(u.c, x0, z0), false, a0);
      }
      // Along the edge.
      if (!straight)
        for (const m of [1, 2, 3]) {
          if (m < from.cut + 0.35 || m > CELL - to.cut - 0.35) continue;
          const [x1, z1] = [x0 + tx * m, z0 + tz * m];
          const rock = rough(u.c, x1, z1);
          const before = rough(u.c, x1 - tx, z1 - tz);
          if (rock || before) put(x1, z1, u, rock, rock !== before, Math.min(1, 2 * mix(a0, a1, m / CELL)));
        }
      // Its end.
      const t = turns[j]!;
      const v = at(j + 1);
      const [x, z] = [ei * CELL, ek * CELL];
      const rock = rough((v ?? u).c, x, z);
      if (!v) {
        put(x, z, u, rock, true, a1);
        const q = into(ei, ek, tx, tz, 1);
        if (q) {
          pts.at(-1)!.rock = 1;
          put(x + q[0], z + q[1], u, 1, false, 0);
        }
        continue;
      }
      if (!t) {
        // The curve of a wide corner begins or ends right here.
        if ((closed || j) && from.cut > 3.4) continue;
        if (cuts[(j + 1) % n]!.cut > 3.4 && (closed || j + 1 < n)) continue;
        const long = run(j, 1) + run(j, -1) - 1;
        const room = p.rooms[p.room[u.c]!];
        const pilaster = kind === 'wall' && !straight && !rock && !rough(u.c, x - tx, z - tz) && land.kin === 'halls' && room && v.c !== u.c && p.room[v.c] === p.room[u.c] && long >= 3 && (ei + ek) % 2 === 0 && a1 > 0 && room.kind !== 'side' && !near2(p, room, x, z);
        if (pilaster) {
          put(x - tx * 0.55, z - tz * 0.55, u, 0, true, 0);
          put(x - tx * 0.55 + nx * 0.36, z - tz * 0.55 + nz * 0.36, u, 0, true, 0, 'pilaster');
          put(x + tx * 0.55 + nx * 0.36, z + tz * 0.55 + nz * 0.36, v, 0, true, 0);
          put(x + tx * 0.55, z + tz * 0.55, v, 0, true, 0);
        } else if (kind === 'wall' && !straight && !rock && !rough(u.c, x - tx, z - tz) && a1 > 0 && v.c !== u.c && tight(p, u.c) && tight(p, v.c)) {
          const [w, deep] = [PIER / 2, TIGHT.pier];
          put(x - tx * w, z - tz * w, u, 0, true, 0);
          put(x - tx * w + nx * deep, z - tz * w + nz * deep, u, 0, true, 0, 'pier');
          put(x + tx * w + nx * deep, z + tz * w + nz * deep, v, 0, true, 0);
          put(x + tx * w, z + tz * w, v, 0, true, 0);
        } else put(x, z, v, rock, !straight && !rock && !houses, a1);
        continue;
      }
      const [ux, uz] = [-DZ[v.d]!, DX[v.d]!];
      const { cut, arc } = to;
      const door = kind === 'wall' && t < 0 && !straight && !rock && !houses && a1 > 0 && (p.room[u.c]! < 0) !== (p.room[v.c]! < 0);
      if (door && p.room[u.c]! >= 0) {
        // A jamb: the wall of the room goes on a little, then back along the way.
        put(x + tx * 0.62, z + tz * 0.62, v, 0, true, 0, 'jamb');
        put(x + tx * 0.62 + ux * 1.3, z + tz * 0.62 + uz * 1.3, v, 0, true, 0);
        put(x + ux * 1.3, z + uz * 1.3, v, 0, true, 0);
      } else if (door) {
        put(x - tx * 1.3, z - tz * 1.3, u, 0, true, 0);
        put(x - tx * 1.3 - ux * 0.62, z - tz * 1.3 - uz * 0.62, u, 0, true, 0, 'jamb');
        put(x - ux * 0.62, z - uz * 0.62, v, 0, true, 0);
      } else if (!cut) put(x, z, v, rock, true, a1);
      else {
        const [ax, az, bx, bz] = [x - tx * cut, z - tz * cut, x + ux * cut, z + uz * cut];
        put(ax, az, u, rock, !rock, a1);
        for (let q = 1; q <= arc; q++) {
          const w = q / (arc + 1);
          // Between both a curve that touches the walls.
          const [e, f, h] = [(1 - w) * (1 - w), 2 * w * (1 - w), w * w];
          put(ax * e + mix(x, (ax + bx) / 2, 0.12) * f + bx * h, az * e + mix(z, (az + bz) / 2, 0.12) * f + bz * h, w < 0.5 ? u : v, rock, !rock, a1);
        }
        put(bx, bz, v, rock, !rock, a1);
      }
    }
    if (closed && pts.length > 2 && Math.hypot(pts[0]!.x - pts.at(-1)!.x, pts[0]!.z - pts.at(-1)!.z) < 0.12) pts.pop();
    if (pts.length < 2) return;
    if (kind === 'wall' && !straight) rounds(p, pts, closed);
    if (!straight) pts = tear(pts, closed);
    normals(pts, closed);
    made.push({ kind, closed, pts });
  };
  /** Which way a rim goes on inside of the wall where it ends. */
  const into = (vi: number, vk: number, tx: number, tz: number, way: number): [number, number] | null => {
    let [x, z, n] = [0, 0, 0];
    for (const [a, b] of [[0, 0], [-1, 0], [0, -1], [-1, -1]] as const) {
      const [i, k] = [vi + a, vk + b];
      if (i >= 0 && k >= 0 && i < p.w && k < p.d && p.kind[k * p.w + i] !== VOID) continue;
      x += a + 0.5;
      z += b + 0.5;
      n++;
    }
    if (!n) return null;
    const l = Math.hypot(x, z);
    return l < 0.1 ? [tx * way * 2.4, tz * way * 2.4] : [(x / l) * 2.4, (z / l) * 2.4];
  };

  for (const c of chains(p, (c, d) => {
    if (p.kind[c] === VOID) return -2;
    const q = cell(c, d);
    return q < 0 || p.kind[q] === VOID ? -1 : -2;
  })) {
    build('wall', c);
    yield;
  }
  for (const c of chains(p, (c, d) => {
    const kind = p.kind[c]!;
    if (kind === VOID || kind === PIT) return -2;
    const q = cell(c, d);
    return q >= 0 && p.kind[q] === PIT ? q : -2;
  })) {
    build('pit', c);
    yield;
  }
  for (const c of chains(p, (c, d) => {
    const kind = p.kind[c]!;
    if (kind === VOID || kind === PIT) return -2;
    const q = cell(c, d);
    if (q < 0 || p.kind[q] === VOID || p.kind[q] === PIT) return -2;
    const [i, k] = [c % p.w, Math.floor(c / p.w)];
    let most = 0;
    for (const s of [-0.49, 0, 0.49]) {
      const x = (i + 0.5 + DX[d]! * 0.5 - DZ[d]! * s) * CELL;
      const z = (k + 0.5 + DZ[d]! * 0.5 + DX[d]! * s) * CELL;
      const h = gridHeight(p, c, x, z) - gridHeight(p, q, x, z);
      if (Math.abs(h) > Math.abs(most)) most = h;
    }
    return most > 0.1 ? q : -2;
  })) {
    build('step', c);
    yield;
  }
  return made;
}

/** Platforms over nothing have broken off in places. */
function torn(p: Place, c: number, x: number, z: number): boolean {
  const g = grainAt(p, c % p.w, Math.floor(c / p.w));
  return hills((x - g.x) / 13, (z - g.z) / 13, g.seed + 92) > 0.46;
}

/** One cell of ground with a high spot on one side, and another or a wall on the other. */
export const shaft = (p: Place, c: number): boolean =>
  p.kind[c] === FLOOR && !p.loft[c] && [1, -1, p.w, -p.w].some((n) => p.loft[c + n] === 1 && p.level[c + n]! >= p.level[c]! + LOFT && (p.kind[c - n] === VOID || (p.loft[c - n] === 1 && p.level[c - n]! >= p.level[c]! + LOFT)));
/** A low way between two rooms of a hall: piers stand along it. */
export const tight = (p: Place, c: number): boolean =>
  p.room[c] === -1 && landAt(p, c % p.w, Math.floor(c / p.w)).kin === 'halls' && p.high[c]! - (p.level[c]! + (p.kind[c] === RAMP ? 1 : 0)) * RISE < TIGHT.high + 0.6;

/** Whether a door is nearer than a pilaster can stand. */
function near2(p: Place, room: { id: number }, x: number, z: number): boolean {
  const [i, k] = [Math.round(x / CELL), Math.round(z / CELL)];
  for (let b = k - 2; b <= k + 1; b++) for (let a = i - 2; a <= i + 1; a++) if (a >= 0 && b >= 0 && a < p.w && b < p.d && p.kind[b * p.w + a] !== VOID && p.room[b * p.w + a] !== room.id) return true;
  return false;
}

/** Walls that belong to an apse or a rotunda follow its ring in even pieces. */
function rounds(p: Place, pts: Pt[], closed: boolean): void {
  const ringOf = (q: Pt, e: Pt) => {
    if (q.rock || q.out) return null;
    // Fronts of houses stand on the grid (stage/build.ts), whatever the shape of the place: a wall behind them would let one walk into the houses.
    if (landAt(p, q.cell % p.w, Math.floor(q.cell / p.w)).rim === 'houses') return null;
    const list = p.rooms[p.room[q.cell]!]?.rounds;
    if (!list) return null;
    const [mx, mz] = [(q.x + e.x) / 2, (q.z + e.z) / 2];
    const [cx, cz] = [((q.cell % p.w) + 0.5) * CELL, (Math.floor(q.cell / p.w) + 0.5) * CELL];
    // Not into the thin wall between the room and a way that passes behind it.
    const l = Math.hypot(e.x - q.x, e.z - q.z) || 1;
    const [bi, bk] = [Math.floor((mx + ((e.z - q.z) / l) * 1.2) / CELL), Math.floor((mz - ((e.x - q.x) / l) * 1.2) / CELL)];
    const own = p.room[q.cell];
    for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const c = (bk + b) * p.w + bi + a;
      if (p.kind[c] !== VOID && p.room[c] !== own) return null;
    }
    for (const r of list) if (Math.hypot(cx - r.x, cz - r.z) <= r.r - RING + 1e-6 && Math.hypot(mx - r.x, mz - r.z) > r.r - 3.6 && Math.hypot(mx - r.x, mz - r.z) < r.r + 1.1) return r;
    return null;
  };
  const n = pts.length;
  const ring = pts.map((q, j) => (j < n - 1 || closed ? ringOf(q, pts[(j + 1) % n]!) : null));
  if (!ring.some(Boolean)) return;
  const all = ring.every((r) => r && r === ring[0]);
  // Begin where no ring is, so that every ring is met from its start.
  const first = all ? 0 : ring.findIndex((r, j) => r !== ring[(j - 1 + n) % n]);
  const out: Pt[] = [];
  for (let m = 0; m < n; ) {
    const j = (first + m) % n;
    const r = ring[j];
    if (!r) {
      out.push(pts[j]!);
      m++;
      continue;
    }
    let len = 1;
    while (m + len < n && ring[(first + m + len) % n] === r) len++;
    const [a, b] = [pts[j]!, pts[(j + len) % n]!];
    const from = Math.atan2(a.z - r.z, a.x - r.x);
    // Around the way the points go.
    let sweep = 0;
    for (let q = 0; q < len; q++) {
      const [s, e] = [pts[(j + q) % n]!, pts[(j + q + 1) % n]!];
      let w = Math.atan2(e.z - r.z, e.x - r.x) - Math.atan2(s.z - r.z, s.x - r.x);
      if (w > Math.PI) w -= Math.PI * 2;
      if (w < -Math.PI) w += Math.PI * 2;
      sweep += w;
    }
    const parts = Math.max(1, Math.round((Math.abs(sweep) * r.r) / 3.1));
    // At a door the ring ends where the way begins, and not on the other side of its jamb.
    const room = p.room[a.cell];
    // The same where the wall before or after it stands well off the ring.
    const off = (q: Pt): boolean => Math.abs(Math.hypot(q.x - r.x, q.z - r.z) - r.r) > 0.8;
    const [door0, door1] = all ? [false, false] : [off(a) || p.room[pts[(j - 1 + n) % n]!.cell] !== room, off(b) || b.out === 'jamb' || p.room[b.cell] !== room];
    const before = out.length;
    if (door0) out.push(a);
    for (let q = door0 ? 1 : 0; q <= parts - (all || door1 ? 1 : 0); q++) {
      const w = from + (sweep * q) / parts;
      const [x, z] = [r.x + Math.cos(w) * r.r, r.z + Math.sin(w) * r.r];
      // The piece belongs to whatever cell is nearest to its middle: from a corner it goes on along the next one, which may lie lower.
      const [hx, hz] = [r.x + Math.cos(w + sweep / parts / 2) * r.r, r.z + Math.sin(w + sweep / parts / 2) * r.r];
      let near = a;
      let best = Infinity;
      for (let e = 0; e < len; e++) {
        const s = pts[(j + e) % n]!;
        const f = pts[(j + e + 1) % n]!;
        const far = Math.hypot((s.x + f.x) / 2 - hx, (s.z + f.z) / 2 - hz);
        if (far < best) [near, best] = [s, far];
      }
      const last = q === parts && !all;
      out.push({ x, z, nx: 0, nz: 0, cell: last ? b.cell : near.cell, low: -1, rock: last ? b.rock : 0, hard: true, free: 0 });
    }
    // Where the ring would come too near to somebody's way, the wall stays as it was.
    const seen = { x: 0, z: 0, d: 0 };
    const line = [...out.slice(before), ...(door1 ? [b] : [])];
    const tight = line.some((q, w) => {
      const e = line[w + 1];
      if (!e) return false;
      for (const t of [0, 0.25, 0.5, 0.75]) {
        spine(p, mix(q.x, e.x, t), mix(q.z, e.z, t), false, seen);
        if (seen.d < FREE - 0.1) return true;
      }
      return false;
    });
    if (tight) out.splice(before, out.length - before, ...Array.from({ length: len }, (_, w) => pts[(j + w) % n]!));
    m += len;
  }
  pts.length = 0;
  for (const q of out) {
    const last = pts.at(-1);
    // Corners far from every ring stay as they are: the tunnel of a drift must not know what rooms a place has.
    if (last && Math.hypot(last.x - q.x, last.z - q.z) < (last.free && q.free ? 0.12 : 0.2)) continue;
    pts.push(q);
  }
}

/** Every point looks the way both of its pieces do together. */
export function normals(pts: Pt[], closed: boolean): void {
  const n = pts.length;
  for (let j = 0; j < n; j++) {
    const a = closed ? pts[(j - 1 + n) % n]! : pts[Math.max(0, j - 1)]!;
    const q = pts[j]!;
    const b = closed ? pts[(j + 1) % n]! : pts[Math.min(n - 1, j + 1)]!;
    const l1 = Math.hypot(q.x - a.x, q.z - a.z) || 1;
    const l2 = Math.hypot(b.x - q.x, b.z - q.z) || 1;
    let nx = -(q.z - a.z) / l1 - (b.z - q.z) / l2;
    let nz = (q.x - a.x) / l1 + (b.x - q.x) / l2;
    const l = Math.hypot(nx, nz);
    if (l < 1e-6) [nx, nz] = [-(q.z - a.z) / l1, (q.x - a.x) / l1];
    else [nx, nz] = [nx / l, nz / l];
    q.nx = nx;
    q.nz = nz;
  }
}
