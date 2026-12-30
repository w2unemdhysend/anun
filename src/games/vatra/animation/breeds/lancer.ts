import { bent, clamp, ease, mixPose, P, PI, sin, cos, type Pose } from '../../stage/posing';
import { BOW } from '../pack';
import { Spring } from '../springs';
import { jointOf, owned, reach, spotOf, turnedAs, struck, type V } from './hanging';
import { DEAD, type Breed } from './types';

/** It stands upright behind its shield, and the shield stands upright whatever the arm does: `way2` is which way is up for it, `front2` where it looks. */
const STAND: Partial<Pose> = {
  lift: -0.015, hips: [1, 0, -12], chest: [1, 0, -12], head: [3, 0, 22], foot_r: [-0.17, 0.13, 0], foot_l: [0.14, -0.13, 0],
  at: [-0.42, -0.14, 1.1], way: [-0.05, -0.05, 1], front: [0, -1, 0], elbow_r: [-0.8, 0.5, -0.4],
  hand_l: [0.02, -0.4, 1.0], elbow_l: [0.9, 0.1, -0.5], way2: [0.02, 0.05, 1], front2: [0.1, -1, 0], wind: [0, 0.03, 0],
};
/** The lance level over the edge of the shield. */
const LEVEL: Partial<Pose> = {
  ...STAND, lift: -0.045, hips: [3, 0, -16], chest: [3, 0, -14], head: [-1, 0, 28], at: [-0.31, -0.04, 1.17], way: [0.1, -1, 0.07], front: [0, 0, 1], elbow_r: [-0.7, 0.8, 0.1], hand_l: [0.03, -0.42, 1.03], front2: [0.06, -1, 0.02],
};
const DRAWN: Partial<Pose> = {
  ...LEVEL, lift: -0.1, sway: [0.02, 0.13, 0], hips: [-1, 0, -30], chest: [-4, 0, -34], head: [4, 0, 60], at: [-0.33, 0.33, 1.28], way: [0.17, -1, -0.03], elbow_r: [-0.5, 1, 0.5], hand_l: [0.06, -0.42, 1.08], way2: [0.03, 0.1, 1], front2: [0.02, -1, 0.05], foot_r: [-0.2, 0.3, 0], foot_l: [0.15, -0.2, 0],
};
const THRUST: Partial<Pose> = {
  ...LEVEL, lift: -0.17, sway: [0, -0.24, 0], hips: [10, 0, 14], chest: [12, 0, 22], head: [-16, 0, -30], at: [-0.1, -0.74, 1.2], way: [0.03, -1, 0.0], elbow_r: [-0.9, 0.2, -0.3], hand_l: [0.24, -0.3, 1.0], front2: [0.5, -1, 0.05], way2: [0.08, 0.1, 1], foot_r: [-0.18, 0.34, 0], foot_l: [0.14, -0.42, 0], toes: [30, 0, 0], wind: [0, 0.16, 0], hem: [0, 0.1, 0],
};
const COUCHED: Partial<Pose> = {
  ...LEVEL, lift: -0.17, hips: [12, 0, -20], chest: [14, 0, -16], head: [-20, 0, 32], at: [-0.25, 0.02, 1.06], way: [0.07, -1, 0.02], elbow_r: [-0.7, 0.9, 0.2], hand_l: [0.05, -0.44, 0.92], way2: [0, -0.12, 1], front2: [0.05, -1, -0.06], foot_r: [-0.19, 0.36, 0], foot_l: [0.16, -0.22, 0], toes: [24, 0, 0], wind: [0, 0.1, 0],
};

/** How far the shield has sunk while the arm behind it is numb, 0 to 1. */
const arms = owned(() => new Spring());
/** From the fist to the middle of the boards, metres of the model. */
const [OUT, DOWN] = [0.055, -0.05];

