import { dice } from '../audio/dice';
import { floorAt, openAt, wallAt } from '../world/ground';
import { CELL, middle, type Place, type RoomPlan, type Spot } from '../world/plan';
import { FAR } from '../world/reliefCraft';
import { reach } from '../world/ways';
import { draw, type Grade, type ItemId } from './items';

/**
 * What stands in a place and sells something. All of it comes out of the finished place and its seed, so both ends of a
 * line find the same things in the same spots without a word.
 */
export type FixtureKind = 'chest' | 'printer' | 'scrapper' | 'stall';
export interface Fixture extends Spot {
  kind: FixtureKind;
  /** atan2(nx, nz) of the way out of the wall. */
  turn: number;
  /** Chests: small, middle, large. */
  size: 0 | 1 | 2;
  /** What a printer makes, or what lies on a stall. */
  item: ItemId | null;
  /** Souls, before the run makes it dearer. Printers and scrappers take none. */
  cost: number;
  /** Stalls of one shop have the same number: where one is sold the others shut. -1 for everything else. */
  set: number;
}

type Reach = ReturnType<typeof reach>;

/** How wide each of them is around, and how high shots stop at it. */
export const STANDS: Record<FixtureKind, { r: number; y: number }> = { chest: { r: 0.5, y: 0.8 }, printer: { r: 0.65, y: 1.5 }, scrapper: { r: 0.65, y: 1.1 }, stall: { r: 0.42, y: 1 } };
const SIZE = [1, 1.2, 1.4] as const;
export const COSTS = { chest: [35, 85, 240], stall: { iron: 45, silver: 95, gold: 210, ember: 420 } } as const satisfies { chest: readonly number[]; stall: Record<Grade, number> };

/** Metres it keeps from whatever is there already. */
const APART = 1.5;
/** The ground is never quite even: so much under one thing, and so much from where one stands to it. */
const LEAN = 0.22;
const EVEN = 0.6;
/** Between its back and the wall. */
const GAP = 0.06;

/** Somebody can stand there and walk around it. */
function free(p: Place, x: number, z: number, r: number): boolean {
  const y = floorAt(p, x, z);
  for (let a = 0; a < 6.28; a += Math.PI / 4) if (!(Math.abs(floorAt(p, x + Math.cos(a) * r, z + Math.sin(a) * r) - y) < LEAN)) return false;
  const far = (list: readonly { x: number; z: number }[], more: number): boolean => list.every((q) => Math.hypot(q.x - x, q.z - z) > r + more);
  return p.posts.every((q) => Math.hypot(q.x - x, q.z - z) > r + q.r + APART * 0.7) && far(p.barrels, 1.6) && far(p.urns, 0.9) && far(p.pods, 1.4) && far(p.spikes, 1.8) && far(p.pads, 2.6) && far(p.pads.map((q) => q.to), 2.6) && far(p.steams, 2)
    && far(p.shrine ? [p.shrine] : [], 5) && far(p.keeper ? [p.keeper] : [], 4.5) && far([p.start], 3.2) && far(p.boss ? [p.boss] : [], 9) && far(p.packs, 1.6)
    && p.water.every((q) => (q.r ? Math.hypot(q.x - x, q.z - z) > q.r + r : Math.abs(q.x - x) > q.w / 2 + r || Math.abs(q.z - z) > q.d / 2 + r)) && p.gears.every((q) => Math.hypot(q.x - x, q.z - z) > q.r + r)
    && p.gates.every((g) => Math.hypot((g.i + 0.5) * CELL - x, (g.k + 0.5) * CELL - z) > 5);
}
/** The dead walk from the middle of one cell to the middle of the next. Nothing stands on that line. */
function aside(on: Reach, x: number, z: number, r: number): boolean {
  const [i, k] = [Math.floor(x / CELL), Math.floor(z / CELL)];
  const [a, b] = [x - (i + 0.5) * CELL, z - (k + 0.5) * CELL];
  if (!on.cell(i, k)) return false;
  return ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).every(([di, dk]) => {
    const t = on.cell(i + di, k + dk) ? Math.max(0, Math.min(CELL, a * di + b * dk)) : 0;
    return Math.hypot(a - di * t, b - dk * t) > r + 0.45;
  });
}

