import type { Slot } from '../player/moves';
import { blend, blow, ease, max, P, PI, rad, run, sin, cos, WIDE, clamp, type Pose, type V3 } from './posing';

/**
 * How the warrior holds a greatsword. A maul is all in its head and is thrown about; a blade is led by its edge, held close to the
 * guard with both hands, and carried on the shoulder on the way.
 */

/** Where the left hand is on the grip, metres below the right one. */
const GRIP: V3 = [-0.2, 0, 0];

/** On guard: the grip at the right hip, the point up and ahead. */
export const GUARD: Partial<Pose> = {
  lift: -0.06, hips: [3, 0, -14], chest: [5, 0, -10], head: [0, 0, 20], foot_r: [-0.23, 0.17, 0], foot_l: [0.22, -0.17, 0], at: [-0.17, -0.3, 0.98], way: [0.2, -0.58, 0.78], front: [1, 0, 0], more: GRIP, elbow_r: [-0.9, 0.5, -0.2], elbow_l: [0.9, 0.2, -0.5], wind: [0.03, 0.05, 0],
};
/** On the way it lies on the shoulder. */
export const shouldered = (s: number): Partial<Pose> => ({ at: [-0.25, -0.27 + 0.02 * s, 1.13], way: [-0.12, 0.66, 0.74], front: [1, 0, 0], more: GRIP, elbow_r: [-0.9, 0.3, -0.6], elbow_l: [0.8, 0.1, -0.7], wind: [0.02 * s, 0.3, 0], hem: [0, 0.1 + 0.06 * Math.abs(s), 0] });

/** From where to where a cut goes, seen from above (0 is ahead, more is to the left), and how high the point is on both ends. */
interface Cut {
  from: number;
  to: number;
  high: number;
  low: number;
}
/** Down from the right shoulder, and up again from the left hip. */
const CUTS: readonly Cut[] = [{ from: -138, to: 118, high: 0.62, low: -0.34 }, { from: 118, to: -132, high: -0.3, low: 0.5 }];
const wayOf = (c: Cut, k: number): V3 => {
  const a = rad(run(c.from, c.to, k));
  const z = run(c.high, c.low, k);
  return [sin(a), -cos(a), z];
};
/** The front that lets the edge look where the blade goes. */
function edge(c: Cut, k: number): V3 {
  const q = clamp(k);
  const [a, b] = [wayOf(c, max(0, q - 0.04)), wayOf(c, q + 0.04)];
  const [w, d] = [wayOf(c, q), [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const];
  const n: V3 = [d[1] * w[2] - d[2] * w[1], d[2] * w[0] - d[0] * w[2], d[0] * w[1] - d[1] * w[0]];
  const l = Math.hypot(...n) || 1;
  // Both cuts have the same side of the blade up, so that no hand has to change on the way back.
  const s = (n[2] < 0 ? -1 : 1) / l;
  return [n[0] * s, n[1] * s, n[2] * s];
}

export function cuts(slot: Slot, t: number, hit: number, swing: number): Pose {
  const k = blow(t, hit);
  const settle = (p: Partial<Pose>, from: number, most = 0.62): Pose => blend(P({ ...GUARD, ...p }), P(GUARD), most * ease(0, 1, (t - from) / (1 - from)));
  if (slot === 'primary') {
    const c = CUTS[swing % 2]!;
    const deg = run(c.from, c.to, k);
    const b = rad(deg) * 0.5;
    const z = run(c.high, c.low, k);
    return settle({
      ...WIDE, lift: -0.09 - 0.03 * sin(PI * clamp(k)), hips: [5 + 4 * clamp(k), 0, deg * 0.18], chest: [7 + 7 * clamp(k), 0, deg * 0.38], head: [0, 0, -deg * 0.32],
      at: [sin(b) * 0.4 - 0.05, -cos(b) * 0.42, 1.08 + 0.32 * max(0, z) + 0.14 * Math.min(0, z)], way: wayOf(c, k), front: edge(c, k), more: GRIP, wind: [(swing % 2 ? 0.2 : -0.2) * sin(PI * k), 0.12, 0], hem: [(swing % 2 ? 0.06 : -0.06) * sin(PI * k), 0.04, 0],
      // It hardly goes back to guard: the next cut starts where this one has ended, and the edge is there from the first moment.
    }, 0.8, 0.15);
  }
  // From behind the head straight down, one foot ahead: edge first.
  const a = rad(run(-146, 16, k));
  return settle({
    lift: -0.05 - 0.15 * k, hips: [2 + 16 * k, 0, -8 + 8 * k], chest: [-12 + 40 * k, 0, -6 + 6 * k], head: [6 - 20 * k, 0, 6 - 6 * k], foot_r: [-0.2, 0.26 - 0.02 * k, 0], foot_l: [0.18, -0.2 - 0.16 * clamp(k), 0.05 * sin(PI * clamp(k))], toes: [20 * clamp(k), 0, 0],
    at: [-0.05, -0.2 - 0.3 * max(0, cos(a)), 1.6 - 0.72 * run(0, 1, k)], way: [-0.04, -cos(a), -sin(a)], front: [1, 0, 0], more: GRIP, elbow_r: [-1, -0.2, 0.1], elbow_l: [1, -0.2, 0.1], wind: [0, 0.05 + 0.3 * sin(PI * k), 0], hem: [0, 0.08, 0],
  }, 0.8);
}
