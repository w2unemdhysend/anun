import { bed, leave } from '../art/leavings';
import { lifted, settling } from '../art/plan';
import { dice } from '../audio/dice';
import { stock } from '../items/fixtures';
import { beyondIn } from './beyond';
import { sow } from './thicket';
import { BiomeRegistry } from './biomes/registry';
import type { BiomePlan } from './biomes/types';
import { GRAND, TIGHT } from './architecturalPlans';
import { anchors, fenced, hangings, kept, rewards, secrets, wallUp } from './finds';
import { furnish, storeys, torches } from './furnish';
import { cellAt, liftAt, openAt } from './ground';
import { bays, carve, openings, rest, styles } from './levelCraft';
import { people, wonders } from './people';
import { blank, CELL, DX, DZ, FLOOR, middle, PIT, RAMP, RISE, VOID, type BiomeId, type Place, type RoomKind, type RoomPlan } from './plan';
import { done, heaveOf, shapeOf } from './reliefCraft';
import { heights } from './shapes';
import { cellsOf, int, pick, set, type Rnd, type Site } from './site';
import { reach } from './ways';

/** What the affixes of a stone change about a place. 1 and 0 are the usual. */
export interface Mods {
  /** Times as many dead. */
  packs?: number;
  /** Chance of a champion in a pack, on top of the usual one. */
  elites?: number;
  ice?: number;
  spikes?: number;
  barrels?: number;
}
export interface Order {
  biome: BiomeId;
  tier: number;
  seed: number;
  mods?: Mods;
  /** The land in front, when it is another one than usual. */
  from?: BiomeId;
  /** The last word on the shape, before anybody moves in. False: dig another one. */
  cut?: (s: Site) => boolean;
}

/** Rooms lie on a coarse grid of squares, one in each, so no two of them ever meet. */
const MARGIN = 2;
const COLS = 5;
const ROWS = 5;
/** How much of the height of its land each room has. Corridors are lower: a hall behind one feels twice as high. */
const VAULT: Record<RoomKind, number> = { entry: 0.8, hall: 0.92, ritual: 1, side: 0.8, boss: 1, haven: 1 };
/** Under the sky nothing ends the way up. */
export const SKY = 34;

/** Metres from the rim of a pit down to its bed. */
const DEEP: Record<BiomePlan['pit'], number> = { abyss: 14, chasm: 7, lava: 5.5, deep: 3 };

/** The dungeon of a stone. The same order always gives the same one. */
export const dig = (o: Order): Place => done(digging(o));
/** The same in slices of a few milliseconds, for whoever digs while others play. */
export function* digging(o: Order): Generator<void, Place> {
  for (let go = 0; go < 600; go++) {
    const p = yield* attempt(o, dice((o.seed ^ Math.imul(go + 1, 0x9e3779b1) ^ Math.imul(o.tier, 0x85ebca6b)) >>> 0));
    if (p) return p;
  }
  throw new Error(`no dungeon for ${o.biome} ${o.tier} ${o.seed}`);
}

