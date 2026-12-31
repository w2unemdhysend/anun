import type { ClassId } from '../player/classes';
import type { Slot } from '../player/moves';
import type { FoeKind } from '../realm/types';
import { pack, row } from '../animation/pack';
import { BREEDS } from '../animation/breeds';
import { joint, MAN, type Frame, type Size, type Solved } from '../animation/skeleton';
import { cuts, GUARD, shouldered } from './greatsword';
import { arms, BASE, bent, blend, blow, chop, clamp, cleave, cos, crouch, ease, FREE, legs, max, min, mix3, mixPose, P, PI, pound, rad, run, sin, swept, wide, WIDE, type Pose, type V3 } from './posing';

export { mixPose, type Pose } from './posing';

/**
 * How everybody stands and moves. The numbers are those of scripts/vatra/figures.py, so in here x is right, -y is where the
 * figure looks and z is up. `solve` turns them to the world of the game at the very end: there y is up and +z is ahead.
 */
export type Figure = ClassId | Exclude<FoeKind, 'dummy'>;
const MAN_JOINTS = ['root', 'hips', 'chest', 'head', 'cloak', 'robe', 'weapon', 'off', 'bow', 'shaft', 'heart', 'arm_r', 'fore_r', 'hand_r', 'pad_r', 'thigh_r', 'shin_r', 'foot_r', 'arm_l', 'fore_l', 'hand_l', 'pad_l', 'thigh_l', 'shin_l', 'foot_l',
  // What bends: the same joints, but seen from the one above them, so that one skin can go over both.
  'waist', 'neck', 'sleeve_r', 'sleeve_l', 'knee_r', 'knee_l',
  // Cloth and hair, piece by piece down from where they are held.
  'cloak1', 'cloak2', 'cloak3', 'robe_r', 'robe_l', 'tab', 'tab1', 'tail', 'tail1', 'rags', 'hem_r', 'hem_l'] as const;
/** Joints that only bodies have which are no human ones: links of a back or a snake from front to back, legs (four parts each, two rows of four), wings, jaws, ears, and links of a tail. */
export const MORE_JOINTS = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9', 's10', 's11', 's12', 's13', 's14', 's15', 's16',
  'l1a', 'l1b', 'l1c', 'l1d', 'l2a', 'l2b', 'l2c', 'l2d', 'l3a', 'l3b', 'l3c', 'l3d', 'l4a', 'l4b', 'l4c', 'l4d', 'l5a', 'l5b', 'l5c', 'l5d', 'l6a', 'l6b', 'l6c', 'l6d', 'l7a', 'l7b', 'l7c', 'l7d', 'l8a', 'l8b', 'l8c', 'l8d',
  'jaw', 'jaw_r', 'jaw_l', 'ear_r', 'ear_l', 'wing_r', 'wing_r1', 'wing_r2', 'wing_l', 'wing_l1', 'wing_l2', 'shell', 'shell_r', 'shell_l', 't1', 't2', 't3', 't4', 't5', 't6'] as const;
export type Joint = (typeof MAN_JOINTS)[number] | (typeof MORE_JOINTS)[number];
/** Those of a body with two arms and two legs. */
export const JOINTS: readonly Joint[] = MAN_JOINTS;

/** What somebody is doing. Every t runs from 0 to 1. */
export type Doing =
  | { what: 'stand'; t?: number }
  /** `step` is the phase of the legs, `fast` how much of a run it is (0 walks, 1 runs, more leans in). `side` turns the hips against the chest. */
  | { what: 'walk'; step: number; fast: number; side?: number }
  /** `hit` is where in t the blow falls. `swing` counts the blows. */
  | { what: 'act'; slot: Slot; t: number; hit: number; swing?: number }
  | { what: 'roll'; t: number }
  | { what: 'air'; up: number }
  | { what: 'reel' }
  | { what: 'down'; t: number }
  /** Up again from the ground. */
  | { what: 'getup'; t: number }
  | { what: 'wind'; t: number; mode: number }
  | { what: 'hit'; t: number; mode: number }
  /** Its stagger is full: it is down on one knee and open. */
  | { what: 'broken'; t: number }
  | { what: 'sleep' }
  | { what: 'rise'; t: number };

/* ------------------------------------------------------------ heroes */

const RUN: Record<ClassId, { long: number; high: number; lean: number; hold: (s: number) => Partial<Pose> }> = {
  warrior: { long: 0.34, high: 0.14, lean: 10, hold: (s) => ({ at: [-0.27, -0.27 + 0.03 * s, 1.02], way: [-0.42, 0.1, 0.9], front: [0.2, -1, 0], more: [-0.36, 0, 0], wind: [0.02 * s, 0.3, 0], hem: [0, 0.1 + 0.06 * Math.abs(s), 0] }) },
  warlock: { long: 0.28, high: 0.1, lean: 9, hold: (s) => ({ at: [-0.36, -0.22, 1.12], way: [-0.06, -0.1, 1], hand_l: [0.36, -0.36, 1.22], wind: [0, 0.2, 0], hem: [0.03 * s, 0.24, 0] }) },
  ranger: { long: 0.38, high: 0.16, lean: 14, hold: (s) => ({ hand_l: [0.34, -0.26 - 0.05 * s, 1.06], hand_r: [-0.32, -0.06 + 0.14 * s, 1.02], way2: [0.1, 0.42, 0.9], front2: [0.35, -0.9, 0.4], wind: [0, 0.36, 0], hem: [0, 0.14, 0] }) },
  cleric: { long: 0.26, high: 0.1, lean: 8, hold: (s) => ({ at: [-0.38, -0.24, 1.1], way: [-0.05, -0.08, 1], hand_l: [0.3, -0.24 - 0.06 * s, 1.02], wind: [0, 0.14, 0], hem: [0.03 * s, 0.22, 0] }) },
  gravimancer: { long: 0.32, high: 0.12, lean: 9, hold: (s) => ({ at: [-0.36, -0.2 + 0.08 * s, 1.05], way: [-0.18, -0.46, 0.84], hand_l: [0.33, -0.2 - 0.1 * s, 1.03], more: [FREE, 22 * s, 0], wind: [0.02 * s, 0.26, 0], hem: [0.02 * s, 0.18, 0] }) },
  // The scythe trails behind, its blade over the ground.
  reaper: { long: 0.42, high: 0.17, lean: 18, hold: (s) => ({ at: [-0.2, -0.1 + 0.03 * s, 0.98], way: [-0.34, 0.86, 0.3], front: [-0.5, 0, 0.9], more: [-0.3, 0, 0], wind: [0, 0.46, 0], hem: [0, 0.22, 0] }) },
  weaver: { long: 0.34, high: 0.13, lean: 11, hold: (s) => ({ at: [-0.4, -0.16 + 0.08 * s, 1.0], way: [-0.2, -0.42, 0.88], hand_l: [0.31, -0.2 - 0.12 * s, 1.04], wind: [0, 0.2, 0], hem: [0.02 * s, 0.24, 0] }) },
  artificer: { long: 0.33, high: 0.13, lean: 11, hold: (s) => ({ at: [-0.2, -0.17 + 0.02 * s, 1.0], way: [0.62, -0.58, 0.4], front: [0, 0, 1], more: [0.36, 0, 0], wind: [0, 0.24, 0], hem: [0, 0.14, 0] }) },
};
export const STAND: Record<ClassId, Partial<Pose>> = {
  warrior: { lift: -0.05, hips: [3, 0, -10], chest: [5, 0, -8], head: [0, 0, 14], foot_r: [-0.24, 0.12, 0], foot_l: [0.23, -0.14, 0], at: [-0.26, -0.3, 1.03], way: [-0.52, 0.02, 0.86], front: [0.2, -1, 0], more: [-0.36, 0, 0], wind: [0.03, 0.05, 0] },
  warlock: { lift: -0.02, hips: [2, 0, 6], chest: [4, 0, 6], head: [6, 0, -8], foot_r: [-0.12, 0.05, 0], foot_l: [0.12, -0.08, 0], at: [-0.38, -0.2, 1.14], way: [-0.1, -0.06, 1], hand_l: [0.34, -0.4, 1.3], hem: [0, 0.02, 0] },
  ranger: { lift: -0.03, hips: [2, 0, -12], chest: [3, 0, -8], head: [0, 0, 18], foot_r: [-0.16, 0.12, 0], foot_l: [0.14, -0.14, 0], hand_l: [0.3, -0.34, 1.06], hand_r: [-0.3, -0.14, 0.98], way2: [0.16, 0.3, 0.94], front2: [0.35, -0.9, 0.3], wind: [0, 0.03, 0] },
  cleric: { lift: -0.02, hips: [0, 0, -5], chest: [2, 0, -6], head: [4, 0, 8], foot_r: [-0.12, 0.05, 0], foot_l: [0.12, -0.08, 0], at: [-0.4, -0.22, 1.1], way: [-0.08, -0.03, 1], hand_l: [0.36, -0.36, 1.18] },
  gravimancer: { lift: -0.03, hips: [1, 0, -8], chest: [2, 0, -6], head: [2, 0, 12], foot_r: [-0.18, 0.1, 0], foot_l: [0.17, -0.12, 0], at: [-0.38, -0.27, 1.1], way: [-0.16, -0.26, 0.94], hand_l: [0.36, -0.28, 1.08], elbow_l: [0.8, 0.5, -0.3], wind: [0.02, 0.05, 0] },
  reaper: { lift: -0.07, hips: [5, 0, 12], chest: [9, 0, 8], head: [-6, 0, -18], foot_r: [-0.2, 0.18, 0], foot_l: [0.18, -0.16, 0], at: [-0.2, -0.27, 1.16], way: [-0.42, 0.08, 0.9], front: [0.3, 0.9, 0.2], more: [-0.4, 0, 0], wind: [0, 0.06, 0] },
  weaver: { lift: -0.03, hips: [2, 0, 8], chest: [4, 0, 6], head: [2, 0, -12], foot_r: [-0.14, 0.08, 0], foot_l: [0.14, -0.1, 0], at: [-0.44, -0.26, 1.08], way: [-0.12, -0.1, 1], hand_l: [0.33, -0.3, 1.12], hem: [0, 0.02, 0] },
  artificer: { lift: -0.05, hips: [3, 0, -14], chest: [6, 0, -20], head: [0, 0, 32], foot_r: [-0.19, 0.16, 0], foot_l: [0.18, -0.12, 0], at: [-0.2, -0.15, 1.0], way: [0.42, -0.84, 0.18], front: [0, 0, 1], more: [0.36, 0, 0] },
};


