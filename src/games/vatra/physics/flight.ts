import { floorAt, openAt } from '../world/ground';
import type { Place, Spot } from '../world/plan';

export interface Speed {
  vx: number;
  vy: number;
  vz: number;
}

/** The speed that takes something from one point to another in an arc whose top is `over` metres above the higher of the two. */
export function throwAt(from: Spot, to: Spot, g: number, over: number): Speed {
  const top = Math.max(from.y, to.y) + over;
  const vy = Math.sqrt(2 * g * (top - from.y));
  const t = vy / g + Math.sqrt((2 * (top - to.y)) / g);
  return { vx: (to.x - from.x) / t, vy, vz: (to.z - from.z) / t };
}

/** Seconds that such a throw takes. */
export function timeOf(from: Spot, to: Spot, g: number, over: number): number {
  const top = Math.max(from.y, to.y) + over;
  return Math.sqrt((2 * (top - from.y)) / g) + Math.sqrt((2 * (top - to.y)) / g);
}

/** The way of something thrown, until it meets the ground or a wall. */
export function flight(p: Place, from: Spot, v: Speed, g: number, longest = 4): { points: Spot[]; land: Spot; time: number } {
  const points: Spot[] = [{ x: from.x, y: from.y, z: from.z }];
  const dt = 1 / 40;
  let at = points[0]!;
  let t = 0;
  while (t < longest) {
    t += dt;
    const next = { x: from.x + v.vx * t, y: from.y + v.vy * t - 0.5 * g * t * t, z: from.z + v.vz * t };
    if (!openAt(p, next.x, next.y, next.z)) {
      const f = floorAt(p, next.x, next.z);
      // Down onto the ground, or against something upright: then it falls at its foot.
      const land = Number.isFinite(f) && next.y <= f ? { x: next.x, y: f, z: next.z } : { x: at.x, y: Math.max(floorAt(p, at.x, at.z), -99), z: at.z };
      points.push(land);
      return { points, land, time: t };
    }
    points.push(next);
    at = next;
  }
  return { points, land: at, time: t };
}
