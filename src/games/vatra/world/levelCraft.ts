import { ORDERS } from './architecturalPlans';
import { landAt } from './biomes/registry';
import type { BiomePlan } from './biomes/types';
import { luck } from './chance';
import { floorAt, liftAt } from './ground';
import { grainAt, rockAt, RING, tight } from './outline';
import { CELL, DX, DZ, FLOOR, PIT, RAMP, RISE, VOID, type Bay, type BayKind, type Place, type RoomPlan } from './plan';
import { CAP, reliefOf } from './reliefCraft';
import { cellsOf, facing, inFlight, int, pick, set, wallOf, type Site } from './site';
import { reach, trapped } from './ways';

/** The grammar of a place: how rooms are shaped, how many heights they have, where something breaks, and where things belong. */

/* ------------------------------------------------------------ the outline of a room, in cells */

type Plan = 'cut' | 'round' | 'apse' | 'apses' | 'cross' | 'ell' | 'tee';
const PLANS: Record<'halls' | 'city', Record<'entry' | 'hall' | 'ritual' | 'side' | 'boss', readonly Plan[]>> = {
  halls: { entry: ['cut', 'apse'], hall: ['cross', 'apse', 'ell', 'round', 'tee', 'apses', 'apse', 'cross'], ritual: ['cut'], side: ['round', 'apse', 'cut'], boss: ['round', 'round', 'apses'] },
  city: { entry: ['cut'], hall: ['ell', 'tee', 'cross', 'cut'], ritual: ['cut'], side: ['cut', 'round'], boss: ['cut', 'round'] },
};

/** Which cells of its square a room takes. */
export function carve(s: Site, r: RoomPlan): void {
  const { p, rnd } = s;
  const land = s.land(r);
  const at = (i: number, k: number): void => {
    if (i >= 0 && k >= 0 && i < r.w && k < r.d) set(p, r.x + i, r.z + k, FLOOR, r.level, 0, r.level * RISE + r.high, r.id);
  };
  if (land.kin === 'woods' || land.kin === 'wilds') return grown(s, r, at);
  r.style = 'built';
  r.corners = pick(rnd, ['square', 'cut', 'round', 'cut'] as const);
  const kin = land.kin;
  const plan = pick(rnd, PLANS[kin][r.kind as 'hall']);
  const [w, d] = [r.w, r.d];
  const rect = (i0: number, k0: number, i1: number, k1: number, cut: readonly number[] = [0, 0, 0, 0]): void => {
    for (let k = k0; k <= k1; k++)
      for (let i = i0; i <= i1; i++) {
        const [a, b, c, e] = [i - i0, i1 - i, k - k0, k1 - k];
        if (a + c >= cut[0]! && b + c >= cut[1]! && b + e >= cut[2]! && a + e >= cut[3]!) at(i, k);
      }
  };
  const ring = (cx: number, cz: number, rad: number): void => {
    const round = { x: (r.x + cx) * CELL, z: (r.z + cz) * CELL, r: rad };
    (r.rounds ??= []).push(round);
    for (let k = 0; k < d; k++) for (let i = 0; i < w; i++) if (Math.hypot((i + 0.5 - cx) * CELL, (k + 0.5 - cz) * CELL) <= rad - RING) at(i, k);
  };
  if (plan === 'round' && Math.min(w, d) >= 5) {
    const m = Math.min(w, d) / 2;
    // Not always a circle: a long room is a hall with two round ends.
    if (w === d) return ring(w / 2, d / 2, m * CELL);
    if (w > d) {
      ring(m, m, m * CELL);
      ring(w - m, m, m * CELL);
      rect(Math.floor(m), 0, Math.ceil(w - m) - 1, d - 1);
    } else {
      ring(m, m, m * CELL);
      ring(m, d - m, m * CELL);
      rect(0, Math.floor(m), w - 1, Math.ceil(d - m) - 1);
    }
    return;
  }
  if ((plan === 'apse' || plan === 'apses') && Math.max(w, d) >= 6) {
    const along = w >= d ? 0 : 1;
    const [long, wide] = along ? [d, w] : [w, d];
    const both = plan === 'apses';
    // As wide as the hall, or narrower, with shoulders.
    const rad = Math.min(wide / 2, pick(rnd, [wide / 2, wide / 2 - 1, 2.5]));
    const deep = Math.ceil(rad - 0.4);
    const first = both || rnd() < 0.5;
    const [a, b] = [first ? deep : 0, both || !first ? long - deep : long];
    const cut = wide > 6 ? [1, 1, 1, 1] : [0, 0, 0, 0];
    const free = [first ? 0 : cut[0]!, both || !first ? 0 : cut[0]!];
    if (along) rect(0, a, w - 1, b - 1, [free[0]!, free[0]!, free[1]!, free[1]!]);
    else rect(a, 0, b - 1, d - 1, [free[0]!, free[1]!, free[1]!, free[0]!]);
    const mid = wide / 2;
    if (first) along ? ring(mid, a, rad * CELL) : ring(a, mid, rad * CELL);
    if (both || !first) along ? ring(mid, b, rad * CELL) : ring(b, mid, rad * CELL);
    return;
  }
  if (plan === 'cross' && Math.min(w, d) >= 7) {
    const [a, b] = [int(rnd, 4, Math.max(4, w - 4)), int(rnd, 4, Math.max(4, d - 4))];
    const [i, k] = [int(rnd, 1, w - a - 1), int(rnd, 1, d - b - 1)];
    rect(i, 0, i + a - 1, d - 1);
    rect(0, k, w - 1, k + b - 1);
    return;
  }
  if (plan === 'ell' && Math.min(w, d) >= 7) {
    const [a, b] = [int(rnd, 4, w - 2), int(rnd, 4, d - 2)];
    const [i, k] = [rnd() < 0.5 ? 0 : w - a, rnd() < 0.5 ? 0 : d - b];
    rect(i, 0, i + a - 1, d - 1);
    rect(0, k, w - 1, k + b - 1);
    return;
  }
  if (plan === 'tee' && Math.min(w, d) >= 7) {
    const top = rnd() < 0.5;
    if (rnd() < 0.5) {
      const a = int(rnd, 4, w - 3);
      const i = Math.floor((w - a) / 2);
      const b = int(rnd, 4, d - 3);
      rect(i, 0, i + a - 1, d - 1);
      rect(0, top ? 0 : d - b, w - 1, top ? b - 1 : d - 1);
    } else {
      const b = int(rnd, 4, d - 3);
      const k = Math.floor((d - b) / 2);
      const a = int(rnd, 4, w - 3);
      rect(0, k, w - 1, k + b - 1);
      rect(top ? 0 : w - a, 0, top ? a - 1 : w - 1, d - 1);
    }
    return;
  }
  const big = w * d >= 64;
  const cut = (): number => (r.kind === 'boss' || r.kind === 'haven' ? 2 : big ? int(rnd, 0, r.kind === 'ritual' ? 1 : 2) : int(rnd, 0, 1));
  rect(0, 0, w - 1, d - 1, [cut(), cut(), cut(), cut()]);
}