/** Raised high and brought down in front: hammers, staffs that call something down. */
function smash(k: number, back: number): Partial<Pose> {
  const a = rad(run(-150, 12, k));
  return {
    ...WIDE, lift: -0.06 - 0.12 * k, hips: [2 + 14 * k, 0, 0], chest: [-12 - 6 * back + 40 * k, 0, 0], head: [6 - 18 * k, 0, 0],
    at: [-0.06, -0.2 - 0.26 * max(0, cos(a)), 1.58 - 0.66 * run(0, 1, k)], way: [-0.1, -cos(a), -sin(a)], front: [0, 0, 1], elbow_r: [-1, -0.2, 0.1], elbow_l: [1, -0.2, 0.1], wind: [0, 0.05 + 0.3 * sin(PI * k), 0], hem: [0, 0.06, 0],
  };
}
/** The free hand throws something ahead, the staff stays beside. */
function cast(k: number, staff: V3 = [-0.42, -0.1, 1.16]): Partial<Pose> {
  return {
    lift: -0.05, hips: [4, 0, 14 - 30 * k], chest: [2 + 10 * k, 0, 16 - 36 * k], head: [4, 0, -22 + 44 * k], foot_r: [-0.14, 0.14, 0], foot_l: [0.13, -0.2, 0], at: staff, way: [-0.24, 0.16, 1],
    hand_l: [0.4 - 0.24 * k, 0.04 - 0.62 * k, 1.34 + 0.08 * k], wind: [0, 0.05 + 0.15 * k, 0], hem: [0, 0.08, 0],
  };
}
/** Both arms go up and the light comes. */
const raise = (k: number): Partial<Pose> => ({
  lift: -0.02 + 0.02 * k, hips: [-2, 0, 0], chest: [-4 - 8 * k, 0, 0], head: [-4 - 14 * k, 0, 0], foot_r: [-0.15, 0.06, 0], foot_l: [0.15, -0.1, 0], at: [-0.32 + 0.04 * k, -0.3, 1.12 + 0.44 * k], way: [-0.08 + 0.05 * k, -0.02, 1], hand_l: [0.42, -0.26, 1.2 + 0.48 * k], wind: [0, 0.04, 0], hem: [0, 0.02, 0],
});
/** An overhand throw with the right hand. */
const hurl = (k: number, high = 1): Partial<Pose> => ({
  lift: -0.05, hips: [2 + 4 * k, 0, -22 + 40 * k], chest: [-8 + 24 * k, 0, -26 + 50 * k], head: [2 - 8 * k, 0, 34 - 64 * k], foot_r: [-0.17, 0.2 - 0.12 * k, 0], foot_l: [0.16, -0.24, 0],
  at: [-0.42 + 0.3 * k, 0.24 - 0.84 * k, 1.42 + 0.26 * high * sin(PI * k) - 0.1 * k], way: [0, -0.4, 1], hand_l: [0.4 - 0.1 * k, -0.42 + 0.5 * k, 1.3 - 0.34 * k], elbow_r: [-1, 0.4, 0.2], wind: [0, 0.05 + 0.15 * k, 0],
});
/** The bow: drawn, and then let go. */
const shoot = (t: number, hit: number, aim = 0): Partial<Pose> => {
  const loose = clamp((t - hit) / 0.12);
  const draw = t < hit ? ease(0.15, 1, t / hit) : 0;
  const full = t < hit ? draw : 1;
  return {
    lift: -0.03 - 0.03 * aim, hips: [0, 0, -22 - 14 * full], chest: [0, -2 * full, -14 - 18 * full - 6 * loose], head: [2, 0, 34 + 30 * full], foot_r: [-0.19, 0.2, 0], foot_l: [0.16, -0.24, 0], hand_l: [0.06, -0.62, 1.42],
    hand_r: t < hit ? [-0.02 - 0.08 * draw, -0.5 + 0.44 * draw, 1.43 + 0.04 * draw] : [-0.1 - 0.22 * loose, -0.06 + 0.24 * loose, 1.47 - 0.05 * loose], elbow_r: [-1, 0.55, 0.2], elbow_l: [0.6, 0, -1], way2: [-0.14, -0.1 * loose, 1], front2: [0.14, -0.98, 0], more: [FREE, draw, t < hit ? 1 : 0], wind: [0.05 * loose, 0.05, 0],
  };
};
/** The scythe goes round, flat over the ground. Coming back it is turned over: the edge always leads. */
const reap = (k: number, back: boolean, low = 0): Partial<Pose> => {
  const w = back ? swept(k, 128, -132, 0.06 - 0.12 * low, 0.36, 1.1 - 0.24 * low) : swept(k, -138, 122, 0.06 - 0.12 * low, 0.36, 1.1 - 0.24 * low);
  const wind = (back ? 0.24 : -0.24) * sin(PI * k);
  return { ...WIDE, lift: -0.1 - 0.16 * low, hips: [6 + 12 * low, 0, w.deg * 0.18], chest: [9 + 10 * low, 0, w.deg * 0.4], head: [-6 - 14 * low, 0, -w.deg * 0.36], at: w.at, way: w.way, front: [0, 0, back ? -1 : 1], more: [-0.4, 0, 0], wind: [wind, 0.14 + 0.3 * low, 0], hem: [wind * 0.4, 0.06 + 0.16 * low, 0] };
};
/** Fired from the hip. `kick` throws the arms and the body back. */
const fire = (t: number, hit: number, kick: number): Partial<Pose> => {
  const q = t < hit ? 0 : kick * Math.exp(-(t - hit) * 7) * min(1, (t - hit) * 40);
  const set = ease(0, 1, t / max(0.05, hit * 0.8));
  return {
    lift: -0.09 - 0.03 * set + 0.02 * q, hips: [5 - 8 * q, 0, -20], chest: [9 - 15 * q, 0, -26], head: [-4 + 8 * q, 0, 44], foot_r: [-0.22, 0.26, 0], foot_l: [0.17, -0.24, 0], sway: [0, 0.06 * q, 0],
    at: [-0.13, -0.16 + 0.15 * q, 1.07 + 0.03 * q], way: [0.03, -1, 0.02 + 0.3 * q], front: [0, 0, 1], more: [0.36, 0, 0], wind: [0, 0.05 + 0.1 * q, 0], hem: [0, 0.04 + 0.1 * q, 0],
  };
};

