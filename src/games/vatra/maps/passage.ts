import { luck } from '../world/chance';
import type { Order } from '../world/dig';
import { wallAt } from '../world/ground';
import { crowded, flat, set, type Site } from '../world/site';
import { BiomeRegistry } from '../world/biomes/registry';
import { CELL, DX, DZ, FLOOR, PIT, RISE, VOID, type Bay, type Joint, type Place, type RoomPlan, type Spot } from '../world/plan';
import type { End, Leg } from '../world/streamer';

/**
 * How one place of the drift goes over into the next. Both have the same winding tunnel, cell by cell: the old place ends
 * with it, the new one begins with it. While everybody is in its middle, the one is taken for the other, and all that
 * moves is moved by the way between the two corners.
 */

/** Cells along the way and across it. */
export const LONG = 12;
const WIDE = 6;
const LANE = 2;
/** Between the tunnel and whatever the place has dug. */
const GAP = 1;
/** What is above open land. */
const SKY = 34;
/** The vault of a tunnel is that of the ways in the land it belongs to, which both places know. */
const lowOf = (land: Place['biome']): number => BiomeRegistry[land].lay.high.way;
/** From this cell on somebody is far enough in: from here neither end is to be seen. */
export const DEEP = 4.5;

/** u goes the way of the tunnel, v across. In by the middle, once around a corner and back, out by the middle. */
const bends = (seed: number): { u: number; v: number }[] => {
  const aside = luck(seed, 1, 5) < 0.5 ? 0 : 4;
  const a = 3 + Math.floor(luck(seed, 2, 5) * 2);
  const b = 8 + Math.floor(luck(seed, 3, 5) * 2);
  const out: { u: number; v: number }[] = [];
  for (let u = 0; u < LONG; u++) {
    const across = u === a || u === a + 1 || u === b || u === b + 1;
    const beside = u > a && u <= b;
    for (let v = 0; v < WIDE; v++) if ((across && v >= Math.min(2, aside) && v < Math.max(2, aside) + LANE) || (!across && v >= (beside ? aside : 2) && v < (beside ? aside : 2) + LANE)) out.push({ u, v });
  }
  return out;
};
/** From the way of a joint to cells of its box, in cells and parts of them. */
const turned = (dir: number, u: number, v: number): [number, number] => (dir === 0 ? [u, v] : dir === 1 ? [v, u] : dir === 2 ? [LONG - u, v] : [v, LONG - u]);
export const spotOf = (j: Joint, u: number, v: number): Spot => {
  const [a, b] = turned(j.dir, u, v);
  return { x: (j.i + a) * CELL, y: j.level * RISE, z: (j.k + b) * CELL };
};
/** How far along it somebody is, in cells. NaN outside of it. */
export function along(j: Joint, q: { x: number; z: number }): number {
  const [a, b] = [q.x / CELL - j.i, q.z / CELL - j.k];
  if (a < 0 || b < 0 || a > j.w || b > j.d) return NaN;
  return j.dir === 0 ? a : j.dir === 1 ? b : j.dir === 2 ? LONG - a : LONG - b;
}
/** The way from the old place to the new one. */
export const between = (out: Joint, into: Joint): Spot => ({ x: (into.i - out.i) * CELL, y: (into.level - out.level) * RISE, z: (into.k - out.k) * CELL });
export const endOf = (p: Place, side: Joint['side']): Joint | null => p.ends?.find((j) => j.side === side) ?? null;
/** Its cells, counted from its corner. The same for the same seed, wherever it lies. */
export const cellsIn = (j: Pick<Joint, 'seed' | 'dir'>): [number, number][] => bends(j.seed).map(({ u, v }) => turned(j.dir, u + 0.5, v + 0.5)).map(([a, b]) => [Math.floor(a), Math.floor(b)]);

