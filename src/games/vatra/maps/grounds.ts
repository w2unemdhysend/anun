import { lifted, settle } from '../art/plan';
import { dice } from '../audio/dice';
import { BiomeRegistry } from '../world/biomes/registry';
import { edges, shaped, sink, SKY, stocked, type Order } from '../world/dig';
import { anchors, hangings } from '../world/finds';
import { furnish, storeys, torches } from '../world/furnish';
import { floorAt, openAt } from '../world/ground';
import { openings, rest } from '../world/levelCraft';
import { people } from '../world/people';
import { BIOMES, blank, CELL, FLOOR, middle, PIT, RAMP, RISE, VOID, type Place, type RoomPlan, type Spot } from '../world/plan';
import { done, heaveOf } from '../world/reliefCraft';
import { heights } from '../world/shapes';
import { cellsOf, crowded, flat, flatAt, int, pick, set, type Rnd, type Site } from '../world/site';
import { reach } from '../world/ways';

/** Places that are one great ground and no row of rooms: where waves come, where something is called, where masters wait. */

/** Cells of rock around everything, and where the land ends in the sea or in nothing. */
const RIM = 2;
const SHORE = 7;

/** One kind of ground. `lay` makes heights and holes, `fill` puts there what stands on it, `shops` are the rooms in which something is sold. */
interface Ground {
  lay(s: Site): boolean;
  fill(s: Site): boolean;
  shops(p: Place): RoomPlan[];
  /** Metres around the middle that stay free. */
  heart: number;
  /** At most so many chests. */
  few?: number;
}

/** So many attempts, until one of them can be walked all over. The order in which things come is that of `dig`. */
function until(o: Order, g: Ground): Place {
  const land = BiomeRegistry[o.biome];
  const front = BiomeRegistry[o.from ?? land.from];
  for (let go = 0; go < 300; go++) {
    const p = blank(o.biome, 4, 4);
    p.from = front.id;
    const s: Site = { p, rnd: dice((o.seed ^ Math.imul(go + 1, 0x9e3779b1) ^ Math.imul(o.tier + 16 * BIOMES.indexOf(o.biome), 0x85ebca6b)) >>> 0), o, doors: new Map(), highs: [], land: (r) => (r.kind === 'entry' ? front : land) };
    p.tier = o.tier;
    p.deep = land.pit === 'abyss' ? 14 : land.pit === 'chasm' ? 7 : 3;
    if (!g.lay(s) || !walks(p)) continue;
    p.seed = Math.floor(s.rnd() * 0x7fffffff);
    if (!done(shaped(s)) || !g.fill(s)) continue;
    anchors(s, g.heart * 1.35);
    torches(s);
    openings(s);
    if (p.device) p.bays = p.bays.filter((b) => b.kind !== 'landmark');
    settle(p);
    if (p.device) heart(p, p.device, g.heart);
    // What was put along the edges may stand right where one begins.
    if (!walks(p) || !openAt(p, p.start.x, p.start.y + 1.2, p.start.z, 0.4)) continue;
    hangings(s);
    done(heaveOf(p));
    sink(p);
    if (p.device) p.device.y = floorAt(p, p.device.x + 2.5, p.device.z);
    lifted(p);
    rest(p);
    stocked(s, g.shops(p));
    if (g.few) thin(p, g.few);
    return p;
  }
  throw new Error(`no ground for ${o.biome} ${o.tier} ${o.seed}`);
}
/** Takes away all chests but the first ones, which are the best. */
function thin(p: Place, most: number): void {
  const gone = p.fixtures.filter((f) => f.kind === 'chest').slice(most);
  p.fixtures = p.fixtures.filter((f) => !gone.includes(f));
  p.posts = p.posts.filter((q) => !gone.some((f) => f.x === q.x && f.z === q.z));
}
/** Columns and the like, which come last, leave the middle alone, too. */
function heart(p: Place, at: Spot, far: number): void {
  const away = (q: { x: number; z: number }): boolean => Math.hypot(q.x - at.x, q.z - at.z) > far;
  p.pieces = p.pieces?.filter(away);
  p.posts = p.posts.filter((q) => away(q) || Math.hypot(q.x - at.x, q.z - at.z) < 0.1);
}
/** How wide the rim has to be, and where the sea lies. */
function rimOf(s: Site): number {
  const { nature, rim } = BiomeRegistry[s.p.biome];
  if (nature.shore) s.p.sea = int(s.rnd, 0, 3);
  return nature.shore || rim === 'abyss' ? SHORE : RIM;
}
function walks(p: Place): boolean {
  const from = reach(p, p.start.x, p.start.z);
  return (!p.boss || from.has(p.boss.x, p.boss.z)) && (!p.device || from.has(p.device.x + CELL, p.device.z)) && p.packs.every((q) => from.has(q.x, q.z)) && p.gates.every((g) => from.cell(g.i, g.k));
}
function sized(p: Place, w: number, d: number): void {
  Object.assign(p, blank(p.biome, w, d), { from: p.from, tier: p.tier, deep: p.deep, sea: p.sea });
}

