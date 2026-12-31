import type { Doing } from './poses';

/** What poses are made of. The numbers are those of scripts/vatra/figures.py: x is right, -y is where the figure looks, z is up. */
export type V3 = readonly [number, number, number];
/** All of a pose is numbers, so that one can flow into the next. */
export interface Pose {
  lift: number;
  /** The whole figure leans: around its right side, its front and its own axis. Degrees. `up` lifts it off the ground first. */
  tilt: V3;
  up: number;
  sway: V3;
  hips: V3;
  chest: V3;
  head: V3;
  hand_r: V3;
  hand_l: V3;
  foot_r: V3;
  foot_l: V3;
  toes: V3;
  elbow_r: V3;
  elbow_l: V3;
  wind: V3;
  hem: V3;
  /** What is held: where, along which way, and where its front looks. Of the weapon the right hand holds it. */
  at: V3;
  way: V3;
  front: V3;
  /** The same for the left hand: the bow. */
  way2: V3;
  front2: V3;
  /** Grip: where along the weapon the left hand is, 9 for not at all. String: how far the bow is drawn, or how far what hangs around a hero has turned, in degrees. */
  more: V3;
  /** How flat a hand that holds nothing lies on what is under it; how much what is held hangs on the back instead; and how high over the feet the middle is about which `tilt` turns. */
  aux: V3;
}
export const FREE = 9;
export const BASE: Pose = {
  lift: 0, up: 0, tilt: [0, 0, 0], sway: [0, 0, 0], hips: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], hand_r: [-0.34, -0.12, 0.92], hand_l: [0.34, -0.12, 0.92], foot_r: [-0.13, 0, 0], foot_l: [0.13, 0, 0], toes: [0, 0, 0],
  elbow_r: [-0.7, 0.6, -0.4], elbow_l: [0.7, 0.6, -0.4], wind: [0, 0, 0], hem: [0, 0, 0], at: [-0.34, -0.12, 0.92], way: [0, -0.5, 0.8], front: [0, -1, 0], way2: [0, 0.4, 0.9], front2: [0, -1, 0], more: [FREE, 0, 0], aux: [0, 0, 0],
};
export const P = (o: Partial<Pose>): Pose => ({ ...BASE, ...o });

export const { sin, cos, PI, max, min } = Math;
export const rad = (d: number): number => (d * PI) / 180;
export const clamp = (t: number): number => max(0, min(1, t));
export const ease = (a: number, b: number, t: number): number => {
  const q = clamp(t);
  return a + (b - a) * q * q * (3 - 2 * q);
};
export const mix3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export function mixPose(a: Pose, b: Pose, t: number): Pose {
  if (t >= 1) return b;
  const out = {} as Record<keyof Pose, V3 | number>;
  for (const k of Object.keys(b) as (keyof Pose)[]) {
    const [p, q] = [a[k], b[k]];
    out[k] = typeof q === 'number' ? (p as number) + (q - (p as number)) * t : mix3(p as V3, q, t);
  }
  // Letting go and taking hold happens at once.
  if (a.more[0] === FREE || b.more[0] === FREE) out.more = [b.more[0], (out.more as V3)[1], b.more[2]];
  return out as unknown as Pose;
}
/** Two poses that belong together: a hand holds on until the second one is nearer. */
export const blend = (a: Pose, b: Pose, t: number): Pose => {
  const p = mixPose(a, b, t);
  return t < 0.5 && (a.more[0] === FREE || b.more[0] === FREE) ? { ...p, more: [a.more[0], p.more[1], a.more[2]] } : p;
};

/* ------------------------------------------------------------ legs */

export function legs(t: number, long: number, high: number, bob: number, lean: number, swing: number, side = 0): Partial<Pose> {
  const a = 2 * PI * t;
  const foot = (sign: number, off: number): V3 => [sign * 0.115 - long * cos(a + off) * sin(side) * sign * -1, -long * cos(a + off) * cos(side), high * max(0, sin(a + off))];
  const toe = (off: number): number => 28 * max(0, sin(a + off + 0.9)) - 14 * max(0, cos(a + off));
  const turn = (side * 180) / PI;
  return {
    foot_r: foot(-1, 0), foot_l: foot(1, PI), toes: [toe(0), toe(PI), 0],
    lift: -0.045 - bob * cos(2 * a),
    hips: [lean * 0.5, 2.5 * sin(a), swing * cos(a) + turn * 0.6],
    chest: [lean, -2.5 * sin(a), -1.6 * swing * cos(a) - turn * 0.6],
    head: [-lean, 0, 0.6 * swing * cos(a)],
  };
}

/** A two-handed weapon that goes round from the right to the left. */
export function swept(t: number, start: number, end: number, tilt = 0.12, r = 0.4, z = 1.04): { at: V3; way: V3; deg: number } {
  const deg = run(start, end, t);
  const a = rad(deg);
  const b = a * 0.55;
  return { at: [sin(b) * r - 0.06, -cos(b) * r, z], way: [sin(a), -cos(a), tilt - 0.3 * sin(PI * clamp(t))], deg };
}
/** From a to b as `ease`, but whoever draws back farther than the beginning, or swings on past the end, is let through. */
export const run = (a: number, b: number, k: number): number => (k < 0 || k > 1 ? a + (b - a) * k : ease(a, b, k));
/** Where a blow is. It draws back a little more (below 0), falls, is fastest at `hit`, swings out past 1 and comes back to it. */
export const blow = (t: number, hit: number, quick = 0.32): number => {
  const u = (t - hit) / quick + 0.62;
  if (u < 0) return -0.09 * sin(PI * 0.5 * clamp(1 + u / max(0.05, hit / quick - 0.62)));
  if (u < 0.12) return -0.09 + (0.09 * u) / 0.12;
  const q = (u - 0.12) / 0.88;
  return q < 1 ? q : 1 + 0.07 * sin(PI * clamp((q - 1) / 1.1));
};

