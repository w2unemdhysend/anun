import { bent, clamp, ease, mixPose, P, PI, rad, sin, cos, type Pose } from '../../stage/posing';
import { DRAWN, HELD } from '../pack';
import { Rope, fresh, jointOf, owned, spotOf, stood, toFigure, toWorld, turnedAs, struck, type V } from './hanging';
import { flightOf } from './flung';
import { DEAD, type Breed } from './types';

/**
 * A sailor who came up again: he carries his belly in front of him, rolls from one leg to the other as if there were a deck under him, and drags an
 * anchor behind. The chain is a chain (hanging.ts). `way` of his poses is where the chain is swung, the second number of `more` how firmly.
 */
const CHAIN = ['t1', 't2', 't3', 't4', 't5'] as const;
/** Metres of the model: four pieces of chain, and from the ring of the anchor to its arms. */
const PIECE = 0.27;
const ANCHOR = 0.5;
const SIZE = 1.25;

const STAND: Partial<Pose> = {
  lift: -0.03, hips: [-3, 0, 5], chest: [-5, 0, -4], head: [9, 4, 0], foot_r: [-0.2, 0.05, 0], foot_l: [0.2, -0.08, 0],
  hand_r: [-0.5, 0.06, 0.72], hand_l: [0.52, -0.1, 0.72], elbow_r: [-1, 0.5, -0.1], elbow_l: [1, 0.4, -0.1], way: [-0.2, 0.3, -1], more: [9, 0, 0],
};
/** The anchor goes round him: from the right behind him to the left. */
const round = (deg: number, k: number): Partial<Pose> => {
  const a = rad(deg);
  const b = rad(deg * 0.62 - 12);
  return {
    lift: -0.09 - 0.05 * k, hips: [2 + 5 * k, 0, deg * 0.2], chest: [4 + 9 * k, -4 + 8 * k, deg * 0.34], head: [2 - 8 * k, 0, -deg * 0.4], foot_r: [-0.24, 0.14 - 0.16 * k, 0], foot_l: [0.24, -0.2 + 0.06 * k, 0],
    hand_r: [-0.14 + 0.5 * sin(b), -0.06 - 0.5 * cos(b), 0.98], hand_l: [0.5 - 0.16 * k, -0.24 + 0.36 * k, 0.94], elbow_r: [-1, 0.6, -0.1], elbow_l: [1, 0.5, 0],
    way: [sin(a), -cos(a), 0.05 - 0.12 * k], hem: [0, 0.1 * k, 0],
  };
};
const BACK = -150;
const OVER = 128;

/** Over the head, turn after turn, faster and faster, and gone. */
const TURNS = 2.25;
const whirled = (t: number): Partial<Pose> => {
  // It ends in front of him, on its way ahead.
  const a = 2 * PI * TURNS * (0.35 * t + 0.65 * t * t) - 2 * PI * TURNS;
  return {
    lift: -0.05, hips: [-5 + 4 * cos(a), 5 * sin(a), 6 * sin(a)], chest: [-11 + 5 * cos(a), 7 * sin(a), 8 * sin(a) - 6], head: [8, 0, 4], foot_r: [-0.25, 0.2, 0], foot_l: [0.24, -0.24, 0],
    hand_r: [-0.2 + 0.09 * sin(a), 0.02 - 0.09 * cos(a), 1.72], hand_l: [0.52, -0.34, 1.02], elbow_r: [-1, 0.3, 0.3], elbow_l: [1, 0.4, 0.1], way: [sin(a), -cos(a), 0.12], hem: [0, 0.06, 0],
  };
};
const LET: Partial<Pose> = {
  lift: -0.17, sway: [0, -0.16, 0], hips: [15, 0, 16], chest: [20, 0, 24], head: [-22, 0, -30], foot_r: [-0.22, 0.34, 0], foot_l: [0.2, -0.36, 0], toes: [30, 0, 0],
  hand_r: [-0.12, -0.78, 1.16], hand_l: [0.44, 0.16, 0.9], elbow_r: [-0.9, 0.3, -0.4], elbow_l: [1, 0.6, 0], way: [0, -1, 0.02], hem: [0, 0.14, 0],
};
/** Hand over hand it comes back. */
const HAUL: Partial<Pose> = {
  lift: -0.12, sway: [0, 0.12, 0], hips: [-6, 0, -14], chest: [-12, 0, -20], head: [12, 0, 26], foot_r: [-0.24, 0.2, 0], foot_l: [0.22, -0.36, 0], toes: [0, -10, 0],
  hand_r: [-0.38, -0.12, 0.96], hand_l: [0.02, -0.6, 1.04], elbow_r: [-1, 0.9, 0], elbow_l: [0.9, 0.2, -0.4], way: [0, -1, 0], hem: [0, 0.04, 0],
};