/** One floor with a rim that somebody laid, or that grew. */
function carve({ p, rnd, land }: Site, r: RoomPlan, corner: number): void {
  const { ragged } = land(r).lay;
  const at = (i: number, k: number) => set(p, r.x + i, r.z + k, FLOOR, r.level, 0, r.level * RISE + r.high, r.id);
  const waves = [2, 3, 5].map((n) => ({ n, a: rnd() * 6.28, k: (0.5 + rnd() * 0.5) / n }));
  for (let k = 0; k < r.d; k++)
    for (let i = 0; i < r.w; i++) {
      if (!ragged) {
        if (Math.min(i, r.w - 1 - i) + Math.min(k, r.d - 1 - k) >= corner) at(i, k);
        continue;
      }
      const [u, v] = [((i + 0.5) / r.w) * 2 - 1, ((k + 0.5) / r.d) * 2 - 1];
      const wave = waves.reduce((sum, w) => sum + Math.sin(w.n * Math.atan2(v, u) + w.a) * w.k, 0);
      if (Math.abs(u) ** 3 + Math.abs(v) ** 3 < 1.5 - ragged * 0.4 + wave * ragged * 0.4) at(i, k);
    }
}
/** So wide a ground under a low vault would be a cellar. */
const highOf = (s: Site, r: Pick<RoomPlan, 'kind'>): number => (s.land(r as RoomPlan).open ? SKY : Math.max(r.kind === 'entry' ? 8 : 11, s.land(r as RoomPlan).lay.high.hall));

