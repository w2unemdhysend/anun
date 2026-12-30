import { BRAZIERS, HALL, HEARTH, PILLARS } from '../types';

/** The movement of one hero. The rules and a guest's own screen use the same, so both come to the same place. */

export interface Place {
  x: number;
  z: number;
}

/** How much room a hero takes, and a brazier. */
export const BODY = 0.45;
export const BRAZIER = 0.7;

/** Everything one cannot walk through: x, z, radius. They stand so far apart that nobody touches two at once. */
export const BLOCKS: readonly (readonly [number, number, number])[] = [...PILLARS, ...BRAZIERS.map(([x, z]) => [x, z, BRAZIER] as const), [0, 0, HEARTH]];

/** Puts somebody who stands where nobody can stand at the nearest free place. Returns how far that was. */
export function settle(at: Place, body = BODY): number {
  const { x, z } = at;
  for (const block of BLOCKS) out(at, block, body);
  const far = Math.hypot(at.x, at.z);
  const most = HALL - body;
  if (far > most) {
    at.x *= most / far;
    at.z *= most / far;
  }
  return Math.hypot(at.x - x, at.z - z);
}

/** One step. `x` and `z` say where to, no longer than 1. */
export function walk(at: Place, x: number, z: number, speed: number, dt: number): void {
  const long = Math.hypot(x, z);
  if (!(long > 0.001 && long < Infinity) || !(speed > 0)) return;
  const step = (speed * dt) / Math.max(1, long);
  const from = { x: at.x, z: at.z };
  at.x += x * step;
  at.z += z * step;
  for (const block of BLOCKS) {
    if (!out(at, block, BODY)) continue;
    // Whoever walks into a column slides around it instead of sticking to it.
    const nx = (at.x - block[0]) / (block[2] + BODY);
    const nz = (at.z - block[1]) / (block[2] + BODY);
    const side = nx * z - nz * x >= 0 ? 1 : -1;
    const lost = step * long - Math.hypot(at.x - from.x, at.z - from.z);
    // Only as far as one leans to a side: straight at the middle one stands still.
    const lean = Math.min(1, (4 * Math.abs(nx * z - nz * x)) / long);
    if (lost > 0) {
      at.x += -nz * side * lost * lean;
      at.z += nx * side * lost * lean;
      out(at, block, BODY);
    }
  }
  settle(at);
}

/** Out of one circle. */
function out(at: Place, [bx, bz, r]: readonly [number, number, number], body: number): boolean {
  const dx = at.x - bx;
  const dz = at.z - bz;
  const near = r + body;
  if (dx > near || dx < -near || dz > near || dz < -near) return false;
  const far = Math.hypot(dx, dz);
  if (far >= near) return false;
  at.x = far > 1e-6 ? bx + (dx / far) * near : bx + near;
  at.z = far > 1e-6 ? bz + (dz / far) * near : bz;
  return true;
}

/** A soul on its way to a hero: slow at first, then faster than anybody can run. Returns true when it has arrived. */
export function fly(soul: Place & { v: number }, to: Place, dt: number): boolean {
  soul.v = Math.min(24, Math.max(4, soul.v) + 36 * dt);
  const dx = to.x - soul.x;
  const dz = to.z - soul.z;
  const far = Math.hypot(dx, dz);
  const step = soul.v * dt;
  if (far <= step + 0.4) return true;
  soul.x += (dx / far) * step;
  soul.z += (dz / far) * step;
  return false;
}