function act(cls: ClassId, slot: Slot, t: number, hit: number, swing: number): Pose {
  const k = blow(t, hit);
  const back = swing % 2 === 1;
  const [from, to] = back ? [112, -128] : [-128, 112];
  const stand = STAND[cls];
  // What follows the blow goes back to standing.
  const settle = (p: Partial<Pose>, from = 0.72): Pose => blend(P({ ...stand, ...p }), P(stand), 0.62 * ease(0, 1, (t - from) / (1 - from)));
  switch (cls) {
    case 'warrior': {
      if (slot !== 'primary') return settle({ ...smash(k, 1), more: [-0.34, 0, 0] }, 0.8);
      const w = swept(k, from, to);
      return settle({ ...WIDE, lift: -0.09, hips: [4, 0, w.deg * 0.16], chest: [8, 0, w.deg * 0.36], head: [0, 0, -w.deg * 0.3], at: w.at, way: w.way, front: [0, 0, 1], more: [-0.34, 0, 0], wind: [-0.2 * sin(PI * k), 0.12, 0], hem: [-0.06 * sin(PI * k), 0.04, 0] });
    }
    case 'warlock':
      return slot === 'special' ? settle({ ...raise(k), lift: -0.02 - 0.1 * k, chest: [-10 + 22 * k, 0, 0], at: [-0.34, -0.36, 1.5 - 0.42 * k], hand_l: [0.42, -0.3, 1.6 - 0.5 * k] }) : settle(slot === 'heavy' ? { ...hurl(k, 1), ...cast(k, [-0.42, -0.06, 1.12]), hand_l: [0.42 - 0.22 * k, 0.2 - 0.76 * k, 1.5 + 0.1 * sin(PI * k)] } : cast(k));
    case 'ranger':
      return settle(shoot(t, hit, slot === 'primary' ? 0 : 1), 0.86);
    case 'cleric':
      return settle(slot === 'primary' ? { ...raise(k * 0.4), chest: [2 + 8 * k, 0, -14 + 26 * k], at: [-0.36 + 0.2 * k, -0.2 - 0.4 * k, 1.26], way: [-0.05, -0.2 - 0.5 * k, 1] } : raise(k), 0.8);
    case 'gravimancer': {
      // Up with the stone, and then everything comes to it.
      if (slot === 'heavy') return settle({ ...WIDE, lift: -0.04 - 0.08 * k, hips: [6 - 8 * k, 0, 4], chest: [12 - 22 * k, 0, 6 - 6 * k], head: [-10 + 12 * k, 0, -8], at: [-0.3 + 0.12 * k, -0.52 + 0.2 * k, 1.62 - 0.22 * k], way: [-0.1 + 0.1 * k, -0.42 + 0.34 * k, 1], hand_l: [0.44 - 0.26 * k, -0.5 + 0.18 * k, 1.42 - 0.16 * k], elbow_l: [1, 0.3, -0.2], more: [FREE, 60 * k, 0], wind: [0, 0.16 - 0.3 * k, 0], hem: [0, -0.08 * k, 0] }, 0.8);
      // Something large is torn loose and hurled.
      if (slot === 'special') return settle({ ...WIDE, lift: -0.13, hips: [2 + 14 * k, 0, -26 + 48 * k], chest: [-8 + 28 * k, 0, -30 + 58 * k], head: [2 - 16 * k, 0, 42 - 80 * k], foot_r: [-0.24, 0.3 - 0.1 * k, 0], foot_l: [0.2, -0.3, 0], at: [-0.48 + 0.4 * k, 0.24 - 0.84 * k, 1.16 + 0.42 * sin(PI * k) + 0.14 * k], way: [-0.3 + 0.2 * k, 0.7 - 1.5 * k, 0.7 - 0.2 * k], hand_l: [0.46 - 0.12 * k, -0.4 + 0.44 * k, 1.36 - 0.3 * k], elbow_r: [-1, 0.4, 0.2], more: [FREE, -90 * k, 0], wind: [0, 0.05 + 0.24 * k, 0], hem: [0, 0.1, 0] }, 0.8);
      return settle({ ...cast(k, [-0.42, -0.14, 1.12]), way: [-0.26, 0.05, 1], more: [FREE, 40 * k, 0] });
    }
    case 'reaper': {
      if (slot === 'heavy') return settle({ ...reap(k, back, 1), foot_r: [-0.22, 0.46, 0.02], foot_l: [0.24, -0.42, 0], toes: [34, 0, 0] }, 0.8);
      // All around, the blade held out as far as the arms go. How often it goes round is added by whoever lets it move.
      if (slot === 'special') {
        const o = ease(0, 1, t / max(0.08, hit)) * ease(0, 1, (1 - t) / 0.14);
        return blend(P(stand), P({ ...stand, lift: -0.15, hips: [4, 0, -16], chest: [6, -7, -22], head: [-6, 5, 26], foot_r: [-0.16, 0.1, 0.02], foot_l: [0.17, -0.12, 0.02], toes: [20, 20, 0], at: [-0.34, -0.36, 0.98], way: [-0.72, -0.72, 0.06], front: [0, 0, 1], more: [-0.42, 0, 0], elbow_r: [-1, 0.4, 0.2], elbow_l: [0.8, 0.1, -0.5], wind: [0.2, 0.1, 0], hem: [0.16, 0.06, 0] }), o);
      }
      return settle(reap(k, back), 0.84);
    }
    case 'weaver': {
      // The beam: the staff points straight ahead and does not move as long as it burns.
      const beam: Partial<Pose> = { lift: -0.08, hips: [4, 0, 22], chest: [7, 0, 26], head: [-4, 0, -44], foot_r: [-0.17, -0.22, 0], foot_l: [0.17, 0.24, 0], at: [-0.13, -0.5, 1.27], way: [0.03, -1, 0.02], front: [0, 0, 1], more: [-0.36, 0, 0], wind: [0, 0.16, 0], hem: [0, 0.08, 0] };
      if (slot === 'primary') return blend(P(stand), P({ ...stand, ...beam }), min(ease(0, 1, t / 0.1), ease(0, 1, (1 - t) / 0.1)));
      if (slot === 'heavy') return settle({ ...beam, lift: -0.08 - 0.08 * k, hips: [2 + 8 * k, 0, 10 + 18 * k], chest: [2 + 12 * k, 0, 6 + 28 * k], head: [-2 - 8 * k, 0, -14 - 40 * k], foot_r: [-0.18, -0.14 - 0.24 * k, 0], foot_l: [0.18, 0.3, 0], at: [-0.24 + 0.12 * k, -0.12 - 0.5 * k, 1.16 + 0.12 * k], way: [0.06, -1, 0.12 - 0.08 * k], hem: [0, 0.06 + 0.12 * k, 0] }, 0.8);
      // Lifted with both hands, and its foot comes down on the stone.
      const drop = ease(0, 1, blow(t, hit, 0.2));
      const up = ease(0, 1, t / max(0.05, hit * 0.6)) * (1 - drop);
      return settle({ ...WIDE, lift: -0.02 - 0.12 * drop + 0.04 * up, hips: [2 + 8 * drop - 6 * up, 0, 0], chest: [2 + 14 * drop - 10 * up, 0, 0], head: [2 - 8 * up, 0, 0], at: [-0.1, -0.44, 1.02 + 0.4 * up - 0.02 * drop], way: [0.0, -0.04, 1], front: [0, -1, 0], more: [0.2, 0, 0], elbow_r: [-1, 0, 0], elbow_l: [1, 0, 0], wind: [0, 0.1 * drop, 0], hem: [0, 0.14 * drop, 0] }, 0.85);
    }
    case 'artificer':
      if (slot === 'special') {
        // Down on one knee, and something is set on the ground.
        const d = min(ease(0, 1, t / max(0.05, hit * 0.9)), 1);
        return settle(blend(P(stand), P({ lift: -0.44, hips: [26, 0, 10], chest: [34, 0, 6], head: [-22, 0, -12], foot_r: [-0.18, 0.36, 0.02], foot_l: [0.18, -0.22, 0], toes: [44, 0, 0], at: [-0.38, -0.12, 0.72], way: [-0.12, 0.3, 0.94], front: [-0.4, 0.9, 0], hand_l: [0.08, -0.56, 0.2], wind: [0, 0.1, 0], hem: [0, 0.2, 0] }), d), 0.76);
      }
      return settle(fire(t, hit, slot === 'heavy' ? 1.25 : 0.42), 0.8);
  }
}

