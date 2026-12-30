import type { Doing } from '../../stage/poses';
import { bent, clamp, ease, max, mixPose, P, PI, sin, cos, type Pose, type V3 } from '../../stage/posing';
import type { M } from '../skeleton';
import { DEAD, type Breed } from './types';

/*
 * As wide as a gate. It walks like an ape of stone: at every other step the right arm comes down on its knuckles and carries the
 * body on. Throws what lies around. Built by scripts/vatra/giants/ogre.py on the same numbers.
 */
const built = { hip: 0.19, hipz: 0.8, thigh: 0.38, shin: 0.37, waist: 0.24, neck: 0.36, sh: 0.4, shz: 0.3, ua: 0.42, fa: 0.46 };
/** How high the wrist is when the knuckles stand on the ground. */
const KNUCKLES = 0.27;
const APART = { foot_r: [-0.3, 0.06, 0] as V3, foot_l: [0.31, -0.1, 0] as V3, elbow_r: [-1, 0.2, 0.05] as V3, elbow_l: [1, 0.25, 0] as V3 };

/** The right fist rests on the ground, the left arm hangs. */
const stand = P({
  ...APART, lift: -0.1, sway: [0.01, 0.05, 0], hips: [17, 1, -5], chest: [22, 3, -3], head: [-34, -2, 7],
  hand_r: [-0.6, -0.4, KNUCKLES], hand_l: [0.6, -0.26, 0.42],
});

/** The way of a hand that comes down ahead, stays there while the body goes on over it, and is swung forward again. u: 0 to 1. */
function crutch(u: number, side: number, from: number, to: number, down: number, high: number): V3 {
  if (u < down) return [side * 0.58, from + ((to - from) * u) / down, KNUCKLES];
  const s = (u - down) / (1 - down);
  return [side * (0.58 + 0.12 * sin(PI * s)), to + (from - to) * ease(0, 1, s), KNUCKLES + high * sin(PI * s)];
}
const part = (q: number): number => ((q % 1) + 1) % 1;

function walk(step: number, fast: number): Pose {
  const a = 2 * PI * step;
  const run = clamp(fast - 1);
  // The right arm comes down with the left foot.
  const u = part(step - 0.44);
  const load = u < 0.42 ? sin((PI * u) / 0.42) : 0;
  const hand_r = crutch(u, -1, -0.68, -0.12, 0.42, 0.24);
  const hand_l: V3 = run > 0.5 ? crutch(part(step + 0.02), 1, -0.68, -0.12, 0.42, 0.2) : [0.6 + 0.05 * sin(a), -0.24 - 0.3 * cos(a), 0.46 + 0.05 * cos(2 * a)];
  return P({
    ...APART, foot_r: [-0.24, -0.4 * cos(a), 0.12 * max(0, sin(a))], foot_l: [0.24, 0.4 * cos(a), 0.12 * max(0, -sin(a))],
    lift: -0.12 - 0.035 * cos(2 * a) - 0.05 * run, sway: [0.045 * sin(a), 0.03, 0],
    hips: [19 + 5 * run, 4 * sin(a), 7 * cos(a)], chest: [23 + 6 * run + 3 * load, 7 * load - 4 * sin(a), -9 * cos(a)], head: [-38 - 9 * run - 2 * load, -4 * sin(a), 5 * cos(a)],
    hand_r, hand_l, hem: [0, 0.06 + 0.08 * run, 0],
  });
}

/** Bent low with both hands under a rock, upright with it over the head, thrown. */
const dig = P({
  ...APART, lift: -0.3, sway: [0, 0.1, 0], hips: [38, 0, 0], chest: [38, 0, 0], head: [-34, 0, 0], foot_r: [-0.36, 0.08, 0], foot_l: [0.36, -0.12, 0],
  hand_r: [-0.29, -0.68, 0.17], hand_l: [0.29, -0.68, 0.17], hem: [0, 0.16, 0],
});
const heave: Pose = { ...dig, lift: -0.2, hips: [26, 0, 0], chest: [26, 0, 0], head: [-26, 0, 0], hand_r: [-0.29, -0.62, 0.62], hand_l: [0.29, -0.62, 0.62], elbow_r: [-1, 0.3, -0.3], elbow_l: [1, 0.3, -0.3] };
const aloft = P({
  ...APART, lift: 0, sway: [0, 0.02, 0], hips: [-4, 0, 0], chest: [-10, 0, 0], head: [6, 0, 0], foot_r: [-0.32, 0.2, 0], foot_l: [0.3, -0.24, 0],
  hand_r: [-0.29, -0.14, 1.88], hand_l: [0.29, -0.14, 1.88], elbow_r: [-1, -0.25, 0], elbow_l: [1, -0.25, 0], hem: [0, -0.04, 0],
});
const drawn: Pose = { ...aloft, lift: -0.05, hips: [-8, 0, 0], chest: [-20, 0, 0], head: [12, 0, 0], hand_r: [-0.29, 0.06, 1.84], hand_l: [0.29, 0.06, 1.84], toes: [14, 0, 0] };
const hurled = P({
  ...APART, lift: -0.16, sway: [0, -0.1, 0], hips: [28, 0, 0], chest: [36, 0, 0], head: [-40, 0, 0], foot_r: [-0.32, 0.26, 0], foot_l: [0.3, -0.3, 0], toes: [34, 0, 0],
  hand_r: [-0.36, -0.94, 0.86], hand_l: [0.36, -0.94, 0.86], hem: [0, 0.16, 0],
});

