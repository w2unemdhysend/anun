import { GAP, LOFT, STOREY } from './architecturalPlans';
import { cellAt, floorAt } from './ground';
import { gridHeight } from './outline';
import { CELL, DX, DZ, FLOOR, PIT, RAMP, RISE, VOID, type Place, type RoomPlan, type Spot } from './plan';

/** What one can step up without a jump. */
export const STEP_UP = 0.46;

/**
 * The difference in height on the edge between a cell and its neighbour in direction `dir`. NaN where nobody can stand.
 * The grid is enough for that: the lines of a place keep clear of the middles of cells and of the ways between them.
 */
function edge(p: Place, i: number, k: number, dir: number): number {
  const [a, b] = [i + DX[dir]!, k + DZ[dir]!];
  if (a < 0 || b < 0 || a >= p.w || b >= p.d) return NaN;
  const [from, to] = [p.kind[k * p.w + i]!, p.kind[b * p.w + a]!];
  if (from === VOID || from === PIT || to === VOID || to === PIT) return NaN;
  const x = (i + 0.5 + DX[dir]! * 0.499) * CELL;
  const z = (k + 0.5 + DZ[dir]! * 0.499) * CELL;
  return gridHeight(p, b * p.w + a, x, z) - gridHeight(p, k * p.w + i, x, z);
}

export interface Reach {
  cell(i: number, k: number): boolean;
  has(x: number, z: number): boolean;
}
/** Where one gets on foot, without jumps and pads and without dropping down anywhere. */
export function reach(p: Place, x: number, z: number): Reach {
  const seen = new Uint8Array(p.w * p.d);
  const list = [Math.floor(z / CELL) * p.w + Math.floor(x / CELL)];
  seen[list[0]!] = 1;
  while (list.length) {
    const c = list.pop()!;
    const [i, k] = [c % p.w, Math.floor(c / p.w)];
    for (let dir = 0; dir < 4; dir++) {
      const n = c + DX[dir]! + DZ[dir]! * p.w;
      if (seen[n] || !(Math.abs(edge(p, i, k, dir)) <= STEP_UP)) continue;
      seen[n] = 1;
      list.push(n);
    }
  }
  const cell = (i: number, k: number) => i >= 0 && k >= 0 && i < p.w && k < p.d && seen[k * p.w + i] === 1;
  return { cell, has: (a, b) => cell(Math.floor(a / CELL), Math.floor(b / CELL)) };
}

/**
 * Ground of a room that lets nobody out again: whoever falls in there finds walls of three levels around, and wears plate. Everybody jumps and pulls
 * themselves up two levels, leaps over two cells of a pit, or over its corner. Kicks up a shaft do not count.
 */
export function trapped(p: Place, r: RoomPlan, back: Reach): number[] {
  const inside = (i: number, k: number): boolean => i >= r.x && k >= r.z && i < r.x + r.w && k < r.z + r.d;
  const walk = (c: number): boolean => p.kind[c] === FLOOR || p.kind[c] === RAMP;
  let left: number[] = [];
  const out = new Set<number>();
  for (let k = r.z; k < r.z + r.d; k++)
    for (let i = r.x; i < r.x + r.w; i++) {
      const c = k * p.w + i;
      if (p.room[c] !== r.id || !walk(c)) continue;
      if (back.cell(i, k)) out.add(c);
      else left.push(c);
    }
  const free = (from: number, c: number): boolean => walk(c) && p.level[c]! - p.level[from]! <= STOREY && (out.has(c) || !inside(c % p.w, Math.floor(c / p.w)));
  for (let more = true; more && left.length; ) {
    const still = left.filter((c) => {
      for (let dir = 0; dir < 4; dir++) {
        const by = DX[dir]! + DZ[dir]! * p.w;
        const n = c + by;
        if (free(c, n)) return false;
        if (p.kind[n] !== PIT) continue;
        const side = DX[(dir + 1) % 4]! + DZ[(dir + 1) % 4]! * p.w;
        if (free(c, n + by) || free(c, n + side) || free(c, n - side) || (p.kind[n + by] === PIT && free(c, n + by * 2))) return false;
      }
      return true;
    });
    more = still.length < left.length;
    for (const c of left) if (!still.includes(c)) out.add(c);
    left = still;
  }
  return left;
}

