import type { Foe } from '../../realm/types';
import { bent, clamp, ease, mixPose, P, PI, rad, sin, cos, type Pose, type V3 } from '../../stage/posing';
import { driveFoe } from '../drive';
import { BOW } from '../pack';
import { clasped, owned, struck } from './hanging';
import { DEAD, type Breed } from './types';

/**
 * On the balls of its feet and never quite still: it turns while it stands, it turns while it walks, and every cut is the end of one turn and the
 * beginning of the next. The left sickle is `hand_l`, `way2` and `front2` of its poses.
 */
const STAND: Partial<Pose> = {
  lift: -0.075, sway: [0.02, 0, 0], hips: [7, 0, -20], chest: [6, 0, -16], head: [-2, 0, 34], foot_r: [-0.12, 0.17, 0], foot_l: [0.09, -0.17, 0], toes: [26, 16, 0],
  at: [-0.42, -0.38, 1.0], way: [-0.62, -0.62, 0.42], front: [0.62, -0.78, 0], elbow_r: [-1, 0.4, -0.1], hand_l: [0.46, -0.12, 1.4], way2: [0.66, 0.1, 0.6], front2: [-0.12, -1, 0.1], elbow_l: [0.8, 0.7, -0.1],
};
const swap = (a: V3): V3 => [-a[0], a[1], a[2]];
const back = (a: V3): V3 => [a[0], -a[1], -a[2]];
/** The same with the other hand. */
export const mirrored = (p: Pose): Pose => ({
  ...p, tilt: back(p.tilt), sway: swap(p.sway), hips: back(p.hips), chest: back(p.chest), head: back(p.head), hand_r: swap(p.hand_l), hand_l: swap(p.at), at: swap(p.hand_l), foot_r: swap(p.foot_l), foot_l: swap(p.foot_r), toes: [p.toes[1], p.toes[0], p.toes[2]],
  elbow_r: swap(p.elbow_l), elbow_l: swap(p.elbow_r), wind: swap(p.wind), hem: swap(p.hem), way: swap(p.way2), way2: swap(p.way), front: swap(p.front2), front2: swap(p.front),
});

