import type { Joint } from '../stage/poses';
import { AT, BACK, BOW, CHEST, ELBOW_L, ELBOW_R, FOOT_L, FOOT_R, GRIP, HAND_L, HAND_R, HEAD, HEELS, HELD, HEM, HIPS, HOLD, LIFT, MIDDLE, NOCKED, DRAWN, PALM, SWAY, TILT, TOES, UP, WIND, type Row } from './pack';

/** From a pose to the joints. In here x is right, -y is where the figure looks and z is up; what comes out has y up and looks to +z. */
export interface Size {
  hip: number;
  hipz: number;
  thigh: number;
  shin: number;
  waist: number;
  neck: number;
  sh: number;
  shz: number;
  ua: number;
  fa: number;
}
export const MAN: Size = { hip: 0.115, hipz: 0.95, thigh: 0.455, shin: 0.455, waist: 0.2, neck: 0.37, sh: 0.245, shz: 0.285, ua: 0.29, fa: 0.27 };
/** How a figure is put together, and how much larger than it was built it is. */
export interface Frame {
  size: Size;
  grown: number;
  bow: boolean;
  empty: boolean;
  /** It has no legs, or walks on its hands. */
  crawls: boolean;
  shield: boolean;
  heart: 'chest' | 'stones' | null;
  /** The hands close around what they hold. */
  grips: boolean;
  /** A shield may hang on the left arm of any hero. */
  hero?: boolean;
}
export type M = number[];
export type Solved = Partial<Record<Joint, M>>;

const { sin, cos, PI, max, min, sqrt, abs } = Math;
const RAD = PI / 180;
const fresh = (): M => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const fill = (o: M, a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number): M => {
  o[0] = a; o[1] = b; o[2] = c; o[3] = d; o[4] = e; o[5] = f; o[6] = g; o[7] = h; o[8] = i; o[9] = j; o[10] = k; o[11] = l;
  return o;
};
/** o = a * b. o may be neither. */
function mul(o: M, a: M, b: M): M {
  for (let r = 0; r < 12; r += 4) {
    const [x, y, z] = [a[r]!, a[r + 1]!, a[r + 2]!];
    o[r] = x * b[0]! + y * b[4]! + z * b[8]!;
    o[r + 1] = x * b[1]! + y * b[5]! + z * b[9]!;
    o[r + 2] = x * b[2]! + y * b[6]! + z * b[10]!;
    o[r + 3] = x * b[3]! + y * b[7]! + z * b[11]! + a[r + 3]!;
  }
  return o;
}
/** Around z after y after x, in degrees, standing at a place. */
function spun(o: M, dx: number, dy: number, dz: number, px: number, py: number, pz: number): M {
  const [sx, cx, sy, cy, sz, cz] = [sin(dx * RAD), cos(dx * RAD), sin(dy * RAD), cos(dy * RAD), sin(dz * RAD), cos(dz * RAD)];
  return fill(o, cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx, px, sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx, py, -sy, cy * sx, cy * cx, pz);
}
/** m moved along its own axes. */
function shifted(o: M, m: M, x: number, y: number, z: number): M {
  for (let r = 0; r < 12; r += 4) {
    o[r] = m[r]!;
    o[r + 1] = m[r + 1]!;
    o[r + 2] = m[r + 2]!;
    o[r + 3] = m[r]! * x + m[r + 1]! * y + m[r + 2]! * z + m[r + 3]!;
  }
  return o;
}
type V = [number, number, number];
const spot = (o: V, m: M, x: number, y: number, z: number): V => {
  o[0] = m[0]! * x + m[1]! * y + m[2]! * z + m[3]!;
  o[1] = m[4]! * x + m[5]! * y + m[6]! * z + m[7]!;
  o[2] = m[8]! * x + m[9]! * y + m[10]! * z + m[11]!;
  return o;
};
/** Own +z along (z), own +y as near as can be to (y). */
function axes(o: M, px: number, py: number, pz: number, zx: number, zy: number, zz: number, yx: number, yy: number, yz: number): M {
  let l = sqrt(zx * zx + zy * zy + zz * zz) || 1;
  zx /= l; zy /= l; zz /= l;
  let d = yx * zx + yy * zy + yz * zz;
  yx -= zx * d; yy -= zy * d; yz -= zz * d;
  l = sqrt(yx * yx + yy * yy + yz * yz);
  if (l < 1e-5) {
    // Any other way will do.
    if (abs(zy) < 0.9) { yx = 0; yy = 1; yz = 0; } else { yx = 1; yy = 0; yz = 0; }
    d = yx * zx + yy * zy + yz * zz;
    yx -= zx * d; yy -= zy * d; yz -= zz * d;
    l = sqrt(yx * yx + yy * yy + yz * yz);
  }
  yx /= l; yy /= l; yz /= l;
  return fill(o, yy * zz - yz * zy, yx, zx, px, yz * zx - yx * zz, yy, zy, py, yx * zy - yy * zx, yz, zz, pz);
}
/** From a turn of four numbers. */
function turned(o: M, p: Row, q: number, px: number, py: number, pz: number): M {
  const [x, y, z, w] = [p[q]!, p[q + 1]!, p[q + 2]!, p[q + 3]!];
  return fill(o, 1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), px, 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), py, 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y), pz);
}