/** Nothing under the sky is straight: two or three rounded clearings that run into each other, with a rim that comes and goes. */
function grown({ rnd, land }: Site, r: RoomPlan, at: (i: number, k: number) => void): void {
  r.style = 'rock';
  const { ragged } = land(r).lay;
  const waves = [2, 3, 5].map((n) => ({ n, a: rnd() * 6.28, k: (0.5 + rnd() * 0.5) / n }));
  const lobes: { x: number; z: number; u: number; v: number }[] = [{ x: 0.5, z: 0.5, u: 0.5, v: 0.5 }];
  if (r.kind === 'hall' && rnd() < 0.7) {
    // Two halves of a bean.
    const a = rnd() < 0.5;
    const t = rnd() * 0.2;
    lobes.length = 0;
    const [q, w] = [0.3 + rnd() * 0.06, 0.34 + rnd() * 0.08];
    if (a) lobes.push({ x: q, z: 0.36 + t, u: w, v: 0.38 }, { x: 1 - q, z: 0.64 - t, u: w, v: 0.38 });
    else lobes.push({ x: 0.36 + t, z: q, u: 0.38, v: w }, { x: 0.64 - t, z: 1 - q, u: 0.38, v: w });
  }
  for (let k = 0; k < r.d; k++)
    for (let i = 0; i < r.w; i++)
      for (const l of lobes) {
        const [u, v] = [((i + 0.5) / r.w - l.x) / l.u, ((k + 0.5) / r.d - l.z) / l.v];
        const t = Math.atan2(v, u);
        const wave = waves.reduce((sum, w) => sum + Math.sin(w.n * t + w.a) * w.k, 0);
        if (Math.abs(u) ** 3 + Math.abs(v) ** 3 < 1.5 - ragged * 0.55 + wave * ragged * 0.55) at(i, k);
      }
}

/* ------------------------------------------------------------ heights */

const cellOf = (p: Place, i: number, k: number): number => k * p.w + i;
/** Ground of the room itself, with no door near. */
export function free(s: Site, r: RoomPlan, i: number, k: number, far = 2): boolean {
  const { p } = s;
  const c = cellOf(p, i, k);
  if (i < r.x || k < r.z || i >= r.x + r.w || k >= r.z + r.d || p.kind[c] !== FLOOR || p.level[c] !== r.level || p.room[c] !== r.id) return false;
  return !s.doors.get(r.id)!.some((g) => cellsOf(g).some(([a, b]) => Math.max(Math.abs(a + DX[g.dir]! - i), Math.abs(b + DZ[g.dir]! - k)) < far));
}