/** The right sickle goes round, edge first, at an angle from straight ahead: -120 behind it on the right, 120 on the left. `h`: how high. */
const cut = (deg: number, k: number): Partial<Pose> => {
  const [a, b] = [rad(deg), rad(deg * 0.72)];
  return {
    lift: -0.1 - 0.07 * sin(PI * clamp(k)), sway: [0, 0.05 - 0.16 * k, 0], hips: [6 + 6 * k, 0, deg * 0.24], chest: [4 + 12 * k, 0, deg * 0.36], head: [-2 - 6 * k, 0, -deg * 0.52], foot_r: [-0.15, 0.22 - 0.38 * k, 0], foot_l: [0.13, -0.24 + 0.2 * k, 0], toes: [30 - 14 * k, 6 + 26 * k, 0],
    at: [-0.1 + 0.47 * sin(b), -0.02 - 0.48 * cos(b), 1.35 - 0.32 * k], way: [sin(a), -cos(a), 0.34 - 0.42 * k], front: [cos(a), sin(a), -0.1], elbow_r: [-0.9, 0.5, 0.1],
    hand_l: [0.34 + 0.14 * k, -0.34 + 0.46 * k, 1.2 - 0.1 * k], way2: [-0.25 + 0.7 * k, -0.35 + 0.8 * k, 0.75 - 0.4 * k], front2: [-0.5, -1 + 0.6 * k, 0], elbow_l: [1, 0.5, -0.1], wind: [0.06 * k, 0.1 + 0.12 * k, 0],
  };
};
const [BACK, OVER] = [-128, 118];
/** Wound up like a spring, and then twice round with both of them out. */
const COILED: Partial<Pose> = {
  lift: -0.24, hips: [14, 0, -34], chest: [16, 0, -44], head: [-14, 0, 58], foot_r: [-0.14, 0.2, 0], foot_l: [0.13, -0.18, 0], toes: [34, 20, 0],
  at: [-0.34, 0.14, 1.02], way: [-0.62, 0.72, 0.1], front: [-0.7, -0.7, 0], elbow_r: [-1, 0.5, 0], hand_l: [-0.02, -0.4, 1.16], way2: [-0.95, -0.2, 0.2], front2: [-0.2, -1, 0], elbow_l: [0.8, -0.2, -0.2], wind: [0, 0.05, 0],
};
const OUT: Partial<Pose> = {
  lift: -0.1, hips: [2, 0, 0], chest: [3, 6, 0], head: [2, 0, 14], foot_r: [-0.07, 0.04, 0], foot_l: [0.13, 0.06, 0.03], toes: [38, 30, 0],
  at: [-0.62, -0.14, 1.34], way: [-1, -0.12, 0.12], front: [0.05, -1, -0.1], elbow_r: [-0.4, 0.8, 0.2], hand_l: [0.62, 0.06, 1.06], way2: [1, 0.1, -0.1], front2: [0, 1, -0.1], elbow_l: [0.4, 0.8, 0], wind: [0.1, 0.34, 0], hem: [0.02, 0.1, 0],
};
const TURNS = 2;
/** Low, and both of them drawn out behind it like wings. */
const FLEET: Partial<Pose> = {
  lift: -0.2, hips: [22, 0, 0], chest: [26, 0, 0], head: [-40, 0, 0], foot_r: [-0.12, 0.38, 0], foot_l: [0.12, -0.3, 0], toes: [40, 0, 0],
  at: [-0.44, 0.13, 1.12], way: [-0.6, 0.8, 0.12], front: [-0.85, -0.6, 0], elbow_r: [-0.8, 0.6, 0.5], hand_l: [0.44, 0.13, 1.06], way2: [0.6, 0.8, 0.08], front2: [0.85, -0.6, 0], elbow_l: [0.8, 0.6, 0.5], wind: [0, 0.4, 0], hem: [0, 0.2, 0],
};
/** Aside, to its right: gone from where the blow falls, and still looking. */
const ASIDE: Partial<Pose> = {
  lift: -0.2, tilt: [0, 9, 0], sway: [-0.05, 0.02, 0], hips: [6, -10, 16], chest: [2, -12, 20], head: [-2, 12, -34], foot_r: [-0.4, 0.02, 0], foot_l: [0.3, 0.04, 0.02], toes: [10, 40, 0],
  at: [-0.52, -0.3, 0.94], way: [-0.8, -0.4, 0.1], front: [0.3, -1, 0], elbow_r: [-1, 0.3, 0], hand_l: [0.4, -0.3, 1.36], way2: [0.45, -0.2, 0.85], front2: [-0.4, -1, 0], elbow_l: [1, 0.4, 0.1], wind: [0.16, 0.1, 0], hem: [0.08, 0.04, 0],
};

/** Which hand cuts, and for the drive the foe with that written into its blow: 4 and 5 are 0 and 3 with the other hand. */
interface Hands {
  seen: Foe | null;
  left: boolean;
  act: string;
  t: number;
}
const hands = owned<Hands>(() => ({ seen: null, left: false, act: '', t: 0 }));