const knee: V = [0, 0, 0];
const end: V = [0, 0, 0];
/** To which side of the straight line the joint in the middle stands out. */
const pole: V = [0, 0, 0];
/**
 * To which side elbows and knees stood in the picture before, three numbers for each limb. There is always one direction of an arm
 * in which the wish says nothing about the side, and near it the elbow would jump from one side to the other. So it goes there.
 */
export const LIMBS = 20;
/** The last of them: which way each fist lies around what it holds. */
const FISTS = 14;
let sided: Float32Array | null = null;
let limb = 0;
let passed = 0;
let keeps = true;
/** Radians a second, at most. */
const TURNS = 19;
/** Where elbow or knee is when a limb reaches from a to c, and how far it gets. */
function bend(a: V, cx: number, cy: number, cz: number, first: number, second: number, hx: number, hy: number, hz: number): void {
  let [ux, uy, uz] = [cx - a[0], cy - a[1], cz - a[2]];
  const len = sqrt(ux * ux + uy * uy + uz * uz) || 1e-6;
  // A limb never snaps straight: near its end it gives way softly.
  const all = first + second;
  const soft = all * 0.965;
  const far = len > soft ? soft + (all * 0.9985 - soft) * (1 - Math.exp(-(len - soft) / (all * 0.0335))) : len;
  // Nor does a knee fold up completely.
  const n = max(abs(first - second) * 1.02 + 1e-3, limb > 5 ? all * 0.3 : 0.07, far);
  ux /= len; uy /= len; uz /= len;
  const along = (first * first - second * second + n * n) / (2 * n);
  const off = sqrt(max(first * first - along * along, 0));
  const d = hx * ux + hy * uy + hz * uz;
  let [sx, sy, sz] = [hx - ux * d, hy - uy * d, hz - uz * d];
  const l = sqrt(sx * sx + sy * sy + sz * sz) || 1;
  sx /= l; sy /= l; sz /= l;
  if (sided) {
    const o = limb;
    let [px, py, pz] = [sided[o]!, sided[o + 1]!, sided[o + 2]!];
    const q = px * ux + py * uy + pz * uz;
    px -= ux * q; py -= uy * q; pz -= uz * q;
    const w = sqrt(px * px + py * py + pz * pz);
    if (w > 0.05) {
      px /= w; py /= w; pz /= w;
      // Around the limb, from where it was to where it is wanted.
      const [kx, ky, kz] = [uy * pz - uz * py, uz * px - ux * pz, ux * py - uy * px];
      const to = Math.atan2(sx * kx + sy * ky + sz * kz, sx * px + sy * py + sz * pz);
      const go = max(-TURNS * passed, min(TURNS * passed, to));
      const [c, s] = [cos(go), sin(go)];
      sx = px * c + kx * s; sy = py * c + ky * s; sz = pz * c + kz * s;
    }
    if (keeps) { sided[o] = sx; sided[o + 1] = sy; sided[o + 2] = sz; }
  }
  pole[0] = sx; pole[1] = sy; pole[2] = sz;
  knee[0] = a[0] + ux * along + sx * off;
  knee[1] = a[1] + uy * along + sy * off;
  knee[2] = a[2] + uz * along + sz * off;
  end[0] = a[0] + ux * n;
  end[1] = a[1] + uy * n;
  end[2] = a[2] + uz * n;
}