/** Tries something in a room. Where it would cut off a door or much of the floor, all is as before. */
export function carefully(s: Site, r: RoomPlan, act: () => boolean): boolean {
  const { p } = s;
  const keep = { kind: p.kind.slice(), level: p.level.slice(), dir: p.dir.slice(), loft: p.loft.slice(), high: p.high.slice(), room: p.room.slice(), highs: s.highs.length, pads: p.pads.length, lamps: p.lamps.length, urns: p.urns.length };
  const back = (): false => {
    p.kind.set(keep.kind);
    p.level.set(keep.level);
    p.dir.set(keep.dir);
    p.loft.set(keep.loft);
    s.highs.length = keep.highs;
    p.high.set(keep.high);
    p.room.set(keep.room);
    p.pads.length = keep.pads;
    p.lamps.length = keep.lamps;
    p.urns.length = keep.urns;
    return false;
  };
  if (!act()) return back();
  // Whoever climbs in this room already still needs the ground they start from.
  for (const h of s.highs.slice(0, keep.highs)) {
    if (h.room !== r.id) continue;
    for (const n of [0, 1]) for (const q of [...h.shaft, ...h.top, { i: h.foot.i - DX[h.foot.dir]! * n, k: h.foot.k - DZ[h.foot.dir]! * n }]) {
      const c = cellOf(p, q.i, q.k);
      if (p.kind[c] !== keep.kind[c] || p.level[c] !== keep.level[c]) return back();
    }
  }
  const doors = s.doors.get(r.id)!;
  const g = doors[0];
  if (!g) return true;
  const from = reach(p, (g.i + DX[g.dir]! + 0.5) * CELL, (g.k + DZ[g.dir]! + 0.5) * CELL);
  if (doors.some((q) => cellsOf(q).some(([i, k]) => !from.cell(i + DX[q.dir]!, k + DZ[q.dir]!)))) return back();
  let [all, on] = [0, 0];
  for (let k = r.z; k < r.z + r.d; k++)
    for (let i = r.x; i < r.x + r.w; i++) {
      const c = cellOf(p, i, k);
      if (p.room[c] !== r.id || p.loft[c] || (p.kind[c] !== FLOOR && p.kind[c] !== RAMP)) continue;
      all++;
      if (from.cell(i, k)) on++;
    }
  return on >= all * 0.86 && !trapped(p, r, from).length ? true : back();
}

const bare = (s: Site, r: RoomPlan): number[] => [0, 1, 2, 3].filter((side) => !s.doors.get(r.id)!.some((g) => wallOf(g) === side) && !(s.land(r).nature.shore && side === s.p.sea));

/** A rift that winds through the whole room, with one or two bridges over it that need not be straight. */
export function rift(s: Site, r: RoomPlan): boolean {
  const { p, rnd, land } = s;
  if (Math.min(r.w, r.d) < 7) return false;
  const f = facing(r, int(rnd, 0, 3));
  const [a, b, k] = [rnd() * 6.28, rnd() * 6.28, 0.5 + rnd() * 0.5];
  const slope = (rnd() - 0.5) * 0.9;
  const mid = f.deep / 2 + (rnd() - 0.5) * 1.2;
  const bridges = f.long > 9 ? 2 : 1;
  const at = Array.from({ length: bridges }, (_, n) => ((n + 0.5) / bridges) * f.long - 1 + (rnd() - 0.5) * 1.6);
  const lean = rnd() < 0.5 ? 1 : -1;
  const wide = 1 + rnd() * 0.5;
  let dug = 0;
  const v0 = rnd() < 0.5 ? 0 : 2;
  for (let u = v0; u < f.long; u++) {
    const c = mid + (u - f.long / 2) * slope + Math.sin(u * k + a) * 1.1;
    const h = wide + Math.sin(u * 1.1 + b) * 0.35;
    for (let v = 1; v < f.deep - 1; v++) {
      const [i, z] = f.cell(u, v);
      if (Math.abs(v + 0.5 - c) > h || !free(s, r, i, z)) continue;
      if (at.some((q) => {
        const w = u - q - lean * (v + 0.5 - c) * 0.6;
        return w >= 0 && w < 2;
      })) continue;
      set(p, i, z, PIT, r.level, 0, r.level * RISE + r.high, r.id);
      dug++;
    }
  }
  if (dug < 5) return false;
  leap(s, r, f, at);
  if (land(r).pit === 'lava') glow(s, r);
  return true;
}
/** Where a bridge has fallen: at one place, away from those that still stand, the rift is exactly as wide as a running jump. */
function leap({ p }: Site, r: RoomPlan, f: ReturnType<typeof facing>, bridges: readonly number[]): void {
  let [best, far] = [null as { u: number; rows: number[] } | null, 0];
  for (let u = 1; u < f.long - 1; u++) {
    const rows: number[] = [];
    for (let v = 0; v < f.deep; v++) if (p.kind[cellOf(p, ...f.cell(u, v))] === PIT) rows.push(v);
    if (rows.length < 2 || rows.at(-1)! - rows[0]! !== rows.length - 1) continue;
    // Firm ground on both sides, with a few steps to run.
    const firm = (v: number): boolean => v >= 0 && v < f.deep && p.kind[cellOf(p, ...f.cell(u, v))] === FLOOR && p.level[cellOf(p, ...f.cell(u, v))] === r.level;
    if (![1, 2].every((n) => firm(rows[0]! - n)) || !firm(rows.at(-1)! + 1)) continue;
    const d = Math.min(...bridges.map((q) => Math.abs(q + 1 - u)));
    if (d > far) [best, far] = [{ u, rows }, d];
  }
  if (!best) return;
  for (const v of best.rows.slice(2)) set(p, ...f.cell(best.u, v), FLOOR, r.level, 0, r.level * RISE + r.high, r.id);
}

