import type { ClassId } from '../player/classes';
import { arms, BASE, blend, blow, clamp, cos, crouch, ease, FREE, max, min, mixPose, P, PI, rad, sin, swept, WIDE, type Pose, type V3 } from '../stage/posing';

/**
 * How heroes go where there are no stairs: over an edge, off a wall, through the air, down a slope, and out of the air into somebody. In here x is right,
 * -y is where the figure looks and z is up, as in stage/poses.ts. Where hands and feet really are is put right later: see grasp.ts.
 */
export type Feat =
  /** 0 hangs on the edge, 0.45 the chest is over it, 0.7 one knee is up, 1 stands. */
  | { what: 'climb'; t: number }
  /** Hand over hand up a wall that is higher than an arm: one round of it, 0 to 1. */
  | { what: 'scales'; t: number }
  /** Off the wall with this foot (0 right, 1 left). */
  | { what: 'kick'; foot: 0 | 1; t: number }
  | { what: 'dash'; t: number }
  | { what: 'slide' }
  /** A jump out of a run. `up` is how fast it still goes up, metres a second. */
  | { what: 'leap'; up: number }
  /** What the ground does to somebody who comes from high up: 0.5 is deep in the knees, 1 has a hand on the ground. */
  | { what: 'landed'; hard: number }
  /** Straight down: 0 the weapon goes up, 1 it is on its way into the ground. */
  | { what: 'plunge'; t: number }
  /** And there it stays for a moment, 0 to 1. */
  | { what: 'stuck'; t: number }
  /** `over`: the second of two comes from above. */
  | { what: 'finish'; t: number; over: boolean }
  /** Thrown up by a friend's shield, or carried by a field that has no weight. */
  | { what: 'flung'; how: 0 | 1; t: number }
  /** Pulled up on a chain, one hand ahead. */
  | { what: 'pulled' }
  /** Throws a friend: from the shield (0), with a field (1), on a chain (2). */
  | { what: 'throws'; how: 0 | 1 | 2; t: number };

/** What is in the right hand decides how it comes down. */
export type Kind = 'maul' | 'blade' | 'staff' | 'fire' | 'bow' | 'orb' | 'scythe' | 'gun';
const KINDS: Record<ClassId, Kind> = { warrior: 'maul', warlock: 'fire', ranger: 'bow', cleric: 'staff', gravimancer: 'orb', reaper: 'scythe', weaver: 'staff', artificer: 'gun' };
/** `main`: how the weapon looks (equipment/types.ts). */
export const kindOf = (cls: ClassId, main = 'own'): Kind => (main === 'blade' ? 'blade' : KINDS[cls]);

const SLUNG: V3 = [0, 1, 0];
const FLAT: V3 = [1, 0, 0];
const keyed = (keys: readonly (readonly [number, Pose])[], t: number): Pose => {
  let i = 1;
  while (i < keys.length - 1 && t > keys[i]![0]) i++;
  const [[a, p], [b, q]] = [keys[i - 1]!, keys[i]!];
  return mixPose(p, q, ease(0, 1, (t - a) / (b - a)));
};

/* ------------------------------------------------------------ over an edge */

