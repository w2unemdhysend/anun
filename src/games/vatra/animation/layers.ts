import type { ClassId } from '../player/classes';
import { AT, BOW, CHEST, DRAWN, HAND_L, HAND_R, HEAD, HELD, HIPS, LIFT, SWAY, type Row } from './pack';

/** What lies on top of a movement: breath, weight, aim, wounds. Each of them only adds, so they can all be there at once. */
const { sin, cos, PI, tanh } = Math;
const RAD = PI / 180;

/** Turns what is held around an axis of the figure (0 right, 1 back, 2 up), in degrees. */
export function twist(p: Row, q: number, axis: 0 | 1 | 2, deg: number): void {
  const [s, c] = [sin((deg * RAD) / 2), cos((deg * RAD) / 2)];
  const [x, y, z, w] = [p[q]!, p[q + 1]!, p[q + 2]!, p[q + 3]!];
  if (axis === 0) {
    p[q] = c * x + s * w;
    p[q + 1] = c * y - s * z;
    p[q + 2] = c * z + s * y;
    p[q + 3] = c * w - s * x;
  } else if (axis === 1) {
    p[q] = c * x + s * z;
    p[q + 1] = c * y + s * w;
    p[q + 2] = c * z - s * x;
    p[q + 3] = c * w - s * y;
  } else {
    p[q] = c * x - s * y;
    p[q + 1] = c * y + s * x;
    p[q + 2] = c * z + s * w;
    p[q + 3] = c * w - s * z;
  }
}

/** Air goes in and out. `deep` 0 to 1. */
export function breathe(p: Row, t: number, deep: number): void {
  const a = sin(t);
  // In is quicker than out.
  const b = (a + 0.28 * sin(2 * t)) * deep;
  p[CHEST] = p[CHEST]! - 1.5 * b;
  p[HEAD] = p[HEAD]! + 0.9 * b;
  p[LIFT] = p[LIFT]! + 0.0045 * b;
  for (const o of [AT, HAND_L, HAND_R]) {
    p[o + 2] = p[o + 2]! + 0.009 * b;
    p[o + 1] = p[o + 1]! - 0.004 * b;
  }
}

/** Whoever stands rests on one leg, and after a while on the other. The weapon goes along, late. */
export function shift(p: Row, t: number, much: number): void {
  const on = tanh(2.6 * sin(t * 0.62) + 0.7 * sin(t * 0.23)) * much;
  const late = tanh(2.6 * sin(t * 0.62 - 0.35) + 0.7 * sin(t * 0.23 - 0.13)) * much;
  p[SWAY] = p[SWAY]! + 0.034 * on;
  p[HIPS + 1] = p[HIPS + 1]! - 3.2 * on;
  p[HIPS + 2] = p[HIPS + 2]! + 2.4 * on;
  p[CHEST + 1] = p[CHEST + 1]! + 4.3 * on;
  p[CHEST + 2] = p[CHEST + 2]! - 1.6 * on;
  p[HEAD + 1] = p[HEAD + 1]! - 1.8 * on;
  p[HEAD + 2] = p[HEAD + 2]! + (4.5 * sin(t * 0.31 + 1.7) + 2.5 * sin(t * 0.83)) * much;
  p[LIFT] = p[LIFT]! - 0.006 * on * on;
  for (const o of [AT, HAND_L, HAND_R]) {
    p[o] = p[o]! + 0.026 * late;
    p[o + 2] = p[o + 2]! + 0.006 * sin(t * 1.24) * much;
  }
  twist(p, HELD, 1, 1.6 * late + 0.8 * sin(t * 1.1) * much);
  twist(p, HELD, 0, 1.3 * sin(t * 0.77 + 0.6) * much);
  twist(p, BOW, 1, 1.4 * late);
}

/** Up or down with everything that aims: the chest bends, and arms and weapon turn about the shoulders. Radians, up is more. */
export function aimed(p: Row, up: number, arms: number): void {
  const deg = -up / RAD;
  p[CHEST] = p[CHEST]! + deg * 0.42 * arms;
  p[HIPS] = p[HIPS]! + deg * 0.08 * arms;
  p[HEAD] = p[HEAD]! + deg * (0.62 - 0.2 * arms);
  if (arms < 0.01) return;
  const a = -up * arms;
  const [s, c] = [sin(a), cos(a)];
  const z0 = 1.38 + p[LIFT]!;
  for (const o of [AT, HAND_L, HAND_R]) {
    const [y, z] = [p[o + 1]!, p[o + 2]! - z0];
    p[o + 1] = y * c - z * s;
    p[o + 2] = z0 + y * s + z * c;
  }
  twist(p, HELD, 0, a / RAD);
  twist(p, BOW, 0, a / RAD);
}

/** Into a turn, and against what starts or stops the body. Metres a second and second: forward, and to the left. */
export function leaning(p: Row, ahead: number, left: number): void {
  const f = 15 * tanh(ahead / 17);
  const l = 13 * tanh(left / 17);
  p[HIPS] = p[HIPS]! + f * 0.6;
  p[CHEST] = p[CHEST]! + f * 0.5;
  p[HEAD] = p[HEAD]! - f * 0.7;
  p[HIPS + 1] = p[HIPS + 1]! + l * 0.7;
  p[CHEST + 1] = p[CHEST + 1]! + l * 0.35;
  p[HEAD + 1] = p[HEAD + 1]! - l * 0.75;
  p[SWAY] = p[SWAY]! + l * 0.0035;
  p[SWAY + 1] = p[SWAY + 1]! - f * 0.0035;
}

