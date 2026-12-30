import { floorAt, pitAt, wallAt } from '../world/ground';
import type { Place, Spot } from '../world/plan';
import type { Sight } from '../world/sight';

/** What gives way when one looks from above. The shader reckons with the same numbers (stage/glsl-sight.ts). */

/** Seen from above buildings are what they are from the ground, until they stand between the eye and ground that is seen: there they are broken off. Metres. */
export const REACH = {
  /** So far around the hero houses and walls give way. Farther away they stay whole. */
  house: 11,
  /** Trees of a glade: their crowns are wide, and one can look between them. */
  tree: 8.5,
  /** What stands in the open by itself, an arch or a column, only goes when it hides the hero. */
  free: 2.5,
  /** Rock is dark on top anyway, so there is nothing to be lost: it never hides ground that is seen. */
  rock: 30,
  /** This much of its foot stays. */
  foot: 0.6,
  /** And so wide a dark line is left between the ground and what has been broken off. */
  band: 0.9,
} as const;

/** How far around the hero something gives way that stands there. */
export const reachOf = (p: Place, x: number, z: number): number => (wallAt(p, x, z) > 1 ? REACH.free : REACH.house);

/**
 * How much of a point has been broken off: 0 it is whole, 1 it is gone. `above`: how far the camera is up there, 1 all of it. `own`: how high it stands.
 * It goes when the ground behind it, on the way of the eye, is seen by the hero and lies near them.
 */
export function broken(p: Place, s: Sight, at: Spot, eye: Spot, hero: Spot, above: number, reach: number = REACH.house, own: number = -Infinity): number {
  if (above <= 0) return 0;
  // Where nobody can walk it is the height of the hero that counts, or a hill would stand on its own top.
  const here = floorAt(p, at.x, at.z);
  const foot = Number.isFinite(here) ? Math.max(here, own) : Math.min(own === -Infinity ? hero.y : own, hero.y);
  if (at.y - foot < REACH.foot) return 0;
  const [vx, vy, vz] = [at.x - eye.x, at.y - eye.y, at.z - eye.z];
  const down = Math.max(-vy, 0.2 * Math.hypot(vx, vz));
  const [wx, wz] = [vx / down, vz / down];
  const l = Math.hypot(wx, wz) || 1;
  const up = Math.max(0, at.y - hero.y);
  const y = floorAt(p, at.x + wx * up, at.z + wz * up);
  const far = Math.max(0, at.y - (Number.isFinite(y) ? y : hero.y)) + REACH.band / l;
  const [gx, gz] = [at.x + wx * far, at.z + wz * far];
  const open = Math.max(0, Math.min(1, (wallAt(p, gx, gz) + 0.1) / 0.4));
  const near = Math.max(0, Math.min(1, (reach + 1 - Math.hypot(gx - hero.x, gz - hero.z)) / 2));
  return open * near * s.at(gx, gz) * Math.min(1, above);
}

/**
 * Whether one would see a point through the ground: it lies in a pit or below a floor, and the way of the eye goes into the earth outside of the walls, or through
 * a floor the hero does not see. 0 not at all, 1 it is dark.
 */
export function beneath(p: Place, s: Sight, at: Spot, eye: Spot, hero: Spot, above: number): number {
  if (above <= 0) return 0;
  const floor = floorAt(p, at.x, at.z);
  const top = Math.min(Number.isFinite(floor) ? floor + (pitAt(p, at.x, at.z) < 0 ? p.deep : 0) : hero.y, hero.y + 0.3);
  const up = top - at.y;
  if (up < 1) return 0;
  const k = up / Math.max(0.5, eye.y - at.y);
  const [x, z] = [at.x + (eye.x - at.x) * k, at.z + (eye.z - at.z) * k];
  const free = Math.max(0, Math.min(1, (wallAt(p, x, z) + 0.7) / 0.6));
  return (1 - free * s.at(x, z)) * Math.min(1, above);
}

/**
 * On its way from the shoulder up, and back, the eye goes through walls. Whether it stands where the hero sees nothing: in stone, or beyond it.
 * 0 it is with the hero, 1 it is gone from them. Behind the shoulder it always is with them.
 */
export const behind = (s: Sight, eye: { x: number; z: number }, above: number): number => (above <= 0 ? 0 : (1 - s.at(eye.x, eye.z)) * Math.min(1, above * 50));