interface Lane {
  /** The first cell in front of the room, and how many until the edge of what is dug. */
  cells: [number, number][];
  /** The cell of the box at which the tunnel is joined on, before the place has grown. */
  i: number;
  k: number;
}
/** A straight way from a wall of the room to the edge of the place, `dir` away from the room. */
function lane(s: Site, r: RoomPlan, dir: number, seed: number): Lane | null {
  const { p } = s;
  const x = dir === 0 || dir === 2;
  const up = dir === 0 || dir === 1;
  const size = x ? p.w : p.d;
  const at = (u: number, v: number): [number, number] => (x ? [up ? u : size - 1 - u, v] : [v, up ? u : size - 1 - u]);
  const rim = up ? (x ? r.x + r.w : r.z + r.d) : size - (x ? r.x : r.z);
  const [v0, wide] = x ? [r.z, r.d] : [r.x, r.w];
  const kind = (u: number, v: number): number => {
    const [i, k] = at(u, v);
    return i < 0 || k < 0 || i >= p.w || k >= p.d ? VOID : p.kind[k * p.w + i]!;
  };
  const wild = (u: number, v: number): boolean => kind(u, v) === VOID || (kind(u, v) === PIT && p.room[at(u, v)[1] * p.w + at(u, v)[0]] === -1);
  const edge = Math.max(1, Math.floor(wide * (s.land(r).lay.ragged > 0.3 ? 0.28 : 0.15)));
  const list = Array.from({ length: wide - LANE + 1 - 2 * edge }, (_, n) => v0 + edge + n);
  // The middle of the wall first, and then to both sides of it.
  list.sort((a, b) => Math.abs(a - v0 - (wide - LANE) / 2) - Math.abs(b - v0 - (wide - LANE) / 2) + (luck(a, b, seed) - 0.5) * 0.1);
  next: for (const v of list) {
    for (let u = rim; u < size; u++) for (let n = -1; n <= LANE; n++) if (!wild(u, v + n)) continue next;
    // Inwards through a rim that comes and goes, until there is even ground.
    const inner: [number, number][] = [];
    for (let n = 0; n < LANE; n++)
      for (let u = rim - 1, left = 5; ; u--, left--) {
        const [i, k] = at(u, v + n);
        if (flat(p, r, i, k)) break;
        if (left <= 0 || kind(u, v + n) !== VOID) continue next;
        inner.push([i, k]);
      }
    // Nothing stands behind the door, and there is even ground to step on.
    const foot = Math.max(1, ...inner.map(([i, k]) => (x ? Math.abs(i - at(rim - 1, v)[0]) : Math.abs(k - at(rim - 1, v)[1])) + 1));
    for (let u = rim - 1 - foot; u >= rim - 2 - foot; u--)
      for (let n = 0; n < LANE; n++) {
        const [i, k] = at(u, v + n);
        if (!flat(p, r, i, k) || crowded(p, (i + 0.5) * CELL, (k + 0.5) * CELL, 1.7)) continue next;
      }
    for (const [i, k] of inner) set(p, i, k, FLOOR, r.level, 0, r.level * RISE + r.high, r.id);
    const cells: [number, number][] = [];
    for (let u = rim; u < size + GAP; u++) for (let n = 0; n < LANE; n++) cells.push(at(u, v + n));
    const [i, k] = at(size + GAP, v);
    return { cells, i, k };
  }
  return null;
}

/** More rock around everything. What has x and z is in metres, what has i and k in cells, and rooms are in cells as well. */
function grow(s: Site, left: number, top: number, right: number, bottom: number): void {
  if (!left && !top && !right && !bottom) return;
  const { p } = s;
  const [w, d] = [p.w + left + right, p.d + top + bottom];
  const all = p as unknown as Record<string, unknown>;
  for (const [name, old] of Object.entries(all)) {
    if (!ArrayBuffer.isView(old) || (old as Uint8Array).length !== p.w * p.d) continue;
    const from = old as Uint8Array;
    const to = new (from.constructor as Uint8ArrayConstructor)(w * d);
    if (name === 'room') to.fill(-1);
    for (let k = 0; k < p.d; k++) to.set(from.subarray(k * p.w, (k + 1) * p.w), (k + top) * w + left);
    all[name] = to;
  }
  Object.assign(p, { w, d });
  const seen = new Set<object>();
  const move = (q: unknown): void => {
    if (typeof q !== 'object' || q === null || seen.has(q)) return;
    seen.add(q);
    if (Array.isArray(q)) return q.forEach(move);
    if (ArrayBuffer.isView(q)) return;
    const o = q as Record<string, unknown>;
    if (typeof o.i === 'number' && typeof o.k === 'number') Object.assign(o, { i: o.i + left, k: o.k + top });
    else if (typeof o.x === 'number' && typeof o.z === 'number') Object.assign(o, { x: o.x + left * CELL, z: o.z + top * CELL });
    for (const v of Object.values(o)) move(v);
  };
  for (const r of p.rooms) {
    r.x += left;
    r.z += top;
    move(r.split);
    move(r.rounds);
    seen.add(r);
  }
  move(p);
  for (const list of s.doors.values()) move(list);
  move(s.highs);
}