function* attempt(o: Order, rnd: Rnd): Generator<void, Place | null> {
  const land = BiomeRegistry[o.biome];
  const front = o.from ?? land.from;
  const tile = land.lay.tile;
  const halls = 3 + Math.min(3, Math.floor(o.tier / 3));
  const path = wander(rnd, halls + 2);
  if (!path) return null;
  const taken = new Set(path);
  const tiles: { at: number; kind: RoomKind; from: number }[] = path.map((at, n) => ({ at, kind: n === 0 ? 'entry' : n === path.length - 1 ? 'boss' : 'hall', from: n - 1 }));
  // One ritual hall is always there, in the middle of the way.
  const mid = 1 + Math.floor((halls - 1) / 2);
  tiles[mid]!.kind = 'ritual';
  for (let n = 1; n <= halls; n++) if (Math.abs(n - mid) > 1 && rnd() < 0.5) tiles[n]!.kind = 'ritual';
  // Rooms beside the way, for whoever looks for more.
  for (let n = 1, left = 1 + (o.tier > 3 ? 1 : 0) + (o.tier > 7 ? 1 : 0); n <= halls && left; n++) {
    const free = around(path[n]!).filter((t) => !taken.has(t));
    if (!free.length || rnd() < 0.25) continue;
    const at = pick(rnd, free);
    taken.add(at);
    tiles.push({ at, kind: 'side', from: n });
    left--;
  }

  // Only as large as needed.
  const cols = [...taken].map((t) => t % COLS);
  const rows = [...taken].map((t) => Math.floor(t / COLS));
  const [c0, r0] = [Math.min(...cols), Math.min(...rows)];
  const p = blank(o.biome, (Math.max(...cols) - c0 + 1) * tile, (Math.max(...rows) - r0 + 1) * tile);
  p.tier = o.tier;
  p.from = front;
  p.deep = DEEP[land.pit];
  // The first steps are taken in the land in front of it.
  const before = halls > 3 ? 2 : 1;
  const landOf = (r: RoomPlan): BiomePlan => (r.id < before ? BiomeRegistry[front] : land);
  if (land.nature.shore || BiomeRegistry[front].nature.shore) p.sea = int(rnd, 0, 3);
  const s: Site = { p, rnd, o, doors: new Map(), highs: [], land: landOf };

  for (const [id, t] of tiles.entries()) {
    const from = p.rooms[t.from];
    const own = id < before ? BiomeRegistry[front] : land;
    const [a, b] = own.lay[t.kind as Exclude<RoomKind, 'haven'>];
    const most = tile - 2 * MARGIN;
    const [rw, rd] = [Math.min(most, int(rnd, a, b)), Math.min(most, int(rnd, a, b))];
    const x = ((t.at % COLS) - c0) * tile + int(rnd, MARGIN, tile - MARGIN - rw);
    const z = (Math.floor(t.at / COLS) - r0) * tile + int(rnd, MARGIN, tile - MARGIN - rd);
    const level = (from?.level ?? 0) + (from ? pick(rnd, [-1, -1, 0, 0, 1, 1]) : 0);
    const r: RoomPlan = { id, kind: t.kind, x, z, w: rw, d: rd, level, high: own.open ? SKY : own.lay.high.hall * VAULT[t.kind] };
    p.rooms.push(r);
    s.doors.set(id, []);
    carve(s, r);
    if (id < before) for (let k = r.z; k < r.z + r.d; k++) for (let i = r.x; i < r.x + r.w; i++) p.zone[k * p.w + i] = 1;
    if (from && !corridor(s, from, r, id < before ? 1 : from.id < before ? 0.5 : 0, own)) return null;
  }
  // First everything that is ground: heights, pits, the sea. Then the walls and rims find their shape, and only then something is put there.
  yield;
  for (const r of p.rooms) {
    storeys(s, r);
    yield;
  }
  // A place without a high spot is one that is only walked through.
  if (!heights(s)) return null;
  yield;
  edges(s);
  yield;
  if (!p.pads.length || !p.kind.includes(PIT)) return null;
  const first = middle(p.rooms[0]!);
  p.start = { ...first, y: p.rooms[0]!.level * RISE };
  const last = p.rooms.find((r) => r.kind === 'boss')!;
  p.boss = { ...middle(last), y: last.level * RISE };
  p.gates = s.doors.get(last.id)!.flatMap((g) => cellsOf(g).map(([i, k]) => ({ i, k, dir: g.dir })));
  if (o.cut && !o.cut(s)) return null;
  yield;
  if (!whole(s)) return null;
  p.seed = Math.floor(rnd() * 0x7fffffff);
  if (!(yield* shaped(s))) return null;
  for (const r of p.rooms) {
    yield;
    furnish(s, r);
  }
  yield;
  anchors(s);
  yield;
  torches(s);
  yield;
  lanes(s);
  openings(s);
  yield* settling(p);
  yield;
  leave(p);
  yield;
  wonders(s, p.rooms[mid]!);
  for (const r of p.rooms) people(s, r);
  hangings(s);

  const from = reach(p, p.start.x, p.start.z);
  p.packs = p.packs.filter((q) => from.has(q.x, q.z));
  if ((p.shrine && !from.has(p.shrine.x, p.shrine.z)) || !p.keeper || !from.has(p.keeper.x, p.keeper.z)) return null;
  if (!natural(land, p)) return null;
  yield* settled(s);
  yield;
  // What lies behind the walls takes longest, so it is made here in parts, and `sow` finds it.
  yield* beyondIn(p);
  yield;
  sow(p);
  yield;
  stocked(s, p.rooms);
  return p;
}