/** The great arm behind the shoulder; over the top; down in front of it. */
const cocked = P({
  ...APART, lift: -0.06, sway: [-0.05, 0.07, 0], hips: [6, -4, -20], chest: [2, -10, -38], head: [-14, 6, 48], foot_r: [-0.34, 0.24, 0], foot_l: [0.32, -0.2, 0],
  hand_r: [-0.8, 0.42, 1.46], hand_l: [0.5, -0.52, 0.8], elbow_r: [-1, 0.4, -0.4], hem: [0, 0.02, 0],
});
const over: Pose = { ...cocked, lift: -0.04, hips: [14, 0, 4], chest: [16, 0, 4], head: [-24, 0, 4], hand_r: [-0.62, -0.62, 1.62], hand_l: [0.62, -0.3, 0.7], elbow_r: [-1, 0, 0.3], toes: [18, 0, 0] };
const landed = P({
  ...APART, lift: -0.27, sway: [0.05, -0.08, 0], hips: [34, 3, 20], chest: [34, 6, 30], head: [-42, 0, -34], foot_r: [-0.34, 0.2, 0], foot_l: [0.32, -0.3, 0], toes: [30, 0, 0],
  hand_r: [0.06, -0.98, 0.25], hand_l: [0.74, 0.1, 0.62], elbow_r: [-1, 0.1, 0.5], hem: [0, 0.18, 0],
});

/** One foot in the air, all of it on the other one. */
const reared = P({
  ...APART, lift: 0, sway: [0.13, 0.03, 0], hips: [-6, 12, 6], chest: [-8, 6, 0], head: [0, -10, 0], foot_r: [-0.34, -0.3, 0.52], foot_l: [0.2, 0.04, 0], toes: [-16, 0, 0],
  hand_r: [-0.92, -0.05, 1.3], hand_l: [0.92, -0.05, 1.22], elbow_r: [-0.8, 0.5, -0.6], elbow_l: [0.8, 0.5, -0.6],
});
const stamped = P({
  ...APART, lift: -0.25, sway: [-0.09, -0.05, 0], hips: [22, -7, 0], chest: [30, -4, 0], head: [-34, 4, 0], foot_r: [-0.36, -0.3, 0], foot_l: [0.32, 0.08, 0],
  hand_r: [-0.74, -0.38, 0.4], hand_l: [0.74, -0.34, 0.44], hem: [0, 0.1, 0],
});

/** Through several poses one after the other. */
function through(t: number, steps: readonly (readonly [number, Pose])[]): Pose {
  let i = 0;
  while (i < steps.length - 2 && t > steps[i + 1]![0]) i++;
  const [[a, p], [b, q]] = [steps[i]!, steps[i + 1]!];
  return mixPose(p, q, ease(0, 1, (t - a) / (b - a)));
}