/** The middle of the fist, seen from the wrist. */
const FIST: readonly [number, number, number] = [0, -0.03, -0.047];
const w = { hips: fresh(), chest: fresh(), head: fresh(), cloak: fresh(), robe: fresh(), weapon: fresh(), bow: fresh(), shaft: fresh(), heart: fresh(), off: fresh(), root: fresh(), waist: fresh(), neck: fresh() };
const side = () => ({ arm: fresh(), fore: fresh(), hand: fresh(), pad: fresh(), thigh: fresh(), shin: fresh(), foot: fresh(), sleeve: fresh(), knee: fresh() });
const sides = [side(), side()] as const;
const NAMES = [
  { arm: 'arm_r', fore: 'fore_r', hand: 'hand_r', pad: 'pad_r', thigh: 'thigh_r', shin: 'shin_r', foot: 'foot_r', sleeve: 'sleeve_r', knee: 'knee_r' },
  { arm: 'arm_l', fore: 'fore_l', hand: 'hand_l', pad: 'pad_l', thigh: 'thigh_l', shin: 'shin_l', foot: 'foot_l', sleeve: 'sleeve_l', knee: 'knee_l' },
] as const;
const [t1, t3] = [fresh(), fresh()];
const lean = fresh();
const GONE: M = Array<number>(12).fill(0);
const top: V = [0, 0, 0];
const grip: V = [0, 0, 0];

const ease = (a: number): number => {
  const q = max(0, min(1, a));
  return q * q * (3 - 2 * q);
};
/** The hand around something that runs along (wx, wy, wz) through the place (x, y, z), at the end of an arm that begins at a. `shut` 0 to 1: how far it has closed. */
function clasp(f: Frame, n: 0 | 1, a: V, x: number, y: number, z: number, wx: number, wy: number, wz: number, hx: number, hy: number, hz: number, shut = 1): void {
  const o = sides[n];
  const s = f.size;
  keeps = false;
  bend(a, x, y, z, s.ua, s.fa, hx, hy, hz);
  keeps = true;
  const sign = n ? 1 : -1;
  // The thumb points along the shaft, the fist is open towards it. An arm that lies along the shaft bends its wrist a little.
  const [bx, by, bz] = [knee[0] - end[0] + pole[0] * 0.07, knee[1] - end[1] + pole[1] * 0.07, knee[2] - end[2] + pole[2] * 0.07];
  const d = bx * wx + by * wy + bz * wz;
  let [zx, zy, zz] = [bx - wx * d, by - wy * d, bz - wz * d];
  const l = sqrt(zx * zx + zy * zy + zz * zz) || 1;
  zx /= l; zy /= l; zz /= l;
  if (sided) {
    // An arm that runs along the shaft leaves it open which way the fist lies, and it would leap from one side to the other. So it turns there.
    const o = FISTS + n * 3;
    let [ox, oy, oz] = [sided[o]!, sided[o + 1]!, sided[o + 2]!];
    const q = ox * wx + oy * wy + oz * wz;
    ox -= wx * q; oy -= wy * q; oz -= wz * q;
    const m = sqrt(ox * ox + oy * oy + oz * oz);
    if (m > 0.3) {
      ox /= m; oy /= m; oz /= m;
      const [kx, ky, kz] = [wy * oz - wz * oy, wz * ox - wx * oz, wx * oy - wy * ox];
      const to = Math.atan2(zx * kx + zy * ky + zz * kz, zx * ox + zy * oy + zz * oz);
      // The less the arm says about it, the slower.
      const most = 15 * passed * min(1, l * 5);
      const go = max(-most, min(most, to));
      const [c, e] = [cos(go), sin(go)];
      zx = ox * c + kx * e; zy = oy * c + ky * e; zz = oz * c + kz * e;
    }
    sided[o] = zx; sided[o + 1] = zy; sided[o + 2] = zz;
  }
  const [xx, xy, xz] = [wx * sign, wy * sign, wz * sign];
  // y = z cross x
  const [yx, yy, yz] = [zy * xz - zz * xy, zz * xx - zx * xz, zx * xy - zy * xx];
  const [px, py, pz] = [x - (yx * FIST[1] + zx * FIST[2]), y - (yy * FIST[1] + zy * FIST[2]), z - (yz * FIST[1] + zz * FIST[2])];
  bend(a, x + (px - x) * shut, y + (py - y) * shut, z + (pz - z) * shut, s.ua, s.fa, hx, hy, hz);
  if (shut >= 1) return void fill(o.hand, xx, yx, zx, end[0], xy, yy, zy, end[1], xz, yz, zz, end[2]);
  // Half open it is still half a part of the arm.
  axes(o.fore, 0, 0, 0, knee[0] - end[0], knee[1] - end[1], knee[2] - end[2], pole[0], pole[1], pole[2]);
  const [m, g] = [o.fore, 1 - shut];
  axes(o.hand, end[0], end[1], end[2], m[2]! * g + zx * shut, m[6]! * g + zy * shut, m[10]! * g + zz * shut, m[1]! * g + yx * shut, m[5]! * g + yy * shut, m[9]! * g + yz * shut);
}