const HANGS: Pose = P({
  aux: SLUNG, lift: 0.03, hips: [-3, 0, 0], chest: [-7, 0, 0], head: [-26, 0, 0], foot_r: [-0.14, -0.2, 0.3], foot_l: [0.12, 0.02, 0.02], toes: [10, 42, 0],
  hand_r: [-0.24, -0.36, 2.02], hand_l: [0.24, -0.36, 2.02], elbow_r: [-0.9, -0.5, -0.5], elbow_l: [0.9, -0.5, -0.5], wind: [0, -0.12, 0], hem: [0, -0.06, 0],
});
/** The arms have pulled the chest up to the edge; the elbows go up behind it. */
const PULLS: Pose = { ...HANGS, lift: 0, hips: [8, 0, 4], chest: [16, 0, -6], head: [-24, 0, 2], foot_r: [-0.14, -0.3, 0.52], foot_l: [0.13, 0.12, 0.05], toes: [0, 48, 0], hand_r: [-0.25, -0.4, 1.36], hand_l: [0.25, -0.4, 1.36], elbow_r: [-0.8, 0.7, 0.35], elbow_l: [0.8, 0.7, 0.35], wind: [0, 0.02, 0] };
/** The chest lies over it, the arms press down, and the first knee comes. */
const PRESSES: Pose = { ...PULLS, lift: -0.19, hips: [42, 0, 8], chest: [34, 0, -10], head: [-46, 0, 2], foot_r: [-0.16, -0.42, 0.6], foot_l: [0.13, 0.26, 0.1], toes: [6, 52, 0], hand_r: [-0.25, -0.34, 0.86], hand_l: [0.25, -0.34, 0.86], elbow_r: [-0.9, 0.7, 0.2], elbow_l: [0.9, 0.7, 0.2], wind: [0, 0.16, 0], hem: [0, 0.16, 0] };
const KNEELS: Pose = { ...PRESSES, lift: -0.42, hips: [46, 0, 8], chest: [30, 0, -8], head: [-42, 0, 0], foot_r: [-0.17, -0.3, 0.18], foot_l: [0.14, 0.42, 0.1], toes: [0, 58, 0], hand_r: [-0.27, -0.2, 0.34], hand_l: [0.27, -0.2, 0.34], wind: [0, 0.2, 0], hem: [0, 0.22, 0] };
const RISES: Pose = { ...KNEELS, aux: BASE.aux, lift: -0.22, hips: [22, 0, 4], chest: [18, 0, -4], head: [-18, 0, 0], foot_r: [-0.17, -0.22, 0], foot_l: [0.15, 0.3, 0.02], toes: [0, 42, 0], hand_r: [-0.38, -0.12, 0.72], hand_l: [0.38, -0.16, 0.7], elbow_r: BASE.elbow_r, elbow_l: BASE.elbow_l, wind: [0, 0.12, 0], hem: [0, 0.12, 0] };

/* ------------------------------------------------------------ in the air */

const DASHES: Partial<Pose> = {
  lift: 0, tilt: [46, 0, 0], hips: [6, 0, -6], chest: [-10, 0, 8], head: [-38, 0, 0], foot_r: [-0.12, 0.2, 0.1], foot_l: [0.12, 0.3, 0.26], toes: [62, 66, 0],
  hand_l: [0.24, -0.46, 1.66], elbow_l: [0.9, 0.2, -0.4], elbow_r: [-0.8, 0.7, -0.2], wind: [0, 0.85, 0], hem: [0, 0.6, 0], aux: [0, 0, 0.95],
};
/** Where the weapon trails while somebody flies ahead. */
const TRAILS: Record<Kind, Partial<Pose>> = {
  maul: { at: [-0.34, 0.16, 0.86], way: [-0.24, 0.92, -0.2], front: [0, 0, 1] },
  blade: { at: [-0.36, 0.14, 0.9], way: [-0.2, 0.95, -0.24], front: [1, 0, 0] },
  staff: { at: [-0.36, 0.12, 0.94], way: [-0.12, 0.96, 0.26], front: [0, 0, 1] },
  fire: { at: [-0.38, 0.1, 0.96], way: [-0.16, 0.94, 0.3], front: [0, 0, 1] },
  orb: { at: [-0.38, 0.1, 0.96], way: [-0.16, 0.94, 0.3], front: [0, 0, 1] },
  bow: { hand_r: [-0.34, 0.24, 0.84], way2: [0.16, 0.5, 0.84], front2: [0.4, -0.9, 0] },
  scythe: { at: [-0.3, 0.12, 0.92], way: [-0.2, 0.94, 0.26], front: [-0.6, 0, 0.8] },
  gun: { at: [-0.3, 0.06, 0.94], way: [-0.12, 0.5, -0.86], front: [-1, 0, 0] },
};
/** The weapon held out to the side for balance, the other arm wide. */
const OPEN: Record<Kind, Partial<Pose>> = {
  maul: { at: [-0.62, 0.0, 1.3], way: [-0.7, 0.3, 0.65], front: [0, -1, 0] },
  blade: { at: [-0.62, 0.02, 1.28], way: [-0.8, 0.4, 0.45], front: [0, -1, 0] },
  staff: { at: [-0.62, 0.02, 1.34], way: [-0.42, 0.24, 0.88], front: [0, -1, 0] },
  fire: { at: [-0.62, 0.02, 1.32], way: [-0.42, 0.24, 0.88], front: [0, -1, 0] },
  orb: { at: [-0.6, 0.02, 1.3], way: [-0.5, 0.2, 0.84], front: [0, -1, 0] },
  bow: { hand_r: [-0.64, 0.06, 1.3], way2: [0.3, 0.2, 0.93], front2: [0.5, -0.86, 0] },
  scythe: { at: [-0.58, 0.04, 1.3], way: [-0.62, 0.5, 0.6], front: [0.4, 0.8, 0.2] },
  gun: { at: [-0.52, 0.0, 1.2], way: [-0.5, -0.3, 0.8], front: [0, 1, 0.3] },
};