/** Once the bare cells stand (and `p.seed`): what the rooms are built of, their walls and rims, and the places for things along them. */
export function* shaped(s: Site): Generator<void, boolean> {
  styles(s);
  s.keep = kept(s);
  secrets(s);
  yield;
  yield* shapeOf(s.p);
  // Once in hundreds of places both sides of a thin rock have run into each other, and a cell is no longer where it was.
  if (s.p.kind.some((kind, c) => kind !== VOID && cellAt(s.p, ((c % s.p.w) + 0.5) * CELL, (Math.floor(c / s.p.w) + 0.5) * CELL) !== c)) return false;
  wallUp(s.p);
  yield;
  bays(s);
  return true;
}
/** What can be bought and found in these rooms. Nothing of it stands where one climbs. */
export function stocked(s: Site, rooms: RoomPlan[]): void {
  const { p } = s;
  const posts = [...p.posts, ...fenced(s)];
  const n = posts.length;
  p.fixtures = stock({ ...p, rooms, posts }, p.seed);
  p.posts.push(...posts.slice(n));
  rewards(s);
}
/** Once everything has its place: uneven ground, and all that stands on it goes up and down with it. */
export function* settled({ p }: Site): Generator<void, void> {
  p.urns = p.urns.filter((q) => openAt(p, q.x, q.y + 0.5, q.z));
  // The rails of a flight come after them: no barrel stands in the post at its end.
  p.barrels = p.barrels.filter((q) => openAt(p, q.x, q.y + 0.5, q.z, 0.3));
  yield* heaveOf(p);
  sink(p);
  lifted(p);
  rest(p);
  bed(p);
}

/** Whether one gets from the start to the master, and through every door. */
function whole({ p, doors }: Site): boolean {
  const from = reach(p, p.start.x, p.start.z);
  if (p.boss && !from.has(p.boss.x, p.boss.z)) return false;
  for (const list of doors.values()) if (list.some((g) => cellsOf(g).some(([i, k]) => !from.cell(i, k)) || !from.cell(g.i + DX[g.dir]!, g.k + DZ[g.dir]!))) return false;
  return true;
}

/** Whatever stands on the ground goes up and down with it. */
export function sink(p: Place): void {
  for (const list of [p.urns, p.barrels, p.spikes, p.brush, p.pods, p.low, p.steams, p.lamps, p.decor, p.packs, p.hangings]) for (const q of list as { x: number; y: number; z: number }[]) q.y += liftAt(p, q.x, q.z);
  for (const q of p.posts) q.y += liftAt(p, q.x, q.z);
  for (const q of [p.shrine, p.keeper, p.start, p.boss]) if (q) q.y += liftAt(p, q.x, q.z);
}

/** A land without what it is known for would be a disappointment. */
function natural({ nature: n }: BiomePlan, p: Place): boolean {
  return !((n.pools ?? 0) > 1 && !p.water.length) && !(n.flood && !p.water.length) && !(n.brush && !p.brush.length) && !(n.gears && !p.gears.length) && !(n.steams && !p.steams.length)
    && !((n.pods ?? 0) > 1 && !p.pods.length) && !(n.caps && !p.pads.some((q) => q.look === 'cap')) && !(n.low && !p.low.length) && !((n.ice ?? 0) > 1 && !p.ice.length);
}

const around = (t: number): number[] => {
  const [c, r] = [t % COLS, Math.floor(t / COLS)];
  return [c > 0 ? t - 1 : -1, c < COLS - 1 ? t + 1 : -1, r > 0 ? t - COLS : -1, r < ROWS - 1 ? t + COLS : -1].filter((n) => n >= 0);
};
/** A way over the coarse grid that never crosses itself. */
function wander(rnd: Rnd, long: number): number[] | null {
  const way = [int(rnd, 0, COLS * ROWS - 1)];
  while (way.length < long) {
    const next = around(way.at(-1)!).filter((t) => !way.includes(t));
    if (!next.length) return null;
    way.push(pick(rnd, next));
  }
  return way;
}

