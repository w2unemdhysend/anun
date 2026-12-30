import { bent, clamp, ease, mixPose, P, PI, rad, sin, cos, type Pose } from '../../stage/posing';
import type { Mover } from '../mover';
import { DRAWN, HELD } from '../pack';
import { Rope, fresh, jointOf, owned, spotOf, stood, toWorld, turnedAs, struck, type V } from './hanging';
import { DEAD, type Breed } from './types';

/**
 * It glides: tiny steps under a robe that touches the ground, the left hand at its breast, the right one held out, and the censer swings under it as a
 * pendulum of its own (hanging.ts). `way` of its poses is where the censer is swung, the second number of `more` how firmly.
 */
const CHAIN = ['t1', 't2', 't3'] as const;
const SIZE = 1.09;
/** Metres of the model: two pieces of chain, and from the ring where the three chains meet to the middle of the vessel. */
const PIECE = 0.17;
const VESSEL = 0.415;

const STAND: Partial<Pose> = {
  lift: -0.03, hips: [3, 0, -4], chest: [9, 0, -5], head: [2, 0, 8], foot_r: [-0.09, 0.03, 0], foot_l: [0.09, -0.05, 0],
  hand_r: [-0.4, -0.4, 1.2], hand_l: [0.08, -0.3, 1.2], elbow_r: [-0.8, 0.3, -0.7], elbow_l: [0.9, 0.2, -0.6], way: [0, -0.1, -1], more: [9, 0, 0],
};
/** The arm goes round with what hangs from it: once all the way, and a little on. */
const round = (deg: number, k: number): Partial<Pose> => {
  const a = rad(deg);
  const b = rad(deg * 0.45 - 20);
  return {
    lift: -0.06 - 0.03 * k, hips: [2 + 3 * k, 0, deg * 0.13], chest: [6 + 8 * k, 0, deg * 0.24], head: [4, 0, -deg * 0.3], foot_r: [-0.13, 0.08 - 0.1 * k, 0], foot_l: [0.13, -0.12 + 0.06 * k, 0],
    hand_r: [-0.1 + 0.46 * sin(b), -0.04 - 0.46 * cos(b), 1.3], hand_l: [0.42 + 0.1 * k, -0.1 + 0.2 * k, 1.06], elbow_r: [-0.9, 0.5, -0.4], elbow_l: [0.9, 0.5, -0.3],
    way: [sin(a), -cos(a), -0.1 - 0.06 * k], hem: [0, 0.05 * k, 0], wind: [0.05 * k, 0.1 * k, 0],
  };
};
const [BACK, OVER] = [-168, 176];
/** The dead are called: the free hand rises palm up, and the censer swings before it, higher and higher. */
const called = (t: number, k: number): Partial<Pose> => ({
  lift: -0.05 + 0.05 * k, hips: [2 - 5 * k, 0, 5], chest: [14 - 26 * k, 0, 9], head: [12 - 26 * k, 0, -6], foot_r: [-0.11, 0.08, 0], foot_l: [0.11, -0.12, 0],
  hand_r: [-0.36, -0.42 + 0.08 * k, 1.16 + 0.34 * k], hand_l: [0.38 + 0.08 * k, -0.48 + 0.1 * k, 0.86 + 0.78 * k], elbow_r: [-1, 0.2, -0.3], elbow_l: [1, 0.2, -0.5],
  way: [0.35 * sin(2 * PI * 1.6 * t), -0.2 - 0.9 * sin(2 * PI * 1.6 * t) * (0.3 + 0.7 * k), -1], wind: [0, 0.05 + 0.1 * k, 0],
});
/** Blessed: the vessel held as high as it can, over everybody. */
const HIGH: Partial<Pose> = {
  lift: 0.015, hips: [-4, 0, 6], chest: [-13, 4, 12], head: [-24, 0, 4], foot_r: [-0.1, 0.06, 0], foot_l: [0.1, -0.08, 0],
  hand_r: [-0.26, -0.34, 1.9], hand_l: [0.52, -0.3, 1.36], elbow_r: [-1, 0.2, 0.2], elbow_l: [0.9, 0.3, -0.7], way: [0, 0, -1], wind: [0, 0.08, 0],
};

interface Load {
  rope: Rope;
  ring: V;
}
const loads = owned<Load>(() => {
  const g = SIZE * PIECE;
  return { rope: new Rope([g, g, SIZE * VESSEL], { fall: 10.5, air: 0.42, heavy: 8 }), ring: [0, 0, 0] };
});
const held = fresh();
/** Where the vessel is, in the world: for the smoke and the light. Undefined: it has never been drawn. */
export const vesselOf = (m: Mover): V | undefined => {
  const { rope } = loads(m);
  return rope.known ? rope.point(3) : undefined;
};

