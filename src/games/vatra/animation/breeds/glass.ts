import { deepOf } from '../../realm/kinds';
import type { Foe } from '../../realm/types';
import type { Doing, Joint } from '../../stage/poses';
import { bent, clamp, ease, max, min, mixPose, P, PI, sin, cos, type Pose } from '../../stage/posing';
import type { Mover } from '../mover';
import { DEAD, type Breed } from './types';

/*
 * Splinters of a dark crystal around a dim light. It hangs a hand above the ground and only its points touch it; with every step its
 * pieces drift apart and close up again, it folds into its own light before it is gone, and unfolds where it comes back.
 * Built by scripts/vatra/giants/glass.py on the same numbers.
 */
const SIZE = 1.08;
const built = { hip: 0.088, hipz: 0.985, thigh: 0.475, shin: 0.485, waist: 0.205, neck: 0.355, sh: 0.205, shz: 0.29, ua: 0.31, fa: 0.315 };

const TIPS = { toes: [38, 44, 0] as const, elbow_r: [-0.8, 0.8, -0.2] as const, elbow_l: [0.8, 0.8, -0.2] as const };

/** Two long, slow strides that never quite come down. */
function glide(step: number, fast: number): Pose {
  const a = 2 * PI * step;
  const [s, c] = [sin(a), cos(a)];
  const k = clamp(fast - 1);
  return P({
    ...TIPS, up: 0, lift: 0.055 + 0.022 * cos(2 * a), sway: [0.018 * s, 0, 0], hips: [6 + 8 * k, 3 * s, 7 * c], chest: [5 + 6 * k, -4 * s, -9 * c], head: [-4 - 10 * k, 3 * s, 4 * c],
    foot_r: [-0.085, 0.05 - 0.2 * c, 0.1 + 0.09 * max(0, s)], foot_l: [0.085, 0.05 + 0.2 * c, 0.1 + 0.09 * max(0, -s)], toes: [38 + 16 * s, 38 - 16 * s, 0],
    hand_r: [-0.37 - 0.02 * s, -0.12 + 0.13 * c, 0.93 + 0.03 * s], hand_l: [0.37 - 0.02 * s, -0.12 - 0.13 * c, 0.93 - 0.03 * s], hem: [0.03 * s, 0.1 + 0.16 * k, 0], wind: [0, 0.08, 0],
  });
}
const stand = glide(0.12, 0);

/** Both arms drawn in across the breast, all of it narrow; then thrown open. */
const closed = P({
  ...TIPS, lift: 0.02, sway: [0, 0.05, 0], hips: [2, 0, -16], chest: [10, 0, -26], head: [16, 0, 34], foot_r: [-0.06, 0.14, 0.1], foot_l: [0.05, -0.1, 0.16],
  hand_r: [0.16, -0.26, 1.42], hand_l: [-0.16, -0.32, 1.3], elbow_r: [-0.7, -0.5, -0.5], elbow_l: [0.7, -0.5, -0.5], hem: [0, -0.04, 0],
});
const flung = P({
  ...TIPS, lift: 0.08, sway: [0, -0.1, 0], hips: [14, 0, 14], chest: [12, 0, 18], head: [-20, 0, -26], foot_r: [-0.12, 0.34, 0.12], foot_l: [0.1, -0.14, 0.05],
  hand_r: [-0.46, -0.56, 1.3], hand_l: [0.62, -0.22, 1.22], elbow_r: [-0.9, 0.2, -0.4], elbow_l: [0.9, 0.3, -0.4], hem: [0, 0.26, 0], wind: [0, 0.2, 0],
});
/** Folded up like a letter. */
const folded = P({
  ...TIPS, lift: 0.02, hips: [28, 0, 0], chest: [38, 0, 0], head: [30, 0, 0], foot_r: [-0.05, 0.1, 0.42], foot_l: [0.05, 0.0, 0.5], toes: [60, 60, 0],
  hand_r: [0.12, -0.24, 1.0], hand_l: [-0.12, -0.28, 0.94], elbow_r: [-0.8, -0.3, -0.5], elbow_l: [0.8, -0.3, -0.5],
});