/** A wall somebody on foot gets up: where they stand before it, where they come out, and how high it is. */
export interface Climb {
  foot: Spot;
  to: Spot;
  high: number;
  /** No wall but a pit: they stand at its rim, and come down on the other side. */
  leap?: true;
}
/** How many levels a step is high from a cell to its neighbour, 0 where one can walk, NaN where it is no place to climb to. */
function levelsUp(p: Place, i: number, k: number, dir: number): number {
  const h = edge(p, i, k, dir);
  if (!(h >= -STEP_UP)) return NaN;
  if (h <= STEP_UP) return 0;
  // Only straight walls onto even ground: nobody climbs over the side of a stair.
  const n = (k + DZ[dir]!) * p.w + i + DX[dir]!;
  return p.kind[n] === FLOOR && p.kind[k * p.w + i] === FLOOR ? Math.round(h / RISE) : NaN;
}
/** The line itself lies up to a metre beside the grid, so it is looked for. */
function climbOf(p: Place, i: number, k: number, dir: number): Climb | null {
  const at = (t: number): Spot => {
    const [x, z] = [(i + 0.5) * CELL + DX[dir]! * t, (k + 0.5) * CELL + DZ[dir]! * t];
    return { x, y: floorAt(p, x, z), z };
  };
  const from = at(0).y;
  for (let t = 0.4; t < CELL; t += 0.1) {
    if (!(at(t).y > from + STEP_UP + 0.2)) continue;
    const [foot, to] = [at(Math.max(0, t - 0.8)), at(t + 0.7)];
    return Number.isFinite(to.y) && Number.isFinite(foot.y) ? { foot, to, high: to.y - foot.y } : null;
  }
  return null;
}
/** Whether a pit as wide as a running jump lies between a cell and even ground beyond it. */
function gapAt(p: Place, i: number, k: number, dir: number): boolean {
  const at = (n: number): number => {
    const [a, b] = [i + DX[dir]! * n, k + DZ[dir]! * n];
    return a < 0 || b < 0 || a >= p.w || b >= p.d ? -1 : b * p.w + a;
  };
  const [from, to] = [at(0), at(GAP.run + 1)];
  if (to < 0 || p.kind[from] !== FLOOR || p.kind[to] !== FLOOR || p.level[from] !== p.level[to]) return false;
  for (let n = 1; n <= GAP.run; n++) if (p.kind[at(n)] !== PIT) return false;
  return true;
}
function leapOf(p: Place, i: number, k: number, dir: number): Climb | null {
  const at = (t: number): Spot => {
    const [x, z] = [(i + 0.5) * CELL + DX[dir]! * t, (k + 0.5) * CELL + DZ[dir]! * t];
    return { x, y: floorAt(p, x, z), z };
  };
  const from = at(0).y;
  const firm = (t: number): boolean => Math.abs(at(t).y - from) < 1;
  let [a, b] = [0, (GAP.run + 1) * CELL];
  while (a < CELL && firm(a + 0.1)) a += 0.1;
  while (b > a && firm(b - 0.1)) b -= 0.1;
  const [foot, to] = [at(Math.max(0, a - 0.5)), at(b + 0.7)];
  return firm(b + 0.7) ? { foot, to, high: to.y - foot.y, leap: true } : null;
}
/** Where somebody on foot at a point could climb: the lowest wall beside their cell, at most so many levels high. */
export function climbsAt(p: Place, x: number, z: number, most: number = LOFT): Climb | null {
  const c = cellAt(p, x, z);
  if (c < 0) return null;
  const [i, k] = [c % p.w, Math.floor(c / p.w)];
  let [best, dir] = [most + 1, -1];
  for (let d = 0; d < 4; d++) {
    const n = levelsUp(p, i, k, d);
    if (n > 0 && n < best) [best, dir] = [n, d];
  }
  return dir < 0 ? null : climbOf(p, i, k, dir);
}