/** A piece of ground that lies higher or lower than the rest, with ways up from two sides. False when it does not fit there. */
function terrace(s: Site, r: RoomPlan, i0: number, k0: number, w: number, d: number, rise: number): boolean {
  const { p, rnd } = s;
  const n = Math.abs(rise);
  const free = (i: number, k: number) => i > 0 && k > 0 && i < p.w - 1 && k < p.d - 1 && p.kind[k * p.w + i] === FLOOR && p.level[k * p.w + i] === r.level;
  for (let k = k0 - 1; k <= k0 + d; k++) for (let i = i0 - 1; i <= i0 + w; i++) if (!free(i, k)) return false;
  // Two cells wide, in the middle of a side. `side` is the way up, or the way out of a hollow. u is counted from the edge.
  const stairs = (side: number, u: number, v: number): [number, number] => {
    const [long, deep] = side & 1 ? [w, d] : [d, w];
    const a = Math.floor((long - 2) / 2) + v;
    const b = rise > 0 ? -1 - u : deep - 1 - u;
    return side === 0 ? [i0 + b, k0 + a] : side === 2 ? [i0 + w - 1 - b, k0 + a] : side === 1 ? [i0 + a, k0 + b] : [i0 + a, k0 + d - 1 - b];
  };
  const good = [0, 1, 2, 3].filter((side) => rise < 0 || [0, 1].every((v) => Array.from({ length: n + 1 }, (_, u) => stairs(side, u, v)).every(([i, k]) => free(i, k))));
  if (good.length < 2) return false;
  const high = r.level * RISE + r.high;
  for (let k = k0; k < k0 + d; k++) for (let i = i0; i < i0 + w; i++) set(p, i, k, FLOOR, r.level + rise, 0, high, r.id);
  const first = good.splice(int(rnd, 0, good.length - 1), 1)[0]!;
  for (const side of [first, good.includes((first + 2) % 4) && rnd() < 0.7 ? (first + 2) % 4 : pick(rnd, good)])
    for (let v = 0; v < 2; v++)
      for (let u = 0; u < n; u++) {
        const [i, k] = stairs(side, u, v);
        set(p, i, k, RAMP, r.level + (rise > 0 ? n - 1 - u : -1 - u), side, high, r.id);
      }
  return true;
}
/** A hole of so many cells in even ground. */
function pit(s: Site, r: RoomPlan, i0: number, k0: number, w: number, d: number): boolean {
  const { p } = s;
  for (let k = k0 - 1; k <= k0 + d; k++) for (let i = i0 - 1; i <= i0 + w; i++) if (p.kind[k * p.w + i] !== FLOOR || p.level[k * p.w + i] !== r.level) return false;
  for (let k = k0; k < k0 + d; k++) for (let i = i0; i < i0 + w; i++) set(p, i, k, PIT, r.level, 0, r.level * RISE + r.high, r.id);
  if (s.land(r).pit === 'lava') p.lamps.push({ kind: 'lava', x: (i0 + w / 2) * CELL, y: r.level * RISE - 2.2, z: (k0 + d / 2) * CELL });
  return true;
}
/** Tries places in a ring around the middle until so many of them have worked. */
function around(rnd: Rnd, r: RoomPlan, many: number, near: number, far: number, put: (i: number, k: number) => boolean): void {
  let a = rnd() * 6.28;
  for (let go = 0, done = 0; done < many && go < 60; go++) {
    a += 6.28 / many + (rnd() - 0.5) * 0.7;
    const t = near + rnd() * (far - near);
    if (put(Math.round(r.x + r.w / 2 + Math.cos(a) * t), Math.round(r.z + r.d / 2 + Math.sin(a) * t))) done++;
  }
}
/** A light as this land has it, on even ground. */
function lamp(s: Site, r: RoomPlan, x: number, z: number): void {
  const { p, rnd } = s;
  if (!flatAt(p, r, x, z) || crowded(p, x, z, 1.8)) return;
  const kind = s.land(r).lamp;
  const y = r.level * RISE;
  const [up, wide, high] = kind === 'brazier' ? [1.4, 0.6, 1.1] : kind === 'lantern' ? [2.15, 0.28, 2.4] : [1.1, 0.5, 0.9];
  p.decor.push({ kind, x, y, z, turn: rnd() * 6.28, size: 1.2 });
  p.lamps.push({ kind, x, y: y + up, z });
  p.posts.push({ x, z, r: wide, y: y + high });
}
function ring(s: Site, r: RoomPlan, many: number, far: number): void {
  const m = middle(r);
  const a = s.rnd() * 6.28;
  for (let n = 0; n < many; n++) lamp(s, r, m.x + Math.cos(a + (n * 6.28) / many) * far, m.z + Math.sin(a + (n * 6.28) / many) * far);
}
/** Even ground at so many metres from the middle, where nothing stands. */
function outside(s: Site, r: RoomPlan, far: number): Spot | null {
  const m = middle(r);
  const a = s.rnd() * 6.28;
  for (let n = 0; n < 40; n++) {
    const d = far * (1 - 0.02 * n);
    const [x, z] = [m.x + Math.cos(a + n * 0.7) * d, m.z + Math.sin(a + n * 0.7) * d];
    if (even(s.p, r, x, z) && even(s.p, r, x + 2, z) && even(s.p, r, x - 2, z + 2) && !crowded(s.p, x, z, 2.4)) return { x, y: r.level * RISE, z };
  }
  return null;
}

/** Metres of even ground around the middle of an arena, and of a gauntlet. */
export const HEART = { arena: 13, gauntlet: 12 } as const;

/** One wide floor of so many cells, with whatever `more` makes of it. */
function floor(s: Site, size: number, corner: number, more: (r: RoomPlan) => void): RoomPlan {
  const { p } = s;
  const rim = rimOf(s);
  sized(p, size + 2 * rim, size + 2 * rim);
  p.from = null;
  const r: RoomPlan = { id: 0, kind: 'hall', x: rim, z: rim, w: size, d: size, level: 0, high: highOf(s, { kind: 'hall' }) };
  p.rooms.push(r);
  s.doors.set(0, []);
  carve(s, r, corner);
  if (s.land(r).nature.shore) storeys(s, { ...r, kind: 'boss' });
  more(r);
  edges(s);
  return r;
}
const whole = (p: Place): RoomPlan[] => p.rooms;
/** By the grid alone: its walls and its shore are not drawn yet. */
const even = (p: Place, r: RoomPlan, x: number, z: number): boolean => flat(p, r, Math.floor(x / CELL), Math.floor(z / CELL));
const START = 42;