/** A wound: the body gives way in the direction of the blow. Ahead, to the left, and around itself: 1 is a hard blow. */
export function flinch(p: Row, ahead: number, left: number, round: number): void {
  p[HIPS] = p[HIPS]! + 9 * ahead;
  p[HIPS + 1] = p[HIPS + 1]! + 7 * left;
  p[HIPS + 2] = p[HIPS + 2]! + 8 * round;
  p[CHEST] = p[CHEST]! + 20 * ahead;
  p[CHEST + 1] = p[CHEST + 1]! + 15 * left;
  p[CHEST + 2] = p[CHEST + 2]! + 20 * round;
  p[HEAD] = p[HEAD]! - 14 * ahead;
  p[HEAD + 1] = p[HEAD + 1]! - 9 * left;
  p[HEAD + 2] = p[HEAD + 2]! - 12 * round;
  p[SWAY] = p[SWAY]! + 0.07 * left;
  p[SWAY + 1] = p[SWAY + 1]! - 0.09 * ahead;
  p[LIFT] = p[LIFT]! - 0.05 * Math.abs(ahead);
  for (const o of [AT, HAND_L, HAND_R]) {
    p[o] = p[o]! + 0.12 * left;
    p[o + 1] = p[o + 1]! - 0.16 * ahead;
    p[o + 2] = p[o + 2]! + 0.05 * ahead;
  }
}

/** The knees give under a weight that comes down, or stretch before a leap. Metres. */
export function sunk(p: Row, by: number): void {
  p[LIFT] = p[LIFT]! + by;
  if (by > 0) return;
  p[HIPS] = p[HIPS]! - by * 55;
  p[CHEST] = p[CHEST]! - by * 60;
  p[HEAD] = p[HEAD]! + by * 80;
  for (const o of [AT, HAND_L, HAND_R]) p[o + 2] = p[o + 2]! + by * 0.75;
}

/* ------------------------------------------------------------ what each class does when nobody looks */

/** Seconds a small gesture takes. */
export const GESTURE = 2.3;
/** Seconds between two of them, the least. */
export const GESTURES = 7.5;
const bump = (u: number): number => sin(PI * u) ** 2;
const wave = (u: number, n: number): number => sin(2 * PI * u * n) * bump(u);

/** `u` runs from 0 to 1. Every one of them begins and ends in nothing. `n`: each class has two. */
export function gesture(cls: ClassId, p: Row, u: number, n: number): void {
  const b = bump(u);
  const add = (o: number, v: number): void => {
    p[o] = p[o]! + v;
  };
  const hand = (o: number, x: number, y: number, z: number): void => {
    add(o, x);
    add(o + 1, y);
    add(o + 2, z);
  };
  if (n % 2) {
    // A look over the shoulder.
    const side = n % 4 === 1 ? 1 : -1;
    add(HEAD + 2, 38 * side * b);
    add(CHEST + 2, 9 * side * b);
    add(HEAD, -4 * b);
    return;
  }
  switch (cls) {
    case 'warrior':
      // He weighs the maul and rolls his shoulders.
      hand(AT, 0.03 * b, -0.07 * b, 0.1 * b + 0.03 * wave(u, 2));
      twist(p, HELD, 1, 14 * wave(u, 1));
      add(CHEST, -7 * b);
      add(CHEST + 1, 6 * wave(u, 1));
      add(HEAD + 1, 12 * wave(u, 1));
      return;
    case 'warlock':
      // Something moves in the open hand.
      hand(HAND_L, -0.08 * b, 0.05 * b, 0.12 * b + 0.025 * wave(u, 3));
      add(HAND_L, 0.04 * wave(u, 2));
      add(HEAD, 9 * b);
      add(HEAD + 2, 16 * b);
      return;
    case 'ranger':
      // The string is tried with one finger.
      hand(HAND_L, -0.1 * b, -0.02 * b, 0.12 * b);
      hand(HAND_R, 0.36 * b, -0.2 * b, 0.22 * b - 0.02 * wave(u, 4));
      twist(p, BOW, 1, -14 * b);
      add(HEAD, 12 * b);
      add(HEAD + 2, 18 * b);
      return;
    case 'cleric':
      // The head goes down, the staff up.
      hand(AT, 0.05 * b, -0.05 * b, 0.07 * b);
      hand(HAND_L, -0.26 * b, -0.02 * b, 0.12 * b);
      add(HEAD, 19 * b);
      add(CHEST, 6 * b);
      return;
    case 'gravimancer':
      add(DRAWN, 150 * u * u * (3 - 2 * u));
      hand(HAND_L, 0.06 * b, -0.18 * b, 0.26 * b + 0.03 * wave(u, 2));
      add(HEAD + 2, 14 * b);
      return;
    case 'reaper':
      // The shaft turns in the hands.
      twist(p, HELD, 2, 62 * wave(u, 0.5));
      twist(p, HELD, 0, 8 * b);
      hand(AT, 0.02 * b, -0.05 * b, -0.05 * b);
      add(HEAD + 1, -11 * b);
      add(HEAD, 7 * b);
      return;
    case 'weaver':
      // A sign is drawn into the air.
      hand(HAND_L, -0.1 * b + 0.11 * wave(u, 2), -0.2 * b, 0.26 * b + 0.1 * sin(4 * PI * u + PI / 2) * b);
      add(HEAD, -4 * b);
      add(HEAD + 2, 12 * b);
      return;
    case 'artificer':
      // A knock on the barrel, an ear on it.
      hand(AT, 0.02 * b, 0, 0.09 * b);
      twist(p, HELD, 0, -12 * b);
      hand(AT, 0, 0.012 * wave(u, 5), 0);
      add(HEAD + 1, 15 * b);
      add(HEAD, 8 * b);
  }
}
