import type { Doing } from '../../stage/poses';
import { bent, ease, max, mixPose, P, PI, sin, cos, type Pose, type V3 } from '../../stage/posing';
import { stretch } from './limbs';
import { DEAD, type Breed } from './types';

/*
 * Roots, briar and thorns grown into the shape of somebody. It pulls every foot out of the ground and plants it again, sways like a
 * tree over the one that stands, and its arms grow longer when it strikes. Built by scripts/vatra/giants/thorn.py on the same numbers.
 */
const SIZE = 1.1;
const built = { hip: 0.105, hipz: 0.95, thigh: 0.46, shin: 0.45, waist: 0.22, neck: 0.36, sh: 0.215, shz: 0.285, ua: 0.335, fa: 0.345 };

const stand = P({
  lift: -0.05, sway: [0.01, 0, 0], hips: [4, 1, 7], chest: [15, 3, -7], head: [4, 9, 3], foot_r: [-0.19, 0.09, 0], foot_l: [0.17, -0.12, 0],
  hand_r: [-0.42, -0.3, 0.76], hand_l: [0.42, -0.1, 0.64], elbow_r: [-0.9, 0.55, 0], elbow_l: [0.9, 0.6, 0],
});

function walk(step: number, fast: number): Pose {
  const a = 2 * PI * step;
  const [s, c] = [sin(a), cos(a)];
  // The weight goes over slowly and stays there: only the trunk moves, then the foot comes loose all at once.
  const over = s * (1.35 - 0.35 * s * s);
  const k = max(0, fast - 1);
  return P({
    foot_r: [-0.17, -0.3 * c, 0.15 * max(0, s)], foot_l: [0.17, 0.3 * c, 0.15 * max(0, -s)], toes: [22 * max(0, s), 22 * max(0, -s), 0],
    lift: -0.055 - 0.022 * cos(2 * a), sway: [0.045 * over, 0, 0], hips: [6 + 6 * k, 5 * over, 8 * c], chest: [15 + 8 * k, -9 * over, -9 * c], head: [2 - 8 * k, 8 * over, 5 * c],
    hand_r: [-0.42 - 0.03 * over, -0.24 + 0.17 * c, 0.76 + 0.05 * s], hand_l: [0.42 - 0.03 * over, -0.2 - 0.17 * c, 0.72 - 0.05 * s], elbow_r: [-0.9, 0.6, 0], elbow_l: [0.9, 0.6, 0], hem: [0.03 * over, 0.05, 0],
  });
}

/** The right arm wound up behind the head like a whip, and drawn through from one side to the other. */
const coiled = P({
  lift: -0.1, sway: [-0.05, 0.05, 0], hips: [2, -3, -24], chest: [4, -8, -44], head: [8, 6, 58], foot_r: [-0.24, 0.22, 0], foot_l: [0.2, -0.2, 0], toes: [6, 0, 0],
  hand_r: [-0.56, 0.34, 1.5], hand_l: [0.36, -0.42, 1.06], elbow_r: [-1, 0.2, 0.5], elbow_l: [0.9, 0.3, -0.5],
});
const lashes = P({
  lift: -0.12, sway: [0.03, -0.07, 0], hips: [12, 2, 16], chest: [20, 4, 22], head: [-14, 0, -28], foot_r: [-0.22, 0.24, 0], foot_l: [0.22, -0.3, 0], toes: [30, 0, 0],
  hand_r: [-0.14, -0.82, 1.17], hand_l: [0.56, 0.06, 0.92], elbow_r: [-0.9, 0, 0.12], elbow_l: [0.9, 0.5, 0],
});
const after: Pose = { ...lashes, hips: [13, 3, 26], chest: [22, 6, 42], head: [-12, 0, -52], hand_r: [0.34, -0.62, 1.06], elbow_r: [-0.7, -0.3, 0.1] };