/** A dive ahead, over one shoulder, small as a ball, and out of it onto the feet. How high it is over the ground is worked out later. */
function rolling(cls: ClassId, t: number): Pose {
  const q = clamp(t);
  const tuck = ease(0, 1, q / 0.3) * ease(0, 1, (1 - q) / 0.34);
  const dive = ease(0, 1, q / 0.12) * ease(0, 1, (0.34 - q) / 0.2);
  const out = ease(0, 1, (q - 0.62) / 0.3);
  const s = STAND[cls];
  return P({
    ...s, up: -0.4 * tuck, tilt: [ease(0, 1, ease(0, 1, q) * 0.35 + q * 0.65) * 360, 10 * tuck, 0], lift: -0.4 * tuck - 0.12 * dive - 0.2 * out * (1 - out) * 4 * 0.4, hips: [36 * tuck + 14 * dive, 0, 0], chest: [58 * tuck + 6 * dive, 0, 10 * tuck], head: [44 * tuck - 10 * dive, 0, 0],
    foot_r: [-0.13, 0.12 - 0.48 * tuck + 0.16 * dive, 0.3 * tuck], foot_l: [0.13, -0.1 - 0.24 * tuck - 0.1 * out * (1 - out) * 4, 0.24 * tuck], toes: [30 * tuck, 24 * tuck, 0], elbow_r: [-0.8, 0.2, -0.5], elbow_l: [0.8, 0.2, -0.5],
    at: mix3(s.at ?? s.hand_r ?? BASE.at, [-0.3, -0.5 - 0.1 * dive, 0.36 + 0.3 * dive], max(tuck, dive)), hand_r: mix3(s.hand_r ?? BASE.hand_r, [-0.24, -0.52 - 0.1 * dive, 0.32 + 0.24 * dive], max(tuck, dive)), hand_l: mix3(s.hand_l ?? BASE.hand_l, [0.24, -0.52 - 0.12 * dive, 0.32 + 0.24 * dive], max(tuck, dive)), wind: [0, 0.4 * tuck, 0], hem: [0, 0.3 * tuck, 0],
  });
}
const flying = (cls: ClassId, up: number): Pose => {
  const r = clamp(up / 6);
  const f = clamp(-up / 9);
  return P({ ...STAND[cls], lift: 0.02, hips: [8 * r - 4 * f, 0, 0], chest: [8 * r + 10 * f, 0, 0], head: [-6 - 8 * f, 0, 0], foot_r: [-0.15, 0.22 - 0.1 * f, 0.16 + 0.2 * r], foot_l: [0.15, -0.24, 0.3 * r + 0.14], toes: [30, 20, 0], wind: [0, 0.1 + 0.4 * r, 0], hem: [0, 0.1 + 0.22 * r, 0] });
};

/* ------------------------------------------------------------ the dead */

/** How much larger than it was built. Times the height of the body this gives FOES[kind].h. */
export const FOE_SIZE: Partial<Record<Figure, number>> = { knight: 1.72, morok: 2.55, crawler: 1.05, mara: 1.08, husk: 1.14, stalker: 1.1, sentinel: 1.52, warden: 2.3, colossus: 2.85, grove: 2.35, herald: 2.45, regent: 2.28 };
const BUILT: Partial<Record<Figure, Partial<Size>>> = {
  crawler: { hipz: 0.2, sh: 0.225 },
  mara: { ua: 0.32, fa: 0.33 },
  morok: { ua: 0.52, fa: 0.52, sh: 0.34, neck: 0.42, shz: 0.3 },
  husk: { hip: 0.135, sh: 0.27, fa: 0.3, thigh: 0.44, shin: 0.43, hipz: 0.91, neck: 0.35 },
  stalker: { sh: 0.2, ua: 0.36, fa: 0.35, waist: 0.24, neck: 0.4, thigh: 0.47, shin: 0.45, hipz: 0.96, hip: 0.1 },
  sentinel: { hip: 0.17, sh: 0.385, shz: 0.31, ua: 0.31, fa: 0.3, waist: 0.21, neck: 0.4, thigh: 0.4, shin: 0.4, hipz: 0.85 },
  warden: { hip: 0.12, sh: 0.285, ua: 0.33, fa: 0.32, neck: 0.39, thigh: 0.48, shin: 0.48, hipz: 1.0 },
  colossus: { hip: 0.18, sh: 0.44, shz: 0.31, ua: 0.36, fa: 0.4, waist: 0.21, neck: 0.38, thigh: 0.38, shin: 0.38, hipz: 0.82 },
  grove: { hip: 0.15, sh: 0.35, shz: 0.3, ua: 0.37, fa: 0.44, neck: 0.4, thigh: 0.46, shin: 0.45, hipz: 0.94 },
  herald: { hip: 0.12, sh: 0.285, ua: 0.32, fa: 0.3, neck: 0.38 },
  regent: { hip: 0.1, sh: 0.255, ua: 0.33, fa: 0.33, waist: 0.25, neck: 0.4, thigh: 0.5, shin: 0.5, hipz: 1.04 },
};

/** One hand raised and brought down: the common dead. `k` 0 is the arm up, 1 down. */
const crawl = (a: number, k = 0): Pose => {
  const reach = (q: number): [number, number] => [-0.42 - 0.2 * cos(q), 0.03 + 0.12 * max(0, sin(q))];
  const [r, l] = [reach(a), reach(a + PI)];
  return P({ lift: 0.1 * k, hips: [74 - 24 * k, 7 * sin(a) * (1 - k), 9 * cos(a) * (1 - k)], chest: [-6 - 18 * k, 4 * sin(a) * (1 - k), -12 * cos(a) * (1 - k)], head: [-58 + 14 * k, 0, 10 * cos(a) * (1 - k)], hand_r: mix3([-0.3, ...r], [-0.26, -0.6, 0.5], k), hand_l: mix3([0.3, ...l], [0.28, -0.56, 0.42], k), elbow_r: [-1, 0.5, 0.9], elbow_l: [1, 0.5, 0.9] });
};
const morokArms = (r: V3, l: V3, more: Partial<Pose>): Pose => P({ hand_r: r, hand_l: l, elbow_r: [-1, 0.3, 0.3], elbow_l: [1, 0.3, 0.3], ...more });

/** The number of a blow that is none: somebody picks up a rock and hurls it (`THROW` in realm/chase.ts). */
const HURLS = 6;
/** Down to the ground for it, far back, and forward over the shoulder. The hand that holds nothing does it, or the one that has no bow. */
function hurls(stand: Pose, t: number, right: boolean): Pose {
  const s = right ? -1 : 1;
  const arm = (hand: V3, elbow: V3): Partial<Pose> => {
    const [h, e]: [V3, V3] = [[s * hand[0], hand[1], hand[2]], [s * elbow[0], elbow[1], elbow[2]]];
    return right ? { hand_r: h, elbow_r: e, at: h } : { hand_l: h, elbow_l: e };
  };
  const legs: Partial<Pose> = right ? { foot_r: [-0.2, 0.24, 0], foot_l: [0.18, -0.22, 0] } : { foot_l: [0.2, 0.24, 0], foot_r: [-0.18, -0.22, 0] };
  const all: Pose = { ...stand, ...legs, more: [FREE, stand.more[1], stand.more[2]] };
  const low: Pose = { ...all, lift: -0.26, hips: [30, 0, 8 * s], chest: [40, 0, 10 * s], head: [-34, 0, 0], ...arm([0.26, -0.5, 0.2], [0.9, 0.2, 0.3]), hem: [0, 0.16, 0] };
  const back: Pose = { ...all, lift: -0.06, hips: [-6, 0, 16 * s], chest: [-16, 0, 30 * s], head: [8, 0, -34 * s], ...arm([0.42, 0.24, 1.78], [0.8, 0.7, 0.2]), wind: [0, 0.1, 0] };
  const gone: Pose = { ...all, lift: -0.1, hips: [14, 0, -12 * s], chest: [26, 0, -30 * s], head: [-22, 0, 30 * s], ...arm([0.04, -0.68, 1.4], [0.9, 0.2, 0.1]), wind: [0, 0.3, 0] };
  if (t < 0.36) return mixPose(stand, low, ease(0, 1, t / 0.36));
  return t < 0.82 ? mixPose(low, back, ease(0, 1, (t - 0.36) / 0.42)) : mixPose(back, gone, ease(0, 1, (t - 0.82) / 0.18));
}

