import { gridHeight } from './outline';
import { CELL, VOID, type Place, type Post } from './plan';
import { drawn, FINE, read, reliefOf, RIM, STEP, WALL, type Relief } from './reliefCraft';

/** The relief of the place that was asked about last. */
let last: Int8Array | null = null;
let relief!: Relief;
let then = -1;
function of(p: Place): Relief {
  // While a place is being built somebody may have asked before its sea was there.
  if (p.level !== last || then !== drawn) {
    relief = reliefOf(p);
    last = p.level;
    then = drawn;
  }
  return relief;
}

/** Metres to the edge of the terrace that runs through a square. */
function beside(r: Relief, s: number, u: number, v: number): number {
  const q = r.turn.get(s);
  if (!q) return read(r.edge, r.w, u, v);
  const [a, b] = [u - Math.floor(u), v - Math.floor(v)];
  return (q[0] * (1 - a) + q[1] * a) * (1 - b) + (q[2] * (1 - a) + q[3] * a) * b;
}

/** The cell the ground belongs to at a point, -1 in stone. Rooms grow a little into the rock around them. */
export function cellAt(p: Place, x: number, z: number): number {
  const r = of(p);
  const u = x / FINE, v = z / FINE;
  const i = Math.floor(u), k = Math.floor(v);
  if (!(i >= 0 && k >= 0 && i < r.w - 1 && k < r.d - 1)) return -1;
  const s = k * (r.w - 1) + i;
  let c = r.own[s]!;
  if (c < 0) return -1;
  const mix = r.mix[s]!;
  if (mix) {
    if (mix & WALL && read(r.wall, r.w, u, v) < 0) return -1;
    if (mix & RIM ? read(r.pit, r.w, u, v) < 0 : mix & STEP && beside(r, s, u, v) < 0) c = r.low[s]!;
  }
  // Behind a gate that has fallen.
  return p.kind[c] === VOID ? -1 : c;
}
export const kindAt = (p: Place, x: number, z: number): number => {
  const c = cellAt(p, x, z);
  return c < 0 ? VOID : p.kind[c]!;
};

/** Metres by which the ground is higher here than its cell. */
export function liftAt(p: Place, x: number, z: number): number {
  const r = of(p);
  const u = x / FINE, v = z / FINE;
  return u >= 0 && v >= 0 && u < r.w - 1 && v < r.d - 1 ? read(r.lift, r.w, u, v) : 0;
}
/** Metres to the nearest wall, below zero in stone. */
export function wallAt(p: Place, x: number, z: number): number {
  const r = of(p);
  const u = x / FINE, v = z / FINE;
  return u >= 0 && v >= 0 && u < r.w - 1 && v < r.d - 1 ? read(r.wall, r.w, u, v) : -1;
}
/** Metres to the nearest pit, below zero over it. */
export function pitAt(p: Place, x: number, z: number): number {
  const r = of(p);
  const u = x / FINE, v = z / FINE;
  return u >= 0 && v >= 0 && u < r.w - 1 && v < r.d - 1 ? read(r.pit, r.w, u, v) : -1;
}

/** Rock has no end upwards. */
export function floorAt(p: Place, x: number, z: number): number {
  const c = cellAt(p, x, z);
  return c < 0 ? Infinity : gridHeight(p, c, x, z) + liftAt(p, x, z);
}
/** How high cell `c` is at a point: the ground itself where the point lies in it, else as the grid has it. */
export function heightIn(p: Place, i: number, k: number, x: number, z: number): number {
  if (i < 0 || k < 0 || i >= p.w || k >= p.d) return Infinity;
  if (Math.floor(x / CELL) === i && Math.floor(z / CELL) === k) return floorAt(p, x, z);
  return gridHeight(p, k * p.w + i, x, z);
}
/** The vault over a point, above zero. */
export function vaultAt(p: Place, x: number, z: number): number {
  const c = cellAt(p, x, z);
  return c < 0 ? -Infinity : p.high[c]!;
}

/* Pillars, sorted by the cells they reach into. */
const NONE: readonly Post[] = [];
const sorted = new WeakMap<Place, { from: readonly Post[]; count: number; cells: Map<number, Post[]> }>();
/** Something new stands there, or something has gone. */
export const restack = (p: Place): void => void sorted.delete(p);
export function postsNear(p: Place, i: number, k: number): readonly Post[] {
  let s = sorted.get(p);
  if (!s || s.count !== p.posts.length || s.from !== p.posts) {
    // While a place is being furnished one comes after the other: only the new ones are sorted in.
    if (!s || s.from !== p.posts || s.count > p.posts.length) sorted.set(p, (s = { from: p.posts, count: 0, cells: new Map() }));
    for (; s.count < p.posts.length; s.count++) {
      const post = p.posts[s.count]!;
      const r = post.r + 0.8;
      for (let b = Math.floor((post.z - r) / CELL); b <= Math.floor((post.z + r) / CELL); b++)
        for (let a = Math.floor((post.x - r) / CELL); a <= Math.floor((post.x + r) / CELL); a++) {
          const c = b * p.w + a;
          const list = s.cells.get(c);
          if (list) list.push(post);
          else s.cells.set(c, [post]);
        }
    }
  }
  return s.cells.get(k * p.w + i) ?? NONE;
}

/** Air, and not stone, at this point. `fat` keeps a distance to everything upright. */
export function openAt(p: Place, x: number, y: number, z: number, fat = 0): boolean {
  const c = cellAt(p, x, z);
  if (c < 0 || y > p.high[c]! - fat || y < gridHeight(p, c, x, z) + liftAt(p, x, z) + fat) return false;
  for (const q of postsNear(p, Math.floor(x / CELL), Math.floor(z / CELL))) if (y < q.y && (x - q.x) ** 2 + (z - q.z) ** 2 < (q.r + fat) ** 2) return false;
  if (!fat) return true;
  // The walls round about, and whatever is higher than this.
  if (wallAt(p, x, z) < fat) return false;
  // Written out: this is asked thousands of times a picture, and lists would all be thrown away again.
  return y >= floorAt(p, x + fat, z) && y >= floorAt(p, x - fat, z) && y >= floorAt(p, x, z + fat) && y >= floorAt(p, x, z - fat);
}

/** Whether a straight line from a to b meets no stone. */
export function sees(p: Place, ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  const n = Math.ceil(Math.hypot(bx - ax, by - ay, bz - az) / 0.5);
  // Over rock and beyond the map the ground is at infinity: on that way one never arrives.
  if (!Number.isFinite(n)) return false;
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (!openAt(p, ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t)) return false;
  }
  return true;
}

export const onIce = (p: Place, x: number, y: number, z: number): boolean => p.ice.some((q) => (x - q.x) ** 2 + (z - q.z) ** 2 < q.r * q.r) && Math.abs(floorAt(p, x, z) - y) < 0.6;