/** Down on its feet, both arms up to the elbows in the ground. */
const gathers = P({
  lift: 0, hips: [-4, 0, 0], chest: [-10, 0, 0], head: [-12, 0, 0], foot_r: [-0.22, 0.04, 0], foot_l: [0.22, -0.04, 0],
  hand_r: [-0.4, -0.3, 1.62], hand_l: [0.4, -0.3, 1.62], elbow_r: [-1, 0.3, 0.2], elbow_l: [1, 0.3, 0.2],
});
const rooted = P({
  lift: -0.34, sway: [0, 0.12, 0], hips: [34, 0, 0], chest: [40, 0, 0], head: [-26, 0, 0], foot_r: [-0.26, 0.12, 0], foot_l: [0.26, -0.02, 0], toes: [0, 0, 0],
  hand_r: [-0.2, -0.5, 0.06], hand_l: [0.2, -0.5, 0.06], elbow_r: [-1, 0.2, 0.3], elbow_l: [1, 0.2, 0.3], hem: [0, 0.18, 0],
});

function through(t: number, steps: readonly (readonly [number, Pose])[]): Pose {
  let i = 0;
  while (i < steps.length - 2 && t > steps[i + 1]![0]) i++;
  const [[a, p], [b, q]] = [steps[i]!, steps[i + 1]!];
  return mixPose(p, q, ease(0, 1, (t - a) / (b - a)));
}

function pose(d: Doing): Pose {
  if (d.what === 'walk') return walk(d.step, d.fast);
  if (d.what === 'wind') {
    if (d.mode === 1) {
      // Deeper with every push.
      const pushes = max(0, (d.t - 0.5) / 0.5);
      const p = through(d.t, [[0, stand], [0.3, gathers], [0.5, rooted], [1, rooted]]);
      const down = 0.05 * sin(PI * pushes * 3) ** 2 * (1 - 0.5 * pushes);
      return { ...p, lift: p.lift - down, chest: [p.chest[0] + 60 * down, 7 * sin(PI * pushes * 3) * (1 - pushes), 0] };
    }
    return through(d.t, [[0, stand], [0.55, coiled], [1, { ...coiled, hips: [0, -3, -29], chest: [0, -9, -52], hand_r: [-0.46, 0.44, 1.5] }]]);
  }
  if (d.what === 'hit') {
    if (d.mode === 1) return { ...rooted, chest: [40 + 2.5 * sin(d.t * 26) * (1 - d.t), 2.5 * sin(d.t * 37) * (1 - d.t), 0], head: [-26 - 14 * ease(0, 1, d.t * 3), 0, 0], lift: -0.34 - 0.02 * sin(PI * d.t) };
    return through(d.t, [[0, { ...coiled, hips: [0, -3, -29], chest: [0, -9, -52], hand_r: [-0.46, 0.44, 1.5] }], [0.34, lashes], [0.7, after], [1, { ...after, chest: [20, 5, 38] }]]);
  }
  if (d.what === 'sleep') {
    // Nobody would take it for more than a bush.
    const low: V3 = [30, 0, 0];
    return { ...stand, lift: -0.4, hips: low, chest: [46, 0, 0], head: [34, 0, 0], hand_r: [-0.24, -0.42, 0.12], hand_l: [0.24, -0.42, 0.12], foot_r: [-0.2, 0.16, 0], foot_l: [0.2, 0, 0], hem: [0, 0.14, 0] };
  }
  return bent(stand, d);
}

export const thorn: Breed = {
  size: SIZE,
  built,
  bearing: { ...DEAD, long: 0.78, high: 1.7, wide: 1.25, limp: 0.02, odd: 0.7, looks: 44, quick: 5, soft: 0.8, ends: 'whole' },
  pose,
  after(m, f) {
    const t = f.t / max(0.01, f.long);
    const j = m.joints;
    const [ua, fa] = [built.ua * SIZE, built.fa * SIZE];
    if (f.broken > 0) return;
    if (f.mode === 0 && (f.act === 'hit' || f.act === 'rest')) {
      // The arm shoots out while it goes round, as far as the rules say it strikes, and shrinks again.
      const k = f.act === 'hit' ? ease(0, 1, t / 0.52) : 1 - ease(0, 1, t / 0.45);
      stretch(j, 'r', 1 + 4.1 * k, ua, fa);
    } else if (f.mode === 1 && (f.act === 'wind' || f.act === 'hit' || f.act === 'rest')) {
      const k = f.act === 'wind' ? ease(0, 1, (t - 0.42) / 0.5) : f.act === 'hit' ? 1 : 1 - ease(0, 1, t / 0.3);
      stretch(j, 'r', 1 + 0.9 * k, ua, fa);
      stretch(j, 'l', 1 + 0.9 * k, ua, fa);
    }
  },
};