/** Light from below, wherever there is lava in a room. */
export function glow({ p }: Site, r: RoomPlan): void {
  const lit: { x: number; z: number }[] = [];
  for (let k = r.z; k < r.z + r.d; k++)
    for (let i = r.x; i < r.x + r.w; i++) {
      if (p.kind[cellOf(p, i, k)] !== PIT || p.room[cellOf(p, i, k)] !== r.id) continue;
      const q = { x: (i + 0.5) * CELL, z: (k + 0.5) * CELL };
      if (lit.some((e) => Math.hypot(e.x - q.x, e.z - q.z) < 9)) continue;
      lit.push(q);
      p.lamps.push({ kind: 'lava', ...q, y: r.level * RISE - p.deep + 2.4 });
    }
}

/** A round hole in the floor, crooked at its rim. */
export function hole(s: Site, r: RoomPlan): boolean {
  const { p, rnd, land } = s;
  const [cx, cz, rad] = [r.x + r.w * (0.35 + rnd() * 0.3), r.z + r.d * (0.35 + rnd() * 0.3), 1.2 + rnd() * 0.8];
  const a = rnd() * 6.28;
  let dug = 0;
  for (let k = r.z + 1; k < r.z + r.d - 1; k++)
    for (let i = r.x + 1; i < r.x + r.w - 1; i++) {
      const [x, z] = [i + 0.5 - cx, k + 0.5 - cz];
      if (Math.hypot(x, z) > rad * (1 + 0.35 * Math.sin(2 * Math.atan2(z, x) + a)) || !free(s, r, i, k, 3)) continue;
      set(p, i, k, PIT, r.level, 0, r.level * RISE + r.high, r.id);
      dug++;
    }
  if (dug < 2) return false;
  if (land(r).pit === 'lava') glow(s, r);
  return true;
}

/** One side of the room lies higher, in one or two terraces with a crooked edge, and stairs lead up. */
export function terraces(s: Site, r: RoomPlan, down = false): boolean {
  const { p, rnd } = s;
  if (Math.min(r.w, r.d) < 8) return false;
  const sides = bare(s, r);
  if (!sides.length) return false;
  const f = facing(r, pick(rnd, sides));
  const built = !s.land(r).lay.ragged || s.land(r).kin === 'city';
  const levels = down ? 1 : Math.min(f.deep >= 11 ? 2 : 1, int(rnd, 1, 2));
  const [a, k] = [rnd() * 6.28, 0.45 + rnd() * 0.4];
  const swing = built ? 0 : 1.2;
  const high = r.level * RISE + r.high;
  const up = down ? -1 : 1;
  const line = (n: number, u: number): number => (levels - n) * 3 + 2 + (built ? (Math.abs(u + 0.5 - f.long / 2) < f.long / 4 ? 1 : 0) : Math.sin(u * k + a + n) * swing);
  const to = new Map<number, number>();
  for (let u = 0; u < f.long; u++)
    for (let v = 0; v < f.deep - 3; v++) {
      const [i, z] = f.cell(u, v);
      if (!free(s, r, i, z, 3)) continue;
      let n = 0;
      while (n < levels && v + 0.5 < line(n + 1, u)) n++;
      if (n) to.set(cellOf(p, i, z), n);
    }
  if (to.size < 6) return false;
  for (const [c, n] of to) set(p, c % p.w, Math.floor(c / p.w), FLOOR, r.level + n * up, 0, high, r.id);
  // Stairs: where a cell of the lower ground lies right in front of the higher one, two or three side by side.
  const inward = f.inward;
  for (let n = 1; n <= levels; n++) {
    const [lo, hi] = [r.level + (n - 1) * up, r.level + n * up];
    const spots: number[] = [];
    for (let u = 0; u < f.long; u++) {
      let ok = -1;
      for (let v = 1; v < f.deep - 2; v++) {
        const [i, z] = f.cell(u, v);
        const c = cellOf(p, i, z);
        const [b, e] = [c - DX[inward]! - DZ[inward]! * p.w, c + DX[inward]! + DZ[inward]! * p.w];
        // Going down the flight lies in the deeper ground, going up in the lower one too: it is always the lower cell that becomes stairs.
        if (down) {
          if (p.kind[c] === FLOOR && p.level[c] === hi && p.kind[e] === FLOOR && p.level[e] === lo && p.kind[b] === FLOOR && p.level[b] === hi) ok = v;
        } else if (p.kind[c] === FLOOR && p.level[c] === lo && p.kind[b] === FLOOR && p.level[b] === hi && p.kind[e] === FLOOR && p.level[e] === lo && free1(s, r, i, z)) ok = v;
      }
      spots.push(ok);
    }
    // The longest pieces where the edge is straight.
    const runs: [number, number, number][] = [];
    for (let u = 0; u < spots.length; ) {
      let len = 1;
      while (u + len < spots.length && spots[u + len] === spots[u]) len++;
      if (spots[u]! > 0) runs.push([u, len, spots[u]!]);
      u += len;
    }
    runs.sort((x, y) => y[1] - x[1]);
    let laid = 0;
    for (const [u, len, v] of runs.slice(0, 2)) {
      const wide = Math.min(len, built ? pick(rnd, [2, 3, 4]) : 2);
      if (wide < 2 && laid) continue;
      const from = u + Math.floor((len - wide) / 2);
      for (let q = 0; q < wide; q++) {
        const [i, z] = f.cell(from + q, v);
        set(p, i, z, RAMP, Math.min(lo, hi), down ? inward : (inward + 2) % 4, high, r.id);
      }
      laid++;
    }
    if (!laid) return false;
  }
  return true;
}
const free1 = (s: Site, r: RoomPlan, i: number, k: number): boolean => s.p.level[cellOf(s.p, i, k)] !== r.level || free(s, r, i, k, 1);

