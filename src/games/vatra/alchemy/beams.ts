import type { Beam } from '../realm/types';
import type { Spot } from '../world/plan';

/** Beams that come so close to each other have met, and after so long something comes of it. */
export const CROSS_GAP = 0.7;
export const CROSS_TIME = 0.45;
/** Seconds until the same two can do it again. */
const TIRED = 2.6;

const { min, max, hypot } = Math;
const clamp = (v: number): number => min(1, max(0, v));

/** The point between two lines where they are closest, and how far they are apart there. */
export function near3(a: Spot, b: Spot, c: Spot, d: Spot): Spot & { gap: number } {
  const [ux, uy, uz] = [b.x - a.x, b.y - a.y, b.z - a.z];
  const [vx, vy, vz] = [d.x - c.x, d.y - c.y, d.z - c.z];
  const [wx, wy, wz] = [a.x - c.x, a.y - c.y, a.z - c.z];
  const uu = ux * ux + uy * uy + uz * uz;
  const vv = vx * vx + vy * vy + vz * vz;
  const uv = ux * vx + uy * vy + uz * vz;
  const uw = ux * wx + uy * wy + uz * wz;
  const vw = vx * wx + vy * wy + vz * wz;
  const den = uu * vv - uv * uv;
  // Side by side: any point will do to begin with.
  let s = den > 1e-6 * uu * vv ? clamp((uv * vw - vv * uw) / den) : 0;
  let t = vv > 0 ? (uv * s + vw) / vv : 0;
  if (t < 0 || t > 1) {
    t = clamp(t);
    s = uu > 0 ? clamp((uv * t - uw) / uu) : 0;
  }
  const [px, py, pz] = [a.x + ux * s, a.y + uy * s, a.z + uz * s];
  const [qx, qy, qz] = [c.x + vx * t, c.y + vy * t, c.z + vz * t];
  return { x: (px + qx) / 2, y: (py + qy) / 2, z: (pz + qz) / 2, gap: hypot(px - qx, py - qy, pz - qz) };
}

/**
 * Counts for every two beams how long they have been crossing, and gives the places where that was long enough. `met`
 * remembers: above zero they are at it, below zero they are tired.
 */
export function crossed(beams: readonly Beam[], met: Map<string, number>, dt: number): (Spot & { a: number; b: number })[] {
  const out: (Spot & { a: number; b: number })[] = [];
  const now = new Set<string>();
  for (let i = 0; i < beams.length; i++)
    for (let k = i + 1; k < beams.length; k++) {
      const [a, b] = [beams[i]!, beams[k]!];
      const at = near3(a.from, a.to, b.from, b.to);
      if (at.gap > CROSS_GAP) continue;
      const key = `${min(a.id, b.id)}:${max(a.id, b.id)}`;
      now.add(key);
      const t = (met.get(key) ?? 0) + dt;
      if (t < CROSS_TIME - 1e-9) met.set(key, t);
      else {
        met.set(key, -TIRED);
        out.push({ x: at.x, y: at.y, z: at.z, a: a.id, b: b.id });
      }
    }
  for (const [key, t] of met) {
    if (now.has(key)) continue;
    // Whoever is tired rests, whether they cross or not.
    if (t < 0 && t + dt < 0) met.set(key, t + dt);
    else met.delete(key);
  }
  return out;
}