function dead(kind: Exclude<FoeKind, 'dummy'>, d: Doing): Pose {
  if (d.what === 'wind' && d.mode === HURLS) return hurls(dead(kind, { what: 'stand', t: 0 }), d.t, kind === 'archer');
  const breed = BREEDS[kind];
  if (breed) return breed.pose(d);
  const walk = d.what === 'walk';
  const step = walk ? d.step : 0;
  const s = cos(2 * PI * step);
  // One number for every blow: down to -0.0 it is raised, at 1 it has fallen.
  const k = d.what === 'hit' ? clamp(d.t * 1.3) : 0;
  // The same for blows that go on for a second and more after they have fallen.
  const fall = d.what === 'hit' ? ease(0, 1, d.t * 5) : 0;
  const up = d.what === 'wind' ? ease(0, 1, d.t * 1.6) : 0;
  const breath = d.what === 'stand' ? sin((d.t ?? 0) * 1.7) : 0;
  const strikes = d.what === 'wind' || d.what === 'hit';
  const raised = (stand: Pose, to: Pose): Pose => (d.what === 'wind' ? mixPose(stand, to, up) : to);
  switch (kind) {
    case 'bones': {
      const stand = P({ lift: -0.04, hips: [4, 0, 6], chest: [10, 0, -10], head: [-6, 4, 6], foot_r: [-0.16, 0.1, 0], foot_l: [0.15, -0.14, 0], at: [-0.38, -0.2, 0.98], way: [-0.25, -0.55, 0.75], hand_l: [0.27, -0.32, 1.08] });
      if (walk) return P({ ...legs(step, 0.27, 0.1, 0.025, 10, 8), at: [-0.36, -0.2 + 0.06 * s, 1.02], way: [-0.15, -0.75, 0.62], hand_l: [0.27, -0.3 - 0.05 * s, 1.08], hem: [0, 0.1, 0] });
      return strikes ? raised(stand, P(chop(k))) : bent(stand, d);
    }
    case 'archer': {
      const stand = P({ lift: -0.05, hips: [2, 0, -14], chest: [6, 0, -8], head: [2, 0, 20], foot_r: [-0.17, 0.14, 0], foot_l: [0.15, -0.16, 0], hand_l: [0.32, -0.3, 1.04], hand_r: [-0.3, -0.14, 0.96], way2: [0.12, 0.35, 0.9], front2: [0.35, -0.9, 0.4] });
      if (walk) return P({ ...legs(step, 0.25, 0.1, 0.025, 8, 8), hand_l: [0.34, -0.26 - 0.04 * s, 1.02], hand_r: [-0.32, -0.1 + 0.1 * s, 0.98], way2: [0.12, 0.35, 0.9], front2: [0.35, -0.9, 0.4], wind: [0, 0.16, 0], hem: [0, 0.08, 0] });
      if (d.what === 'wind') return raised(stand, P(shoot(clamp(d.t) * 0.98, 1)));
      return d.what === 'hit' ? P(shoot(1, 0.8)) : bent(stand, d);
    }
    case 'crawler':
      if (d.what === 'broken') return mixPose(crawl(0.6), P({ ...crawl(0.6), lift: -0.08, hips: [86, 0, 0], chest: [4, 6, 0], head: [-6, 14, 0], hand_r: [-0.42, -0.5, 0.03], hand_l: [0.4, -0.62, 0.03] }), ease(0, 1, d.t * 6));
      if (strikes) return d.what === 'wind' ? mixPose(crawl(0.6), P({ ...crawl(0, 0.3), lift: -0.06, chest: [6, 0, 0] }), up) : crawl(0, 1);
      return bent(crawl(2 * PI * (walk ? step : 0.1)), d);
    case 'mara': {
      const a = 2 * PI * step;
      const b = 0.04 * sin(a);
      const stand = P({ lift: 0.16 + b, hips: [14, 0, 0], chest: [16, 0, 5 * sin(a)], head: [-16, 6, 0], hand_r: [-0.3, -0.58, 1.34 + b * 1.5], hand_l: [0.33, -0.46, 1.2 - b], elbow_r: [-1, 0, -0.4], elbow_l: [1, 0, -0.4], wind: [0.05 * cos(a), 0.3 + 0.05 * sin(a), 0] });
      if (!strikes) return bent(stand, d);
      return raised(stand, P({ lift: 0.2 - 0.1 * k, hips: [10 + 14 * k, 0, 0], chest: [26 * k, 0, 10 - 20 * k], head: [-8 - 14 * k, 0, 0], hand_r: [-0.42 + 0.3 * k, -0.2 - 0.48 * k, 1.86 - 0.8 * k], hand_l: [0.44 - 0.3 * k, -0.22 - 0.44 * k, 1.78 - 0.6 * k], elbow_r: [-1, 0.2, 0.1], elbow_l: [1, 0.2, 0.1], wind: [0, 0.22 + 0.22 * k, 0] }));
    }
    case 'knight': {
      const stand = P({ lift: -0.06, hips: [4, 0, 10], chest: [8, 0, 8], head: [2, 0, -12], foot_r: [-0.25, 0.1, 0], foot_l: [0.24, -0.14, 0], at: [-0.2, -0.34, 1.06], way: [-0.62, -0.1, 0.8], front: [0.3, -1, 0], more: [-0.3, 0, 0], wind: [0.04, 0.05, 0] });
      if (walk) {
        const run = d.fast > 1.4;
        return P({ ...legs(step, run ? 0.38 : 0.24, run ? 0.14 : 0.09, 0.026, run ? 26 : 8, 7), at: run ? [-0.2, -0.3, 1.0] : [-0.3, -0.24, 1.0], way: run ? [0, -1, 0.05] : [-0.3, 0.42, 0.86], front: [0.2, -1, 0.3], more: [-0.3, 0, 0], wind: [0.02 * s, run ? 0.42 : 0.2, 0], hem: [0, 0.1, 0] });
      }
      if (!strikes) return bent(stand, d);
      if (d.mode === 1) return raised(stand, P({ ...stand, lift: -0.14, hips: [16, 0, 0], chest: [22, 0, 0], head: [-24, 0, 0], foot_r: [-0.24, 0.34, 0], foot_l: [0.24, -0.28, 0], at: [-0.2, -0.16, 1.02], way: [0, -1, 0.05] }));
      const w = swept(k, -140, 118, 0.1, 0.42, 1.06);
      return raised(stand, P({ ...cleave(k), at: w.at, way: w.way, chest: [8, 0, w.deg * 0.36], hips: [6, 0, w.deg * 0.16], head: [0, 0, -w.deg * 0.3] }));
    }
    case 'morok': {
      const a = 2 * PI * step;
      const b = 0.03 * sin(a);
      const stand = morokArms([-0.62, -0.44, 0.86 + b], [0.62, -0.44, 0.92 - b], { lift: 0.1 + b, hips: [4, 0, 0], chest: [12, 0, 3 * sin(a)], head: [6, 4 * sin(a), 0], wind: [0.02 * cos(a), 0.06 + 0.02 * sin(a), 0] });
      if (d.what === 'sleep') return P({ ...stand, lift: -0.2, chest: [38, 0, 0], head: [24, 0, 0], hand_r: [-0.4, -0.5, 0.3], hand_l: [0.4, -0.5, 0.3] });
      if (walk && d.fast > 1.4) return morokArms([-0.5, -0.1, 1.5], [0.5, -0.1, 1.5], { lift: 0.02, hips: [26, 0, 0], chest: [30, 0, 0], head: [-24, 0, 0], wind: [0, 0.3, 0] });
      if (!strikes) return bent(stand, d);
      if (d.mode === 2 || d.mode === 3) {
        const o = d.what === 'hit' ? 1 : up;
        return mixPose(stand, morokArms([-0.86, -0.2, 1.66], [0.86, -0.2, 1.66], { lift: 0.3, chest: [-16, 0, 0], head: [-14, 0, 0], wind: [0, 0.1, 0] }), o);
      }
      if (d.mode === 4) return raised(stand, morokArms([-0.6, 0.2, 1.2], [0.6, 0.2, 1.2], { lift: -0.05, hips: [18, 0, 0], chest: [28, 0, 0], head: [-26, 0, 0] }));
      return raised(stand, morokArms([-0.62 + 0.24 * k, -0.24 - 0.5 * k, 2.1 - 1.62 * k], [0.62 - 0.24 * k, -0.24 - 0.5 * k, 2.1 - 1.62 * k], { lift: 0.2 - 0.16 * k, hips: [2 + 10 * k, 0, 0], chest: [-6 + 26 * k, 0, 0], head: [4 * k, 0, 0], wind: [0, 0.05 + 0.14 * k, 0] }));
    }
    case 'husk': {
      // It carries its belly in front of it and rolls from one leg to the other.
      const stand = arms([-0.42, -0.36, 0.74 + 0.01 * breath], [0.42, -0.38, 0.72 - 0.01 * breath], { lift: -0.05, hips: [12, 0, 4], chest: [22 + breath, 0, -4], head: [-24, 5, 0], foot_r: [-0.2, 0.1, 0], foot_l: [0.2, -0.1, 0], hem: [0, 0.06, 0] });
      if (walk) {
        const l = legs(step, 0.22, 0.08, 0.02, 16, 9);
        return P({ ...stand, ...l, hips: [12, 7 * sin(2 * PI * step), l.hips![2]], chest: [24, -9 * sin(2 * PI * step), l.chest![2]], head: [-28, 5 * sin(2 * PI * step), 0], hand_r: [-0.42, -0.34 + 0.14 * s, 0.74], hand_l: [0.42, -0.34 - 0.14 * s, 0.74], hem: [0.05 * sin(2 * PI * step), 0.12, 0] });
      }
      if (!strikes) return bent(stand, d);
      return raised(stand, arms([-0.3 + 0.12 * k, 0.06 - 0.72 * k, 1.82 - 1.26 * k], [0.3 - 0.06 * k, 0.04 - 0.66 * k, 1.78 - 1.16 * k], { ...WIDE, lift: -0.02 - 0.16 * k, hips: [2 + 20 * k, 0, 8 - 14 * k], chest: [-6 + 44 * k, 0, 12 - 22 * k], head: [-12 - 12 * k, 0, 0], elbow_r: [-1, 0.2, 0.2], elbow_l: [1, 0.2, 0.2], hem: [0, 0.06 + 0.1 * k, 0] }));
    }
    case 'stalker': {
      const low: Partial<Pose> = { lift: -0.26, hips: [30, 0, 8], chest: [22, 0, -6], head: [-46, 0, 0], foot_r: [-0.19, 0.26, 0], foot_l: [0.18, -0.18, 0], toes: [18, 0, 0], elbow_r: [-1, 0.7, 0.35], elbow_l: [1, 0.7, 0.35] };
      const stand = arms([-0.32, -0.52, 0.66 + 0.02 * breath], [0.33, -0.44, 0.58 - 0.02 * breath], low as Pose);
      if (walk || d.what === 'hit') {
        // The run at somebody is a leap along the ground, claws first.
        if (d.what === 'hit' || d.fast > 1.4) return arms([-0.24, -0.86, 0.94 + 0.06 * s], [0.24, -0.82, 0.86 - 0.06 * s], { ...low, ...legs(step, 0.5, 0.2, 0.03, 26, 4), lift: -0.36, hips: [52, 0, 0], chest: [16, 0, 10 * s], head: [-60, 0, 0], elbow_r: [-1, 0.2, 0.3], elbow_l: [1, 0.2, 0.3], wind: [0, 0.5, 0], hem: [0, 0.4, 0] });
        const l = legs(step, 0.44, 0.17, 0.035, 20, 9);
        return P({ ...stand, ...l, lift: -0.24 + l.lift! + 0.045, hips: [34, l.hips![1], l.hips![2]], chest: [20, l.chest![1], l.chest![2]], head: [-48, 0, l.head![2]], hand_r: [-0.33, -0.36 - 0.24 * s, 0.66 + 0.1 * max(0, s)], hand_l: [0.33, -0.36 + 0.24 * s, 0.66 + 0.1 * max(0, -s)], wind: [0, 0.26, 0], hem: [0, 0.22, 0] });
      }
      if (!strikes) return bent(stand, d);
      return mixPose(stand, arms([-0.34, -0.34, 0.16], [0.34, -0.3, 0.16], { ...low, lift: -0.46, hips: [44, 0, 0], chest: [20, 0, 0], head: [-56, 0, 0], foot_r: [-0.24, 0.36, 0], foot_l: [0.24, 0.0, 0], toes: [40, 20, 0] }), up);
    }
    case 'sentinel': {
      const stand = arms([-0.56, -0.12, 0.72], [0.54, -0.18, 0.74], { lift: -0.03, hips: [2, 0, 4], chest: [5 + 0.5 * breath, 0, -3], head: [-3, 0, 0], foot_r: [-0.24, 0.06, 0], foot_l: [0.23, -0.08, 0] });
      if (walk) {
        const l = legs(step, 0.22, 0.09, 0.022, 8, 8);
        return P({ ...stand, ...l, foot_r: [-0.2, l.foot_r![1], l.foot_r![2]], foot_l: [0.2, l.foot_l![1], l.foot_l![2]], hips: [3, 5 * sin(2 * PI * step), l.hips![2]], chest: [8, -7 * sin(2 * PI * step), l.chest![2]], hand_r: [-0.56, -0.14 + 0.12 * s, 0.72], hand_l: [0.54, -0.18 - 0.14 * s, 0.76], hem: [0, 0.08, 0] });
      }
      if (!strikes) return bent(stand, d);
      // Everything around it: with the maul and the fist at once.
      if (d.mode === 1) return raised(stand, pound(k, 0.36, 0.62, 0.3, 1.86));
      return raised(stand, arms([-0.42 + 0.3 * k, 0.12 - 0.86 * k, 1.84 - 1.36 * k], [0.5, -0.24 + 0.24 * k, 0.86], { ...WIDE, lift: -0.02 - 0.16 * k, hips: [2 + 14 * k, 0, -18 + 34 * k], chest: [-8 + 36 * k, 0, -24 + 44 * k], head: [0, 0, 34 - 60 * k], elbow_r: [-1, 0.3, 0.2], hem: [0, 0.1 * k, 0] }));
    }
    case 'warden': {
      const stand = P({ lift: -0.04, hips: [2, 0, -10], chest: [5 + breath, 0, -8], head: [2, 0, 14], foot_r: [-0.24, 0.12, 0], foot_l: [0.22, -0.16, 0], at: [-0.46, -0.2, 0.98], way: [-0.34, -0.74, -0.12], front: [0, -0.2, 1], hand_l: [0.02, -0.31, 1.2], elbow_l: [0.7, -1, 0], wind: [0.03, 0.06, 0] });
      const wall: Partial<Pose> = { hand_l: [0.02, -0.4, 1.22], elbow_l: [0.6, -1, 0.1] };
      if (walk) {
        // Behind the shield, the sword drawn back.
        if (d.fast > 1.4) return P({ ...stand, ...legs(step, 0.42, 0.14, 0.03, 26, 6), ...wall, at: [-0.44, 0.16, 1.06], way: [-0.3, 0.8, 0.42], front: [0, 0, 1], wind: [0, 0.5, 0], hem: [0, 0.26, 0] });
        return P({ ...stand, ...legs(step, 0.28, 0.09, 0.024, 7, 7), at: [-0.46, -0.16 + 0.08 * s, 0.98], hand_l: [0.02, -0.31 - 0.04 * s, 1.2], wind: [0.02 * s, 0.2, 0], hem: [0, 0.12, 0] });
      }
      if (!strikes) return bent(stand, d);
      if (d.mode === 2) return raised(stand, P({ ...stand, ...crouch, ...wall, hand_l: [0.02, -0.42, 1.06], at: [-0.44, 0.1, 0.9], way: [-0.3, 0.8, 0.4], front: [0, 0, 1] }));
      if (d.mode === 1 || d.mode === 3) {
        const high = d.mode === 1 ? 1.78 : 1.4;
        return mixPose(stand, P({ ...wide(high), at: [-0.66, -0.14, high], way: [-0.34, -0.06, 0.94], front: [0, -1, 0], hand_l: [0.72, -0.16, high] }), d.what === 'hit' ? 1 : up);
      }
      const w = swept(k, -152, 116, 0.16, 0.46, 1.16);
      return raised(stand, P({ ...WIDE, lift: -0.1, hips: [5, 0, w.deg * 0.18], chest: [8 + 8 * k, 0, w.deg * 0.38], head: [-2, 0, -w.deg * 0.36], at: [w.at[0], w.at[1], 1.42 - 0.44 * k], way: w.way, front: [0, 0, 1], hand_l: [0.42, -0.2, 1.12], wind: [-0.2 * sin(PI * k), 0.14, 0], hem: [-0.1 * sin(PI * k), 0.08, 0] }));
    }
    case 'colossus': {
      const stand = arms([-0.68, -0.26, 0.6 + 0.01 * breath], [0.68, -0.3, 0.6 + 0.01 * breath], { lift: -0.03, hips: [8, 0, 4], chest: [16 + breath, 0, -4], head: [-14, 0, 0], foot_r: [-0.28, 0.08, 0], foot_l: [0.27, -0.12, 0] });
      if (walk) {
        const l = legs(step, 0.24, 0.1, 0.03, 10, 8);
        return P({ ...stand, ...l, foot_r: [-0.24, l.foot_r![1], l.foot_r![2]], foot_l: [0.24, l.foot_l![1], l.foot_l![2]], hips: [8, 6 * sin(2 * PI * step), l.hips![2]], chest: [18, -8 * sin(2 * PI * step), l.chest![2]], head: [-16, 0, l.head![2]], hand_r: [-0.68, -0.28 + 0.2 * s, 0.62], hand_l: [0.68, -0.28 - 0.2 * s, 0.62] });
      }
      if (!strikes) return bent(stand, d);
      if (d.mode === 1) return raised(stand, pound(fall, 0.42, 0.7, 0.3, 1.94));
      if (d.mode === 2) return mixPose(stand, wide(1.72), d.what === 'hit' ? 1 : up);
      return raised(stand, arms([-0.46 + 0.36 * k, 0.1 - 0.96 * k, 1.94 - 1.6 * k], [0.72, -0.36 + 0.44 * k, 0.9 + 0.2 * k], { ...WIDE, lift: -0.18 * k, hips: [16 * k, 0, -22 + 38 * k], chest: [-10 + 46 * k, 0, -26 + 46 * k], head: [2 - 16 * k, 0, 38 - 64 * k], elbow_r: [-1, 0.3, 0.3], elbow_l: [1, 0.5, 0] }));
    }
    case 'grove': {
      const stand = arms([-0.56, -0.38, 0.62 + 0.012 * breath], [0.56, -0.42, 0.66 - 0.012 * breath], { lift: -0.06, hips: [12, 0, 5], chest: [20 + breath, 0, -5], head: [-22, 3, 0], foot_r: [-0.25, 0.12, 0], foot_l: [0.24, -0.14, 0], wind: [0, 0.05, 0] });
      if (walk) {
        // Antlers first.
        if (d.fast > 1.4) return arms([-0.52, 0.22 + 0.2 * s, 0.8], [0.52, 0.22 - 0.2 * s, 0.8], { ...legs(step, 0.44, 0.16, 0.035, 34, 6), lift: -0.16, hips: [40, 0, 0], chest: [32, 0, 6 * s], head: [-12, 0, 0], elbow_r: [-1, 0.8, 0.4], elbow_l: [1, 0.8, 0.4], wind: [0, 0.55, 0], hem: [0, 0.4, 0] });
        const l = legs(step, 0.3, 0.11, 0.03, 14, 8);
        return P({ ...stand, ...l, foot_r: [-0.2, l.foot_r![1], l.foot_r![2]], foot_l: [0.2, l.foot_l![1], l.foot_l![2]], hips: [12, 4 * sin(2 * PI * step), l.hips![2]], chest: [22, -6 * sin(2 * PI * step), l.chest![2]], head: [-24, 0, l.head![2]], hand_r: [-0.56, -0.34 + 0.22 * s, 0.66], hand_l: [0.56, -0.34 - 0.22 * s, 0.66], wind: [0.02 * s, 0.16, 0], hem: [0, 0.12, 0] });
      }
      if (!strikes) return bent(stand, d);
      if (d.mode === 1) return raised(stand, arms([-0.6, 0.1, 0.66], [0.6, 0.1, 0.66], { ...crouch, hips: [34, 0, 0], chest: [30, 0, 0], head: [-18, 0, 0] }));
      if (d.mode === 2) return mixPose(stand, wide(1.8), d.what === 'hit' ? 1 : up);
      if (d.mode === 3) return raised(stand, pound(k, 0.4, 0.74, 0.22, 2.06));
      // From one side to the other, both arms.
      return raised(stand, arms([-0.72 + 0.62 * k, 0.16 - 0.94 * k, 1.86 - 1.3 * k], [-0.12 + 0.76 * k, -0.42 - 0.1 * k, 2.0 - 1.36 * k], { ...WIDE, lift: -0.18 * k, hips: [2 + 14 * k, 0, -20 + 40 * k], chest: [-8 + 40 * k, 0, -30 + 58 * k], head: [0, 0, 40 - 76 * k], elbow_r: [-1, 0.3, 0.2], elbow_l: [0.6, -0.2, 0.6], wind: [0.1 * sin(PI * k), 0.2, 0] }));
    }
    case 'herald': {
      const stand = P({ lift: -0.03, hips: [3, 0, -6], chest: [7 + breath, 0, -5], head: [4, 0, 10], foot_r: [-0.19, 0.1, 0], foot_l: [0.18, -0.12, 0], at: [-0.44, -0.26, 1.1], way: [-0.1, -0.06, 1], hand_l: [0.4, -0.3, 0.98], elbow_l: [0.9, 0.5, -0.3], wind: [0.02, 0.05, 0], hem: [0, 0.03, 0] });
      if (walk) {
        if (d.fast > 1.4) return P({ ...stand, ...legs(step, 0.42, 0.14, 0.03, 28, 5), at: [-0.2, -0.16, 1.06], way: [0.06, -1, 0.04], front: [0, 0, 1], more: [0.34, 0, 0], wind: [0, 0.55, 0], hem: [0, 0.34, 0] });
        return P({ ...stand, ...legs(step, 0.26, 0.09, 0.022, 9, 6), at: [-0.44, -0.24 + 0.05 * s, 1.1], hand_l: [0.38, -0.26 - 0.12 * s, 0.98], wind: [0.03 * s, 0.2, 0], hem: [0.03 * s, 0.24, 0] });
      }
      if (!strikes) return bent(stand, d);
      if (d.mode === 3) return raised(stand, P({ ...stand, ...crouch, at: [-0.2, 0.02, 1.0], way: [0.06, -1, 0.06], front: [0, 0, 1], more: [0.3, 0, 0] }));
      if (d.mode === 1) {
        // It reaches out for everybody, and draws them in.
        const q = d.what === 'hit' ? ease(0, 1, d.t * 2.6) : 0;
        return raised(stand, P({ ...WIDE, lift: -0.08 - 0.04 * q, hips: [16 - 20 * q, 0, -14 + 10 * q], chest: [24 - 38 * q, 0, -18 + 16 * q], head: [-24 + 16 * q, 0, 26 - 20 * q], at: [-0.54 + 0.3 * q, -0.3 + 0.02 * q, 1.42 - 0.22 * q], way: [-0.3 + 0.24 * q, 0.1, 1], hand_l: [0.32 - 0.2 * q, -0.86 + 0.6 * q, 1.4 - 0.2 * q], elbow_l: [1, 0.2, -0.2], wind: [0, 0.26 - 0.5 * q, 0], hem: [0, 0.16 - 0.24 * q, 0] }));
      }
      if (d.mode === 2) return mixPose(stand, P({ ...wide(1.72), at: [-0.68, -0.16, 1.66], way: [-0.14, -0.04, 1], hand_l: [0.7, -0.16, 1.7] }), d.what === 'hit' ? 1 : up);
      return raised(stand, P({ ...cleave(k), more: [-0.4, 0, 0], hem: [0, 0.08 + 0.1 * k, 0] }));
    }
    case 'regent': {
      // Upright, every step the same as the one before. The forearms are the blades.
      const stand = arms([-0.4, -0.3, 0.98], [0.42, -0.36, 1.06], { lift: -0.02, hips: [0, 0, -8], chest: [2 + 0.6 * breath, 0, -6], head: [4, 0, 12], foot_r: [-0.13, 0.12, 0], foot_l: [0.13, -0.14, 0], elbow_r: [-0.9, 0.6, 0.1], elbow_l: [0.9, 0.6, 0.1], wind: [0, 0.04, 0] });
      if (walk) {
        if (d.fast > 1.4) return arms([-0.3, -0.5, 1.12], [0.34, 0.26, 1.02], { ...legs(step, 0.5, 0.15, 0.02, 24, 4), chest: [22, 0, -20], hips: [18, 0, -14], head: [-26, 0, 32], elbow_r: [-0.8, 0.8, 0.5], elbow_l: [0.8, -0.2, 0.7], wind: [0, 0.55, 0], hem: [0, 0.36, 0] });
        return P({ ...stand, ...legs(step, 0.32, 0.1, 0.012, 3, 6), hand_r: [-0.4, -0.3 + 0.06 * s, 0.98], hand_l: [0.42, -0.34 - 0.06 * s, 1.04], wind: [0.02 * s, 0.16, 0], hem: [0, 0.14, 0] });
      }
      if (!strikes) return bent(stand, d);
      if (d.mode === 1) return raised(stand, arms([-0.3, -0.42, 1.16], [0.4, 0.2, 0.96], { ...crouch, lift: -0.16, chest: [18, 0, -16], hips: [16, 0, -12], head: [-26, 0, 28], elbow_r: [-0.8, 0.8, 0.5], elbow_l: [0.8, -0.2, 0.7] }));
      if (d.mode === 2) {
        // Wide, and once around like a hand on a dial.
        const p = arms([-0.56, -0.06, 1.44], [0.56, -0.06, 1.44], { lift: -0.02, hips: [0, 0, 0], chest: [-4, 0, 0], head: [-4, 0, 0], foot_r: [-0.15, 0.06, 0], foot_l: [0.15, -0.06, 0], elbow_r: [-0.4, 0.2, -1], elbow_l: [0.4, 0.2, -1] });
        return d.what === 'wind' ? mixPose(stand, p, up) : { ...p, tilt: [0, 0, 720 * ease(0, 1, d.t)] };
      }
      if (d.mode === 3) return raised(stand, arms([-0.24 + 0.02 * fall, -0.2 - 0.36 * fall, 1.98 - 1.12 * fall], [0.24 - 0.02 * fall, -0.2 - 0.36 * fall, 1.98 - 1.12 * fall], { ...WIDE, lift: 0.01 - 0.3 * fall, hips: [18 * fall, 0, 0], chest: [-10 + 34 * fall, 0, 0], head: [-6 - 6 * fall, 0, 0], elbow_r: [-1, 0.2, 0.6], elbow_l: [1, 0.2, 0.6], wind: [0, 0.2 * fall, 0], hem: [0, 0.14 * fall, 0] }));
      // Both hands of the clock meet in front.
      return raised(stand, arms([-0.62 + 0.72 * k, 0.12 - 0.52 * sin(PI * 0.5 * k), 1.36 - 0.2 * k], [0.62 - 0.74 * k, 0.08 - 0.5 * sin(PI * 0.5 * k), 1.5 - 0.2 * k], { ...WIDE, lift: -0.06 - 0.04 * k, hips: [4 + 6 * k, 0, 0], chest: [-8 + 22 * k, 0, 0], head: [-2 - 8 * k, 0, 0], elbow_r: [-1, 0.3 - 0.5 * k, 0], elbow_l: [1, 0.3 - 0.5 * k, 0], wind: [0, 0.1 + 0.1 * k, 0] }));
    }
    default:
      return P({});
  }
}