/** The ground of the middle lies one level deeper, and stairs lead down from two sides. */
export function court(s: Site, r: RoomPlan): boolean {
  const { p } = s;
  if (Math.min(r.w, r.d) < 8) return false;
  const [i0, k0, i1, k1] = [r.x + 2, r.z + 2, r.x + r.w - 3, r.z + r.d - 3];
  const high = r.level * RISE + r.high;
  const cells: [number, number][] = [];
  for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) if (Math.min(i - i0, i1 - i) + Math.min(k - k0, k1 - k) >= 1 && free(s, r, i, k, 2)) cells.push([i, k]);
  if (cells.length < 9) return false;
  for (const [i, k] of cells) set(p, i, k, FLOOR, r.level - 1, 0, high, r.id);
  const mid = [Math.floor((i0 + i1) / 2), Math.floor((k0 + k1) / 2)] as const;
  let laid = 0;
  for (const dir of [0, 1, 2, 3])
    for (const q of [0, 1]) {
      // From the edge inwards: the first deep cell becomes stairs that climb outwards.
      let [i, k] = [dir & 1 ? mid[0] + q : dir ? i0 - 1 : i1 + 1, dir & 1 ? (dir === 1 ? k1 + 1 : k0 - 1) : mid[1] + q];
      for (let n = 0; n < 4; n++, i -= DX[dir]!, k -= DZ[dir]!) {
        const c = cellOf(p, i, k);
        const out = c + DX[dir]! + DZ[dir]! * p.w;
        if (p.kind[c] !== FLOOR || p.level[c] !== r.level - 1) continue;
        if (p.kind[out] === FLOOR && p.level[out] === r.level && p.room[out] === r.id && laid < 4) {
          set(p, i, k, RAMP, r.level - 1, dir, high, r.id);
          laid++;
        }
        break;
      }
    }
  return laid > 0;
}

/* ------------------------------------------------------------ built, or bare rock */

/** How often masonry breaks off in a room, and how often there never was any. */
const BROKEN: Partial<Record<string, readonly [number, number]>> = { crypts: [0.5, 0.08], catacombs: [0.55, 0.25], nave: [0.3, 0], foundry: [0.4, 0.1] };

export function styles({ p, rnd, land }: Site): void {
  for (const r of p.rooms) {
    const how = BROKEN[land(r).id];
    if (!how) continue;
    const x = rnd();
    if (x < how[1] && r.kind !== 'boss') {
      r.style = 'rock';
      continue;
    }
    if (x > how[0] + how[1] || r.kind === 'entry') continue;
    r.style = 'mixed';
    const a = rnd() * Math.PI * 2;
    const [nx, nz] = [Math.cos(a), Math.sin(a)];
    const off = (0.12 + rnd() * 0.24) * Math.min(r.w, r.d) * CELL;
    r.split = { x: (r.x + r.w / 2) * CELL + nx * off, z: (r.z + r.d / 2) * CELL + nz * off, nx, nz };
  }
}

/* ------------------------------------------------------------ where things belong */

/** Metres over the caps of walls on which nothing of a place is seen from above. */
export const DOOR_DEEP = 1.3;

