import { cellAt } from './ground';
import { gridHeight } from './outline';
import { CELL, DX, DZ, PIT, VOID, type Place } from './plan';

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

/** For every cell, how many steps it is to the nearest living hero. The dead go downhill on it, and they do jump off ledges. */
export class Trail {
  readonly steps: Int16Array;
  private readonly list: Int32Array;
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
  }

  /** The way on from a point, or null when no hero is near. */
  next(x: number, z: number): { x: number; z: number } | null {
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
    if (to === c) return null;
    return { x: ((to % p.w) + 0.5) * CELL, z: (Math.floor(to / p.w) + 0.5) * CELL };
  }
}