/** A dead man with a long spear and a shield. */
export const lancer: Breed = {
  size: 1.07,
  bearing: { ...DEAD, long: 0.88, high: 0.72, wide: 1.05, limp: 0.02, drag: 0.25, odd: 0.55, looks: 40, quick: 7, soft: 0.9, style: ['heavyWalk', 'heavyJog', 'heavySprint'] },
  holds: true,
  shield: true,
  wears: [5, 4],
  pose(d): Pose {
    if (d.what === 'walk') {
      const a = 2 * PI * d.step;
      if (d.fast > 1.4) {
        // Behind the shield at a run, and the point does not waver.
        return P({ ...COUCHED, lift: -0.16 - 0.03 * cos(2 * a), hips: [15, 2 * sin(a), -20 + 5 * cos(a)], chest: [17, -2 * sin(a), -16 - 6 * cos(a)], at: [-0.25, 0.0, 1.06 - 0.012 * cos(2 * a)], wind: [0, 0.34, 0], hem: [0, 0.16, 0] });
      }
      // The row walks in step: the shield hardly moves, the point goes up and down a hand's breadth.
      return P({ ...LEVEL, lift: -0.05 - 0.018 * cos(2 * a), hips: [3, 1.6 * sin(a), -16 + 5 * cos(a)], chest: [3, -1.6 * sin(a), -14 - 6 * cos(a)], head: [-1, 0, 28 + 2 * cos(a)], at: [-0.31, -0.04 + 0.018 * cos(a), 1.17 - 0.012 * cos(2 * a)], way: [0.1, -1, 0.07 + 0.012 * sin(2 * a + 0.6)], hand_l: [0.03, -0.42, 1.03 - 0.014 * cos(2 * a - 0.5)], way2: [0.02 + 0.015 * sin(a), 0.05, 1], wind: [0.015 * sin(a), 0.12, 0], hem: [0, 0.08, 0] });
    }
    if (d.what === 'wind' && d.mode === 1) return mixPose(P(LEVEL), P(COUCHED), ease(0, 1, d.t * 1.5));
    if (d.what === 'wind' || (d.what === 'hit' && d.mode !== 1)) {
      // It draws back, waits, and the thrust has begun before the blow falls.
      const k = d.what === 'wind' ? 0.16 * ease(0, 1, (d.t - 0.88) / 0.12) : 0.16 + 0.84 * struck(d.t, 0.28, 0.42, 0.42);
      const drawn = d.what === 'wind' ? mixPose(P(LEVEL), P(DRAWN), ease(0, 1, d.t * 1.75)) : P(DRAWN);
      return k ? mixPose(drawn, P(THRUST), k) : drawn;
    }
    if (d.what === 'hit') return P(COUCHED);
    const breath = d.what === 'stand' ? sin((d.t ?? 0) * 1.7) : 0;
    const stand = P({ ...STAND, chest: [1 + breath, 0, -12], hand_l: [0.02, -0.4, 1.0 + 0.006 * breath] });
    if (d.what === 'sleep') return { ...bent(stand, d), lift: -0.05, at: [-0.4, -0.2, 1.06], way: [-0.02, -0.1, 1] };
    if (d.what === 'broken') {
      const b = bent(stand, d);
      const k = clamp(d.t * 6);
      // It leans on its spear, and the shield has slid to the ground beside it.
      return { ...b, at: [-0.4, -0.42, 0.62 + 0.4 * (1 - k)], way: [-0.12, -0.18, 1], hand_l: [0.36, -0.36, 0.5 + 0.4 * (1 - k)], way2: [0.35 * k, 0.45 * k, 1], front2: [0.35, -1, 0.3 * k] };
    }
    return bent(stand, d);
  },
  after(m, f, dt) {
    // While the arm is numb the shield hangs down and to the side, and there is a way past it.
    const sunk = arms(m).step((f.guard ?? 1) > 0 || f.act === 'sleep' || f.act === 'rise' || f.broken > 0 ? 0 : 1, 9, dt);
    const { grown } = m.frame;
    if (sunk > 0.01) {
      const hand = jointOf(m, 'hand_l');
      const [x, y, z] = [hand[3]!, hand[7]!, hand[11]!];
      reach(m, 'l', [x + (0.36 * grown - x) * sunk, y + (0.76 * grown - y) * sunk, z + (0.12 * grown - z) * sunk], [0.8, -0.2, -0.7]);
    }
    const at: V = spotOf(jointOf(m, 'hand_l'), 0, 0, -0.04);
    const o = turnedAs(m.pose, BOW, at, grown, jointOf(m, 'off'));
    if (sunk > 0.01) {
      // Its upper edge falls outward.
      const a = 0.55 * sunk;
      const [c, s] = [cos(a), sin(a)];
      for (let i = 0; i < 12; i += 4) {
        const [q, r] = [o[i]!, o[i + 1]!];
        o[i] = q * c - r * s;
        o[i + 1] = q * s + r * c;
      }
    }
    for (let i = 0; i < 12; i += 4) o[i + 3] = o[i + 3]! + o[i + 1]! * DOWN + o[i + 2]! * OUT * (1 - 0.5 * sunk);
  },
};