/** One piece of a wall between two of its corners. */
interface Piece {
  x: number;
  z: number;
  nx: number;
  nz: number;
  c: number;
  len: number;
}
/** What the lower half of a wall has, from its middle or from a door on. Bare pieces are for torches, tombs and urns. */
const GROUND: Record<'halls' | 'nave' | 'foundry', readonly (readonly BayKind[])[]> = {
  halls: [['wall', 'niche'], ['niche', 'wall'], ['wall', 'niche', 'wall', 'tapestry'], ['wall', 'wall', 'niche'], ['tapestry', 'wall', 'niche', 'wall']],
  nave: [['wall', 'window'], ['niche', 'wall', 'window', 'wall'], ['wall', 'tapestry', 'wall', 'niche'], ['window', 'wall']],
  foundry: [['wall', 'niche'], ['wall', 'wall', 'niche'], ['wall', 'window']],
};
/** And the upper half: windows and banners in turns. */
const ABOVE: Record<'halls' | 'foundry', readonly (readonly BayKind[])[]> = {
  halls: [['window', 'tapestry'], ['tapestry', 'window'], ['window', 'wall'], ['window', 'wall', 'tapestry', 'wall']],
  foundry: [['window', 'wall'], ['window', 'window', 'wall']],
};
const ABOVE_HOUSES: { high: readonly BayKind[] } = { high: ['window', 'wall'] };