function pose(d: Doing): Pose {
  if (d.what === 'walk') return glide(d.step, d.fast);
  if (d.what === 'wind') {
    if (d.mode === 1) return mixPose(stand, folded, ease(0, 1, d.t * 1.5));
    return mixPose(stand, closed, ease(0, 1, d.t * 1.4));
  }
  if (d.what === 'hit') {
    if (d.mode === 1) return mixPose(folded, stand, ease(0, 1, d.t * 1.15));
    return d.t < 0.4 ? mixPose(closed, flung, ease(0, 1, d.t / 0.4)) : mixPose(flung, { ...flung, chest: [14, 0, 24], hand_r: [-0.5, -0.5, 1.2], hand_l: [0.66, -0.12, 1.14] }, ease(0, 1, (d.t - 0.4) / 0.6));
  }
  if (d.what === 'sleep') return { ...folded, lift: -0.42, foot_r: [-0.1, -0.02, 0.02], foot_l: [0.1, -0.12, 0.02], toes: [10, 10, 0] };
  if (d.what === 'broken') return bent(stand, d);
  return bent(stand, d);
}

/**
 * The pieces: which joint carries them, how far under it (along the limb) their middle is, metres, how far they drift, and which way they
 * go by themselves: to the side and backwards.
 */
const PIECES: readonly (readonly [Joint, number, number, number, number])[] = [
  ['hips', 0, 0.018, 0, 0.2], ['waist', -0.15, 0.02, 0, -0.4], ['chest', -0.14, 0.012, 0, 0.5], ['neck', -0.33, 0.045, 0.2, 0.6], ['head', -0.13, 0.04, 0, 0.3],
  ['pad_r', -0.05, 0.05, -0.6, 0.1], ['pad_l', -0.05, 0.05, 0.6, 0.1], ['arm_r', 0.16, 0.045, -1, 0.2], ['arm_l', 0.16, 0.045, 1, 0.2], ['sleeve_r', 0.43, 0.075, -1, 0.5], ['sleeve_l', 0.43, 0.075, 1, 0.5],
  ['fore_r', 0.14, 0.05, -0.8, 0.4], ['fore_l', 0.14, 0.05, 0.8, 0.4], ['hand_r', 0.1, 0.06, -0.8, -0.4], ['hand_l', 0.1, 0.06, 0.8, -0.4], ['robe', 0.4, 0.05, 0, 1], ['thigh_r', 0.2, 0.035, -0.7, 0.2], ['thigh_l', 0.2, 0.035, 0.7, 0.2],
  ['knee_r', 0.47, 0.045, -0.3, -1], ['knee_l', 0.47, 0.045, 0.3, -1], ['shin_r', 0.24, 0.032, -0.5, 0.3], ['shin_l', 0.24, 0.032, 0.5, 0.3], ['foot_r', 0.03, 0.05, -0.2, 0.3], ['foot_l', 0.03, 0.05, 0.2, 0.3],
];
/** Where the light is, in the space of the figure: all of it folds in there. */
const CORE = 1.33 * SIZE;