const HEROES = Object.keys(STAND) as ClassId[];
export const isHero = (f: Figure): f is ClassId => (HEROES as Figure[]).includes(f);

/** What arms and cloth do in a run. How the legs move the body is added by whoever lets it walk. */
/** `blade`: with a greatsword in both hands. */
export const runningPose = (cls: ClassId, step: number, blade = false): Pose => P({ lift: -0.03, ...(blade ? shouldered : RUN[cls].hold)(cos(2 * PI * step)) });
/** How somebody stands with what they hold. */
export const guardOf = (cls: ClassId, blade = false): Pose => P(blade ? GUARD : STAND[cls]);
/** Whatever a warrior does, done with a greatsword. */
export function bladed(d: Doing): Pose {
  if (d.what === 'act') return cuts(d.slot, clamp(d.t), d.hit, d.swing ?? 0);
  const p = poseOf('warrior', d);
  const breath = d.what === 'stand' ? 0.006 * sin((d.t ?? 0) * 2) : 0;
  if (d.what === 'stand') return { ...P(GUARD), lift: GUARD.lift! + breath };
  return p.more[0] === FREE ? p : { ...p, more: GUARD.more! };
}
/** How far somebody of this class leans into a run, degrees. */
export const leanOf = (cls: ClassId): number => RUN[cls].lean;

