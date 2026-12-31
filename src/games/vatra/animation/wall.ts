import type { Foe } from '../realm/types';
import type { Beast } from './breeds/types';
import { driveFoe, type Around } from './drive';
import type { Mover } from './mover';

/*
 * What has no hands runs up a wall as it runs over the ground. For its legs the wall is ground that has been laid flat: it goes on straight ahead by
 * as much as it has gone up, and afterwards the whole body is turned up onto the stone.
 */
const { PI, sin, cos, min, max } = Math;
const ease = (v: number): number => {
  const q = max(0, min(1, v));
  return q * q * (3 - 2 * q);
};
/** Seconds until it is on the wall, and the part of its time from which on it comes over the edge. See realm/chase.ts. */
const [UP, OVER] = [0.26, 0.74] as const;
/** Not quite as steep as the wall: the head stays off the stone. */
const STEEP = (84 * PI) / 180;

let ground = 0;
const flat = (): number => ground;

/** `beast`: whoever has legs of its own. Without it: what is left of somebody and pulls itself along by its hands. */
export function crawls(beast: Beast | null, m: Mover, f: Foe, x: number, y: number, z: number, dt: number, far: boolean, slow: number, around: Around): void {
  const w = m.wall;
  const climbs = f.act === 'climb';
  if (climbs && !w.on) {
    w.on = true;
    w.foot = y;
    w.rise = 0;
    [w.x, w.z] = [cos(f.yaw), sin(f.yaw)];
    m.grasp.before(x, y, z, f.yaw, f.h, around.under);
  } else if (!climbs && w.on) {
    // It is somewhere else now than its legs think.
    w.on = false;
    m.shift(-w.x * w.rise, w.rise, -w.z * w.rise);
    beast?.shift?.(-w.x * w.rise, w.rise, -w.z * w.rise);
    w.rise = 0;
  }
  if (w.on) {
    w.rise = y - w.foot;
    w.far = max(0, min(1.2, (m.grasp.ex - x) * w.x + (m.grasp.ez - z) * w.z));
    ground = w.foot;
    const { under } = around;
    around.under = flat;
    go(beast, m, f, x + w.x * w.rise, w.foot, z + w.z * w.rise, dt, far, slow, around);
    around.under = under;
  } else go(beast, m, f, x, y, z, dt, far, slow, around);
}
function go(beast: Beast | null, m: Mover, f: Foe, x: number, y: number, z: number, dt: number, far: boolean, slow: number, around: Around): void {
  if (beast) beast.drive(m, f, x, y, z, dt, far, slow, around);
  else driveFoe(m, f, x, y, z, dt, far, slow, around);
}
/** Turns the pose that is shown up onto the wall: the last thing of all, because whoever is far away gets it from two poses. */
export function tips(m: Mover, f: Foe, dt: number): void {
  const w = m.wall;
  const climbs = f.act === 'climb';
  const u = f.long > 0 ? f.t / f.long : 1;
  if (!climbs && w.tilt.x < 0.002) return;
  const k = w.tilt.step(climbs ? ease(f.t / UP) * (1 - ease((u - OVER) / (1 - OVER))) : 0, climbs ? 40 : 14, dt);
  if (k > 0.002) leans(m, k, w.far * k, 0.5 * w.far * k * (1 - min(1, u)));
}

/** Turns every joint up onto the wall, `on` metres nearer to it and `up` metres higher. */
function leans(m: Mover, k: number, on: number, up: number): void {
  const [c, s] = [cos(STEEP * k), sin(STEEP * k)];
  for (const j in m.joints) {
    const o = m.joints[j as keyof typeof m.joints];
    if (!o) continue;
    for (let i = 0; i < 4; i++) {
      const [y, z] = [o[4 + i]!, o[8 + i]!];
      o[4 + i] = c * y + s * z;
      o[8 + i] = c * z - s * y;
    }
    o[7] = o[7]! + up;
    o[11] = o[11]! + on;
  }
}