/** The foot of a wall with nothing in front of it, or null. Where there are no walls it stands in the open and looks to the middle. */
function byWall(p: Place, room: RoomPlan, r: number, wide: number, on: Reach, rnd: () => number): (Spot & { turn: number }) | null {
  const mid = middle(room);
  for (let go = 0; go < 60; go++) {
    let [x, z] = [(room.x + rnd() * room.w) * CELL, (room.z + rnd() * room.d) * CELL];
    let [nx, nz] = [mid.x - x, mid.z - z];
    let d = wallAt(p, x, z);
    if (!(d > 0) || !on.has(x, z)) continue;
    const wall = d < FAR - 0.02;
    if (wall) {
      // Down the slope of the distance, straight to the wall.
      for (let n = 0; n < 9 && Math.abs(d - r - GAP) > 0.05; n++) {
        [nx, nz] = [wallAt(p, x + 0.3, z) - wallAt(p, x - 0.3, z), wallAt(p, x, z + 0.3) - wallAt(p, x, z - 0.3)];
        const long = Math.hypot(nx, nz) || 1;
        const by = Math.max(-3, Math.min(3, r + GAP - d));
        [x, z] = [x + (nx / long) * by, z + (nz / long) * by];
        d = wallAt(p, x, z);
      }
      if (Math.abs(d - r - GAP) > 0.12) continue;
    } else if (go < 30) continue;
    const long = Math.hypot(nx, nz) || 1;
    [nx, nz] = [nx / long, nz / long];
    // A straight piece of it, and no doorway beside.
    if (wall && ![-1, 1].every((s) => Math.abs(wallAt(p, x + nz * s * (wide + 0.5), z - nx * s * (wide + 0.5)) - d) < 0.5)) continue;
    if (![-wide, 0, wide].every((s) => free(p, x + nz * s, z - nx * s, r) && aside(on, x + nz * s, z - nx * s, r))) continue;
    // Room to stand in front of it.
    const y = floorAt(p, x, z);
    const front = [1, 2].every((q) => {
      const [a, b] = [x + nx * (r + q), z + nz * (r + q)];
      return on.has(a, b) && Math.abs(floorAt(p, a, b) - y) < EVEN && openAt(p, a, y + 1, b, 0.4);
    });
    if (front) return { x, y, z, turn: Math.atan2(nx, nz) };
  }
  return null;
}

/** How often a printer or a shop has something of a grade. */
const pickGrade = (rnd: () => number, iron: number, silver: number, gold: number): Grade => {
  const n = rnd();
  return n < iron ? 'iron' : n < iron + silver ? 'silver' : n < iron + silver + gold ? 'gold' : 'ember';
};

/** Fills a finished place. What it sets down stands in the way like a pillar. */
export function stock(p: Place, seed: number): Fixture[] {
  const rnd = dice((seed ^ 0x3c6ef372 ^ Math.imul(p.tier + 7, 0x27d4eb2f)) >>> 0);
  const rooms = p.rooms.filter((r) => r.kind === 'hall' || r.kind === 'side' || r.kind === 'ritual');
  const out: Fixture[] = [];
  if (!rooms.length) return out;
  const on = reach(p, p.start.x, p.start.z);
  for (let i = rooms.length - 1; i > 0; i--) {
    const k = Math.floor(rnd() * (i + 1));
    [rooms[i], rooms[k]] = [rooms[k]!, rooms[i]!];
  }
  // Rooms beside the way have the best of it.
  const beside = [...rooms].sort((a, b) => Number(b.kind === 'side') - Number(a.kind === 'side'));
  let turn = 0;
  const put = (kind: FixtureKind, first: readonly RoomPlan[], o: Partial<Fixture> = {}, wide = 0): (Spot & { turn: number }) | null => {
    const size = o.size ?? 0;
    const r = STANDS[kind].r * (kind === 'chest' ? SIZE[size] : 1);
    for (let i = 0; i < first.length; i++) {
      const at = byWall(p, first[(i + turn) % first.length]!, r, wide, on, rnd);
      if (!at) continue;
      turn++;
      for (const s of wide ? [-wide, 0, wide] : [0]) {
        const [x, z] = [at.x + Math.cos(at.turn) * s, at.z - Math.sin(at.turn) * s];
        const spot = { x, y: floorAt(p, x, z), z };
        out.push({ kind, ...spot, turn: at.turn, size, item: null, cost: 0, set: -1, ...o });
        // Half in the wall, so that nobody is squeezed in between.
        const back = wallAt(p, x, z) < r + 0.3 ? r * 0.45 : 0;
        p.posts.push({ x: x - Math.sin(at.turn) * back, z: z - Math.cos(at.turn) * back, r, y: spot.y + STANDS[kind].y });
      }
      return at;
    }
    return null;
  };
  const stalls = (): void => {
    const from = out.length;
    if (!put('stall', beside, { set: 0 }, 1.5)) return;
    // Three things of one grade, never the same one twice.
    const grade = pickGrade(rnd, 0.25, 0.55, 0.18);
    const met = new Set<ItemId>();
    for (const f of out.slice(from)) {
      let item = draw(grade, rnd);
      while (met.has(item)) item = draw(grade, rnd);
      met.add(item);
      Object.assign(f, { item, cost: COSTS.stall[grade] });
    }
  };
  put('chest', beside, { size: 2, cost: COSTS.chest[2] });
  turn = 0;
  if (rnd() < 0.75) stalls();
  for (let n = 1 + (rnd() < 0.45 ? 1 : 0); n > 0; n--) {
    const grade = pickGrade(rnd, 0.55, 0.33, 0.1);
    put('printer', rooms, { item: draw(grade, rnd) });
  }
  if (rnd() < 0.6) put('scrapper', rooms);
  for (let n = 2; n > 0; n--) put('chest', rooms, { size: 1, cost: COSTS.chest[1] });
  for (let n = 3 + (rnd() < 0.5 ? 1 : 0); n > 0; n--) put('chest', rooms, { size: 0, cost: COSTS.chest[0] });
  return out;
}