function pose(d: Doing): Pose {
  if (d.what === 'walk') return walk(d.step, d.fast);
  if (d.what === 'wind') {
    if (d.mode === 1) return through(d.t, [[0, stand], [0.24, dig], [0.32, dig], [0.46, heave], [0.72, aloft], [1, drawn]]);
    if (d.mode === 2) return through(d.t, [[0, stand], [0.62, reared], [1, { ...reared, lift: 0.02, foot_r: [-0.34, -0.32, 0.6], chest: [-12, 7, 0] }]]);
    return through(d.t, [[0, stand], [0.6, cocked], [1, { ...cocked, hips: [4, -5, -25], chest: [-2, -11, -44], head: [-10, 6, 56], hand_r: [-0.78, 0.5, 1.5] }]]);
  }
  if (d.what === 'hit') {
    if (d.mode === 1) return through(d.t, [[0, drawn], [0.34, hurled], [0.55, { ...hurled, lift: -0.2, chest: [42, 0, 0], hand_r: [-0.42, -0.86, 0.5], hand_l: [0.42, -0.86, 0.5] }], [1, { ...hurled, hand_r: [-0.44, -0.8, 0.56], hand_l: [0.44, -0.8, 0.56] }]]);
    if (d.mode === 2) return through(d.t, [[0, { ...reared, lift: 0.02, foot_r: [-0.34, -0.32, 0.6], chest: [-12, 7, 0] }], [0.2, stamped], [0.42, { ...stamped, lift: -0.3, chest: [35, -4, 0] }], [1, { ...stamped, lift: -0.2, hips: [20, -3, 0], chest: [26, -2, 0] }]]);
    const back: Pose = { ...cocked, hips: [4, -5, -25], chest: [-2, -11, -44], head: [-10, 6, 56], hand_r: [-0.78, 0.5, 1.5] };
    // The fist is fastest just before it lands.
    if (d.t < 0.36) {
      const k = d.t / 0.36;
      const [u, v] = [1 - k * k, k * k];
      const p = mixPose(mixPose(back, over, k), mixPose(over, landed, k), k);
      return { ...p, lift: back.lift * u + landed.lift * v };
    }
    return through(d.t, [[0.36, landed], [0.6, { ...landed, lift: -0.31, chest: [38, 7, 33], hand_r: [0.12, -0.96, 0.24] }], [1, { ...landed, lift: -0.26 }]]);
  }
  if (d.what === 'broken') {
    const down: Pose = { ...stand, lift: -0.34, hips: [26, 4, 8], chest: [38 + 1.4 * sin(d.t * 18), 6, -4], head: [12, 8, 0], hand_r: [-0.5, -0.72, KNUCKLES - 0.05], hand_l: [0.46, -0.66, KNUCKLES - 0.06], foot_r: [-0.34, 0.34, 0.02], foot_l: [0.34, -0.12, 0], toes: [48, 0, 0], hem: [0, 0.16, 0] };
    return mixPose(stand, down, ease(0, 1, d.t * 6));
  }
  if (d.what === 'sleep') return { ...stand, lift: -0.3, hips: [26, 0, 0], chest: [34, 0, 0], head: [6, 6, 0], hand_r: [-0.52, -0.56, KNUCKLES - 0.04], hand_l: [0.54, -0.5, KNUCKLES - 0.04] };
  return bent(stand, d);
}

/** Between these parts of the wind it tears the rock out of the ground. */
const [FROM, OUT] = [0.26, 0.46];
/** The model has it as a crumb: 0.04 of its size, 0.03 under the origin, see giants/ogre.py. */
const CRUMB = 0.04;
const LOW = 0.03;

export const ogre: Breed = {
  size: 2.05,
  built,
  bearing: { ...DEAD, long: 0.86, high: 1.1, wide: 1.15, limp: 0.03, drag: 0.25, lean: 2, odd: 0.4, looks: 40, quick: 3.5, soft: 0.25, ends: 'whole' },
  wears: [6, 6, 5],
  pose,
  after(m, f) {
    const j = m.joints;
    const [a, b] = [j.hand_r, j.hand_l];
    const o = (j.s1 ??= [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const t = f.t / max(0.01, f.long);
    if (!a || !b || f.act !== 'wind' || f.mode !== 1 || f.broken > 0 || t < FROM) return void o.fill(0);
    hold(o, a, b, m.frame.grown, ease(0, 1, (t - FROM) / (OUT - FROM)));
  },
};

/** Between the two palms, turned with them, and larger the farther it is out of the ground. */
function hold(o: M, a: M, b: M, grown: number, k: number): void {
  const palm = (h: M, r: number, long: number): number => h[r + 1]! * -long + h[r + 3]!;
  const [ax, ay, az] = [palm(a, 0, 0.2), palm(a, 4, 0.2), palm(a, 8, 0.2)];
  const [bx, by, bz] = [palm(b, 0, 0.15), palm(b, 4, 0.15), palm(b, 8, 0.15)];
  const n = Math.hypot(bx - ax, by - ay, bz - az) || 1;
  // Across from hand to hand, up as the fingers point, as far as that goes.
  const [x0, x1, x2] = [(bx - ax) / n, (by - ay) / n, (bz - az) / n];
  let [y0, y1, y2] = [-a[1]! - b[1]!, -a[5]! - b[5]!, -a[9]! - b[9]!];
  const d = y0 * x0 + y1 * x1 + y2 * x2;
  [y0, y1, y2] = [y0 - x0 * d, y1 - x1 * d, y2 - x2 * d];
  const l = Math.hypot(y0, y1, y2) || 1;
  [y0, y1, y2] = [y0 / l, y1 / l, y2 / l];
  const s = ((0.35 + 0.65 * k) * grown) / CRUMB;
  o[0] = x0 * s; o[1] = y0 * s; o[2] = (x1 * y2 - x2 * y1) * s;
  o[4] = x1 * s; o[5] = y1 * s; o[6] = (x2 * y0 - x0 * y2) * s;
  o[8] = x2 * s; o[9] = y2 * s; o[10] = (x0 * y1 - x1 * y0) * s;
  // The crumb lies under its origin.
  o[3] = (ax + bx) / 2 + y0 * LOW * s; o[7] = (ay + by) / 2 + y1 * LOW * s; o[11] = (az + bz) / 2 + y2 * LOW * s;
}