/** The next step towards a hero. With `up` it goes on up a wall there, or over a pit: whoever can do neither waits. */
export interface Step {
  x: number;
  z: number;
  up?: Climb;
}
/** For every cell, how many steps it is to the nearest living hero. The dead go downhill on it, and they do jump off ledges. */
export class Trail {
  readonly steps: Int16Array;
  private readonly list: Int32Array;
  /** Walls and gaps that were asked about: 8 times the cell, and the direction, for gaps 4 more. */
  private readonly walls = new Map<number, Climb | null>();
  constructor(private readonly p: Place) {
    this.steps = new Int16Array(p.w * p.d);
    this.list = new Int32Array(p.w * p.d);
  }

  spread(from: readonly { x: number; z: number }[], limit = 26): void {
    const { p, steps, list } = this;
    steps.fill(-1);
    let end = 0;
    for (const f of from) {
      const c = cellAt(p, f.x, f.z);
      if (c < 0 || steps[c] !== -1) continue;
      steps[c] = 0;
      list[end++] = c;
    }
    for (let at = 0; at < end; at++) {
      const c = list[at]!;
      if (steps[c]! >= limit) break;
      const [i, k] = [c % p.w, Math.floor(c / p.w)];
      for (let dir = 0; dir < 4; dir++) {
        const n = c + DX[dir]! + DZ[dir]! * p.w;
        // Backwards: from the neighbour into this cell.
        if (steps[n] !== -1 || !(edge(p, i, k, dir) >= -STEP_UP)) continue;
        steps[n] = steps[c]! + 1;
        list[end++] = n;
      }
    }
    // Whoever has no way at all on foot looks for a wall to climb or a gap to jump. Then come all who can walk to where that begins.
    for (let at = 0; at < end; at++) {
      const c = list[at]!;
      if (steps[c]! >= limit) continue;
      const [i, k] = [c % p.w, Math.floor(c / p.w)];
      for (let dir = 0; dir < 4; dir++) {
        const n = c + DX[dir]! + DZ[dir]! * p.w;
        if (steps[n] === -1) {
          const up = edge(p, i, k, dir) >= -STEP_UP ? 0 : levelsUp(p, i + DX[dir]!, k + DZ[dir]!, (dir + 2) & 3);
          if (up <= LOFT) {
            steps[n] = steps[c]! + 1 + up;
            list[end++] = n;
          }
        }
        if (p.kind[n] !== PIT || !gapAt(p, i, k, dir)) continue;
        const over = c + (DX[dir]! + DZ[dir]! * p.w) * (GAP.run + 1);
        if (steps[over] !== -1) continue;
        steps[over] = steps[c]! + GAP.run + 3;
        list[end++] = over;
      }
    }
  }

  /** The way on from a point, or null when no hero is near. */
  next(x: number, z: number): Step | null {
    const { p, steps } = this;
    const c = cellAt(p, x, z);
    const here = steps[c] ?? -1;
    if (here < 0) return null;
    const [i, k] = [c % p.w, Math.floor(c / p.w)];
    let [best, to] = [here, c];
    for (let dir = 0; dir < 4; dir++) {
      const n = c + DX[dir]! + DZ[dir]! * p.w;
      const s = steps[n] ?? -1;
      if (s < 0 || s >= best || !(edge(p, i, k, dir) <= STEP_UP)) continue;
      [best, to] = [s, n];
    }
    if (to === c) {
      // No way on foot leads any nearer.
      for (let dir = 0; dir < 8; dir++) {
        const d = dir & 3;
        const s = steps[c + (DX[d]! + DZ[d]! * p.w) * (dir < 4 ? 1 : GAP.run + 1)] ?? -1;
        if (s < 0 || s >= here) continue;
        const key = c * 8 + dir;
        let up = this.walls.get(key);
        if (up === undefined) this.walls.set(key, (up = dir > 3 ? (gapAt(p, i, k, d) ? leapOf(p, i, k, d) : null) : levelsUp(p, i, k, d) > 0 ? climbOf(p, i, k, d) : null));
        if (up) return { x: up.foot.x, z: up.foot.z, up };
      }
      return null;
    }
    return { x: ((to % p.w) + 0.5) * CELL, z: (Math.floor(to / p.w) + 0.5) * CELL };
  }
}
