import type { Joints } from './cast';
import type { Joint } from './poses';

type M = readonly number[];
const { sqrt, sin, cos, min, exp, hypot } = Math;
/** Where the left hand holds a chain: in the space of the hand, metres. */
const GRIP = [0, -0.048, 0.03] as const;
/** And where the chain hangs when both hands are needed: at the hip. */
const HIP = [0.215, 0.02, 0.05] as const;
/** How long the chain is, how fast a swing dies down, and how many stones circle. */
const [LONG, DRAG, ORBS] = [0.33, 1.6, 3];
const ORB = ['orb1', 'orb2', 'orb3'] as const;
const ONE = (): number[] => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

/** Turned around x, then y, then z (degrees), and moved. */
function placed(x: number, y: number, z: number, a = 0, b = 0, c = 0, size = 1): M {
  const [ca, sa, cb, sb, cc, sc] = [a, b, c].flatMap((q) => [cos((q * Math.PI) / 180), sin((q * Math.PI) / 180)]) as [number, number, number, number, number, number];
  return [cc * cb, cc * sb * sa - sc * ca, cc * sb * ca + sc * sa, x, sc * cb, sc * sb * sa + cc * ca, sc * sb * ca - cc * sa, y, -sb, cb * sa, cb * ca, z].map((v, i) => (i % 4 === 3 ? v : v * size));
}
/** Where a thing for the left hand is: in it, or put away because both hands are needed. A shield is on the forearm and stands upright whatever the arm does. */
const CARRY: Readonly<Record<string, { hand?: M; away: readonly [Joint, M] }>> = {
  dagger: { hand: placed(0, -0.048, 0.03, 0, 0, -90), away: ['hips', placed(0.2, 0.01, 0.06, 158, -26, 8)] },
  grimoire: { hand: placed(0.004, -0.104, 0.034, 0, 0, -90), away: ['hips', placed(0.232, -0.11, -0.03, 0, 96, 3, 0.92)] },
  buckler: { away: ['chest', placed(0, 0.03, -0.27, 0, 180, 0)] },
  tower: { away: ['chest', placed(0, -0.06, -0.235, 0, 180, 0)] },
};
const smooth = (a: number, b: number, x: number): number => {
  const t = min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** a times b, both three rows of four. */
function times(a: M, b: M, out: number[]): void {
  for (let r = 0; r < 12; r += 4) {
    const [x, y, z, w] = [a[r]!, a[r + 1]!, a[r + 2]!, a[r + 3]!];
    for (let k = 0; k < 4; k++) out[r + k] = x * b[k]! + y * b[4 + k]! + z * b[8 + k]! + (k === 3 ? w : 0);
  }
}

/** What a hero wears that no joint of a body moves: what the left hand has, a vessel that hangs from it, and stones that circle around them. */
export class Hung {
  /** The joints of the body with those of its own on top. */
  private pose: Record<string, M> | null = null;
  private of: Joints | null = null;
  private readonly off = ONE();
  private readonly hang = ONE();
  private readonly orbs = ORB.map(ONE);
  /** 0 in the hand, 1 put away. */
  private put = -1;
  private readonly here = ONE();
  private readonly there = ONE();
  /** The way a shield looks and which way is up on it, in the space of the body. */
  private readonly out = [0, 0, 1];
  private readonly up = [0, 1, 0];
  private x = 0;
  private y = 0;
  private z = 0;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private known = false;

  /** The joints of the body with its own on top, as they were the last time. */
  get all(): Joints | null {
    return this.pose as Joints | null;
  }
  lose(): void {
    this.known = false;
    this.put = -1;
  }
  shift(x: number, y: number, z: number): void {
    [this.x, this.y, this.z] = [this.x + x, this.y + y, this.z + z];
  }
  /** The body stands at x, y, z, turned by `turn`; its joints are in its own space, and so is what comes back. `off`: how the thing for the left hand looks. away: both hands are needed. */
  follow(joints: Joints, x: number, y: number, z: number, turn: number, dt: number, clock: number, off = 'own', away = false): Joints {
    if (this.of !== joints || !this.pose) {
      this.of = joints;
      const pose = (this.pose = Object.create(joints) as Record<string, M>);
      pose.off = this.off;
      pose.hang = this.hang;
      ORB.forEach((o, i) => (pose[o] = this.orbs[i]!));
    }
    const to = away ? 1 : 0;
    this.put = this.put < 0 ? to : this.put + (to - this.put) * (1 - exp(-dt * 13));
    if (off === 'censer') this.swings(joints, x, y, z, turn, dt);
    else if (off !== 'own') this.carried(joints, off, dt);
    this.circle(joints, turn, clock);
    return this.pose as Joints;
  }

  private carried(joints: Joints, off: string, dt: number): void {
    const how = CARRY[off];
    const back = how && joints[how.away[0]];
    if (!back) return;
    const { here, there, put } = this;
    if (put > 0.001) times(back, how.away[1], there);
    if (put < 0.999) {
      if (how.hand && joints.hand_l) times(joints.hand_l, how.hand, here);
      else if (!how.hand) this.shields(joints, dt);
    }
    const from = put > 0.999 ? there : here;
    const o = this.off;
    if (put <= 0.001 || put >= 0.999) for (let i = 0; i < 12; i++) o[i] = from[i]!;
    else {
      // On its way: half of one and half of the other, made straight again.
      for (let i = 0; i < 12; i++) o[i] = here[i]! + (there[i]! - here[i]!) * put;
      const size = hypot(back[0]!, back[4]!, back[8]!) || 1;
      square(o, size);
    }
  }
  /** On the forearm, its back to whoever carries it and its top up: nobody carries a shield like a tray. */
  private shields(joints: Joints, dt: number): void {
    const { fore_l: f, chest: q, off: at } = joints;
    if (!f || !q) return;
    // The forearm goes along -y of its own space.
    const [ax, ay, az] = [f[1]!, f[5]!, f[9]!];
    const [px, py, pz] = at ? [at[3]!, at[7]!, at[11]!] : [f[3]! - ax * 0.18, f[7]! - ay * 0.18, f[11]! - az * 0.18];
    // Up is up in the world, however far somebody leans into a run. Only who rolls over the ground takes the shield along, close to the body.
    const tall = hypot(q[1]!, q[5]!, q[9]!) || 1;
    const own = 1 - smooth(0.05, 0.55, q[5]! / tall);
    let [ux, uy, uz] = [(q[1]! / tall) * own, (q[5]! / tall) * own + 1 - own, (q[9]! / tall) * own];
    let k = hypot(ux, uy, uz) || 1;
    [ux, uy, uz] = [ux / k, uy / k, uz / k];
    // Away from the spine, more to the front than aside.
    let [ox, oy, oz] = [px - q[3]! + q[2]! * 0.16, py - q[7]! + q[6]! * 0.16, pz - q[11]! + q[10]! * 0.16];
    k = ox * ux + oy * uy + oz * uz;
    [ox, oy, oz] = [ox - ux * k, oy - uy * k, oz - uz * k];
    let long = hypot(ox, oy, oz) || 1;
    [ox, oy, oz] = [ox / long, oy / long, oz / long];
    // The plate lies along the forearm and stands upright: what is square to both. An arm that hangs straight down says nothing about it.
    let [nx, ny, nz] = [uy * az - uz * ay, uz * ax - ux * az, ux * ay - uy * ax];
    long = hypot(nx, ny, nz) || 1;
    const lies = smooth(0.2, 0.55, long / (hypot(ax, ay, az) || 1));
    k = (nx * ox + ny * oy + nz * oz < 0 ? -lies : lies) / long;
    [nx, ny, nz] = [nx * k, ny * k, nz * k];
    [ox, oy, oz] = [nx + ox * (1 - lies), ny + oy * (1 - lies), nz + oz * (1 - lies)];
    long = hypot(ox, oy, oz);
    const { out, up, here } = this;
    if (long > 0.03) {
      const go = 1 - exp(-dt * 16);
      [out[0], out[1], out[2]] = [out[0]! + (ox / long - out[0]!) * go, out[1]! + (oy / long - out[1]!) * go, out[2]! + (oz / long - out[2]!) * go];
      long = hypot(out[0]!, out[1]!, out[2]!) || 1;
      [out[0], out[1], out[2]] = [out[0]! / long, out[1]! / long, out[2]! / long];
    }
    [ox, oy, oz] = [out[0]!, out[1]!, out[2]!];
    k = ux * ox + uy * oy + uz * oz;
    let [vx, vy, vz] = [ux - ox * k, uy - oy * k, uz - oz * k];
    long = hypot(vx, vy, vz);
    if (long > 0.2) [up[0], up[1], up[2]] = [vx / long, vy / long, vz / long];
    else {
      k = up[0]! * ox + up[1]! * oy + up[2]! * oz;
      [vx, vy, vz] = [up[0]! - ox * k, up[1]! - oy * k, up[2]! - oz * k];
      long = hypot(vx, vy, vz) || 1;
      [up[0], up[1], up[2]] = [vx / long, vy / long, vz / long];
    }
    [vx, vy, vz] = [up[0]!, up[1]!, up[2]!];
    const size = hypot(q[0]!, q[4]!, q[8]!) || 1;
    [here[0], here[4], here[8]] = [(vy * oz - vz * oy) * size, (vz * ox - vx * oz) * size, (vx * oy - vy * ox) * size];
    [here[1], here[5], here[9]] = [vx * size, vy * size, vz * size];
    [here[2], here[6], here[10]] = [ox * size, oy * size, oz * size];
    [here[3], here[7], here[11]] = [px, py, pz];
  }

  /** A vessel on a chain: it falls, and the chain holds it. */
  private swings(joints: Joints, x: number, y: number, z: number, turn: number, dt: number): void {
    const [c, s] = [cos(turn), sin(turn)];
    const [m, w] = [joints.hand_l, joints.hips];
    if (!m || !w) return;
    const at = (q: M, [u, v, r]: readonly [number, number, number], row: number): number => q[row]! * u + q[row + 1]! * v + q[row + 2]! * r + q[row + 3]!;
    const [a, b, e] = [0, 4, 8].map((row) => at(m, GRIP, row) * (1 - this.put) + at(w, HIP, row) * this.put) as [number, number, number];
    const [px, py, pz] = [x + c * a + s * e, y + b, z - s * a + c * e];
    if (!this.known || (this.x - px) ** 2 + (this.y - py) ** 2 + (this.z - pz) ** 2 > 1) [this.x, this.y, this.z, this.vx, this.vy, this.vz, this.known] = [px, py - LONG, pz, 0, 0, 0, true];
    const h = min(dt, 0.05);
    const k = exp(-DRAG * h);
    this.vy -= 9.8 * h;
    let [dx, dy, dz] = [this.x + this.vx * h - px, this.y + this.vy * h - py, this.z + this.vz * h - pz];
    // At the end of its chain, always.
    const d = LONG / Math.max(1e-4, hypot(dx, dy, dz));
    [dx, dy, dz] = [dx * d, dy * d, dz * d];
    // It never comes up as high as the hand.
    if (dy > -0.1) {
      dy = -0.1;
      const r = sqrt((LONG * LONG - 0.01) / Math.max(1e-6, dx * dx + dz * dz));
      [dx, dz] = [dx * r, dz * r];
    }
    const [qx, qy, qz] = [px + dx, py + dy, pz + dz];
    if (h > 1e-4) [this.vx, this.vy, this.vz] = [((qx - this.x) / h) * k, ((qy - this.y) / h) * k, ((qz - this.z) / h) * k];
    [this.x, this.y, this.z] = [qx, qy, qz];
    // Back into the space of the body: up is where the chain comes from. The shortest turn from upright to there.
    const [ux, uy, uz] = [-(c * dx - s * dz) / LONG, -dy / LONG, -(s * dx + c * dz) / LONG];
    const n = this.hang;
    const r = 1 / (1 + uy);
    [n[0], n[1], n[2], n[3]] = [1 - ux * ux * r, ux, -ux * uz * r, a];
    [n[4], n[5], n[6], n[7]] = [-ux, uy, -uz, b];
    [n[8], n[9], n[10], n[11]] = [-ux * uz * r, uz, 1 - uz * uz * r, e];
  }

  private circle({ chest: q }: Joints, turn: number, clock: number): void {
    for (let i = 0; i < ORBS; i++) {
      const a = clock * 0.8 + (i * Math.PI * 2) / ORBS;
      const o = this.orbs[i]!;
      const [t, k, l] = [a * 1.7 + i, 0.56 + 0.05 * i, a - turn];
      [o[0], o[2], o[8], o[10]] = [cos(t), sin(t), -sin(t), cos(t)];
      o[3] = (q?.[3] ?? 0) + sin(l) * k;
      o[7] = (q?.[7] ?? 1.2) + 0.08 + 0.13 * sin(clock * 0.9 + i * 2.1);
      o[11] = (q?.[11] ?? 0) + cos(l) * k;
    }
  }
}
/** Three columns that stand upright on each other again, each as long as `size`. */
function square(m: number[], size: number): void {
  let [x, y, z] = [m[2]!, m[6]!, m[10]!];
  let k = 1 / (hypot(x, y, z) || 1);
  [x, y, z] = [x * k, y * k, z * k];
  let [u, v, w] = [m[1]!, m[5]!, m[9]!];
  k = u * x + v * y + w * z;
  [u, v, w] = [u - x * k, v - y * k, w - z * k];
  k = 1 / (hypot(u, v, w) || 1);
  [u, v, w] = [u * k, v * k, w * k];
  [m[0], m[4], m[8]] = [(v * z - w * y) * size, (w * x - u * z) * size, (u * y - v * x) * size];
  [m[1], m[5], m[9]] = [u * size, v * size, w * size];
  [m[2], m[6], m[10]] = [x * size, y * size, z * size];
}