/** Every face of a wall, every corner, opening and edge. Heights are worked out later, when the ground has settled. */
export function bays(s: Site): void {
  const { p, rnd } = s;
  const { lines } = reliefOf(p);
  const list: Bay[] = [];
  const put = (kind: BayKind, x: number, z: number, nx: number, nz: number, c: number, wide: number, more: Partial<Bay> = {}): Bay => {
    const b: Bay = { kind, x, y: p.level[c]! * RISE, z, turn: Math.atan2(nx, nz), top: p.level[c]! * RISE + CAP, high: p.high[c]!, wide, deep: 0, zone: p.zone[c] ? 1 : 0, room: p.room[c]!, ...more };
    list.push(b);
    return b;
  };
  const doorNear = (x: number, z: number, far: number): boolean => [...s.doors.values()].some((l) => l.some((g) => {
    const w = (g.wide - 1) / 2;
    return Math.hypot((g.i + 0.5 + (g.dir & 1 ? w : 0) + DX[g.dir]! * 0.5) * CELL - x, (g.k + 0.5 + (g.dir & 1 ? 0 : w) + DZ[g.dir]! * 0.5) * CELL - z) < far + g.wide * 2;
  }));
  const upper: Bay[] = [];
  /** What stands along the walls of a room, in turns, below and above. One choice for each room, so that all of its walls belong together. */
  const orders = new Map<number, { low: readonly BayKind[]; high: readonly BayKind[] }>();
  const orderOf = (id: number, land: BiomePlan): { low: readonly BayKind[]; high: readonly BayKind[] } => {
    let o = orders.get(id);
    if (!o) orders.set(id, (o = { low: pick(rnd, land.id === 'nave' ? GROUND.nave : land.id === 'foundry' ? GROUND.foundry : GROUND.halls), high: pick(rnd, land.id === 'foundry' ? ABOVE.foundry : ABOVE.halls) }));
    return o;
  };
  /** One straight wall, from corner to corner or from a corner to a door. Everything on it is counted from the door, or from both ends: so both halves are alike. */
  const face = (wall: Piece[], from: boolean, to: boolean): void => {
    const m = wall.length;
    wall.forEach(({ x, z, nx, nz, c, len }, j) => {
      const land = landAt(p, c % p.w, Math.floor(c / p.w));
      const houses = land.rim === 'houses';
      const q = from && !to ? j : to && !from ? m - 1 - j : Math.min(j, m - 1 - j);
      const id = p.room[c]!;
      let kind: BayKind = 'wall';
      if (houses) kind = 'wall';
      else if (id === -1) {
        // In the tunnel between two places it is the same in both: counted from its own corner.
        const t = grainAt(p, c % p.w, Math.floor(c / p.w));
        if (tight(p, c)) kind = (Math.floor((x - t.x) / CELL) + Math.floor((z - t.z) / CELL)) & 1 ? 'niche' : 'wall';
        else {
          const g = luck(Math.round((x - t.x) * 4), Math.round((z - t.z) * 4), t.seed + 8);
          if (len >= 2.6 && g < 0.3) kind = 'niche';
          else if (len >= 2.2 && g < 0.42 && land.id !== 'foundry') kind = 'tapestry';
        }
      } else if (!doorNear(x, z, 1.5)) {
        const { low } = orderOf(id, land);
        kind = low[q % low.length]!;
      }
      if (len < (kind === 'tapestry' ? 2.2 : 2.6) && kind !== 'wall') kind = 'wall';
      const b = put(kind, x, z, nx, nz, c, len, kind === 'niche' ? { deep: 0.5 } : {});
      // The upper half: only where the wall goes on, and nothing of a gallery is in between.
      const y = b.y + ORDERS.upper[0];
      if (id < 0 || b.high - y < 2.6) return;
      const { high } = houses ? ABOVE_HOUSES : orderOf(id, land);
      upper.push({ ...b, kind: len < 2.4 ? 'wall' : high[q % high.length]!, y, top: Math.min(b.y + ORDERS.upper[1], b.high - 0.3), deep: 0 });
    });
  };
  for (const l of lines) {
    const n = l.pts.length;
    let wall: Piece[] = [];
    let from = false;
    const flush = (door: boolean): void => {
      if (wall.length) face(wall, from, door);
      wall = [];
      from = door;
    };
    for (let j = 0; j < (l.closed ? n : n - 1); j++) {
      const [a, b] = [l.pts[j]!, l.pts[(j + 1) % n]!];
      if (p.kind[a.cell] === VOID) {
        flush(false);
        continue;
      }
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const [nx, nz] = [-(b.z - a.z) / len, (b.x - a.x) / len];
      const [x, z] = [(a.x + b.x) / 2, (a.z + b.z) / 2];
      if (l.kind === 'wall') {
        const land = landAt(p, a.cell % p.w, Math.floor(a.cell / p.w));
        if (a.rock || p.kind[a.cell] === PIT || land.rim === 'grove') {
          flush(false);
          continue;
        }
        const houses = land.rim === 'houses';
        if (!houses && (a.out === 'pilaster' || a.out === 'pier')) {
          if (a.out === 'pier' || !s.keep?.has(a.cell)) put(a.out === 'pier' ? 'pier' : 'corner-out', x, z, nx, nz, a.cell, len);
          continue;
        }
        if (a.out === 'jamb') flush(true);
        // The corner at its beginning.
        const prev = l.closed || j ? l.pts[(j - 1 + n) % n]! : null;
        if (!houses && prev && !prev.rock && !s.keep?.has(a.cell) && a.hard && !a.out && !prev.out) {
          const lp = Math.hypot(a.x - prev.x, a.z - prev.z) || 1;
          const bend = ((a.x - prev.x) * (b.z - a.z) - (a.z - prev.z) * (b.x - a.x)) / (lp * len);
          if (Math.abs(bend) > 0.2 && lp > 0.9 && len > 0.9) put(bend > 0 ? 'corner-in' : 'corner-out', a.x, a.z, a.nx, a.nz, a.cell, 0);
        }
        if (len < (houses ? 2.4 : 1.7)) continue;
        // Nothing hangs where somebody kicks off the wall.
        if (s.keep?.has(a.cell)) {
          flush(false);
          continue;
        }
        const last = wall.at(-1);
        if (last && (last.nx * nx + last.nz * nz < 0.96 || p.room[last.c] !== p.room[a.cell])) flush(p.room[last.c] !== p.room[a.cell]);
        wall.push({ x, z, nx, nz, c: a.cell, len });
      } else if (len > 1.6 && !a.rock && a.low >= 0) {
        if (l.kind === 'step' && (p.kind[a.cell] === RAMP || p.kind[a.low] === RAMP)) continue;
        // No parapet where somebody climbs, or where a pad throws them over the rim.
        const thrown = (): boolean => Array.from({ length: Math.ceil(len) + 1 }, (_, n) => n / Math.ceil(len)).some((t) => inFlight(p, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, 0.3));
        const bare = p.loft[a.cell] || p.loft[a.low] || s.keep?.has(a.cell) || s.keep?.has(a.low) || thrown();
        put(bare ? 'edge' : l.kind === 'pit' ? 'drop' : 'step', a.x, a.z, nx, nz, a.cell, len, { x2: b.x, z2: b.z, y2: p.level[a.cell]! * RISE });
      }
    }
    flush(false);
  }
  p.upper.push(...upper);
  for (const [id, doors] of s.doors)
    for (const g of doors) {
      const r = p.rooms[id]!;
      const w = (g.wide - 1) / 2;
      const c = cellOf(p, g.i, g.k);
      const rock = rockAt(p, cellOf(p, g.i + DX[g.dir]!, g.k + DZ[g.dir]!), (g.i + 0.5 + DX[g.dir]! * 0.6) * CELL, (g.k + 0.5 + DZ[g.dir]! * 0.6) * CELL);
      const land = s.land(r);
      if (rock || land.rim === 'grove' || land.rim === 'cliff' || land.rim === 'abyss') continue;
      put('opening', (g.i + 0.5 + (g.dir & 1 ? w : 0) + DX[g.dir]! * 0.5) * CELL - DX[g.dir]! * DOOR_DEEP * 0.5, (g.k + 0.5 + (g.dir & 1 ? 0 : w) + DZ[g.dir]! * 0.5) * CELL - DZ[g.dir]! * DOOR_DEEP * 0.5, DX[g.dir]!, DZ[g.dir]!, c, g.wide * CELL - (land.rim === 'houses' ? 0 : 1.24), { deep: DOOR_DEEP, room: id });
    }
  // Flights of stairs: cells that climb side by side.
  const seen = new Uint8Array(p.kind.length);
  for (let c = 0; c < p.kind.length; c++) {
    if (p.kind[c] !== RAMP || seen[c]) continue;
    const dir = p.dir[c]!;
    const side = dir & 1 ? 1 : p.w;
    let wide = 0;
    let q = c;
    while (p.kind[q] === RAMP && p.dir[q] === dir && p.level[q] === p.level[c] && !seen[q]) {
      seen[q] = 1;
      wide++;
      q += side;
    }
    const [i, k] = [c % p.w, Math.floor(c / p.w)];
    const m = (wide - 1) / 2;
    put('stair', (i + 0.5 + (dir & 1 ? m : 0) - DX[dir]! * 0.5) * CELL, (k + 0.5 + (dir & 1 ? 0 : m) - DZ[dir]! * 0.5) * CELL, DX[dir]!, DZ[dir]!, c, wide * CELL, { y2: (p.level[c]! + 1) * RISE, deep: CELL });
  }
  // Where two columns are in each other's way the first one stays. Counted by the place and not by where a line begins, that is the same one on both ends of a tunnel.
  const order = (b: Bay): number => Math.round(b.z * 10 + 0.3) * 1e5 + Math.round(b.x * 10 + 0.3);
  // The feet of a pier are no corners of a room: a column there would stand on one side of it only.
  const piers = list.filter((b) => b.kind === 'pier');
  const foot = (b: Bay): boolean => !b.wide && b.kind.startsWith('corner') && piers.some((q) => Math.hypot(q.x - b.x, q.z - b.z) < 1.4);
  p.bays.push(...list.filter((b) => !foot(b)).sort((a, b) => order(a) - order(b)));
}