/** Where the middle of what is held is, on its own axis, and how it lies across the back: from the right shoulder down to the left hip. */
const [SLING, SLING_AT] = [[-0.46, 0.1, 0.88], [0.02, 0.25, 0.02]] as const;
/** Over the shoulder onto the back, `k` of the way. It goes around the arm and not through the chest. */
function slung(o: M, chest: M, k: number, mid: number): void {
  const q = k * k * (3 - 2 * k);
  const out = sin(PI * q);
  const [dx, dy, dz] = SLING;
  const [px, py, pz] = [SLING_AT[0] - dx * mid - 0.24 * out, SLING_AT[1] - dy * mid + 0.04 * out, SLING_AT[2] - dz * mid + 0.16 * out];
  const x = chest[0]! * px + chest[1]! * py + chest[2]! * pz + chest[3]!;
  const y = chest[4]! * px + chest[5]! * py + chest[6]! * pz + chest[7]!;
  const z = chest[8]! * px + chest[9]! * py + chest[10]! * pz + chest[11]!;
  // Its front looks out of the back.
  axes(
    o, o[3]! + (x - o[3]!) * q, o[7]! + (y - o[7]!) * q, o[11]! + (z - o[11]!) * q,
    o[2]! * (1 - q) + (chest[0]! * dx + chest[1]! * dy + chest[2]! * dz) * q, o[6]! * (1 - q) + (chest[4]! * dx + chest[5]! * dy + chest[6]! * dz) * q, o[10]! * (1 - q) + (chest[8]! * dx + chest[9]! * dy + chest[10]! * dz) * q,
    o[1]! * (1 - q) - chest[1]! * q, o[5]! * (1 - q) - chest[5]! * q, o[9]! * (1 - q) - chest[9]! * q,
  );
}
/** A hand that holds nothing lies on what is under it, its fingers ahead. */
function flat(o: M, k: number): void {
  axes(o, o[3]!, o[7]!, o[11]!, o[2]! * (1 - k), o[6]! * (1 - k) + k, o[10]! * (1 - k) + 0.12 * k, o[1]! * (1 - k), o[5]! * (1 - k), o[9]! * (1 - k) + k);
}