/** One big ground on several heights. In its middle stands what calls the way out. */
export const arena = (o: Order): Place =>
  until(o, {
    heart: HEART.arena * 0.75,
    shops: whole,
    lay(s) {
      const { p, rnd } = s;
      const r = floor(s, 27, 7, (r) => {
        around(rnd, r, 6, 6, 9.6, (i, k) => {
          const [w, d] = [int(rnd, 4, 6), int(rnd, 4, 6)];
          const rise = pick(rnd, [1, 1, 2, 2, -1]);
          if (clash(r, i, k, w, d, HEART.arena / CELL + 0.5)) return false;
          if (!terrace(s, r, i - (w >> 1), k - (d >> 1), w, d, rise)) return false;
          // Whoever does not want to take the stairs is thrown up from beside it.
          const [x, z] = [(i - (w >> 1) + w / 2) * CELL, (k - (d >> 1) + d + 0.5) * CELL];
          if (rise === 2 && even(p, r, x, z)) p.pads.push({ x, y: 0, z, to: { x, y: 2 * RISE, z: z - 2 * CELL }, over: 2.2, look: s.land(r).nature.caps ? 'cap' : 'vent' });
          return true;
        });
        around(rnd, r, 3, 5.6, 11, (i, k) => !clash(r, i + 1, k + 1, 2, 2, HEART.arena / CELL) && pit(s, r, i, k, 2, 2));
        heights(s, 3);
      });
      const start = outside(s, r, START);
      if (!start || !p.pads.length) return false;
      p.start = start;
      p.device = { ...middle(r), y: 0 };
      return true;
    },
    fill(s) {
      const { p } = s;
      const r = p.rooms[0]!;
      const m = p.device!;
      furnish(s, { ...r, kind: 'boss' });
      ring(s, r, 6, HEART.arena + 3);
      ring(s, r, 7, 38);
      clear(p, m.x, m.z, HEART.arena * 0.75);
      clear(p, p.start.x, p.start.z, 2.4);
      p.decor.push({ kind: 'altar', ...m, turn: 0, size: 1.12 });
      p.posts.push({ x: m.x, z: m.z, r: 1.5, y: 1.1 });
      // Twice as many as in a hall: it is a wide ground.
      for (let n = 0; n < 2; n++) people(s, r);
      const on = reach(p, p.start.x, p.start.z);
      p.packs = p.packs.filter((q) => on.has(q.x, q.z) && Math.hypot(q.x - p.start.x, q.z - p.start.z) > 18 && Math.hypot(q.x - m.x, q.z - m.z) > 12);
      return p.packs.length > 0;
    },
  });

/** Whether a block would reach into the middle of the ground. */
function clash(r: RoomPlan, i: number, k: number, w: number, d: number, free: number): boolean {
  const [x, z] = [Math.max(0, Math.abs(i - r.x - r.w / 2) - w / 2 - 0.5), Math.max(0, Math.abs(k - r.z - r.d / 2) - d / 2 - 0.5)];
  return Math.hypot(x, z) < free;
}
/** Nothing stands or lies here any more, and no flood covers it. */
function clear(p: Place, x: number, z: number, far: number): void {
  p.water = p.water.filter((q) => (q.r ? Math.hypot(q.x - x, q.z - z) > q.r + far : Math.abs(q.x - x) > q.w / 2 || Math.abs(q.z - z) > q.d / 2));
  const away = (q: { x: number; z: number }) => Math.hypot(q.x - x, q.z - z) > far;
  for (const k of ['posts', 'decor', 'lamps', 'urns', 'barrels', 'pads', 'pods', 'brush', 'gears', 'steams', 'spikes', 'ice'] as const) (p[k] as { x: number; z: number }[]) = (p[k] as { x: number; z: number }[]).filter(away);
}

/** A smaller one for waves without end. The ground is even: what makes it hard comes later. */
export const gauntlet = (o: Order): Place =>
  until(o, {
    heart: HEART.gauntlet * 0.7,
    shops: whole,
    lay(s) {
      const { p, rnd } = s;
      const r = floor(s, 19, 5, (r) =>
        around(rnd, r, 3, 5.6, 7, (i, k) => {
          const [w, d] = [int(rnd, 3, 4), int(rnd, 3, 4)];
          return !clash(r, i, k, w, d, HEART.gauntlet / CELL + 1) && terrace(s, r, i - (w >> 1), k - (d >> 1), w, d, pick(rnd, [1, 1, -1]));
        }),
      );
      const m = middle(r);
      p.start = { x: m.x, y: 0, z: m.z + 3 };
      p.device = { ...m, y: 0 };
      return true;
    },
    fill(s) {
      const { p } = s;
      const r = p.rooms[0]!;
      const m = p.device!;
      furnish(s, { ...r, kind: 'boss' });
      ring(s, r, 5, HEART.gauntlet + 1);
      ring(s, r, 6, 29);
      clear(p, m.x, m.z, HEART.gauntlet * 0.7);
      p.decor.push({ kind: 'pyre', ...m, turn: 0, size: 1 });
      p.posts.push({ x: m.x, z: m.z, r: 0.9, y: 0.8 });
      return true;
    },
  });