export function poseOf(kind: Figure, d: Doing): Pose {
  if (d.what === 'reel') {
    const p = isHero(kind) ? P(STAND[kind]) : dead(kind, { what: 'stand' });
    return { ...p, chest: [p.chest[0] - 24, 8, 0], head: [p.head[0] - 16, 10, 0], hand_l: [p.hand_l[0] + 0.24, p.hand_l[1] - 0.2, p.hand_l[2] + 0.3], at: [p.at[0] - 0.16, p.at[1] - 0.16, p.at[2] + 0.16], tilt: [-14, 6, 0] };
  }
  if (d.what === 'down' || d.what === 'getup') {
    const stand = isHero(kind) ? P(STAND[kind]) : dead(kind, { what: 'stand' });
    // The knees give first, then the back comes down, and the arms last.
    const lies: Pose = {
      ...stand, lift: -0.02, tilt: [-86, 0, 12], up: 0.17, sway: [0, 0, 0], hips: [-2, 0, 6], chest: [4, 3, -6], head: [10, 0, 24], foot_r: [-0.2, -0.16, 0.04], foot_l: [0.16, -0.02, 0], toes: [-30, -34, 0], elbow_r: [-1, 0.2, 0], elbow_l: [1, 0.2, 0],
      hand_r: [-0.62, 0.02, 1.2], hand_l: [0.56, 0.0, 0.98], at: [-0.64, 0.04, 1.16], way: [-0.5, 0.05, 0.86], front: [0, -1, 0], more: [FREE, stand.more[1], 0], hem: [0, 0, 0], wind: [0, 0, 0], way2: [0.5, 0, 0.86],
    };
    const knees: Pose = { ...stand, lift: -0.42, tilt: [-10, 0, 4], up: 0, hips: [8, 0, 4], chest: [-6, 4, 6], head: [-14, 6, 0], foot_r: [-0.18, 0.3, 0], foot_l: [0.2, 0.1, 0], toes: [40, 20, 0], hem: [0, 0.1, 0] };
    const up: Pose = { ...stand, lift: -0.45, tilt: [0, 0, 0], up: 0, hips: [30, 0, 8], chest: [36, 0, 0], head: [-10, 0, 0], foot_r: [-0.18, 0.36, 0.02], foot_l: [0.18, -0.2, 0], toes: [46, 0, 0], hand_l: [0.24, -0.4, 0.5], more: [FREE, stand.more[1], 0], hem: [0, 0.16, 0] };
    if (d.what === 'down') return d.t < 0.4 ? mixPose(stand, knees, ease(0, 1, d.t / 0.4)) : mixPose(knees, lies, ease(0, 1, (d.t - 0.4) / 0.6));
    return d.t < 0.5 ? mixPose(lies, up, ease(0, 1, d.t / 0.5)) : mixPose(up, stand, ease(0, 1, (d.t - 0.5) / 0.5));
  }
  if (!isHero(kind)) return dead(kind, d);
  if (d.what === 'broken') return bent(P(STAND[kind]), d);
  switch (d.what) {
    case 'walk': {
      const r = RUN[kind];
      const s = cos(2 * PI * d.step);
      const k = 0.55 + 0.45 * min(1, d.fast);
      const hold = r.hold(s);
      return P({ ...legs(d.step, r.long * k * (d.fast > 1.2 ? 1.16 : 1), r.high * k, 0.03, r.lean * k + max(0, d.fast - 1) * 16, 8, d.side), ...hold });
    }
    case 'act':
      return act(kind, d.slot, clamp(d.t), d.hit, d.swing ?? 0);
    case 'roll':
      return rolling(kind, d.t);
    case 'air':
      return flying(kind, d.up);
    default: {
      // A breath now and then.
      const b = sin((d.what === 'stand' ? (d.t ?? 0) : 0) * 2);
      const p = P(STAND[kind]);
      if (kind === 'gravimancer' && d.what === 'stand') return { ...p, lift: p.lift + 0.006 * b, chest: [p.chest[0] - b, p.chest[1], p.chest[2]], more: [FREE, 26 * sin((d.t ?? 0) * 0.6), 0] };
      return { ...p, lift: p.lift + 0.006 * b, chest: [p.chest[0] - b, p.chest[1], p.chest[2]] };
    }
  }
}

