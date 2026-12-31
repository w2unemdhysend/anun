import type { Pose } from '../stage/poses';

/**
 * A pose as one row of numbers, so that it can be mixed without making anything new. What is held is a turn (four numbers) here
 * and not two directions: between two directions that are opposite there is no middle, between two turns there is.
 */
export const LIFT = 0;
export const UP = 1;
export const TILT = 2;
export const SWAY = 5;
export const HIPS = 8;
export const CHEST = 11;
export const HEAD = 14;
export const HAND_R = 17;
export const HAND_L = 20;
export const FOOT_R = 23;
export const FOOT_L = 26;
export const TOES = 29;
export const ELBOW_R = 31;
export const ELBOW_L = 34;
export const WIND = 37;
export const HEM = 39;
export const AT = 41;
/** How the weapon is turned, and the bow. */
export const HELD = 44;
export const BOW = 48;
/** How firmly the left hand holds the weapon, 0 to 1, and where along it. */
export const HOLD = 52;
export const GRIP = 53;
/** How far the string is drawn, or how far what hangs in the air around somebody has turned. */
export const DRAWN = 54;
/** The arrow is on the string. */
export const NOCKED = 55;
/** How far each foot is turned against its hip, degrees. */
export const HEELS = 56;
/** How high over the feet the point is about which the whole figure turns: the belly in a roll, the ground in a fall. */
export const MIDDLE = 58;
/** How flat a hand that holds nothing lies on what is under it (over an edge, on the ground), and how much what is held hangs on the back. */
export const PALM = 59;
export const BACK = 60;
export const LONG = 61;
export type Row = Float32Array;
export const row = (): Row => new Float32Array(LONG);
/** In a pose that is written down: the left hand is free. */
export const FREE = 9;
const SOMEWHERE = -0.2;

const TRIPLES = [['tilt', TILT], ['sway', SWAY], ['hips', HIPS], ['chest', CHEST], ['head', HEAD], ['hand_r', HAND_R], ['hand_l', HAND_L], ['foot_r', FOOT_R], ['foot_l', FOOT_L], ['elbow_r', ELBOW_R], ['elbow_l', ELBOW_L], ['at', AT]] as const;

/** The turn that lays +z along `way` and lets -y look to `front`. */
export function turnOf(way: readonly number[], front: readonly number[], out: Row, o: number): void {
  let [zx, zy, zz] = [way[0]!, way[1]!, way[2]!];
  let l = Math.hypot(zx, zy, zz) || 1;
  [zx, zy, zz] = [zx / l, zy / l, zz / l];
  const d = front[0]! * zx + front[1]! * zy + front[2]! * zz;
  let [yx, yy, yz] = [-(front[0]! - zx * d), -(front[1]! - zy * d), -(front[2]! - zz * d)];
  l = Math.hypot(yx, yy, yz);
  if (l < 1e-3) {
    [yx, yy, yz] = Math.abs(zz) < 0.9 ? [-zx * zz, -zy * zz, 1 - zz * zz] : [-zx * zy, 1 - zy * zy, -zz * zy];
    l = Math.hypot(yx, yy, yz);
  }
  [yx, yy, yz] = [yx / l, yy / l, yz / l];
  const [xx, xy, xz] = [yy * zz - yz * zy, yz * zx - yx * zz, yx * zy - yy * zx];
  const t = xx + yy + zz;
  let [x, y, z, w] = [0, 0, 0, 1];
  if (t > 0) {
    const s = Math.sqrt(t + 1) * 2;
    [x, y, z, w] = [(yz - zy) / s, (zx - xz) / s, (xy - yx) / s, s / 4];
  } else if (xx > yy && xx > zz) {
    const s = Math.sqrt(1 + xx - yy - zz) * 2;
    [x, y, z, w] = [s / 4, (yx + xy) / s, (zx + xz) / s, (yz - zy) / s];
  } else if (yy > zz) {
    const s = Math.sqrt(1 + yy - xx - zz) * 2;
    [x, y, z, w] = [(yx + xy) / s, s / 4, (zy + yz) / s, (zx - xz) / s];
  } else {
    const s = Math.sqrt(1 + zz - xx - yy) * 2;
    [x, y, z, w] = [(zx + xz) / s, (zy + yz) / s, s / 4, (xy - yx) / s];
  }
  out[o] = x;
  out[o + 1] = y;
  out[o + 2] = z;
  out[o + 3] = w;
}

export function pack(p: Pose, out: Row = row()): Row {
  out[LIFT] = p.lift;
  out[UP] = p.up;
  for (const [k, o] of TRIPLES) for (let i = 0; i < 3; i++) out[o + i] = p[k][i]!;
  out[TOES] = p.toes[0];
  out[TOES + 1] = p.toes[1];
  out[WIND] = p.wind[0];
  out[WIND + 1] = p.wind[1];
  out[HEM] = p.hem[0];
  out[HEM + 1] = p.hem[1];
  turnOf(p.way, p.front, out, HELD);
  turnOf(p.way2, p.front2, out, BOW);
  const free = p.more[0] === FREE;
  out[HOLD] = free ? 0 : 1;
  out[GRIP] = free ? SOMEWHERE : p.more[0];
  out[DRAWN] = p.more[1];
  out[NOCKED] = p.more[2];
  out[MIDDLE] = p.aux[2] || (p.up < 0 && p.tilt[0] !== 0 ? 0.9 : 0);
  out[PALM] = p.aux[0];
  out[BACK] = p.aux[1];
  return out;
}

/** The same turn can be written with either sign. Takes the one that is nearer to `like`. `speed`: how fast `a` changes, which turns over with it. */
export function nearer(a: Row, like: Row, ao = 0, lo = 0, speed: Row | null = null): void {
  for (const q of [HELD, BOW]) {
    let d = 0;
    for (let i = 0; i < 4; i++) d += a[ao + q + i]! * like[lo + q + i]!;
    if (d >= 0) continue;
    for (let i = 0; i < 4; i++) {
      a[ao + q + i] = -a[ao + q + i]!;
      if (speed) speed[ao + q + i] = -speed[ao + q + i]!;
    }
  }
}
/** Turns have length one, or they are not turns. */
export function whole(a: Row): void {
  for (let q = HELD; q <= BOW; q += 4) {
    const l = Math.sqrt(a[q]! ** 2 + a[q + 1]! ** 2 + a[q + 2]! ** 2 + a[q + 3]! ** 2);
    if (l < 1e-4) {
      a[q + 3] = 1;
      continue;
    }
    for (let i = 0; i < 4; i++) a[q + i] = a[q + i]! / l;
  }
}
/**
 * a goes `t` of the way to b, channels from `from` up to `to`. The turns in b may get the other sign (they stay the same turns): half way between
 * two signs there is no turn at all, and the weapon tumbles.
 */
export function toward(a: Row, b: Row, t: number, from = 0, to = LONG): void {
  if (from <= HELD && to > HELD) nearer(b, a);
  for (let i = from; i < to; i++) a[i] = a[i]! + (b[i]! - a[i]!) * t;
}