export const censer: Breed = {
  size: SIZE,
  built: { sh: 0.196, hip: 0.1, waist: 0.215, neck: 0.365 },
  bearing: { ...DEAD, long: 0.5, high: 0.3, wide: 0.7, limp: 0, drag: 0.1, odd: 0.5, looks: 34, quick: 4, soft: 1.2, ends: 'whole', style: ['shamble', 'jog', 'sprint'] },
  pose(d): Pose {
    const breath = d.what === 'stand' ? sin((d.t ?? 0) * 1.3) : 0;
    const stand = P({ ...STAND, chest: [9 + 1.5 * breath, 0, -5], hand_r: [-0.4, -0.4 - 0.02 * breath, 1.2 + 0.012 * breath], hand_l: [0.08, -0.3, 1.2 + 0.008 * breath] });
    if (d.what === 'walk') {
      const a = 2 * PI * d.step;
      const fast = clamp((d.fast - 1) / 0.6);
      // No step is seen above the hem. Only the arm gives the vessel a little push each time, and the hood nods.
      return P({
        ...STAND, lift: -0.035 - 0.005 * cos(2 * a), hips: [5 + 7 * fast, 0, 2.5 * cos(a)], chest: [12 + 8 * fast, -1.5 * sin(a), -5 - 3 * cos(a)], head: [1 - 6 * fast + 1.6 * cos(2 * a), 0, 6 + 2 * cos(a)],
        hand_r: [-0.4 - 0.015 * sin(a), -0.38 - 0.07 * sin(a), 1.2 - 0.012 * cos(2 * a)], wind: [0.012 * sin(a), 0.1 + 0.1 * fast, 0], hem: [0, 0.05, 0],
      });
    }
    if (d.what === 'wind' && d.mode === 0) {
      const k = ease(0, 1, d.t * 1.15);
      const to = P({ ...called(d.t, k), more: [9, 0.34, 0] });
      const i = ease(0, 1, d.t * 5);
      return i < 1 ? mixPose(stand, to, i) : to;
    }
    if (d.what === 'hit' && d.mode === 0) {
      // Both hands sink at once: up with you.
      const k = struck(d.t, 0.15, 0.35, 0.5);
      const to = P({ ...called(1 + d.t * 0.2, 1), hips: [-6, 0, 5], chest: [-18, 0, 9], head: [-20, 0, -6], hand_l: [0.42, -0.42, 1.84], more: [9, 0.34, 0] });
      return mixPose(P({ ...called(1, 1), more: [9, 0.34, 0] }), to, k);
    }
    if ((d.what === 'wind' || d.what === 'hit') && d.mode === 2) {
      const i = d.what === 'wind' ? ease(0, 1, d.t * 1.5) : 1;
      const k = d.what === 'hit' ? sin(PI * clamp(d.t)) : 0;
      const to = P({ ...HIGH, hand_r: [-0.26, -0.34 - 0.05 * k, 1.9 - 0.05 * k], hand_l: [0.52 + 0.14 * k, -0.3 + 0.06 * k, 1.36 + 0.14 * k], chest: [-13 - 5 * k, 4, 12] });
      return i < 1 ? mixPose(stand, to, i) : to;
    }
    if (d.what === 'wind' || d.what === 'hit') {
      const k = d.what === 'wind' ? 0.1 * ease(0, 1, (d.t - 0.84) / 0.16) : 0.1 + 0.9 * struck(d.t, 0.2, 0.45, 0.66);
      const to = P({ ...round(BACK + (OVER - BACK) * k, clamp(k)), more: [9, 1, 0] });
      return d.what === 'wind' ? mixPose(stand, to, ease(0, 1, d.t * 1.8)) : to;
    }
    if (d.what === 'sleep') return { ...bent(stand, d), hand_r: [-0.3, -0.24, 1.04], hand_l: [0.1, -0.26, 1.1] };
    if (d.what === 'broken') return { ...bent(stand, d), hand_r: [-0.42, -0.4, 0.5], more: [9, 0, 0] };
    return bent(stand, d);
  },
  after(m, f, dt) {
    const { rope } = loads(m);
    const w = stood(m);
    const { grown } = m.frame;
    turnedAs(m.pose, HELD, [0, 0, 0], 1, held);
    const firm = clamp(m.pose[DRAWN]!);
    rope.step(dt, toWorld(w, spotOf(jointOf(m, 'hand_r'), 0, -0.03, -0.055)), {
      way: toWorld(w, [held[1]!, held[5]!, held[9]!], true), firm: 24 * firm * firm, air: f.act === 'rest' && firm < 0.6 ? 3.4 : undefined, floor: f.grounded ? m.y : undefined, thick: 0.15 * grown, legs: firm < 0.5 ? { x: m.x, z: m.z, r: 0.2 * grown } : undefined,
    });
    const side: V = [1, 0, 0];
    for (let i = 0; i < 3; i++) rope.piecesOf(w, i, side, grown, jointOf(m, CHAIN[i]!));
  },
};