const about = fresh();
const spinning = fresh();
/** How the whole figure leans: about its middle, over whichever shoulder. False: it does not. */
function leaned(p: Row, o: M): boolean {
  if (p[TILT] === 0 && p[TILT + 1] === 0 && p[TILT + 2] === 0 && p[UP] === 0) return false;
  const mid = p[MIDDLE]!;
  spun(about, p[TILT]!, p[TILT + 1]!, p[TILT + 2]!, 0, 0, mid + p[UP]!);
  // Over which shoulder it goes.
  const way = p[SWAY + 2]!;
  if (way) {
    mul(t3, spun(spinning, 0, 0, way, 0, 0, 0), about);
    mul(about, t3, spun(spinning, 0, 0, -way, 0, 0, 0));
  }
  shifted(o, about, 0, 0, -mid);
  return true;
}
const leans1 = fresh();
/** A place seen from where the figure stands (x right, y back, z up, metres before it grows), in the space of a pose: there the lean of the whole figure is not in it yet. */
export function unleaned(p: Row, v: [number, number, number]): void {
  if (!leaned(p, leans1)) return;
  const m = leans1;
  const [x, y, z] = [v[0] - m[3]!, v[1] - m[7]!, v[2] - m[11]!];
  v[0] = m[0]! * x + m[4]! * y + m[8]! * z;
  v[1] = m[1]! * x + m[5]! * y + m[9]! * z;
  v[2] = m[2]! * x + m[6]! * y + m[10]! * z;
}