/** A way with a ramp where the floors differ and a bend where the doors do. `zone`: how much of it belongs to the land one comes from. */
function corridor(s: Site, from: RoomPlan, to: RoomPlan, zone: number, land: BiomePlan): boolean {
  const { p, rnd } = s;
  const { tile, lane, bridge } = BiomeRegistry[p.biome].lay;
  const across = Math.floor(from.x / tile) !== Math.floor(to.x / tile);
  const [a, b] = (across ? from.x < to.x : from.z < to.z) ? [from, to] : [to, from];
  // u runs from a to b, v sideways.
  const [ua, ub] = across ? [a.x + a.w, b.x - 1] : [a.z + a.d, b.z - 1];
  const long = ub - ua + 1;
  const rise = b.level - a.level;
  const n = Math.abs(rise);
  // Narrow, so that the hall behind it opens up: in high lands now and then, in low ones always. To a master leads a wide way.
  const squeeze = to.kind !== 'boss' && rnd() < 0.45;
  const vault = (own: BiomePlan): number => (own.kin !== 'halls' ? own.lay.high.way : to.kind === 'boss' ? Math.max(GRAND.high[0], own.lay.high.way) : squeeze ? TIGHT.high : own.lay.high.way);
  if (long < lane + 1 + n) return false;
  const [va, wa, vb, wb] = across ? [a.z, a.d, b.z, b.d] : [a.x, a.w, b.x, b.w];
  // The master of the place is reached through the middle of a wall, and nobody enters through a corner.
  const door = (r: RoomPlan, v: number, w: number) => {
    const half = Math.floor((w - lane) / 2);
    if (r.kind === 'boss') return v + half + int(rnd, 0, 1) * ((w - lane) & 1);
    const edge = s.land(r).lay.ragged > 0.3 ? Math.floor(w * 0.28) : 1;
    return int(rnd, v + Math.min(edge, half), v + w - lane - Math.min(edge, half));
  };
  for (let go = 0; go < 10; go++) {
    const [da, db] = [door(a, va, wa), door(b, vb, wb)];
    const rampFirst = rnd() < 0.5;
    const bend = rampFirst ? int(rnd, ua + 1 + n, ub - lane + 1) : int(rnd, ua, ub - lane - n);
    if (bend < ua || bend + lane - 1 > ub) continue;
    const ramp = rampFirst ? ua + 1 : bend + lane;
    if (n && (ramp < ua || ramp + n - 1 > ub - (rampFirst ? 0 : 1) + (rampFirst ? 0 : 1))) continue;
    const cells: { i: number; k: number; kind: number; level: number; dir: number; u: number }[] = [];
    const put = (u: number, v: number, kind: number, level: number, dir: number) => cells.push({ i: across ? u : v, k: across ? v : u, kind, level, dir, u });
    for (let u = ua; u <= ub; u++) {
      const inBend = u >= bend && u <= bend + lane - 1;
      const v0 = inBend ? Math.min(da, db) : u < bend ? da : db;
      const v1 = (inBend ? Math.max(da, db) : u < bend ? da : db) + lane - 1;
      const on = u >= ramp && u < ramp + n;
      const level = a.level + Math.sign(rise) * Math.max(0, Math.min(n, u - ramp));
      for (let v = v0; v <= v1; v++) {
        if (!on) put(u, v, FLOOR, u < ramp ? a.level : b.level, 0);
        else if (rise > 0) put(u, v, RAMP, level, across ? 0 : 1);
        else put(u, v, RAMP, level - 1, across ? 2 : 3);
      }
    }
    const own = new Set(cells.map((q) => q.k * p.w + q.i));
    const free = cells.every(({ i, k }) => {
      if (p.kind[k * p.w + i] !== VOID) return false;
      for (let dir = 0; dir < 4; dir++) {
        const c = (k + DZ[dir]!) * p.w + i + DX[dir]!;
        if (!own.has(c) && p.kind[c] !== VOID && p.room[c] !== a.id && p.room[c] !== b.id) return false;
      }
      return true;
    });
    if (!free) continue;
    // Where one land becomes the other there is a tunnel through whatever stands between them.
    // Never along a bend: there the border would run down the middle of the way.
    let seam = zone === 0.5 ? Math.floor((ua + ub) / 2) : NaN;
    if (zone === 0.5) {
      const bent = (u: number): number => (u >= bend && u <= bend + lane - 1 && da !== db ? 1 : 0);
      const cost = (u: number): number => (bent(u) + bent(u + 1)) * 100 + Math.abs(u - (ua + ub) / 2 + 0.5);
      for (let u = ua; u < ub; u++) if (cost(u) < cost(seam)) seam = u;
    }
    for (const q of cells) {
      const base = q.level + (q.kind === RAMP ? 1 : 0);
      const tunnel = Math.abs(q.u - seam) <= 1 || q.u === seam + 1;
      const mine = zone === 1 || (zone === 0.5 && (q.u <= seam) === (a === from));
      const before = BiomeRegistry[land.id === p.biome ? p.from! : land.id];
      const open = mine ? before.open : land.open;
      set(p, q.i, q.k, q.kind, q.level, q.dir, base * RISE + (open && !tunnel ? SKY : vault(mine ? before : land)), -1);
      if (mine) p.zone[q.k * p.w + q.i] = 1;
    }
    if (zone === 0.5) {
      const beside = new Set(cells.filter((q) => q.u === (a === from ? seam + 1 : seam)).map((q) => (across ? q.k : q.i)));
      const line = cells.filter((q) => q.u === (a === from ? seam : seam + 1) && beside.has(across ? q.k : q.i));
      p.pass.push(...line.map((q) => ({ i: q.i, k: q.k, dir: across ? (a === from ? 0 : 2) : a === from ? 1 : 3 })));
    }
    s.doors.get(a.id)!.push(across ? { i: ua, k: da, dir: 2, wide: lane } : { i: da, k: ua, dir: 3, wide: lane });
    s.doors.get(b.id)!.push(across ? { i: ub, k: db, dir: 0, wide: lane } : { i: db, k: ub, dir: 1, wide: lane });
    // Through whatever is left of its square the way leads on until the room begins. In halls that is still a passage, under the sky it is the room.
    for (const [r, v, u0, du, list] of [[a, da, ua - 1, -1, s.doors.get(a.id)!], [b, db, ub + 1, 1, s.doors.get(b.id)!]] as const) {
      const g = list.at(-1)!;
      const at = (u: number, w: number): [number, number] => (across ? [u, w] : [w, u]);
      const inside = (u: number): boolean => (across ? u >= r.x && u < r.x + r.w : u >= r.z && u < r.z + r.d);
      let passage = s.land(r).kin === 'halls' || s.land(r).kin === 'city';
      for (let u = u0; inside(u); u += du) {
        const row = Array.from({ length: lane }, (_, w) => at(u, v + w)).filter(([i, k]) => p.kind[k * p.w + i] === VOID);
        if (!row.length) break;
        passage &&= row.length === lane && [at(u, v - 1), at(u, v + lane)].every(([i, k]) => p.kind[k * p.w + i] === VOID);
        for (const [i, k] of row) {
          const c = k * p.w + i;
          const before = c - (across ? du : du * p.w);
          set(p, i, k, FLOOR, r.level, 0, passage ? p.high[before]! : r.level * RISE + r.high, passage ? -1 : r.id);
          p.zone[c] = s.land(r).id === p.from ? 1 : 0;
        }
        if (passage) {
          if (across) g.i += du;
          else g.k += du;
        }
      }
    }
    if (zone !== 0.5 && rnd() < bridge) span(p, cells);
    return true;
  }
  return false;
}