/** Holes in the vaults of halls, and one thing in each room that is seen from the door. */
export function openings(s: Site): void {
  const { p, rnd } = s;
  for (const r of p.rooms) {
    const land = s.land(r);
    const flatAt = (x: number, z: number): boolean => {
      const c = cellOf(p, Math.floor(x / CELL), Math.floor(z / CELL));
      return p.kind[c] === FLOOR && p.level[c] === r.level && p.room[c] === r.id;
    };
    const ring = r.rounds?.[0];
    const m = ring && r.rounds!.length === 1 ? { x: ring.x, z: ring.z } : { x: (r.x + r.w / 2) * CELL, z: (r.z + r.d / 2) * CELL };
    if (land.kin === 'halls' && land.id !== 'foundry' && r.kind !== 'entry') {
      for (let n = r.kind === 'boss' || rnd() < 0.45 ? 1 : 2, go = 0; n > 0 && go < 14; go++) {
        const [x, z] = [(r.x + 1.5 + rnd() * (r.w - 3)) * CELL, (r.z + 1.5 + rnd() * (r.d - 3)) * CELL];
        if (!flatAt(x, z) || p.breaches.some((b) => Math.hypot(b.x - x, b.z - z) < 13)) continue;
        n--;
        p.breaches.push({ x, y: r.level * RISE + r.high + 1.2, z, r: 1.7 + rnd() * 1.1 });
        p.bays.push({ kind: 'mount', x, y: r.level * RISE, z, turn: rnd() * 6.28, top: 0, high: r.level * RISE + r.high, wide: 3, deep: 0, zone: 0, room: r.id });
      }
    }
    if (flatAt(m.x, m.z) && r.kind !== 'entry') p.bays.push({ kind: 'landmark', ...m, y: r.level * RISE, turn: 0, top: 0, high: r.level * RISE + r.high, wide: ring ? ring.r : 6, deep: 0, zone: p.zone[cellOf(p, Math.floor(m.x / CELL), Math.floor(m.z / CELL))] ? 1 : 0, room: r.id });
  }
}

/** Once the ground has settled everything goes up and down with it. */
export function rest(p: Place): void {
  for (const b of p.upper) {
    const lift = liftAt(p, b.x + Math.sin(b.turn) * 0.35, b.z + Math.cos(b.turn) * 0.35);
    b.y += lift;
    b.top += lift;
  }
  for (const b of p.bays) {
    const [nx, nz] = [Math.sin(b.turn), Math.cos(b.turn)];
    const y = floorAt(p, b.x + nx * 0.35, b.z + nz * 0.35);
    if (y < Infinity && b.kind !== 'stair') {
      b.top += y - b.y;
      b.y = y;
    }
    if (b.x2 !== undefined && b.z2 !== undefined) {
      const y2 = floorAt(p, b.x2 + nx * 0.35, b.z2 + nz * 0.35);
      if (y2 < Infinity) b.y2 = y2;
    }
  }
}