/** Joins the tunnels of a leg to a place that is as good as dug. False when there is no room for them. */
export function cut(s: Site, leg: Leg): boolean {
  const { p } = s;
  const [first, last] = [p.rooms[0]!, p.rooms.find((r) => r.kind === 'boss')!];
  const ways: { side: Joint['side']; end: End; room: RoomPlan; dir: number; zone: 0 | 1; open: boolean; lane: Lane }[] = [];
  for (const [side, end, room] of [['in', leg.in, first], ['out', leg.out, last]] as const) {
    if (!end) continue;
    // One comes in from behind, and leaves ahead.
    const dir = side === 'in' ? (end.dir + 2) % 4 : end.dir;
    const l = lane(s, room, dir, end.seed);
    if (!l) return false;
    ways.push({ side, end, room, dir, zone: side === 'in' ? 1 : 0, open: s.land(room).open, lane: l });
  }
  // The corner of every box. Its way out lies in the rows 2 and 3, on the side of the place.
  const boxes = ways.map(({ lane: l, dir }) => (dir === 0 ? { i: l.i, k: l.k - 2 } : dir === 2 ? { i: l.i - LONG + 1, k: l.k - 2 } : dir === 1 ? { i: l.i - 2, k: l.k } : { i: l.i - 2, k: l.k - LONG + 1 }));
  const sizes = ways.map(({ dir }) => (dir & 1 ? { w: WIDE, d: LONG } : { w: LONG, d: WIDE }));
  const [lo, hi] = [{ i: 0, k: 0 }, { i: p.w, k: p.d }];
  boxes.forEach((b, n) => {
    lo.i = Math.min(lo.i, b.i - 1);
    lo.k = Math.min(lo.k, b.k - 1);
    hi.i = Math.max(hi.i, b.i + sizes[n]!.w + 1);
    hi.k = Math.max(hi.k, b.k + sizes[n]!.d + 1);
  });
  const [left, top] = [-lo.i, -lo.k];
  grow(s, left, top, hi.i - p.w, hi.k - p.d);
  const start = { ...p.start };
  p.ends = [];
  ways.forEach((way, n) => {
    const { side, end, room, dir, zone, open } = way;
    const level = room.level;
    const box = { i: boxes[n]!.i + left, k: boxes[n]!.k + top };
    const joint: Joint = { side, seed: end.seed, dir: end.dir, ...box, ...sizes[n]!, level, land: zone ? p.from! : p.biome };
    p.ends!.push(joint);
    const lead = way.lane.cells.map(([i, k]) => [i + left, k + top] as [number, number]);
    lead.forEach(([i, k], m) => {
      const near = m >= lead.length - 2 * LANE;
      set(p, i, k, FLOOR, level, 0, level * RISE + (open && !near ? SKY : lowOf(joint.land)), -1);
      p.zone[k * p.w + i] = zone;
    });
    for (const [a, b] of cellsIn(joint)) {
      const [i, k] = [box.i + a, box.k + b];
      set(p, i, k, FLOOR, level, 0, level * RISE + lowOf(joint.land), -1);
      p.zone[k * p.w + i] = zone;
    }
    dress(p, joint);
    const [i, k] = lead[0]!;
    const door = { i, k, dir: (dir + 2) % 4, wide: LANE };
    s.doors.get(room.id)!.push(door);
    if (side === 'in') Object.assign(start, spotOf(joint, LONG / 2 + 0.5, bends(end.seed).filter((q) => q.u === 6).reduce((sum, q) => sum + q.v + 0.5, 0) / LANE));
    else if (leg.gate) p.gates.push(...lead.slice(0, LANE).map(([a, b]) => ({ i: a, k: b, dir: door.dir })));
  });
  p.start = start;
  if (!leg.gate) {
    Object.assign(last, { kind: 'hall' });
    p.boss = null;
    p.gates = [];
  }
  return true;
}

