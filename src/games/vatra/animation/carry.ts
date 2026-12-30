import { B_CHEST, B_ELBOW_L, B_ELBOW_R, B_HAND_L, B_HAND_R, B_HEAD, B_HIPS, B_LIFT, B_SWAY, BODY, type Gait } from './gaits';
import { AT, BOW, CHEST, ELBOW_L, ELBOW_R, HAND_L, HAND_R, HEAD, HELD, HIPS, HOLD, LIFT, SWAY, type Row } from './pack';
import type { Frame } from './skeleton';

/**
 * What the steps do to everything over the legs: hips that sink and turn, a chest that turns against them, arms that swing. It is written on top of
 * whatever pose somebody has, and what they hold goes along with the chest, so hands never leave it.
 */
const { sin, cos, PI, max, min, sqrt, asin } = Math;
const RAD = PI / 180;
/** The turn of the chest and where its joint is, nine and three numbers, before and after. */
const [was, is] = [new Float64Array(12), new Float64Array(12)];
const [h, c] = [new Float64Array(9), new Float64Array(9)];
const filmed = new Float32Array(BODY);

function spun(o: Float64Array, dx: number, dy: number, dz: number): void {
  const [ax, ay, az] = [dx * RAD, dy * RAD, dz * RAD];
  const sx = sin(ax), cx = cos(ax), sy = sin(ay), cy = cos(ay), sz = sin(az), cz = cos(az);
  o[0] = cz * cy; o[1] = cz * sy * sx - sz * cx; o[2] = cz * sy * cx + sz * sx;
  o[3] = sz * cy; o[4] = sz * sy * sx + cz * cx; o[5] = sz * sy * cx - cz * sx;
  o[6] = -sy; o[7] = cy * sx; o[8] = cy * cx;
}
/** Where the chest is in this pose: the same as in skeleton.ts. */
function chestOf(p: Row, f: Frame, o: Float64Array): void {
  spun(h, p[HIPS]!, p[HIPS + 1]!, p[HIPS + 2]!);
  spun(c, p[CHEST]!, p[CHEST + 1]!, p[CHEST + 2]!);
  for (let r = 0; r < 9; r += 3) {
    const x = h[r]!, y = h[r + 1]!, z = h[r + 2]!;
    o[r] = x * c[0]! + y * c[3]! + z * c[6]!;
    o[r + 1] = x * c[1]! + y * c[4]! + z * c[7]!;
    o[r + 2] = x * c[2]! + y * c[5]! + z * c[8]!;
  }
  o[9] = p[SWAY]! + h[2]! * f.size.waist;
  o[10] = p[SWAY + 1]! + h[5]! * f.size.waist;
  o[11] = f.size.hipz + p[LIFT]! + h[8]! * f.size.waist;
}
/** Remember how the chest is before something bends it. */
export const hold = (p: Row, f: Frame): void => chestOf(p, f, was);
const turned = (r: number, q: number): number => is[r]! * was[q]! + is[r + 1]! * was[q + 1]! + is[r + 2]! * was[q + 2]!;
const [PLACES, TURNS] = [[AT, HAND_L, HAND_R], [HELD, BOW]] as const;
/** Arms and what they hold go along with the chest since `hold`. `much`: 1 as if they were tied to it. */
export function along(p: Row, f: Frame, much = 1): void {
  chestOf(p, f, is);
  // How it has turned: is * was turned back.
  const t00 = turned(0, 0), t01 = turned(0, 3), t02 = turned(0, 6);
  const t10 = turned(3, 0), t11 = turned(3, 3), t12 = turned(3, 6);
  const t20 = turned(6, 0), t21 = turned(6, 3), t22 = turned(6, 6);
  for (const o of PLACES) {
    const [x, y, z] = [p[o]! - was[9]!, p[o + 1]! - was[10]!, p[o + 2]! - was[11]!];
    p[o] = p[o]! + (t00 * x + t01 * y + t02 * z + is[9]! - p[o]!) * much;
    p[o + 1] = p[o + 1]! + (t10 * x + t11 * y + t12 * z + is[10]! - p[o + 1]!) * much;
    p[o + 2] = p[o + 2]! + (t20 * x + t21 * y + t22 * z + is[11]! - p[o + 2]!) * much;
  }
  // These turns are small, so half of them is half of their numbers.
  const [x, y, z] = [(t21 - t12) / 2, (t02 - t20) / 2, (t10 - t01) / 2];
  const n = sqrt(x * x + y * y + z * z);
  if (n < 1e-6) return;
  const a = (asin(min(1, n)) * much) / 2;
  const k = sin(a) / n;
  const [qx, qy, qz, qw] = [x * k, y * k, z * k, cos(a)];
  for (const o of TURNS) {
    const [bx, by, bz, bw] = [p[o]!, p[o + 1]!, p[o + 2]!, p[o + 3]!];
    p[o] = qw * bx + qx * bw + qy * bz - qz * by;
    p[o + 1] = qw * by - qx * bz + qy * bw + qz * bx;
    p[o + 2] = qw * bz + qx * by - qy * bx + qz * bw;
    p[o + 3] = qw * bw - qx * bx - qy * by - qz * bz;
  }
}