function after(m: Mover, f: Foe): void {
  // Whoever sleeps is not worked out again, and its pieces lie as they lie.
  if (f.act === 'sleep') return;
  const t = f.t / max(0.01, f.long);
  const deep = deepOf(f);
  const shot = f.mode === 0 && f.broken <= 0;
  const pace = min(1, m.speed / 2.4);
  const [clock, phase] = [m.time, (m.kind === 'glass' ? m.phase : 0) * 4 * PI];
  /** How far open it is: 0 the pieces are as close as they were built, 1 as far apart as in a step. */
  let open = 0.45 + 0.3 * sin(clock * 1.3) + pace * (0.35 - 0.55 * cos(phase));
  if (shot && f.act === 'wind') open += (-0.55 - open) * ease(0, 1, t * 1.6) + 0.25 * max(0, t - 0.6) * sin(clock * 60);
  else if (shot && f.act === 'hit') open = -0.55 + 3.6 * ease(0, 1, t / 0.35) - 0.9 * ease(0, 1, (t - 0.35) / 0.65);
  else if (shot && f.act === 'rest') open += (2.15 - open) * (1 - ease(0, 1, t / 0.55));
  const low = f.broken > 0 ? 1 : 0;
  if (low) open = 1.6 + 0.35 * sin(clock * 2.4);
  // The whole of it leans the way it goes, and trails its points.
  const go = { f: 0, l: 0 };
  if (m.speed > 0.05) m.local(go);
  const [lx, lz] = [clamp((go.l * 0.05 + 1) / 2) * 2 - 1, clamp((go.f * 0.062 + 1) / 2) * 2 - 1];
  for (let i = 0; i < PIECES.length; i++) {
    const [name, along, far, side, back] = PIECES[i]!;
    const j = m.joints[name];
    if (!j) continue;
    const [x, y, z] = [j[3]! - j[1]! * along, j[7]! - j[5]! * along, j[11]! - j[9]! * along];
    const own = i * 2.4 + m.own[i % 24]! * 2;
    const drift = far * open * (1 + 0.45 * sin(clock * 1.7 + own));
    const up = y / SIZE - 1;
    let dx = side * drift + 0.012 * sin(clock * 1.1 + own);
    let dy = (up > 0 ? 0.7 : -0.25) * drift * (0.4 + Math.abs(up)) + 0.014 * sin(clock * 1.9 + own * 1.7);
    let dz = -back * drift + 0.012 * cos(clock * 1.3 + own);
    // Turned a little about an axis of its own.
    let turn = open * 0.13 * sin(clock * 1.2 + own * 1.3);
    if (low) {
      dy -= min(0.3, max(0, y - 0.1) * 0.22) * (0.6 + 0.4 * sin(own));
      turn += 0.38 * sin(own * 2.1);
    }
    dx += lx * y * 0.5;
    dz += lz * y * 0.5 - 0.06 * pace;
    if (deep > 0) {
      // Into the light, each on its own way round.
      const k = deep * deep;
      dx += (0 - x - dx) * k + 0.5 * sin(PI * deep) * (z * 0.9 + 0.12 * sin(own));
      dy += (CORE - y - dy) * k;
      dz += (0 - z - dz) * k - 0.5 * sin(PI * deep) * (x * 0.9 + 0.12 * cos(own));
      turn += deep * 2.6 * (i % 2 ? 1 : -1);
    }
    spin(j, x, y, z, i % 3, turn, deep >= 1 ? 0 : 1 - deep * deep * 0.94);
    j[3] = j[3]! + dx;
    j[7] = j[7]! + dy;
    j[11] = j[11]! + dz;
  }
}

/** Turns a joint about the point (x, y, z), around one of the three axes, and makes it `size` times as large. */
function spin(j: number[], x: number, y: number, z: number, axis: number, turn: number, size: number): void {
  const [c, s] = [cos(turn) * size, sin(turn) * size];
  const at = [x, y, z];
  const [a, b, e] = [axis * 4, ((axis + 1) % 3) * 4, ((axis + 2) % 3) * 4];
  for (let q = 0; q < 4; q++) {
    const own = q === 3 ? 1 : 0;
    const [u, v, w] = [j[a + q]! - own * at[a / 4]!, j[b + q]! - own * at[b / 4]!, j[e + q]! - own * at[e / 4]!];
    j[a + q] = u * size + own * at[a / 4]!;
    j[b + q] = v * c - w * s + own * at[b / 4]!;
    j[e + q] = v * s + w * c + own * at[e / 4]!;
  }
}

export const glass: Breed = {
  size: SIZE,
  built,
  bearing: { ...DEAD, floats: true, odd: 0.4, looks: 70, quick: 10, soft: 1.2, ends: 'apart' },
  pose,
  after,
};