/** So much of it is the same in both places: at its very ends one is open where the other is shut. */
export const SAME = [1.6, LONG - 2.4] as const;
const same = (j: Joint, q: { x: number; z: number }): boolean => along(j, q) > SAME[0] && along(j, q) < SAME[1];
/** Metres between two torches in it. */
const DARK = 10.5;

/** Every tunnel lights itself, whatever else burns in a place. Gives back the walls in it: they are taken. */
export function lit(p: Place): ReadonlySet<Bay> {
  const own = new Set<Bay>();
  for (const j of p.ends ?? []) {
    const hung: { x: number; z: number }[] = [];
    const far = (x: number, z: number): boolean => hung.every((q) => Math.hypot(q.x - x, q.z - z) > DARK);
    const hang = (x: number, z: number, nx: number, nz: number): void => {
      hung.push({ x, z });
      p.lamps.push({ kind: 'torch', x: x + nx * 0.12, y: j.level * RISE + 2.55, z: z + nz * 0.12, turn: Math.atan2(nz, nx) });
    };
    const walls = p.bays.filter((b) => same(j, b));
    for (const b of walls.sort((a, c) => Math.round((a.x - c.x) * 100) || a.z - c.z)) {
      own.add(b);
      if (b.kind !== 'wall' || b.wide < 1.7 || !far(b.x, b.z)) continue;
      b.kind = 'torch';
      hang(b.x, b.z, Math.sin(b.turn), Math.cos(b.turn));
    }
    // Bare rock has no faces of its own: from the middle of the way straight to it.
    const cells = cellsIn(j);
    const mine = new Set(cells.map(([a, b]) => b * 64 + a));
    for (const [a, b] of cells) {
      const [mx, mz] = [(j.i + a + 0.5) * CELL, (j.k + b + 0.5) * CELL];
      for (let dir = 0; dir < 4 && far(mx, mz); dir++) {
        if (mine.has((b - DZ[dir]!) * 64 + a - DX[dir]!)) continue;
        let d = 0;
        while (d < 3.4 && wallAt(p, mx - DX[dir]! * d, mz - DZ[dir]! * d) > 0.06) d += 0.05;
        const [x, z] = [mx - DX[dir]! * d, mz - DZ[dir]! * d];
        if (d < 3.4 && same(j, { x, z }) && walls.every((w) => Math.hypot(w.x - x, w.z - z) > 2.4)) hang(x, z, DX[dir]!, DZ[dir]!);
      }
    }
  }
  return own;
}

/** What stands and hangs in the tunnel comes from its own seed, so it is the same from both sides. */
function dress(p: Place, j: Joint): void {
  const cells = cellsIn(j);
  const own = new Set(cells.map(([a, b]) => b * 64 + a));
  const y = j.level * RISE;
  for (const [a, b] of cells) {
    const u = along(j, { x: (j.i + a + 0.5) * CELL, z: (j.k + b + 0.5) * CELL });
    // The first and the last cells look different from both sides: one is open where the other is shut.
    if (u < 1 || u > LONG - 1) continue;
    for (let dir = 0; dir < 4; dir++) {
      if (own.has((b - DZ[dir]!) * 64 + a - DX[dir]!)) continue;
      if (luck(a, b, j.seed) < 0.12) p.decor.push({ kind: 'rubble', x: (j.i + a + 0.5 - DX[dir]! * 0.36) * CELL, y, z: (j.k + b + 0.5 - DZ[dir]! * 0.36) * CELL, turn: luck(b, a, j.seed) * 6.28, size: 0.6 + luck(a, b, j.seed + 1) * 0.5 });
      break;
    }
  }
  // Fallen stones at the end that leads nowhere: one has come through there, or nobody has dug on yet.
  const u = j.side === 'in' ? 0.45 : LONG - 0.45;
  for (const v of [2.5, 3.4]) p.decor.push({ kind: 'rubble', ...spotOf(j, u, v), turn: v * 2, size: 1.5 });
}

/** The order for a leg of the drift. */
export const orderOf = (leg: Leg, tier: number, mods?: Order['mods']): Order => ({ biome: leg.biome, tier, seed: leg.seed, mods, from: leg.from ?? undefined, cut: (s) => cut(s, leg) });
export const openLand = (p: Place): boolean => BiomeRegistry[p.biome].open;