export const dancer: Breed = {
  size: 1.04,
  built: { hipz: 1.005, thigh: 0.482, shin: 0.478, waist: 0.195, neck: 0.352, sh: 0.196, hip: 0.098 },
  bearing: { ...DEAD, long: 1.04, high: 1.15, wide: 0.55, limp: 0, drag: 0, odd: 0.35, looks: 62, quick: 13, soft: 1.25, ends: 'whole', style: ['prowl', 'lightJog', 'lightSprint'] },
  holds: true,
  pose(d): Pose {
    if (d.what === 'walk') {
      const a = 2 * PI * d.step;
      const [s, c] = [sin(a), cos(a)];
      if (d.fast > 1.4) return P({ ...FLEET, hips: [22, 3 * s, 7 * c], chest: [26, -3 * s, -10 * c], head: [-40, 0, 4 * c] });
      // One sweeps past in front, low, while the other goes back, and then the other way round.
      return P({
        lift: -0.085 - 0.02 * cos(2 * a), sway: [-0.03 * s, 0, 0], hips: [9, 4 * s, 15 * c], chest: [11, -5 * s, -27 * c], head: [-9, 2 * s, 15 * c], foot_r: [-0.1, 0, 0], foot_l: [0.1, 0, 0], toes: [20, 20, 0],
        at: [-0.42 - 0.08 * c, -0.2 + 0.24 * c, 0.98 - 0.06 * s], way: [-0.42 - 0.35 * c, -0.35 + 0.95 * c, 0.3 + 0.1 * s], front: [-0.3 * c + 0.35, -1, 0], elbow_r: [-1, 0.5, 0],
        hand_l: [0.42 - 0.08 * c, -0.2 - 0.24 * c, 0.98 + 0.06 * s], way2: [0.42 - 0.35 * c, -0.35 - 0.95 * c, 0.3 - 0.1 * s], front2: [-0.3 * c - 0.35, -1, 0], elbow_l: [1, 0.5, 0], wind: [0.05 * s, 0.24, 0], hem: [0.03 * s, 0.12, 0],
      });
    }
    const t = d.what === 'stand' ? (d.t ?? 0) : 0;
    // Its weight goes from one foot to the other, and the two blades breathe with it.
    const [q, r] = [d.what === 'stand' ? sin(t * 2.1) : 0, d.what === 'stand' ? cos(t * 2.1) : 0];
    const stand = P({ ...STAND, sway: [0.025 * q, 0, 0], hips: [7, 2 * q, -20 + 5 * q], chest: [6 + r, -2 * q, -16 - 5 * q], at: [-0.42 - 0.03 * q, -0.38, 1 + 0.025 * r], hand_l: [0.46 - 0.03 * q, -0.12, 1.4 - 0.025 * r] });
    if (d.what === 'wind' || d.what === 'hit') {
      const { mode } = d;
      if (mode >= 4) return mirrored(dancer.pose({ ...d, mode: mode === 4 ? 0 : 3 }));
      const i = d.what === 'wind' ? ease(0, 1, d.t * 1.7) : 1;
      if (mode === 0) {
        const k = d.what === 'wind' ? 0.12 * ease(0, 1, (d.t - 0.78) / 0.22) : 0.12 + 0.88 * struck(d.t, 0.24, 0.42, 0.55);
        return mixPose(stand, P(cut(BACK + (OVER - BACK) * k, clamp(k))), i);
      }
      if (mode === 1) {
        if (d.what === 'wind') return mixPose(stand, P({ ...COILED, tilt: [0, 0, -24 * i] }), i);
        const spin = 0.3 * d.t + 0.7 * (1 - (1 - d.t) ** 1.7);
        return { ...mixPose(P(COILED), P(OUT), ease(0, 1, d.t * 5)), tilt: [5 * sin(PI * d.t), 0, -24 + (360 * TURNS + 24) * spin] };
      }
      if (mode === 2) return mixPose(stand, P({ ...FLEET, lift: -0.26, chest: [20, 0, -14], at: [-0.46, 0.16, 0.96] }), i);
      return mixPose(stand, P(ASIDE), d.what === 'wind' ? 0.4 * i : 0.4 + 0.6 * ease(0, 1, d.t * 3));
    }
    if (d.what === 'sleep') return P({ ...STAND, lift: -0.05, hips: [6, 0, -4], chest: [24, 3, -4], head: [34, 8, 6], at: [-0.16, -0.24, 0.92], way: [0.5, -0.35, -0.8], front: [0.3, -1, 0.2], hand_l: [0.16, -0.26, 1.0], way2: [-0.5, -0.35, -0.8], front2: [-0.3, -1, 0.2], toes: [8, 0, 0] });
    if (d.what === 'broken') return { ...bent(stand, d), way: [-0.9, -0.5, 0.1], front: [0.4, -1, 0.1], way2: [0.9, -0.5, 0.1], front2: [-0.4, -1, 0.1] };
    return bent(stand, d);
  },
  beast: () => ({
    drive(m, f, x, y, z, dt, far, slow, around) {
      const o = hands(m);
      if (f.act === 'wind' && (o.act !== 'wind' || f.t < o.t - 0.02)) {
        // A second cut right after the first is done by the other hand. Aside it goes to the side that is written.
        if (f.mode === 0) o.left = o.act === 'hit' && !o.left;
        else if (f.mode === 3) o.left = f.side < 0;
      }
      o.act = f.act;
      o.t = f.t;
      let seen = f;
      if (o.left && (f.act === 'wind' || f.act === 'hit') && (f.mode === 0 || f.mode === 3)) {
        if (!o.seen || Object.getPrototypeOf(o.seen) !== f) o.seen = Object.create(f) as Foe;
        o.seen.mode = f.mode === 0 ? 4 : 5;
        seen = o.seen;
      }
      driveFoe(m, seen, x, y, z, dt, far, slow, around);
    },
  }),
  after(m) {
    clasped(m, BOW, 'bow');
  },
};