/* ------------------------------------------------------------ down, with all the weight there is */

/** 0 raised as high as it goes, 1 in the ground. */
const downward = (kind: Kind, k: number): Partial<Pose> => {
  const g = ease(0, 1, k);
  switch (kind) {
    case 'maul': {
      const a = rad(-140 + 158 * g);
      return { hips: [-4 + 34 * g, 0, 0], chest: [-20 + 56 * g, 0, 0], head: [10 - 34 * g, 0, 0], at: [-0.08, -0.16 - 0.4 * g, 1.84 - 1.4 * g], way: [-0.06, -cos(a), -sin(a) - 0.02], front: [0, 0, 1], more: [-0.28, 0, 0], elbow_r: [-1, -0.2, 0.1], elbow_l: [1, -0.2, 0.1] };
    }
    // Both hands on the hilt, and the point goes first.
    case 'blade':
      return { hips: [-2 + 26 * g, 0, 0], chest: [-14 + 36 * g, 0, 0], head: [6 - 30 * g, 0, 0], at: [-0.02, -0.34 - 0.1 * g, 1.98 - 1.02 * g], way: [0, -0.1 - 0.06 * g, -1], front: [0, -1, 0], more: [-0.2, 0, 0], elbow_r: [-1, -0.1, 0.4 - 0.3 * g], elbow_l: [1, -0.1, 0.4 - 0.3 * g] };
    case 'staff':
      return { hips: [-4 + 28 * g, 0, 0], chest: [-16 + 40 * g, 0, 0], head: [8 - 32 * g, 0, 0], at: [-0.1, -0.3 - 0.16 * g, 1.94 - 0.98 * g], way: [0.06, -0.16, -1], front: [0, -1, 0], more: [-0.36, 0, 0], elbow_r: [-1, -0.1, 0.3], elbow_l: [1, 0, 0.3] };
    // The staff stays behind; the hand full of fire goes into the ground.
    case 'fire':
      return { hips: [-2 + 38 * g, 0, 10 - 22 * g], chest: [-18 + 58 * g, 0, 20 - 40 * g], head: [6 - 44 * g, 0, -12 + 20 * g], at: [-0.5, 0.12 + 0.1 * g, 1.26 - 0.36 * g], way: [-0.3, 0.42 + 0.3 * g, 0.86], hand_l: [0.4 - 0.22 * g, 0.02 - 0.54 * g, 1.98 - 1.9 * g], elbow_l: [1, 0.3, 0.3], aux: [g, 0, 0] };
    case 'orb':
      return { hips: [-2 + 36 * g, 0, -8 + 14 * g], chest: [-16 + 54 * g, 0, -16 + 30 * g], head: [6 - 42 * g, 0, 10 - 18 * g], at: [-0.4 + 0.12 * g, 0.02 - 0.5 * g, 1.96 - 1.72 * g], way: [-0.1 - 0.5 * g, 0.2 - 0.9 * g, 0.96 - 0.8 * g], front: [0, 0, 1], hand_l: [0.42 + 0.14 * g, -0.1 + 0.16 * g, 1.4 - 0.3 * g], elbow_r: [-1, 0.2, 0.3], more: [FREE, 160 * g, 0] };
    // Drawn straight down between the knees, and let go into the ground.
    case 'bow': {
      const draw = 1 - ease(0, 1, (k - 0.72) / 0.2);
      return { hips: [8 + 22 * g, 0, -14], chest: [22 + 14 * g, 0, -22], head: [-4 - 10 * g, 0, 26], hand_l: [0.1, -0.44, 0.94 - 0.36 * g], hand_r: k > 0.74 ? [-0.36, 0.1, 1.06] : [-0.08, -0.16, 1.46 - 0.34 * g], elbow_r: [-1, 0.6, 0.6], elbow_l: [0.9, -0.2, -0.2], way2: [0.92, 0, 0.08], front2: [0, -0.24, -1], more: [FREE, max(0, draw), k > 0.74 ? 0 : 1] };
    }
    case 'scythe':
      return { hips: [-4 + 34 * g, 0, 0], chest: [-20 + 52 * g, 0, 10 - 16 * g], head: [10 - 38 * g, 0, 0], at: [-0.12, -0.12 - 0.36 * g, 1.8 - 1.24 * g], way: [-0.1, 0.36 - 1.1 * g, 0.93 - 0.58 * g], front: [1, 0, 0], more: [-0.4, 0, 0], elbow_r: [-1, -0.1, 0.2], elbow_l: [1, 0, 0.2] };
    // The barrel looks between the boots.
    case 'gun':
      return { hips: [4 + 20 * g, 0, -8], chest: [10 + 20 * g, 0, -12], head: [4 - 26 * g, 0, 16], at: [-0.12, -0.2 - 0.12 * g, 1.42 - 0.44 * g], way: [0.06, -0.24, -1], front: [0, -1, 0.2], more: [0.3, 0, 0], elbow_r: [-1, 0.3, 0.3], elbow_l: [1, 0.2, 0] };
  }
};
/** The legs of whoever has just come down, and of whoever is about to. */
const LEGS_UP: Partial<Pose> = { lift: 0.04, foot_r: [-0.16, 0.26, 0.34], foot_l: [0.16, -0.12, 0.46], toes: [46, 22, 0], wind: [0, -0.55, 0], hem: [0, -0.3, 0] };
const LEGS_DOWN: Partial<Pose> = { lift: -0.46, foot_r: [-0.2, 0.42, 0.02], foot_l: [0.24, -0.24, 0], toes: [52, 0, 0], wind: [0, 0.34, 0], hem: [0, 0.24, 0] };

