import { floorAt, openAt } from '../world/ground';
import { CELL, PIT, RISE, VOID, type Place, type Spot } from '../world/plan';

/**
 * Who gets where over the cells of a place without a map of the walls: by jumping, pulling oneself up, dropping down and over gaps. The ghost
 * of the endless road runs by this, and the beacon stands on a spot that was found with it.
 */

/** How somebody moves: metres they get up at once, and cells of nothing they get over. */
export interface Legs {
  up: number;
  gap: number;
}
/** Everybody can do that much: a jump and a pull, and a running jump. */
export const HERO: Legs = { up: RISE * 2 + 0.25, gap: 1 };
export const GHOST: Legs = { up: RISE * 3 + 0.25, gap: 2 };
/** Steps no higher than that are simply walked over. */
export const STRIDE = 1;

const { abs, floor, hypot, max, min } = Math;
const WAYS = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]] as const;

/** The ground in the middle of every cell, not a number where nobody can stand there. */
export function tops(p: Place): Float32Array {
  const out = new Float32Array(p.w * p.d).fill(NaN);
  for (let k = 1; k < p.d - 1; k++)
    for (let i = 1; i < p.w - 1; i++) {
      const kind = p.kind[k * p.w + i]!;
      if (kind === VOID || kind === PIT) continue;
      const [x, z] = [(i + 0.5) * CELL, (k + 0.5) * CELL];
      const y = floorAt(p, x, z);
      if (Number.isFinite(y) && openAt(p, x, y + 1, z, 0.4)) out[k * p.w + i] = y;
    }
  return out;
}
export const cellOf = (p: Place, x: number, z: number): number => floor(z / CELL) * p.w + floor(x / CELL);
/** The cell somebody is in, or the next one where one can stand: they may lean on something that fills the middle of theirs. */
export function under(p: Place, top: Float32Array, q: Spot): number {
  const c = cellOf(p, q.x, q.z);
  if (!Number.isNaN(top[c] ?? NaN)) return c;
  let [best, near] = [c, Infinity];
  for (let k = -2; k <= 2; k++)
    for (let i = -2; i <= 2; i++) {
      const n = c + k * p.w + i;
      const y = top[n] ?? NaN;
      if (Number.isNaN(y) || abs(y - q.y) > HERO.up) continue;
      const d = hypot(((n % p.w) + 0.5) * CELL - q.x, (floor(n / p.w) + 0.5) * CELL - q.z);
      if (d < near) [best, near] = [n, d];
    }
  return best;
}
export const middle = (p: Place, top: Float32Array, c: number): Spot => ({ x: ((c % p.w) + 0.5) * CELL, y: top[c]!, z: (floor(c / p.w) + 0.5) * CELL });

/** Calls `to` for every cell one gets to from `c` in one go, with what that costs in metres. */
export function reaches(p: Place, top: Float32Array, c: number, legs: Legs, to: (cell: number, cost: number) => void): void {
  const y = top[c]!;
  if (Number.isNaN(y)) return;
  const [i, k] = [c % p.w, floor(c / p.w)];
  for (let n = 0; n < 8; n++) {
    const [di, dk] = WAYS[n]!;
    // Around a corner of stone there is no straight way.
    if (n > 3 && (Number.isNaN(top[k * p.w + i + di]!) || Number.isNaN(top[(k + dk) * p.w + i]!))) continue;
    for (let far = 1; far <= (n > 3 ? 1 : legs.gap + 1); far++) {
      const [a, b] = [i + di * far, k + dk * far];
      if (a < 1 || b < 1 || a >= p.w - 1 || b >= p.d - 1) break;
      const cell = b * p.w + a;
      if (p.kind[cell] === VOID) break;
      const h = top[cell]!;
      if (Number.isNaN(h)) continue;
      // Behind a gap one lands no higher than one has jumped off.
      if (far === 1 ? h - y <= legs.up : h - y <= STRIDE) to(cell, far * (n > 3 ? CELL * 1.414 : CELL) + max(0, h - y) * 1.5);
      break;
    }
  }
}

/** Metres to every cell from where somebody is, by the shortest way for these legs. No farther than `most`. */
export function spread(p: Place, top: Float32Array, from: readonly number[], legs: Legs, most: number, out: Float32Array = new Float32Array(p.w * p.d)): Float32Array {
  out.fill(Infinity);
  const line: number[] = [];
  for (const c of from) if (c >= 0 && c < out.length) (out[c] = 0), line.push(c);
  for (let n = 0; n < line.length; n++) {
    const c = line[n]!;
    const far = out[c]!;
    if (far > most) continue;
    reaches(p, top, c, legs, (to, cost) => {
      if (far + cost >= out[to]! - 0.01) return;
      out[to] = far + cost;
      line.push(to);
    });
  }
  return out;
}

/** How high a cell lies over the ordinary ground around it. */
export function over(p: Place, top: Float32Array, c: number): number {
  const [i, k] = [c % p.w, floor(c / p.w)];
  let low = Infinity;
  for (let b = max(1, k - 3); b <= min(p.d - 2, k + 3); b++) for (let a = max(1, i - 3); a <= min(p.w - 2, i + 3); a++) if (top[b * p.w + a]! < low) low = top[b * p.w + a]!;
  return top[c]! - low;
}
export interface High extends Spot {
  /** Metres of the way there, and how high it lies. */
  way: number;
  over: number;
}
/**
 * A spot worth climbing to: as high over the ground around it as there is, at least about `far` metres of a way from here and at most three
 * times as far, with room to stand on. A metre of height is worth fifty of the way. `free`: whether something may stand there.
 */
export function highSpot(p: Place, at: Spot, far: number, free: (q: Spot) => boolean = () => true): High | null {
  const top = tops(p);
  const way = spread(p, top, [under(p, top, at)], HERO, far * 3);
  let [best, most] = [null as High | null, -Infinity];
  for (let c = 0; c < top.length; c++) {
    const w = way[c]!;
    if (!(w > far * 0.45) || w > far * 3 || p.kind[c] !== 1) continue;
    const q = { ...middle(p, top, c), way: w, over: over(p, top, c) };
    const worth = min(q.over, 8) * 5 - max(far - w, 0) * 0.35 - max(w - far, 0) * 0.1;
    if (worth > most && hypot(q.x - at.x, q.z - at.z) > 8 && free(q)) [best, most] = [q, worth];
  }
  return best;
}
