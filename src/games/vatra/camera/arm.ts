import { openAt } from '../world/ground';
import type { Place, Spot } from '../world/plan';

/** How much room the camera itself needs, or its picture is cut off by the wall beside it. */
const FAT = 0.24;
const FINE = 0.1;

/** How far the camera can go from `from` towards `way` (a direction of length one) without getting into stone. */
export function arm(p: Place, from: Spot, way: Spot, long: number): number {
  const len = Math.hypot(way.x, way.y, way.z) || 1;
  const [dx, dy, dz] = [way.x / len, way.y / len, way.z / len];
  let free = 0;
  for (let t = FINE; ; t += FINE) {
    const at = Math.min(t, long);
    if (!openAt(p, from.x + dx * at, from.y + dy * at, from.z + dz * at, FAT)) break;
    free = at;
    if (at === long) return long;
  }
  // The exact place between the last free step and the first one that was not.
  let [a, b] = [free, Math.min(long, free + FINE)];
  for (let i = 0; i < 5; i++) {
    const m = (a + b) / 2;
    if (openAt(p, from.x + dx * m, from.y + dy * m, from.z + dz * m, FAT)) a = m;
    else b = m;
  }
  return a;
}