/* ------------------------------------------------------------ the end of somebody */

/** When in it the blow falls. */
const FALLS = 0.6;
const finisher = (kind: Kind, t: number, stand: Pose): Pose => {
  const k = blow(t, FALLS, 0.42);
  const s = ease(0, 1, k);
  const lunge: Partial<Pose> = { foot_r: [-0.2, 0.34 - 0.06 * s, 0], foot_l: [0.2, -0.38 * s - 0.1, 0], toes: [26 * s, 0, 0], wind: [0, 0.3, 0], hem: [0, 0.2, 0] };
  let p: Partial<Pose>;
  switch (kind) {
    // From low behind, up through whoever stands there.
    case 'maul': {
      const a = rad(-60 + 210 * s);
      p = { ...lunge, lift: -0.22 + 0.24 * s, hips: [18 - 26 * s, 0, -34 + 54 * s], chest: [22 - 38 * s, 0, -40 + 72 * s], head: [-10 + 4 * s, 0, 46 - 76 * s], at: [-0.3 + 0.34 * s, -0.04 - 0.34 * sin(PI * clamp(k)) - 0.1, 0.78 + 0.96 * s], way: [-0.24 + 0.3 * s, -sin(a) * 0.98 + 0.02, -cos(a)], front: [0.4, 0, 1], more: [-0.34, 0, 0], elbow_r: [-1, 0.1, 0.2] };
      break;
    }
    // Through, and out again with a turn of the hips.
    case 'blade':
    case 'staff': {
      const out = ease(0, 1, (t - 0.74) / 0.18);
      p = { ...lunge, lift: -0.12 - 0.12 * s + 0.06 * out, hips: [6 + 14 * s - 8 * out, 0, 30 - 26 * s - 12 * out], chest: [2 + 16 * s - 16 * out, 0, 40 - 48 * s - 20 * out], head: [-4 - 14 * s, 0, -56 + 60 * s + 20 * out], at: [-0.3 + 0.22 * s - 0.1 * out, 0.16 - 0.74 * s + 0.4 * out, 1.16 + 0.12 * s + 0.12 * out], way: [0.05 - 0.4 * out, -1, 0.06 + 0.06 * s + 0.5 * out], front: [0, 0, 1], more: [kind === 'blade' ? -0.2 : -0.34, 0, 0], elbow_r: [-1, 0.5, 0.1], elbow_l: [0.9, 0, -0.6] };
      break;
    }
    // A hand on the chest, and what is in it goes off.
    case 'fire':
    case 'orb': {
      const up = kind === 'orb' ? 1 : 0;
      p = { ...lunge, lift: -0.08 - 0.12 * s, hips: [4 + 12 * s, 0, -26 + 44 * s], chest: [-6 + 24 * s, 0, -34 + 60 * s], head: [0 - 12 * s, 0, 48 - 82 * s], at: [-0.46 - 0.12 * s, -0.12 + 0.34 * s, 1.18 + 0.16 * s], way: [-0.2 - 0.3 * s, 0.1 + 0.3 * s, 0.95], hand_l: [0.36 - 0.24 * s, 0.14 - 0.74 * s, 1.16 + (up ? 0.6 * sin(PI * clamp(k)) - 0.1 * s : 0.28 * s)], elbow_l: [1, 0.4, -0.1], aux: [0.7 * s, 0, 0], more: [FREE, up ? 220 * s : 0, 0] };
      break;
    }
    // One step into them, the arrow against the ribs.
    case 'bow': {
      const loose = ease(0, 1, (t - FALLS) / 0.1);
      const draw = ease(0, 1, t / 0.52);
      p = { ...lunge, lift: -0.16 + 0.05 * loose, hips: [2 + 6 * draw - 12 * loose, 0, -34], chest: [2 + 6 * draw - 18 * loose, 0, -30], head: [2, 0, 62], foot_l: [0.18, -0.4, 0], hand_l: [0.08, -0.52, 1.3 + 0.08 * loose], hand_r: loose > 0.05 ? [-0.14 - 0.4 * loose, -0.04 + 0.28 * loose, 1.44] : [-0.02 - 0.09 * draw, -0.44 + 0.42 * draw, 1.38 + 0.06 * draw], elbow_r: [-1, 0.55, 0.3], elbow_l: [0.7, 0, -1], way2: [-0.2, 0.06, 1], front2: [0.1, -0.98, 0.14], more: [FREE, loose > 0.05 ? 0 : draw, loose > 0.05 ? 0 : 1] };
      break;
    }
    // The blade goes around the neck and is pulled home.
    case 'scythe': {
      const w = swept(k, -150, 178, 0.2 - 0.3 * s, 0.38, 1.36 - 0.3 * s);
      p = { ...WIDE, ...lunge, lift: -0.08 - 0.16 * s, hips: [8, 0, w.deg * 0.26], chest: [10 + 12 * s, 0, w.deg * 0.44], head: [-6, 0, -w.deg * 0.4], at: w.at, way: w.way, front: [0, 0, 1], more: [-0.4, 0, 0], wind: [-0.4 * sin(PI * clamp(k)), 0.3, 0], hem: [-0.2 * sin(PI * clamp(k)), 0.1, 0] };
      break;
    }
    // The barrel goes under the ribs, and the shot throws the arms up.
    case 'gun': {
      const back = t < FALLS ? 0 : Math.exp(-(t - FALLS) * 9) * min(1, (t - FALLS) * 40);
      const into = ease(0, 1, t / 0.54);
      p = { ...lunge, lift: -0.18 + 0.1 * back, hips: [12 - 16 * back, 0, -24], chest: [16 - 30 * back, 0, -24], head: [-14 + 14 * back, 0, 44], foot_l: [0.18, -0.4 * into, 0], at: [-0.12, -0.06 - 0.3 * into + 0.26 * back, 0.98 + 0.06 * into + 0.16 * back], way: [0.02, -1, 0.2 + 0.7 * back], front: [0, 0, 1], more: [0.36, 0, 0] };
      break;
    }
  }
  const whole = P({ ...stand, ...p });
  return t > 0.84 ? blend(whole, stand, 0.6 * ease(0, 1, (t - 0.84) / 0.16)) : t < 0.12 ? blend(stand, whole, ease(0, 1, t / 0.12)) : whole;
};

