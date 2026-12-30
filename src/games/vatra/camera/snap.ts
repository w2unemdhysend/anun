import { heightIn, postsNear } from '../world/ground';
import { CELL, type Place, type Spot } from '../world/plan';

/** A line from the eye through the pointer. The direction has the length one. */
export interface Ray extends Spot {
  dx: number;
  dy: number;
  dz: number;
}
/** Somebody who can be aimed at. y is where the feet are. */
export interface Mark extends Spot {
  id: number;
  r: number;
  h: number;
}
export interface Aim extends Spot {
  /** Who is meant, -1 for nobody. */
  id: number;
}

/** What is hit is the middle of the chest. */
export const CHEST = 0.6;
/** Around every body there is a margin, or running targets would slip away from the pointer. */
const HELP = 0.55;

/** The first ground or wall on a ray. */
export function surface(p: Place, q: Ray, far = 90): Spot | null {
  let last = 0;
  for (let t = 0; t < far; t += 0.25) {
    if (!stone(p, q.x + q.dx * t, q.y + q.dy * t, q.z + q.dz * t)) {
      last = t;
      continue;
    }
    let [a, b] = [last, t];
    for (let i = 0; i < 6; i++) {
      const m = (a + b) / 2;
      if (stone(p, q.x + q.dx * m, q.y + q.dy * m, q.z + q.dz * m)) b = m;
      else a = m;
    }
    return { x: q.x + q.dx * b, y: q.y + q.dy * b, z: q.z + q.dz * b };
  }
  return null;
}
/** From above one looks into rooms through walls and vaults, so rock counts only where it is lower than a man. */
function stone(p: Place, x: number, y: number, z: number): boolean {
  const [i, k] = [Math.floor(x / CELL), Math.floor(z / CELL)];
  const h = heightIn(p, i, k, x, z);
  if (h !== Infinity) return y <= h;
  return y <= -30;
}

/** Where a ray passes closest to an upright line, and how close. */
function pass(q: Ray, m: Mark): { off: number; t: number } {
  // The line runs from the knees to the head.
  const [lo, hi] = [m.y + 0.2, m.y + m.h];
  const flat = q.dx * q.dx + q.dz * q.dz || 1e-9;
  let t = Math.max(0, ((m.x - q.x) * q.dx + (m.z - q.z) * q.dz) / flat);
  let y = Math.max(lo, Math.min(hi, q.y + q.dy * t));
  // Once more with the height that is really there: for steep rays the first answer is too far off.
  t = Math.max(0, (m.x - q.x) * q.dx + (y - q.y) * q.dy + (m.z - q.z) * q.dz);
  y = Math.max(lo, Math.min(hi, q.y + q.dy * t));
  return { off: Math.hypot(q.x + q.dx * t - m.x, q.y + q.dy * t - y, q.z + q.dz * t - m.z), t };
}

/**
 * What the pointer means, seen from above: the body under it wherever that stands or flies, and only then the ground.
 * So an arrow goes up to the balcony and not into the floor behind it.
 */
export function snapped(p: Place, q: Ray, marks: readonly Mark[]): Aim | null {
  let [best, score] = [null as Mark | null, Infinity];
  for (const m of marks) {
    const { off } = pass(q, m);
    const s = off / (m.r + HELP);
    if (s < 1 && s < score) [best, score] = [m, s];
  }
  if (best) return { id: best.id, x: best.x, y: best.y + best.h * CHEST, z: best.z };
  const s = surface(p, q);
  return s && { id: -1, ...s };
}

/**
 * The same for the camera behind the shoulder: a point far ahead on the ray through the middle of the picture, pulled a
 * little towards whoever is almost in it. `pull` is the half angle of the help in radians.
 */
export function magnet(p: Place, q: Ray, marks: readonly Mark[], pull = 0.05, far = 45): Aim {
  let [best, score, near] = [null as Mark | null, 1, 0];
  const wall = blocked(p, q, far);
  for (const m of marks) {
    const { off, t } = pass(q, m);
    if (t < 1.5 || t > wall + 1) continue;
    const s = off / (m.r + Math.min(1.1, t * pull));
    if (s < score) [best, score, near] = [m, s, t];
  }
  if (best) {
    // Where the ray meets the body itself nothing has to be bent.
    const y = Math.max(best.y + 0.25, Math.min(best.y + best.h * 0.95, q.y + q.dy * near));
    return { id: best.id, x: best.x, y, z: best.z };
  }
  return { id: -1, x: q.x + q.dx * wall, y: q.y + q.dy * wall, z: q.z + q.dz * wall };
}

function blocked(p: Place, q: Ray, far: number): number {
  for (let t = 1; t < far; t += 0.25) {
    const [x, y, z] = [q.x + q.dx * t, q.y + q.dy * t, q.z + q.dz * t];
    const [i, k] = [Math.floor(x / CELL), Math.floor(z / CELL)];
    if (y <= heightIn(p, i, k, x, z)) return t;
    for (const o of postsNear(p, i, k)) if (y < o.y && (x - o.x) ** 2 + (z - o.z) ** 2 < o.r * o.r) return t;
  }
  return far;
}