export interface Carried {
  phase: number;
  /** How much of a walk it is, and how much the body rocks with it (1: as filmed). */
  much: number;
  sway: number;
  /** Degrees into the way it goes, which is `ahead` and `left` seen from the body, -1 to 1. */
  lean: number;
  ahead: number;
  left: number;
  /** How much an arm that holds nothing swings as filmed, and how much one that holds something. */
  free: number;
  bound: number;
}

/** `just`: `along` has been called right before, and nothing has moved the chest since. */
export function carry(p: Row, f: Frame, gait: Gait, o: Carried, just = false): void {
  const { much, ahead, left } = o;
  gait.body(o.phase, filmed);
  const k = much * o.sway;
  const lean = o.lean * much;
  const [l, s] = [lean * (ahead > 0 ? ahead : ahead * 0.35), lean * left * 0.6];
  if (just) was.set(is);
  else hold(p, f);
  // The height belongs to the feet and is no question of taste: only what goes up and down around its middle is.
  const mid = gait.middle(B_LIFT);
  p[LIFT] = p[LIFT]! + (mid + (filmed[B_LIFT]! - mid) * min(1.2, 0.5 + 0.5 * o.sway)) * much;
  p[SWAY] = p[SWAY]! + filmed[B_SWAY]! * k;
  p[SWAY + 1] = p[SWAY + 1]! + filmed[B_SWAY + 1]! * k * ahead;
  p[HIPS] = p[HIPS]! + filmed[B_HIPS]! * k + l * 0.5;
  p[HIPS + 1] = p[HIPS + 1]! + filmed[B_HIPS + 1]! * k + s * 0.6;
  p[HIPS + 2] = p[HIPS + 2]! + filmed[B_HIPS + 2]! * k * ahead;
  p[CHEST] = p[CHEST]! + filmed[B_CHEST]! * k + l * 0.6;
  p[CHEST + 1] = p[CHEST + 1]! + filmed[B_CHEST + 1]! * k + s * 0.4;
  p[CHEST + 2] = p[CHEST + 2]! + filmed[B_CHEST + 2]! * k * ahead;
  p[HEAD] = p[HEAD]! + filmed[B_HEAD]! * k - l * 0.9;
  p[HEAD + 1] = p[HEAD + 1]! + filmed[B_HEAD + 1]! * k - s * 0.8;
  p[HEAD + 2] = p[HEAD + 2]! + filmed[B_HEAD + 2]! * k * ahead;
  along(p, f);
  if (f.crawls) return;
  for (let n = 0; n < 2; n++) {
    // The right hand holds the weapon, the left one the bow, or the shaft as well.
    const holds = n ? (f.bow ? 1 : f.empty ? 0 : max(p[HOLD]!, f.shield ? 1 : 0)) : f.bow || f.empty ? 0 : 1;
    const [b, e, hand, elbow] = n ? [B_HAND_L, B_ELBOW_L, HAND_L, ELBOW_L] : [B_HAND_R, B_ELBOW_R, HAND_R, ELBOW_R];
    const free = o.free * much * (1 - holds);
    const { sh, shz, ua, fa } = f.size;
    const arm = (ua + fa) / 0.56;
    if (free > 0.01) {
      const [x, y, z] = [filmed[b]! * arm + (n ? sh : -sh), filmed[b + 1]! * arm, filmed[b + 2]! * arm + shz];
      put(p, hand, x, y, z, free, true);
      put(p, elbow, filmed[e]!, filmed[e + 1]!, filmed[e + 2]!, free, false);
    }
    // What is held swings a little, too: as much as its weight lets it.
    const bound = o.bound * k * holds;
    if (bound > 0.01) {
      const at = n ? HAND_L : AT;
      if (n && p[HOLD]! > 0.5) continue;
      const [x, y, z] = [filmed[b]! - gait.middle(b), filmed[b + 1]! - gait.middle(b + 1), filmed[b + 2]! - gait.middle(b + 2)];
      for (let r = 0; r < 3; r++) p[at + r] = p[at + r]! + (is[r * 3]! * x + is[r * 3 + 1]! * y + is[r * 3 + 2]! * z) * bound * arm;
    }
  }
}
/** A place (or a direction) seen from the chest, into the pose. */
function put(p: Row, o: number, x: number, y: number, z: number, much: number, place: boolean): void {
  for (let r = 0; r < 3; r++) {
    const v = is[r * 3]! * x + is[r * 3 + 1]! * y + is[r * 3 + 2]! * z + (place ? is[9 + r]! : 0);
    p[o + r] = p[o + r]! + (v - p[o + r]!) * much;
  }
}