/** Legs apart, to stand firm. */
export const WIDE = { foot_r: [-0.27, 0.12, 0] as V3, foot_l: [0.25, -0.2, 0] as V3 };

/* ------------------------------------------------------------ blows and stances that several of them share */

export const chop = (k: number, high = 0): Partial<Pose> => {
  const a = rad(ease(-120, 20, k));
  return {
    lift: -0.05 - 0.04 * k, hips: [6 + 8 * k, 0, -12 + 26 * k], chest: [2 + 20 * k - 6 * high, 0, -16 + 36 * k], head: [-6, 0, 10 - 24 * k], foot_r: [-0.17, 0.14 - 0.1 * k, 0], foot_l: [0.15, -0.2, 0],
    at: [-0.3 + 0.14 * k, -0.16 - 0.34 * k, 1.62 - 0.6 * ease(0, 1, k)], way: [0.35 * k - 0.1, -cos(a), -sin(a)], front: [1, 0, 0], hand_l: [0.32, -0.22, 1.04],
  };
};
export const cleave = (k: number): Partial<Pose> => {
  const a = rad(ease(-150, -8, k));
  return {
    lift: -0.06 - 0.1 * k, hips: [4 + 12 * k, 0, 0], chest: [-10 + 34 * k, 0, 0], head: [2 - 14 * k, 0, 0], foot_r: [-0.25, 0.2, 0], foot_l: [0.24, -0.26, 0], at: [-0.06, -0.2 - 0.26 * max(0, cos(a)), 1.58 - 0.62 * ease(0, 1, k)], way: [-0.1, -cos(a), -sin(a)], front: [0, 0, 1], more: [-0.28, 0, 0],
    elbow_r: [-1, -0.2, 0.1], elbow_l: [1, -0.2, 0.1], wind: [0, 0.05 + 0.28 * sin(PI * k), 0],
  };
};
/** Arms that hold nothing. */
export const arms = (r: V3, l: V3, more: Partial<Pose>): Pose => P({ hand_r: r, hand_l: l, elbow_r: [-1, 0.4, -0.1], elbow_l: [1, 0.4, -0.1], ...more });
/** Both fists over the head, and down on the ground in front. `k` as in chop. */
export const pound = (k: number, wide: number, far: number, low: number, top = 2): Pose =>
  arms([-wide + 0.06 * k, -0.06 - far * k, top + (low - top) * k], [wide - 0.06 * k, -0.06 - far * k, top + (low - top) * k], {
    ...WIDE, lift: 0.01 - 0.24 * k, hips: [-6 + 26 * k, 0, 0], chest: [-14 + 48 * k, 0, 0], head: [-6 - 16 * k, 0, 0], elbow_r: [-1, 0.2, 0.1], elbow_l: [1, 0.2, 0.1], wind: [0, 0.3 * sin(PI * k), 0], hem: [0, 0.1 + 0.1 * k, 0],
  });
/** Both arms thrown wide: something is called down, or up. */
export const wide = (high: number, more: Partial<Pose> = {}): Pose => arms([-0.72, -0.12, high], [0.72, -0.12, high], { ...WIDE, lift: 0.01, hips: [-4, 0, 0], chest: [-16, 0, 0], head: [-14, 0, 0], elbow_r: [-0.5, 0.3, -1], elbow_l: [0.5, 0.3, -1], wind: [0, 0.1, 0], ...more });
/** Low and forward, ready to run through somebody. */
export const crouch: Partial<Pose> = { lift: -0.2, hips: [22, 0, 0], chest: [26, 0, 0], head: [-34, 0, 0], foot_r: [-0.22, 0.42, 0], foot_l: [0.22, -0.26, 0], toes: [36, 0, 0], wind: [0, 0.12, 0], hem: [0, 0.18, 0] };

/** What is the same for all of them: hanging heads before they wake, coming up from below, thrown about. */
export function bent(p: Pose, d: Doing): Pose {
  if (d.what === 'sleep') return { ...p, chest: [p.chest[0] + 16, p.chest[1], p.chest[2]], head: [p.head[0] + 26, 0, 0] };
  if (d.what === 'rise') return { ...p, up: -1.9 * (1 - ease(0, 1, d.t)), chest: [p.chest[0] + 24 * (1 - d.t), 0, 0] };
  if (d.what === 'broken') {
    // It heaves a little, or one would think it is dead.
    const heave = 1.6 * sin(d.t * 18);
    const down: Pose = {
      ...p, lift: -0.45, up: 0, tilt: [0, 0, 0], sway: [0, 0, 0], hips: [24, 0, 8], chest: [34 + heave, 5, -4], head: [38, 8, 0], hand_r: [-0.36, -0.42, 0.2], hand_l: [0.38, -0.5, 0.22], foot_r: [-0.19, 0.4, 0.02], foot_l: [0.2, -0.2, 0], toes: [52, 0, 0],
      elbow_r: [-1, 0.2, 0.2], elbow_l: [1, 0.2, 0.2], wind: [0, -0.06, 0], hem: [0, 0.16, 0], at: [-0.38, -0.4, 0.3], way: [-0.5, -0.8, -0.1], front: [0, 0, 1], more: [FREE, 0, 0], way2: [0.3, -0.7, 0.3],
    };
    return mixPose(p, down, ease(0, 1, d.t * 6));
  }
  return p;
}