interface Load {
  rope: Rope;
  away: boolean;
}
const loads = owned<Load>(() => {
  const g = SIZE * PIECE;
  return { rope: new Rope([g, g, g, g, SIZE * ANCHOR], { fall: 28, air: 0.7, heavy: 14, holds: 0.04 }), away: false };
});
const held = fresh();

export const drowned: Breed = {
  size: SIZE,
  built: { hipz: 0.87, thigh: 0.415, shin: 0.415, neck: 0.345, sh: 0.262, hip: 0.128 },
  bearing: { ...DEAD, long: 0.74, high: 0.55, wide: 1.5, limp: 0.02, drag: 0.45, odd: 0.6, looks: 30, quick: 4, soft: 1.15, ends: 'whole', style: ['lurch', 'heavyJog', 'heavySprint'] },
  pose(d): Pose {
    const breath = d.what === 'stand' ? sin((d.t ?? 0) * 1.5) : 0;
    const stand = P({ ...STAND, chest: [-5 + 1.4 * breath, 0, -4], hand_r: [-0.5, 0.06, 0.72 + 0.01 * breath], hand_l: [0.52, -0.1, 0.72 + 0.012 * breath] });
    if (d.what === 'walk') {
      const a = 2 * PI * d.step;
      const [s, c] = [sin(a), cos(a)];
      const fast = clamp((d.fast - 1) / 0.6);
      // The deck heels over, and he with it: the whole weight goes over the leg that stands.
      return P({
        ...STAND, lift: -0.05 - 0.022 * cos(2 * a), sway: [-0.055 * s, 0, 0], hips: [-2 + 6 * fast, 9 * s, 7 * c], chest: [-3 + 9 * fast, -13 * s, -9 * c], head: [8 - 8 * fast, 9 * s, 5 * c],
        hand_r: [-0.52 - 0.03 * s, 0.1 + 0.05 * c, 0.74 - 0.05 * s], hand_l: [0.56 - 0.05 * s, -0.12 - 0.15 * c, 0.8 + 0.07 * s], hem: [0.05 * s, 0.08, 0],
      });
    }
    if (d.what === 'wind' && d.mode === 1) {
      const k = ease(0, 1, d.t * 5);
      return k < 1 ? mixPose(stand, P({ ...whirled(d.t), more: [9, k, 0] }), k) : P({ ...whirled(d.t), more: [9, 1, 0] });
    }
    if (d.what === 'hit' && d.mode === 1) {
      const out = mixPose(P({ ...whirled(1), more: [9, 1, 0] }), P({ ...LET, more: [9, 1, 0] }), ease(0, 1, d.t * 5));
      return mixPose(out, P({ ...HAUL, more: [9, 0.6, 0] }), ease(0, 1, (d.t - 0.5) / 0.4));
    }
    if (d.what === 'wind' || d.what === 'hit') {
      // From behind him, low, all the way round.
      const k = d.what === 'wind' ? 0.1 * ease(0, 1, (d.t - 0.86) / 0.14) : 0.1 + 0.9 * struck(d.t, 0.2, 0.42, 0.62);
      const to = P({ ...round(BACK + (OVER - BACK) * k, clamp(k)), more: [9, 1, 0] });
      return d.what === 'wind' ? mixPose(stand, to, ease(0, 1, d.t * 1.7)) : to;
    }
    if (d.what === 'sleep') return { ...bent(stand, d), chest: [16, 3, -4], head: [30, 8, 0], hand_r: [-0.44, -0.12, 0.62], hand_l: [0.46, -0.2, 0.64] };
    if (d.what === 'broken') return { ...bent(stand, d), hips: [18, 0, 6], hand_r: [-0.5, -0.4, 0.16], hand_l: [0.46, -0.52, 0.18], more: [9, 0, 0] };
    return bent(stand, d);
  },
  after(m, f, dt) {
    const o = loads(m);
    const { rope } = o;
    // While it flies there is nothing in his hand but the end of the chain.
    const away = f.act === 'hit' && f.mode === 1;
    if (away) {
      o.away = true;
      const hand = jointOf(m, 'hand_r');
      // stage/habits.ts draws what is in the air, from here on.
      flightOf(f).fist = toWorld(stood(m), spotOf(hand, 0, -0.02, -0.07));
      for (const j of CHAIN) {
        const q = jointOf(m, j);
        q.fill(0);
        [q[0], q[5], q[10], q[3], q[7], q[11]] = [1e-4, 1e-4, 1e-4, hand[3]!, hand[7]!, hand[11]!];
      }
      return;
    }
    const w = stood(m);
    const { grown } = m.frame;
    if (o.away) {
      // Back it is, and on the ground in front of him.
      o.away = false;
      rope.lose();
      const [from, { ring }] = [toWorld(w, spotOf(jointOf(m, 'hand_r'), 0, -0.02, -0.07)), flightOf(f)];
      // There where it was a moment ago.
      const l = ring ? Math.hypot(ring[0] - from[0], ring[1] - from[1], ring[2] - from[2]) : 0;
      const way: V = ring && l > 0.1 ? [(ring[0] - from[0]) / l, (ring[1] - from[1]) / l, (ring[2] - from[2]) / l] : toWorld(w, [-0.35, -0.28, 0.9], true);
      rope.step(0, from, { way, firm: 9, floor: m.y, thick: 0.045 * grown, props: 0.19 * grown });
    }
    turnedAs(m.pose, HELD, [0, 0, 0], 1, held);
    const firm = clamp(m.pose[DRAWN]!);
    const way = toWorld(w, [held[1]!, held[5]!, held[9]!], true);
    rope.step(dt, toWorld(w, spotOf(jointOf(m, 'hand_r'), 0, -0.02, -0.07)), {
      way, firm: 26 * firm * firm, air: firm < 0.2 ? 5 : undefined, floor: f.grounded ? m.y : undefined, thick: 0.045 * grown, props: 0.19 * grown, legs: firm < 0.3 ? { x: m.x, z: m.z, r: 0.2 * grown } : undefined,
    });
    // The arms of the anchor lie flat when it is dragged, and stand across the way it flies.
    const side: V = [1, 0, 0];
    for (let i = 0; i < 4; i++) rope.piecesOf(w, i, side, grown, jointOf(m, CHAIN[i]!));
    const anchor = jointOf(m, 't5');
    const [a, b] = [rope.point(4), rope.point(5)];
    const lies = toFigure(w, [b[0] - a[0], 0, b[2] - a[2]], true);
    const l = Math.hypot(lies[0], lies[2]);
    if (l > 0.1) {
      const s = (lies[2] * anchor[0]! - lies[0] * anchor[8]! < 0 ? -1 : 1) / l;
      [side[0], side[2]] = [lies[2] * s, -lies[0] * s];
    }
    rope.piecesOf(w, 4, side, grown, anchor);
  },
};