/** A quiet room, a short way, and the ground of a master. */
export const mastery = (o: Order): Place =>
  until(o, {
    heart: 0,
    // Between two masters there is time to buy something.
    shops: (p) => [{ ...p.rooms[0]!, kind: 'side' }],
    few: 3,
    lay(s) {
      const { p, rnd } = s;
      const land = BiomeRegistry[o.biome];
      const lane = 2;
      const [q, b, way] = [7, Math.max(12, land.lay.boss[1]), 4];
      const dir = int(rnd, 0, 3);
      const rim = rimOf(s);
      const long = q + way + b + 2 * rim;
      const wide = b + 2 * rim;
      sized(p, dir & 1 ? wide : long, dir & 1 ? long : wide);
      // u goes from the quiet room to the master, v across.
      const box = (u: number, v: number, w: number, d: number) => (dir === 0 ? { x: u, z: v, w, d } : dir === 2 ? { x: long - u - w, z: v, w, d } : dir === 1 ? { x: v, z: u, w: d, d: w } : { x: v, z: long - u - w, w: d, d: w });
      const side = rim + int(rnd, 1, b - q - 1);
      const rooms: RoomPlan[] = [
        { id: 0, kind: 'entry', ...box(rim, side, q, q), level: 0, high: highOf(s, { kind: 'entry' }) },
        { id: 1, kind: 'boss', ...box(rim + q + way, rim, b, b), level: 0, high: highOf(s, { kind: 'boss' }) },
      ];
      p.rooms.push(...rooms);
      // The sea lies where the way does not go.
      if (land.nature.shore) p.sea = [1, 2, 3, 0][dir]!;
      rooms.forEach((r, n) => {
        s.doors.set(n, []);
        carve(s, r, n ? 2 : 0);
      });
      const at = side + Math.floor((q - lane) / 2);
      for (let u = rim + q - 1; u <= rim + q + way; u++)
        for (let v = at; v < at + lane; v++) {
          const { x: i, z: k } = box(u, v, 1, 1);
          const inside = u < rim + q ? 0 : u === rim + q + way ? 1 : -1;
          if (inside < 0) set(p, i, k, FLOOR, 0, 0, land.lay.high.way, -1);
          else if (p.kind[k * p.w + i] === VOID) set(p, i, k, FLOOR, 0, 0, rooms[inside]!.high, inside);
          if (u < rim + q + way / 2) p.zone[k * p.w + i] = 1;
          if (u === rim + q + way / 2 - 1) p.pass.push({ i, k, dir });
        }
      // Through a crooked rim there has to be a way in.
      for (let u = rim + q + way; u < rim + q + way + 4; u++) for (let v = at; v < at + lane; v++) {
        const { x: i, z: k } = box(u, v, 1, 1);
        if (p.kind[k * p.w + i] === VOID) set(p, i, k, FLOOR, 0, 0, rooms[1]!.high, 1);
      }
      const front = rooms[0]!;
      for (let k = front.z; k < front.z + front.d; k++) for (let i = front.x; i < front.x + front.w; i++) if (p.kind[k * p.w + i] !== VOID) p.zone[k * p.w + i] = 1;
      const corner = (u: number) => {
        const c = box(u, at, 1, lane);
        return { i: c.x, k: c.z };
      };
      s.doors.get(0)!.push({ ...corner(rim + q), dir: (dir + 2) % 4, wide: lane });
      const door = { ...corner(rim + q + way - 1), dir, wide: lane };
      s.doors.get(1)!.push(door);
      p.gates = cellsOf(door).map(([i, k]) => ({ i, k, dir }));
      edges(s);
      p.start = { ...middle(front), y: 0 };
      p.boss = { ...middle(rooms[1]!), y: 0 };
      return true;
    },
    fill(s) {
      const { p } = s;
      for (const r of p.rooms) furnish(s, r);
      clear(p, p.start.x, p.start.z, 2.5);
      clear(p, p.boss!.x, p.boss!.z, 6);
      return true;
    },
  });