/** How a hero with this in the hands, who stands like `stand`, does one of these. */
export function featOf(kind: Kind, stand: Pose, d: Feat): Pose {
  const held: Partial<Pose> = { at: stand.at, way: stand.way, front: stand.front, way2: stand.way2, front2: stand.front2, hand_r: stand.hand_r, hand_l: stand.hand_l, more: stand.more };
  switch (d.what) {
    case 'climb':
      return keyed([[0, HANGS], [0.34, PULLS], [0.56, PRESSES], [0.78, KNEELS], [1, RISES]], clamp(d.t));
    case 'scales': {
      // One hand and the foot of the other side reach, the others pull and push.
      const a = 2 * PI * d.t;
      const [r, l] = [0.5 + 0.5 * cos(a), 0.5 - 0.5 * cos(a)];
      return P({
        ...held, ...HANGS, lift: -0.02 + 0.03 * cos(2 * a), hips: [4, 6 * cos(a), 7 * cos(a)], chest: [2, -5 * cos(a), -12 * cos(a)], head: [-24, 0, 4 * cos(a)],
        hand_r: [-0.26, -0.34 + 0.05 * sin(a), 1.36 + 0.56 * r], hand_l: [0.26, -0.34 - 0.05 * sin(a), 1.36 + 0.56 * l],
        foot_r: [-0.18, -0.26 + 0.1 * r, 0.1 + 0.34 * l], foot_l: [0.18, -0.26 + 0.1 * l, 0.1 + 0.34 * r], toes: [18 + 20 * r, 18 + 20 * l, 0],
      });
    }
    case 'kick': {
      // The knee that is free comes up, the arms open, and the chest turns to where it goes.
      const [far, near] = [ease(0, 1, d.t), 1 - ease(0, 1, d.t)];
      const push: V3 = [0.14, 0.34 + 0.2 * far, 0.36 - 0.1 * far];
      const knee: V3 = [0.15, -0.26, 0.44 + 0.06 * near];
      const r = d.foot === 0;
      const put = (v: V3, left: boolean): V3 => [left ? v[0] : -v[0], v[1], v[2]];
      return P({
        ...held, ...OPEN[kind], more: [FREE, stand.more[1], 0], lift: 0.03, tilt: [-4 + 12 * far, r ? 7 : -7, 0], hips: [6, 0, r ? 14 : -14], chest: [-6 + 8 * far, 0, r ? -16 : 16], head: [-8, 0, 0],
        foot_r: put(r ? push : knee, false), foot_l: put(r ? knee : push, true), toes: r ? [58, 24, 0] : [24, 58, 0],
        ...(kind === 'bow' ? {} : {}), hand_l: [0.66, -0.02, 1.36], elbow_r: [-0.5, 0.5, -0.8], elbow_l: [0.5, 0.5, -0.8], wind: [0, 0.42, 0], hem: [0, 0.3, 0],
      });
    }
    case 'dash': {
      const k = ease(0, 1, d.t);
      const p = P({ ...held, more: [FREE, stand.more[1], 0], ...DASHES, ...TRAILS[kind], tilt: [40 + 14 * k, 0, 0] });
      return kind === 'bow' ? { ...p, hand_l: [0.24, -0.42, 1.6] } : p;
    }
    case 'slide':
      // Low on one leg, the other one ahead, a hand behind that brakes.
      return P({
        ...held, ...OPEN[kind], more: [FREE, stand.more[1], 0], lift: -0.5, hips: [-36, 8, 22], chest: [10, -12, -30], head: [22, 0, 10], foot_r: [-0.14, 0.02, 0.02], foot_l: [0.18, -0.76, 0.03], toes: [30, -22, 0],
        hand_l: kind === 'bow' ? [0.5, -0.2, 1.06] : [0.46, 0.3, 0.42], elbow_l: [0.9, 0.7, 0.2], elbow_r: [-0.7, 0.6, -0.3], wind: [0, 0.6, 0], hem: [0, 0.3, 0],
      });
    case 'leap': {
      const r = clamp(d.up / 7);
      const f = clamp(-d.up / 10);
      // The front knee high, the back leg stretched; coming down the legs change places and reach.
      return P({
        ...held, lift: 0.03, tilt: [4 * r + 3 * f, 0, 0], hips: [10 * r + 2, 0, 12 - 10 * f], chest: [8 + 4 * f, 0, -14 + 12 * f], head: [-12, 0, 2], foot_r: [-0.14, 0.52 * (1 - f) + 0.02 * f, 0.3 + 0.04 * r - 0.1 * f], foot_l: [0.14, -0.4 + 0.02 * f, 0.38 * (1 - f) + 0.12 + 0.08 * r],
        toes: [58 - 34 * f, 8 + 6 * r, 0], wind: [0, 0.3 + 0.4 * r - 0.35 * f, 0], hem: [0, 0.2 + 0.2 * r, 0],
        ...(stand.more[0] === FREE ? { hand_l: [0.52, 0.1 - 0.24 * f, 1.2 + 0.16 * f] as V3 } : {}),
      });
    }
    case 'landed': {
      const k = clamp(d.hard * 2);
      const h = ease(0, 1, d.hard * 2 - 1);
      const deep = P({ ...held, ...crouch, lift: -0.34, hips: [28, 0, 0], chest: [24, 0, 0], head: [-30, 0, 0], foot_r: [-0.22, 0.24, 0], foot_l: [0.24, -0.16, 0], toes: [26, 0, 0], at: [stand.at[0] - 0.12, stand.at[1] - 0.04, stand.at[2] - 0.34], hand_r: [stand.hand_r[0] - 0.16, stand.hand_r[1], stand.hand_r[2] - 0.28], hand_l: [stand.hand_l[0] + 0.24, stand.hand_l[1], stand.hand_l[2] - 0.34], wind: [0, 0.1, 0], hem: [0, 0.2, 0] });
      if (d.hard <= 0.5) return mixPose(stand, deep, k);
      const hand: Pose = { ...deep, ...OPEN[kind], lift: -0.5, hips: [40, 0, -10], chest: [36, 0, 14], head: [-48, 0, -4], foot_r: [-0.2, 0.46, 0.02], foot_l: [0.28, -0.22, 0], toes: [56, 0, 0], hand_l: [0.2, -0.5, 0.07], elbow_l: [0.9, 0.3, 0.3], more: [FREE, stand.more[1], 0], aux: FLAT, wind: [0, 0.2, 0], hem: [0, 0.26, 0] };
      if (kind === 'bow') return mixPose(deep, { ...hand, hand_l: [0.56, -0.02, 0.92], hand_r: [-0.2, -0.5, 0.07], way2: [0.5, 0.3, 0.8] }, h);
      return blend(deep, { ...hand, at: [-0.6, 0.14, 0.94] }, h);
    }
    case 'plunge': {
      // The weapon goes up in the first half, and from then on it leads.
      const up = P({ ...held, ...LEGS_UP, ...downward(kind, 0) });
      return d.t < 0.5 ? blend(P({ ...stand, ...LEGS_UP, at: stand.at }), up, ease(0, 1, d.t / 0.5)) : P({ ...held, ...LEGS_UP, ...downward(kind, 0.34 * ease(0, 1, (d.t - 0.5) / 0.5)) });
    }
    case 'stuck': {
      const p = P({ ...held, ...LEGS_DOWN, ...downward(kind, 1) });
      return d.t > 0.6 ? blend(p, stand, 0.5 * ease(0, 1, (d.t - 0.6) / 0.4)) : p;
    }
    case 'finish': {
      if (!d.over) return finisher(kind, d.t, stand);
      // Two of them: the second one is in the air and comes down on it.
      const k = ease(0, 1, blow(d.t, FALLS, 0.34));
      const hop = sin(PI * clamp((d.t - 0.06) / (FALLS + 0.02)));
      const p = P({ ...held, ...mixPose(P({ ...LEGS_UP }), P({ ...LEGS_DOWN, lift: -0.26 }), k), at: stand.at, ...downward(kind, clamp(k) * 0.82), up: 0.62 * hop });
      return d.t > 0.84 ? blend(p, stand, 0.6 * ease(0, 1, (d.t - 0.84) / 0.16)) : p;
    }
    case 'flung': {
      if (d.how === 1) {
        // Nothing has weight: arms and legs drift.
        const a = 2 * PI * d.t;
        return P({ ...held, ...OPEN[kind], more: [FREE, stand.more[1], 0], tilt: [-16 + 26 * d.t, 8 * sin(a), 0], hips: [6, 0, 6], chest: [-10, 0, -8], head: [-12, 6, 0], foot_r: [-0.24, 0.16 + 0.05 * sin(a), 0.3], foot_l: [0.22, -0.12, 0.42 + 0.05 * cos(a)], toes: [38, 28, 0], hand_l: [0.66, -0.12, 1.5], elbow_l: [0.6, 0.4, -0.8], wind: [0.1, -0.3, 0], hem: [0.06, -0.2, 0], aux: [0, 0, 0.95] });
      }
      // Off the shield like a spring: small first, then as long as one can be.
      const k = ease(0, 1, d.t / 0.3);
      const small = P({ ...held, ...crouch, lift: -0.3, foot_r: [-0.14, 0.16, 0.06], foot_l: [0.14, -0.06, 0.02] });
      const long = P({ ...held, more: [FREE, stand.more[1], 0], lift: 0.05, hips: [-2, 0, 4], chest: [-12, 0, -6], head: [-24, 0, 0], foot_r: [-0.1, 0.16, 0.02], foot_l: [0.12, 0.06, 0.12], toes: [62, 58, 0], hand_l: [0.4, -0.22, 1.98], elbow_l: [0.9, 0.2, -0.3], at: [-0.5, 0.0, 1.14], wind: [0, -0.5, 0], hem: [0, -0.3, 0] });
      return blend(small, long, k);
    }
    case 'pulled':
      return P({
        ...held, ...TRAILS[kind], more: [FREE, stand.more[1], 0], lift: 0.02, tilt: [14, 0, 0], hips: [4, 0, -12], chest: [-8, 0, -20], head: [-26, 0, 24], foot_r: [-0.12, 0.34, 0.2], foot_l: [0.13, 0.12, 0.06], toes: [60, 56, 0],
        hand_l: [0.16, -0.3, 1.98], elbow_l: [0.8, -0.4, -0.5], elbow_r: [-0.8, 0.6, -0.3], wind: [0, 0.2, 0], hem: [0, 0.1, 0], aux: [0, 0, 0.95],
      });
    case 'throws': {
      // From the knees up, all of it into the arms.
      const k = ease(0, 1, d.t / 0.26);
      const out = 0.8 * ease(0, 1, (d.t - 0.6) / 0.4);
      if (d.how === 0) {
        const low = P({ ...held, more: [FREE, 0, 0], lift: -0.36, hips: [18, 0, 0], chest: [10, 0, 0], head: [-26, 0, 0], foot_r: [-0.28, 0.14, 0], foot_l: [0.28, -0.16, 0], hand_l: [0.24, -0.34, 1.5], elbow_l: [1, -0.3, -0.2], at: [-0.42, -0.1, 0.94] });
        const high = P({ ...low, lift: 0.0, hips: [-2, 0, 0], chest: [-12, 0, 0], head: [-34, 0, 0], hand_l: [0.2, -0.24, 2.0], wind: [0, 0.2, 0] });
        return blend(blend(low, high, k), stand, out);
      }
      if (d.how === 1) return blend(arms([-0.42, -0.3, 1.1 + 0.6 * k], [0.4, -0.42, 0.9 + 1.02 * k], { ...WIDE, lift: -0.18 + 0.18 * k, hips: [10 - 14 * k, 0, 0], chest: [14 - 26 * k, 0, 0], head: [-6 - 22 * k, 0, 0], at: [-0.42, -0.24, 1.1 + 0.46 * k], way: [-0.16, -0.1, 1], front: stand.front, more: [FREE, 180 * k, 0], wind: [0, 0.1 + 0.2 * k, 0] }), stand, out);
      // The chain is hauled in, hand over the shoulder.
      return blend(P({ ...held, ...WIDE, more: [FREE, stand.more[1], 0], lift: -0.12, hips: [10 - 22 * k, 0, 20 - 44 * k], chest: [14 - 30 * k, 0, 24 - 52 * k], head: [-8, 0, -36 + 74 * k], hand_l: [0.3 + 0.14 * k, -0.52 + 0.62 * k, 1.1 + 0.34 * k], elbow_l: [1, 0.4, 0.2] }), stand, out);
    }
  }
}