/* ------------------------------------------------------------ from a pose to the joints */

const BOWS: ReadonlySet<Figure> = new Set(['ranger', 'archer']);
const EMPTY: ReadonlySet<Figure> = new Set(['mara', 'morok', 'crawler', 'husk', 'stalker', 'sentinel', 'colossus', 'grove', 'regent']);
const frames = new Map<Figure, Frame>();
/** How somebody is put together. */
export function frameOf(kind: Figure): Frame {
  let f = frames.get(kind);
  const breed = isHero(kind) ? undefined : BREEDS[kind];
  if (!f)
    frames.set(kind, (f = {
      hero: isHero(kind),
      size: { ...MAN, ...(breed?.built ?? BUILT[kind]) }, grown: breed?.size ?? FOE_SIZE[kind] ?? 1, bow: BOWS.has(kind), empty: breed ? !breed.holds : EMPTY.has(kind), crawls: kind === 'crawler', shield: breed ? !!breed.shield : kind === 'bones' || kind === 'warden',
      heart: kind === 'morok' ? 'chest' : kind === 'gravimancer' ? 'stones' : null, grips: true,
    }));
  return f;
}
const packed = row();
/** Every joint of a figure in its own space, y up and looking to +z, already in its size. Writes into `out` where there is one. */
export const solve = (kind: Figure, p: Pose, out: Solved = {}): Solved => joint(frameOf(kind), pack(p, packed), out);