/** Nothing to the sides of a bridge. */
function span(p: Place, cells: readonly { i: number; k: number; level: number }[]): void {
  for (const q of cells)
    for (let dir = 0; dir < 4; dir++) {
      const [i, k] = [q.i + DX[dir]!, q.k + DZ[dir]!];
      const c = k * p.w + i;
      if (i < 1 || k < 1 || i > p.w - 2 || k > p.d - 2 || p.kind[c] !== VOID) continue;
      if ([0, 1, 2, 3].some((e) => (p.room[c + DX[e]! + DZ[e]! * p.w] ?? -1) >= 0)) continue;
      set(p, i, k, PIT, q.level, 0, p.high[q.k * p.w + q.i]!, -1);
      p.zone[c] = p.zone[q.k * p.w + q.i]!;
    }
}

/** What lies around the places where one can walk: the deep sea, or nothing at all. */
export function edges({ p, land }: Site): void {
  const main = BiomeRegistry[p.biome];
  const ring = (steps: number, may: (c: number, near: number) => boolean) => {
    let edge = [...p.kind.keys()].filter((c) => p.kind[c] !== VOID);
    for (let n = 0; n < steps && edge.length; n++) {
      const next: number[] = [];
      for (const c of edge)
        for (let dir = 0; dir < 4; dir++) {
          const q = c + DX[dir]! + DZ[dir]! * p.w;
          const [i, k] = [q % p.w, Math.floor(q / p.w)];
          if (i < 1 || k < 1 || i > p.w - 2 || k > p.d - 2 || p.kind[q] !== VOID || !may(q, c)) continue;
          set(p, i, k, PIT, p.level[c]!, 0, p.level[c]! * RISE + SKY, -1);
          p.zone[q] = p.zone[c]!;
          next.push(q);
        }
      edge = next;
    }
  };
  if (main.rim === 'abyss') ring(200, (_, c) => p.zone[c] !== 1);
  for (const r of p.rooms) {
    if (!land(r).nature.shore) continue;
    // Four rows of deep water behind the shallow ones.
    const back = p.sea;
    for (let k = r.z; k < r.z + r.d; k++)
      for (let i = r.x; i < r.x + r.w; i++) {
        if (p.kind[k * p.w + i] !== FLOOR || p.level[k * p.w + i] !== r.level) continue;
        const [di, dk] = [[0, -1], [1, 0], [0, 1], [-1, 0]][back] as [number, number];
        for (let n = 1; n <= 5; n++) {
          const [a, b] = [i + di * n, k + dk * n];
          const c = b * p.w + a;
          if (a < 1 || b < 1 || a > p.w - 2 || b > p.d - 2 || p.kind[c] !== VOID) break;
          if (a >= r.x && b >= r.z && a < r.x + r.w && b < r.z + r.d && n > 1) break;
          if ([0, 1, 2, 3].some((e) => {
            const q = c + DX[e]! + DZ[e]! * p.w;
            return p.kind[q] !== VOID && p.kind[q] !== PIT && p.room[q] !== r.id;
          })) break;
          set(p, a, b, PIT, r.level, 0, r.level * RISE + SKY, -1);
          p.zone[c] = p.zone[k * p.w + i]!;
        }
      }
  }
}

