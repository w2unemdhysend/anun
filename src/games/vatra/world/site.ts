import type { Order } from './dig';
import { cellAt, openAt, pitAt } from './ground';
import { CELL, DX, DZ, FLOOR, RISE, type Place, type RoomPlan } from './plan';
import type { BiomePlan } from './biomes/types';

/** What everybody who builds a place shares: the dice, the doors, and how to find a free spot. */
export type Rnd = () => number;
export const int = (rnd: Rnd, a: number, b: number): number => a + Math.floor(rnd() * (b - a + 1));
export const pick = <T>(rnd: Rnd, list: readonly T[]): T => list[Math.floor(rnd() * list.length)]!;
/** So many on average: 1.4 is one, and sometimes two. */
export const about = (rnd: Rnd, n: number): number => Math.floor(n + rnd());

export interface Door {
  /** The cell in front of the room, and the way into it. `wide` cells lie side by side. */
  i: number;
  k: number;
  dir: number;
  wide: number;
}
/** A place one does not get to on foot. Cells as objects, so that they move along when a place grows. */
export interface High {
  room: number;
  /** Levels over the floor of the room. 0 for an island behind a pit. */
  levels: number;
  top: Cell[];
  /** Between its side and the next wall, for kicks. */
  shaft: Cell[];
  /** The ground in front of it, and the way from there to it. */
  foot: Cell & { dir: number };
  /** What one jumps over to get there: no rails at either side. */
  gap?: Cell[];
  /** A pad in front of it throws one up there. */
  pad?: boolean;
}
export interface Cell {
  i: number;
  k: number;
}
export interface Site {
  p: Place;
  rnd: Rnd;
  o: Order;
  doors: Map<number, Door[]>;
  highs: High[];
  /** Cells where nothing may stand, once they are known. */
  keep?: ReadonlySet<number>;
  /** The land a room belongs to. */
  land(r: RoomPlan): BiomePlan;
}

export function set(p: Place, i: number, k: number, kind: number, level: number, dir: number, high: number, room: number): void {
  const c = k * p.w + i;
  p.kind[c] = kind;
  p.level[c] = level;
  p.dir[c] = dir;
  p.high[c] = high;
  p.room[c] = room;
}
export const cellsOf = (g: Door): [number, number][] => Array.from({ length: g.wide }, (_, n) => (g.dir & 1 ? [g.i + n, g.k] : [g.i, g.k + n]));
/** The wall from which a door leads into the room: a door that goes east stands in the western wall. */
export const wallOf = (g: Door): number => [3, 0, 1, 2][g.dir]!;

/** The cells of a room as they look from one of its walls: u along it to the right, v away from it. */
export function facing(r: RoomPlan, side: number): { long: number; deep: number; cell(u: number, v: number): [number, number]; spot(u: number, v: number): { x: number; z: number }; along: number; inward: number } {
  const [long, deep] = side & 1 ? [r.d, r.w] : [r.w, r.d];
  const cell = (u: number, v: number): [number, number] => (side === 0 ? [r.x + u, r.z + v] : side === 1 ? [r.x + r.w - 1 - v, r.z + u] : side === 2 ? [r.x + r.w - 1 - u, r.z + r.d - 1 - v] : [r.x + v, r.z + r.d - 1 - u]);
  const spot = (u: number, v: number) => {
    const [x, z] = side === 0 ? [r.x + u, r.z + v] : side === 1 ? [r.x + r.w - v, r.z + u] : side === 2 ? [r.x + r.w - u, r.z + r.d - v] : [r.x + v, r.z + r.d - u];
    return { x: x * CELL, z: z * CELL };
  };
  return { long, deep, cell, spot, along: side, inward: (side + 1) % 4 };
}

/** Even ground of the room itself. */
export const flat = (p: Place, r: RoomPlan, i: number, k: number): boolean => i >= r.x && k >= r.z && i < r.x + r.w && k < r.z + r.d && p.kind[k * p.w + i] === FLOOR && p.level[k * p.w + i] === r.level;
export const flatAt = (p: Place, r: RoomPlan, x: number, z: number): boolean => {
  const c = cellAt(p, x, z);
  return c >= 0 && p.room[c] === r.id && p.kind[c] === FLOOR && p.level[c] === r.level && pitAt(p, x, z) > 0.3;
};

/** Whether a door is nearer than that. */
export const byDoor = (s: Site, r: RoomPlan, x: number, z: number, far: number): boolean =>
  s.doors.get(r.id)!.some((g) => Math.hypot((g.i + 0.5 + DX[g.dir]! + (g.dir & 1 ? (g.wide - 1) / 2 : 0)) * CELL - x, (g.k + 0.5 + DZ[g.dir]! + (g.dir & 1 ? 0 : (g.wide - 1) / 2)) * CELL - z) < far);
export const crowded = (p: Place, x: number, z: number, far: number): boolean => p.posts.some((q) => Math.hypot(q.x - x, q.z - z) < far + q.r - 0.5) || p.barrels.some((q) => Math.hypot(q.x - x, q.z - z) < far) || p.pads.some((q) => Math.hypot(q.x - x, q.z - z) < far + 1);

/** A free place on the ground floor of a room, `inset` cells from its walls. */
export function spotIn({ p, rnd, keep }: Site, r: RoomPlan, inset: number, fat = 0.7): { x: number; z: number } | null {
  for (let go = 0; go < 24; go++) {
    const x = (r.x + inset + 0.3 + rnd() * (r.w - 2 * inset - 0.6)) * CELL;
    const z = (r.z + inset + 0.3 + rnd() * (r.d - 2 * inset - 0.6)) * CELL;
    if (keep?.has(Math.floor(z / CELL) * p.w + Math.floor(x / CELL))) continue;
    if (flatAt(p, r, x, z) && openAt(p, x, r.level * RISE + fat + 0.3, z, fat) && !p.posts.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + fat)) return { x, z };
  }
  return null;
}
/** Whether a round piece of ground of the room is even everywhere. */
export function evenAt(p: Place, r: RoomPlan, x: number, z: number, far: number): boolean {
  for (let n = 0; n < 12; n++) {
    const a = (n * Math.PI) / 6;
    if (!flatAt(p, r, x + Math.cos(a) * far, z + Math.sin(a) * far)) return false;
  }
  return flatAt(p, r, x, z);
}
/** Whether something `r` thick would stand in the way of whoever a pad throws. */
export const inFlight = (p: Place, x: number, z: number, r: number): boolean =>
  p.pads.some((q) => {
    const [dx, dz] = [q.to.x - q.x, q.to.z - q.z];
    const t = Math.max(0, Math.min(1, ((x - q.x) * dx + (z - q.z) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(q.x + dx * t - x, q.z + dz * t - z) < r + 0.9;
  });