/** Every joint of a figure in its own space, already in its size. Writes into `out`; makes only what is not there yet. */
export function joint(f: Frame, p: Row, out: Solved = {}, before: Float32Array | null = null, dt = 0): Solved {
  const s = f.size;
  sided = before;
  passed = dt;
  const { hips, chest, head } = w;
  spun(hips, p[HIPS]!, p[HIPS + 1]!, p[HIPS + 2]!, p[SWAY]!, p[SWAY + 1]!, s.hipz + p[LIFT]!);
  mul(chest, hips, spun(t1, p[CHEST]!, p[CHEST + 1]!, p[CHEST + 2]!, 0, 0, s.waist));
  mul(head, chest, spun(t1, p[HEAD]!, p[HEAD + 1]!, p[HEAD + 2]!, 0, -0.01, s.neck));
  shifted(w.waist, chest, 0, 0, -s.waist);
  shifted(w.neck, head, 0, 0.01, -s.neck);
  // Cloth hangs down whatever the body does.
  spot(top, chest, 0, 0, s.neck - 0.04);
  spun(w.cloak, 0, 0, p[HIPS + 2]! + p[CHEST + 2]!, top[0], top[1], top[2]);
  hang(w.cloak, p[WIND]!, p[WIND + 1]!);
  spot(top, hips, 0, 0, 0.1);
  spun(w.robe, 0, 0, p[HIPS + 2]!, top[0], top[1], top[2]);
  hang(w.robe, p[HEM]!, p[HEM + 1]!);

  let held = false;
  const { weapon } = w;
  const back = p[BACK]! > 0.002 ? min(1, p[BACK]!) : 0;
  /** So far a hand has let go of it. */
  const freed = min(1, back * 1.6);
  if (f.bow) {
    turned(w.bow, p, BOW, p[HAND_L]!, p[HAND_L + 1]!, p[HAND_L + 2]!);
    if (p[NOCKED]! > 0.5) axes(w.shaft, p[HAND_R]!, p[HAND_R + 1]!, p[HAND_R + 2]!, p[HAND_L]! - p[HAND_R]!, p[HAND_L + 1]! - p[HAND_R + 1]!, p[HAND_L + 2]! - p[HAND_R + 2]!, 0, 1, 0);
  } else if (!f.empty) {
    turned(weapon, p, HELD, p[AT]!, p[AT + 1]!, p[AT + 2]!);
    held = true;
  }
  const palm = p[PALM]!;
  for (let n = 0; n < 2; n++) {
    const sign = n ? 1 : -1;
    const o = sides[n as 0 | 1];
    spot(top, chest, sign * s.sh, 0, s.shz);
    const e = n ? ELBOW_L : ELBOW_R;
    const h = n ? HAND_L : HAND_R;
    const [hx, hy, hz] = [p[e]!, p[e + 1]!, p[e + 2]!];
    let closed = false;
    limb = n * 3;
    if (before && n && (!held || p[HOLD]! <= 0.01)) before[13] = 0;
    if (held && !n) {
      closed = f.grips && freed < 0.99;
      const [x, y, z] = freed ? [p[AT]! + (p[h]! - p[AT]!) * freed, p[AT + 1]! + (p[h + 1]! - p[AT + 1]!) * freed, p[AT + 2]! + (p[h + 2]! - p[AT + 2]!) * freed] : [p[AT]!, p[AT + 1]!, p[AT + 2]!];
      if (closed) clasp(f, 0, top, x, y, z, weapon[2]!, weapon[6]!, weapon[10]!, hx, hy, hz, 1 - freed);
      else bend(top, x, y, z, s.ua, s.fa, hx, hy, hz);
    } else if (held && p[HOLD]! * (1 - freed) > 0.01) {
      const k = p[HOLD]! * (1 - freed);
      let g = within(top, weapon, p[GRIP]!, (s.ua + s.fa) * 0.97);
      if (before) {
        // It slides along the shaft and does not leap. The last of the numbers says whether it held anything before.
        if (before[13]! > 0) g = before[12]! + max(-3.2 * dt, min(3.2 * dt, g - before[12]!));
        before[12] = g;
        before[13] = 1;
      }
      spot(grip, weapon, 0, 0, g);
      const [x, y, z] = [p[h]! + (grip[0] - p[h]!) * k, p[h + 1]! + (grip[1] - p[h + 1]!) * k, p[h + 2]! + (grip[2] - p[h + 2]!) * k];
      closed = f.grips && k > 0.25;
      if (closed) clasp(f, 1, top, x, y, z, weapon[2]!, weapon[6]!, weapon[10]!, hx, hy, hz, ease((k - 0.25) / 0.7));
      else bend(top, x, y, z, s.ua, s.fa, hx, hy, hz);
    } else if (f.bow && n) {
      closed = f.grips && freed < 0.99;
      if (closed) clasp(f, 1, top, p[h]!, p[h + 1]!, p[h + 2]!, w.bow[2]!, w.bow[6]!, w.bow[10]!, hx, hy, hz, 1 - freed);
      else bend(top, p[h]!, p[h + 1]!, p[h + 2]!, s.ua, s.fa, hx, hy, hz);
    } else bend(top, p[h]!, p[h + 1]!, p[h + 2]!, s.ua, s.fa, hx, hy, hz);
    // The elbow is a hinge: both halves of the arm turn about the same axis, so a sleeve over it does not twist.
    axes(o.arm, top[0], top[1], top[2], top[0] - knee[0], top[1] - knee[1], top[2] - knee[2], pole[0], pole[1], pole[2]);
    axes(o.fore, knee[0], knee[1], knee[2], knee[0] - end[0], knee[1] - end[1], knee[2] - end[2], pole[0], pole[1], pole[2]);
    shifted(o.sleeve, o.fore, 0, 0, s.ua);
    if (!closed) {
      if (f.crawls) spun(o.hand, -78, 0, 0, end[0], end[1], end[2]);
      else {
        for (let i = 0; i < 12; i++) o.hand[i] = o.fore[i]!;
        [o.hand[3], o.hand[7], o.hand[11]] = [end[0], end[1], end[2]];
        if (palm > 0.01) flat(o.hand, min(1, palm));
      }
    }
    // Shoulder plates go along with the arm, but only a little: up, to the front and to the back.
    const [ax, ay, az] = [knee[0] - top[0], knee[1] - top[1], knee[2] - top[2]];
    const cy = chest[1]! * ax + chest[5]! * ay + chest[9]! * az;
    const cz = chest[2]! * ax + chest[6]! * ay + chest[10]! * az;
    const up = max(0, cz / s.ua + 0.85);
    mul(o.pad, chest, spun(t1, max(-1, min(1, cy / s.ua)) * 16, sign * -22 * up, 0, sign * s.sh, 0, s.shz));
    if (f.crawls) continue;
    spot(top, hips, sign * s.hip, 0, -0.02);
    const q = n ? FOOT_L : FOOT_R;
    limb = 6 + n * 3;
    bend(top, p[q]!, p[q + 1]!, p[q + 2]! + 0.09, s.thigh, s.shin, sign * 0.2 + sin((p[HIPS + 2]! * 0.5 + p[HEELS + n]!) * RAD) * 0.8, -1, 0);
    axes(o.thigh, top[0], top[1], top[2], top[0] - knee[0], top[1] - knee[1], top[2] - knee[2], -pole[0], -pole[1], -pole[2]);
    axes(o.shin, knee[0], knee[1], knee[2], knee[0] - end[0], knee[1] - end[1], knee[2] - end[2], -pole[0], -pole[1], -pole[2]);
    shifted(o.knee, o.shin, 0, 0, s.thigh);
    spun(o.foot, p[TOES + n]!, 0, sign * 9 + p[HIPS + 2]! * 0.5 + p[HEELS + n]!, end[0], end[1], end[2]);
  }

  if (back) slung(f.bow ? w.bow : weapon, chest, back, f.bow ? 0 : 0.2);
  // The whole figure leans about its middle, and grows to its size. A roll turns about the belly, a fall about the feet.
  const leans = leaned(p, lean);
  const { grown } = f;
  const give = (name: Joint, m: M): void => {
    const o = (out[name] ??= fresh());
    const q = leans ? mul(t3, lean, m) : m;
    // (x, y, z) of Blender is (x, z, -y) here, for the space around and for the corners of the mesh.
    fill(o, q[0]! * grown, q[2]! * grown, -q[1]! * grown, q[3]! * grown, q[8]! * grown, q[10]! * grown, -q[9]! * grown, q[11]! * grown, -q[4]! * grown, -q[6]! * grown, q[5]! * grown, -q[7]! * grown);
  };
  give('root', w.root);
  give('hips', hips);
  give('chest', chest);
  give('head', head);
  give('waist', w.waist);
  give('neck', w.neck);
  give('cloak', w.cloak);
  give('robe', w.robe);
  if (held) give('weapon', weapon);
  if (f.bow) {
    give('bow', w.bow);
    give('shaft', p[NOCKED]! > 0.5 ? w.shaft : GONE);
    if (p[NOCKED]! <= 0.5) out.shaft!.fill(0);
  }
  if (f.shield || f.hero) give('off', shifted(w.off, sides[1].fore, 0, 0, -0.18));
  if (f.heart === 'chest') give('heart', shifted(w.heart, chest, 0, -0.02, -0.1));
  // Stones hang in the air around somebody, whatever they do.
  else if (f.heart === 'stones') give('heart', spun(w.heart, 0, 0, (p[HIPS + 2]! + p[CHEST + 2]!) * 0.4 + p[DRAWN]!, chest[3]!, chest[7]!, chest[11]! + 0.03 * sin(p[DRAWN]! * 3 * RAD)));
  for (let n = 0; n < 2; n++) {
    const name = NAMES[n]!;
    const o = sides[n]!;
    give(name.arm, o.arm);
    give(name.fore, o.fore);
    give(name.hand, o.hand);
    give(name.pad, o.pad);
    give(name.sleeve, o.sleeve);
    if (f.crawls) continue;
    give(name.thigh, o.thigh);
    give(name.shin, o.shin);
    give(name.foot, o.foot);
    give(name.knee, o.knee);
  }
  return out;
}
/** Cloth that is held at the top and hangs aslant. */
function hang(m: M, x: number, y: number): void {
  m[2] = -m[0]! * x - m[1]! * y;
  m[6] = -m[4]! * x - m[5]! * y;
}
/** Where along a shaft the second hand takes hold: at `want`, or as near to it as the arm is long. */
function within(a: V, o: M, want: number, long: number): number {
  const [x, y, z] = [o[3]! - a[0], o[7]! - a[1], o[11]! - a[2]];
  const mid = -(x * o[2]! + y * o[6]! + z * o[10]!);
  const half = sqrt(max(0, mid * mid - (x * x + y * y + z * z - long * long)));
  return max(mid - half, min(mid + half, want));
}
/** Where a point of a joint is, in the space of the figure. */
export function point(m: readonly number[], x: number, y: number, z: number, out: Row | number[], o = 0): void {
  out[o] = m[0]! * x + m[1]! * y + m[2]! * z + m[3]!;
  out[o + 1] = m[4]! * x + m[5]! * y + m[6]! * z + m[7]!;
  out[o + 2] = m[8]! * x + m[9]! * y + m[10]! * z + m[11]!;
}