/** Points in the ways between rooms. */
function lanes({ p, rnd, o }: Site): void {
  const lane = BiomeRegistry[p.biome].lay.lane;
  const main = BiomeRegistry[p.biome];
  const thorns = main.kin === 'halls' || main.id === 'citadel';
  for (let k = 1; k < p.d - 1; k++)
    for (let i = 1; i < p.w - 1; i++) {
      const c = k * p.w + i;
      // The tunnel between two places of a drift is the same in both, and nothing of either.
      if (p.room[c] !== -1 || p.kind[c] !== FLOOR || p.ends?.some((e) => i >= e.i && k >= e.k && i < e.i + e.w && k < e.k + e.d)) continue;
      const y = p.level[c]! * RISE;
      // A straight piece across which a line of points fits: rock on both sides, only floor between them.
      for (const [a, b] of [[1, p.w], [p.w, 1]] as const) {
        const row = Array.from({ length: lane }, (_, m) => c + m * b);
        const straight = p.kind[c - b] === VOID && p.kind[c + lane * b] === VOID && row.every((e) => [e - a, e, e + a].every((q) => p.kind[q] === FLOOR && p.level[q] === p.level[c]));
        if (!straight || p.spikes.some((q) => Math.hypot(q.x / CELL - i, q.z / CELL - k) < 1.4) || rnd() > (thorns ? 0.1 + 0.015 * o.tier : 0) + 0.3 * (o.mods?.spikes ?? 0)) continue;
        const at = rnd() * 3;
        for (let m = 0; m < lane * 2; m++) {
          const [u, v] = [2, 1 + m * 2];
          p.spikes.push(a === 1 ? { x: i * CELL + u, y, z: k * CELL + v, at } : { x: i * CELL + v, y, z: k * CELL + u, at });
        }
      }
    }
}
