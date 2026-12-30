import { Chain, HAIR, RAGS, WOOL, type Fabric, type Keep } from './chains';
import type { M, Solved } from './skeleton';

/**
 * What somebody wears: a cloak in four pieces from the neck down, the skirt in two halves that go along with the knees, a tabard or
 * a belt end in front, hair or a plume. The points hang in the world, so everything that moves the body moves them as well.
 */
const { sin, cos, max, min, sqrt, exp } = Math;
/** What of it the model of a figure has joints for. */
export interface Wears {
  cloak: boolean;
  robe: boolean;
  /** A long one: from the knees down it goes with the shins. */
  hem: boolean;
  tab: boolean;
  tail: boolean;
  /** No legs to be seen: the skirt trails behind them. */
  floats?: boolean;
}
export const wearsOf = (joints: readonly string[]): Wears => ({ cloak: joints.includes('cloak1'), robe: joints.includes('robe_r'), hem: joints.includes('hem_r'), tab: joints.includes('tab1'), tail: joints.includes('tail1'), floats: !joints.includes('thigh_r') });

/** Where a figure stands, to get from its own space into the world and back. */
export interface Stands {
  x: number;
  y: number;
  z: number;
  /** cos and sin of its turn, times its size. */
  c: number;
  s: number;
  size: number;
  /** How far the whole body has turned in a blow that goes around, in radians. */
  spin?: number;
}
const own = new Float32Array(3);
/** The breadth of the last piece of a cloak, and which way up it hangs. */
const [line, over] = [new Float32Array(3), new Float32Array(3)];
function inward(w: Stands, x: number, y: number, z: number): void {
  const k = 1 / (w.size * w.size);
  const [dx, dz] = [x - w.x, z - w.z];
  own[0] = (w.c * dx - w.s * dz) * k;
  own[1] = (y - w.y) / w.size;
  own[2] = (w.s * dx + w.c * dz) * k;
}
function outward(w: Stands, x: number, y: number, z: number, at: Float32Array, o: number): void {
  at[o] = w.x + w.c * x + w.s * z;
  at[o + 1] = w.y + w.size * y;
  at[o + 2] = w.z - w.s * x + w.c * z;
}

/** Pieces of a cloak, and how long each of them is on somebody of the size of a man. */
export const CLOAK = 4;
export const CLOAK_PIECE = 0.3;
export const TAB_PIECE = 0.26;
export const TAIL_PIECE = 0.17;
/** At so many heights it is known how far back the legs reach, and so far above and below a leg cloth still lies on it. */
const HEIGHTS = 7;
const REST = 0.07;
/** How far down it is at least for each metre it is away from the neck, and how deep one sinks into cloth on a back. */
const LEVEL = 0.4;
const SLOPE = 0.36;
const SOFT = 0.035;
/** Something that gives way: the further one gets into it the less, and never as far as `end`. */
const ease = (v: number, end: number): number => end * (1 - exp(-v / end));
/** How far under the top of a robe the knees are. */
const KNEES = 0.5;
const PIECES = ['cloak', 'cloak1', 'cloak2', 'cloak3'] as const;
const fresh = (): M => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const m = fresh();

/** No piece of a cloak is wrung more than this against the one above it. */
const WRUNG = 0.55;

/** Cloth comes after the leg, but the leg pushes it: never more than `under` behind it, never more than `over` ahead. */
const late = (now: number, goal: number, k: number, under: number, over: number): number => max(goal - under, min(goal + over, now + (goal - now) * k));

export class Cloth {
  private readonly cloak: Chain;
  private readonly tab: Chain | null;
  private readonly tail: Chain | null;
  /** Which way each piece of the cloak is turned: the lower ones come later. */
  private readonly yaws = new Float32Array(CLOAK);
  private known = false;
  private round = 0;
  /** Where it was in the picture before. */
  private was = [0, 0];
  /** The halves of the skirt: how far they are pushed ahead and aside. */
  private readonly skirt = new Float32Array(8);
  private readonly rear = new Float32Array(HEIGHTS);
  /** Where the back is: the place of the figure, turned along with a blow that goes around. */
  private readonly w: Stands = { x: 0, y: 0, z: 0, c: 1, s: 0, size: 1 };
  private c = 1;
  private s = 0;
  private joints: Solved | null = null;

  constructor(
    readonly wears: Wears,
    /** How much bigger than a man. */
    private readonly grown: number,
    fabric: Fabric = WOOL,
  ) {
    this.cloak = new Chain(CLOAK + 1, CLOAK_PIECE * grown, fabric);
    this.tab = wears.tab ? new Chain(3, TAB_PIECE * grown, RAGS) : null;
    this.tail = wears.tail ? new Chain(3, TAIL_PIECE * grown, HAIR) : null;
  }
  lose(): void {
    this.known = false;
    this.cloak.lose();
    this.tab?.lose();
    this.tail?.lose();
  }
  shift(x: number, y: number, z: number): void {
    for (const c of [this.cloak, this.tab, this.tail]) if (c) for (let i = 0; i < c.at.length; i += 3) [c.at[i], c.at[i + 1], c.at[i + 2]] = [c.at[i]! + x, c.at[i + 1]! + y, c.at[i + 2]! + z];
  }
  push(x: number, y: number, z: number): void {
    this.cloak.push(x, y, z);
    this.tab?.push(x * 0.7, y * 0.7, z * 0.7);
    this.tail?.push(x * 0.5, y * 0.5, z * 0.5);
  }

  /**
   * Which way the breadth of piece `i` goes: as that of the piece above it, bent the shortest way to where this one hangs, and from there
   * towards (rx, 0, rz), but only a little. Towards that alone it would flip over whenever it flies along the shoulders.
   */
  private across(i: number, rx: number, rz: number): void {
    const { at } = this.cloak;
    const a = i * 3;
    let [vx, vy, vz] = [at[a]! - at[a + 3]!, at[a + 1]! - at[a + 4]!, at[a + 2]! - at[a + 5]!];
    const l = sqrt(vx * vx + vy * vy + vz * vz) || 1;
    [vx, vy, vz] = [vx / l, vy / l, vz / l];
    const d = rx * vx + rz * vz;
    let [x, y, z] = [rx - vx * d, -vy * d, rz - vz * d];
    if (i) {
      const [ux, uy, uz] = [over[0]!, over[1]!, over[2]!];
      const k = (line[0]! * vx + line[1]! * vy + line[2]! * vz) / max(0.02, 1 + ux * vx + uy * vy + uz * vz);
      const [bx, by, bz] = [line[0]! - k * (ux + vx), line[1]! - k * (uy + vy), line[2]! - k * (uz + vz)];
      // How far it has to turn about its own line, and the less of it the less the shoulders say.
      const [cx, cy, cz] = [vy * bz - vz * by, vz * bx - vx * bz, vx * by - vy * bx];
      const turn = Math.atan2(x * cx + y * cy + z * cz, x * bx + y * by + z * bz) * min(1, x * x + y * y + z * z);
      const q = max(-WRUNG, min(WRUNG, turn));
      const [co, si] = [cos(q), sin(q)];
      [x, y, z] = [bx * co + cx * si, by * co + cy * si, bz * co + cz * si];
    }
    const n = sqrt(x * x + y * y + z * z) || 1;
    [line[0], line[1], line[2]] = [x / n, y / n, z / n];
    [over[0], over[1], over[2]] = [vx, vy, vz];
  }

  /** How far ahead of the middle a joint is, seen from the body as it stands now. */
  private ahead(m: M): number {
    return this.s * m[3]! + this.c * m[11]!;
  }

  /**
   * How far back the legs reach at each height, from the ground up to the hips. Legs come and go with every step, and cloth lies on what they
   * have pushed out: it goes out soon and comes back later, so that the steps do not beat on it.
   */
  private legs(dt: number, j: Solved): void {
    const { rear, known, grown } = this;
    const hips = this.ahead(j.hips!);
    const [soon, late] = known ? [1 - exp(-dt * 16), 1 - exp(-dt * 3.2)] : [1, 1];
    for (let k = 0; k < HEIGHTS; k++) {
      const y = (j.hips![7]! * k) / (HEIGHTS - 1);
      let z = hips;
      for (const [knee, foot] of [[j.shin_r, j.foot_r], [j.shin_l, j.foot_l]] as const) {
        if (!knee || !foot) continue;
        for (const [a, b] of [[j.hips!, knee], [knee, foot]] as const) {
          const [top, low] = a[7]! > b[7]! ? [a, b] : [b, a];
          if (y > top[7]! + REST * grown || y < low[7]! - REST * grown) continue;
          const u = min(1, max(0, (top[7]! - y) / max(0.02, top[7]! - low[7]!)));
          z = min(z, this.ahead(top) + (this.ahead(low) - this.ahead(top)) * u + 0.09 * grown);
        }
      }
      rear[k] = rear[k]! + (z - rear[k]!) * (z < rear[k]! ? soon : late);
    }
  }

  /** The back is in the way, and so are the legs: the cloak lies on them and is pushed out by them. */
  private readonly behind: Keep = (at, o, i) => {
    const [w, j] = [this.w, this.joints!];
    inward(w, at[o]!, at[o + 1]!, at[o + 2]!);
    const [neck, hips] = [j.chest!, j.hips!];
    const y = own[1]!;
    let wall: number;
    if (y > hips[7]!) {
      const u = min(1, (y - hips[7]!) / max(0.05, neck[7]! - hips[7]!));
      wall = this.ahead(hips) + (this.ahead(neck) - this.ahead(hips)) * u;
    } else {
      const { rear } = this;
      const q = max(0, min(HEIGHTS - 1.001, (y / max(0.05, hips[7]!)) * (HEIGHTS - 1)));
      const k = Math.floor(q);
      wall = rear[k]! + (rear[k + 1]! - rear[k]!) * (q - k);
    }
    let moved = false;
    // It may fly out behind somebody, but it is too heavy to stand up level with their shoulders.
    const { grown } = this;
    const [hx, hy, hz] = [own[0]! - j.cloak![3]!, own[1]! - j.cloak![7]!, own[2]! - j.cloak![11]!];
    const flat = sqrt(hx * hx + hz * hz);
    const above = hy + LEVEL * flat;
    const most = -SLOPE * flat;
    if (above > most) {
      const less = above - most - ease(above - most, SLOPE * flat);
      const k = 1 - (less * LEVEL) / (1 + LEVEL * LEVEL) / max(1e-4, flat);
      own[0] = j.cloak![3]! + hx * k;
      own[1] = own[1]! - less / (1 + LEVEL * LEVEL);
      own[2] = j.cloak![11]! + hz * k;
      moved = true;
    }
    // A back and legs are soft, and so is what lies on them: it comes to rest within a few centimetres.
    const soft = SOFT * grown;
    const deep = own[2]! - wall + soft;
    if (deep > 0) {
      own[2] = wall - soft + ease(deep, soft);
      moved = true;
    }
    // Nor does it wind around to the front.
    const side = min(0.3, 0.15 * i) * grown + 0.25 * max(0, wall - own[2]!);
    const out = Math.abs(own[0]!) - side * 0.6;
    if (out > 0) {
      own[0] = Math.sign(own[0]!) * (side * 0.6 + ease(out, side * 0.4));
      moved = true;
    }
    if (own[1]! < 0.03) {
      own[1] = 0.03;
      moved = true;
    }
    if (moved) outward(w, own[0]!, own[1]!, own[2]!, at, o);
  };
  /** The same for what hangs in front of the thighs. */
  private readonly front: Keep = (at, o) => {
    const [w, j] = [this.w, this.joints!];
    inward(w, at[o]!, at[o + 1]!, at[o + 2]!);
    const hips = j.hips!;
    const y = own[1]!;
    let wall = this.ahead(hips) + 0.02;
    for (const knee of [j.shin_r, j.shin_l]) {
      if (!knee) continue;
      const u = min(1.15, max(0, (hips[7]! - y) / max(0.12, hips[7]! - knee[7]!)));
      wall = max(wall, this.ahead(hips) + (this.ahead(knee) - this.ahead(hips)) * u - 0.02);
    }
    if (own[2]! < wall) {
      own[2] = wall;
      if (own[1]! < 0.03) own[1] = 0.03;
      outward(w, own[0]!, own[1]!, own[2]!, at, o);
    }
  };

  /** Behind whoever runs the air is never quite even: slow waves run down the cloak, and it leans to one side and to the other. */
  private stir(dt: number): void {
    const { even, wake } = this.cloak;
    const v = min(9, sqrt(even[0]! * even[0]! + even[2]! * even[2]!));
    this.round += dt * (1.6 + 0.62 * v) / sqrt(this.grown);
    const [x, z] = v > 0.05 ? [even[0]! / v, even[2]! / v] : [0, 0];
    const [to, up] = [0.13 * v * sin(this.round * 0.37), 0.17 * v];
    [wake[0], wake[1], wake[2], wake[3]] = [-z * to - x * up * 0.4, up, x * to - z * up * 0.4, this.round];
  }

  /** One picture further. `wx, wz`: the wind in metres a second. Writes the joints of the cloth into `j`, which are in the space of the figure. */
  step(dt: number, w: Stands, j: Solved, wx: number, wz: number): void {
    this.joints = j;
    const spin = w.spin ?? 0;
    [this.c, this.s] = [cos(spin), sin(spin)];
    const back = this.w;
    [back.x, back.y, back.z, back.size] = [w.x, w.y, w.z, w.size];
    [back.c, back.s] = [w.c * this.c - w.s * this.s, w.s * this.c + w.c * this.s];
    const { cloak, tab, tail, yaws, wears, grown } = this;
    const at = j.cloak!;
    const [c, s] = [w.c / w.size, w.s / w.size];
    const x = w.x + w.c * at[3]! + w.s * at[11]!;
    const y = w.y + w.size * at[7]!;
    const z = w.z - w.s * at[3]! + w.c * at[11]!;
    // It lies on the back before it falls: the way the back goes, and down.
    const chest = j.chest!;
    let [dx, dy, dz] = [-chest[1]!, -chest[5]!, -chest[9]!];
    const l = sqrt(dx * dx + dy * dy + dz * dz) || 1;
    [dx, dy, dz] = [dx / l * 0.45, dy / l * 0.45 - 0.55, dz / l * 0.45];
    const n = sqrt(dx * dx + dy * dy + dz * dz) || 1;
    [dx, dy, dz] = [dx / n, dy / n, dz / n];
    if (dt > 0 || !this.known) this.legs(dt, j);
    this.stir(dt);
    cloak.step(dt, x, y, z, c * dx + s * dz, dy, -s * dx + c * dz, wx, 0, wz, this.behind);

    if (wears.cloak) {
      // Shoulders turn at once, the hem comes after them.
      const [cx, cz] = [chest[0]!, chest[8]!];
      const to = Math.atan2(cz, cx);
      for (let i = 0; i < CLOAK; i++) {
        const goal = i ? yaws[i - 1]! : to;
        let d = goal - (this.known ? yaws[i]! : goal);
        d = Math.atan2(sin(d), cos(d)) * exp(-dt * (i ? 17 : 60));
        yaws[i] = goal - max(-WRUNG, min(WRUNG, d));
        const [rx, rz] = [cos(yaws[i]!), sin(yaws[i]!)];
        this.across(i, c * rx + s * rz, -s * rx + c * rz);
        cloak.joint(i, line[0]!, line[1]!, line[2]!, m, w.size * grown);
        inside(w, m, (j[PIECES[i]!] ??= fresh()));
      }
    } else {
      // One stiff piece: turned the way the middle of the chain hangs.
      const a = cloak.at;
      inward(w, a[6]! * 0.5 + a[9]! * 0.5, a[7]! * 0.5 + a[10]! * 0.5, a[8]! * 0.5 + a[11]! * 0.5);
      slant(at, own[0]! - at[3]!, own[1]! - at[7]!, own[2]! - at[11]!);
    }

    if (wears.robe) this.halves(dt, j);
    if (tab) {
      const h = j.hips!;
      const [ox, oy, oz] = [h[3]! + h[1]! * 0.08, h[7]! + h[5]! * 0.08, h[11]! + h[9]! * 0.08];
      tab.step(dt, w.x + w.c * ox + w.s * oz, w.y + w.size * oy, w.z - w.s * ox + w.c * oz, 0, -1, 0, wx * 0.6, 0, wz * 0.6, this.front);
      for (let i = 0; i < 2; i++) {
        tab.joint(i, c * h[0]! + s * h[8]!, 0, -s * h[0]! + c * h[8]!, m, w.size * grown);
        inside(w, m, (j[i ? 'tab1' : 'tab'] ??= fresh()));
      }
    }
    if (tail) {
      const h = j.head!;
      const [ox, oy, oz] = [h[3]! + h[1]! * 0.16 - h[2]! * 0.1, h[7]! + h[5]! * 0.16 - h[6]! * 0.1, h[11]! + h[9]! * 0.16 - h[10]! * 0.1];
      // Down the back of the head.
      const [ux, uy, uz] = [-h[1]! * 0.8 - h[2]! * 0.6, -h[5]! * 0.8 - h[6]! * 0.6, -h[9]! * 0.8 - h[10]! * 0.6];
      tail.step(dt, w.x + w.c * ox + w.s * oz, w.y + w.size * oy, w.z - w.s * ox + w.c * oz, c * ux + s * uz, uy, -s * ux + c * uz, wx, 0, wz);
      for (let i = 0; i < 2; i++) {
        tail.joint(i, c * h[0]! + s * h[8]!, 0, -s * h[0]! + c * h[8]!, m, w.size * grown);
        inside(w, m, (j[i ? 'tail1' : 'tail'] ??= fresh()));
      }
    }
    this.known = true;
  }

  /** Both halves alike, against the way it goes, and what is lower more. */
  private trail(dt: number): void {
    const { skirt, was, w, known } = this;
    if (!known || dt <= 0) {
      if (!known) skirt.fill(0);
    } else {
      const [dx, dz] = [(w.x - was[0]!) / dt, (w.z - was[1]!) / dt];
      const [aside, ahead] = [w.c * dx - w.s * dz, w.s * dx + w.c * dz];
      const slope = (v: number): number => max(-0.55, min(0.55, -v * 0.07));
      const [a, b] = [1 - exp(-dt * 7), 1 - exp(-dt * 4)];
      for (let n = 0; n < 8; n += 4) {
        skirt[n] = skirt[n]! + (slope(aside) - skirt[n]!) * a;
        skirt[n + 1] = skirt[n + 1]! + (slope(ahead) - skirt[n + 1]!) * a;
        skirt[n + 2] = skirt[n + 2]! + (slope(aside) * 1.6 - skirt[n + 2]!) * b;
        skirt[n + 3] = skirt[n + 3]! + (slope(ahead) * 1.6 - skirt[n + 3]!) * b;
      }
    }
    [was[0], was[1]] = [w.x, w.z];
  }

  /** Each half of a skirt goes where its knee goes, a little late, and what hangs under the knee goes with the shin. */
  private halves(dt: number, j: Solved): void {
    const { skirt, known } = this;
    const robe = j.robe!;
    const k = known ? 1 - exp(-dt * 14) : 1;
    if (this.wears.floats) this.trail(dt);
    for (let n = 0; n < 2; n++) {
      const knee = n ? j.shin_l : j.shin_r;
      const foot = n ? j.foot_l : j.foot_r;
      const o = n * 4;
      if (knee && !this.wears.floats) {
        const down = max(0.08, robe[7]! - knee[7]!);
        // In the axes of the hips: aside and ahead.
        const [ex, ez] = [knee[3]! - robe[3]!, knee[11]! - robe[11]!];
        const fx = (robe[0]! * ex + robe[8]! * ez - (n ? 0.115 : -0.115)) / down;
        const fz = min(3.4, (robe[2]! * ex + robe[10]! * ez) / down);
        skirt[o] = late(skirt[o]!, fx * 0.8, k, 0.1, 0.1);
        skirt[o + 1] = late(skirt[o + 1]!, fz, k, 0.02, 0.2);
        if (foot) {
          const low = max(0.12, knee[7]! - foot[7]!);
          const [gx, gz] = [foot[3]! - knee[3]!, foot[11]! - knee[11]!];
          skirt[o + 2] = late(skirt[o + 2]!, ((robe[0]! * gx + robe[8]! * gz) / low) * 0.7, k, 0.12, 0.12);
          skirt[o + 3] = late(skirt[o + 3]!, max(-1.5, min(0.7, (robe[2]! * gx + robe[10]! * gz) / low)) * 0.85, k, 0.1, 0.12);
        }
      }
      const out = (j[n ? 'robe_l' : 'robe_r'] ??= fresh());
      hung(robe, skirt[o]!, skirt[o + 1]!, out);
      if (!this.wears.hem) continue;
      const hem = (j[n ? 'hem_l' : 'hem_r'] ??= fresh());
      hung(robe, skirt[o + 2]!, skirt[o + 3]!, hem);
      // Both pieces meet at the knee.
      for (let i = 0; i < 12; i += 4) hem[i + 3] = out[i + 3]! + (hem[i + 1]! - out[i + 1]!) * KNEES;
    }
  }
}
/** A matrix of the world in the space of a figure again. */
function inside(w: Stands, a: M, o: M): void {
  const k = 1 / (w.size * w.size);
  for (let q = 0; q < 4; q++) {
    const [x, y, z] = [a[q]! - (q === 3 ? w.x : 0), a[4 + q]! - (q === 3 ? w.y : 0), a[8 + q]! - (q === 3 ? w.z : 0)];
    o[q] = (w.c * x - w.s * z) * k;
    o[4 + q] = y / w.size;
    o[8 + q] = (w.s * x + w.c * z) * k;
  }
}
/** One stiff piece turns as a whole, so that what hangs down of it points the way (x, y, z). */
function slant(m: M, x: number, y: number, z: number): void {
  const k = sqrt(m[1]! * m[1]! + m[5]! * m[5]! + m[9]! * m[9]!) || 1;
  const l = sqrt(x * x + y * y + z * z) || 1;
  const [ux, uy, uz] = [-x / l, -y / l, -z / l];
  const d = (m[0]! * ux + m[4]! * uy + m[8]! * uz) / k;
  let [rx, ry, rz] = [m[0]! / k - ux * d, m[4]! / k - uy * d, m[8]! / k - uz * d];
  const n = sqrt(rx * rx + ry * ry + rz * rz) || 1;
  rx /= n;
  ry /= n;
  rz /= n;
  m[0] = rx * k;
  m[4] = ry * k;
  m[8] = rz * k;
  m[1] = ux * k;
  m[5] = uy * k;
  m[9] = uz * k;
  m[2] = (ry * uz - rz * uy) * k;
  m[6] = (rz * ux - rx * uz) * k;
  m[10] = (rx * uy - ry * ux) * k;
}
/** A piece of cloth held where the hips hold it: it hangs straight down, but for a slope aside and a slope ahead. */
function hung(robe: M, x: number, z: number, o: M): void {
  const k = sqrt(robe[0]! * robe[0]! + robe[4]! * robe[4]! + robe[8]! * robe[8]!) || 1;
  const n = 1 / (sqrt(robe[0]! * robe[0]! + robe[8]! * robe[8]!) || 1);
  // Aside and ahead of the hips, on the level.
  const [ax, az] = [robe[0]! * n, robe[8]! * n];
  const l = k / sqrt(1 + x * x + z * z);
  // Swung far out it turns as well, or a thigh would come through what lies on it.
  const turn = Math.atan(z) * 0.7;
  const [c, s] = [cos(turn) * k, sin(turn) * k];
  o[0] = ax * k; o[1] = -(ax * x - az * z) * l; o[2] = -az * c; o[3] = robe[3]!;
  o[4] = 0; o[5] = l; o[6] = s; o[7] = robe[7]!;
  o[8] = az * k; o[9] = -(az * x + ax * z) * l; o[10] = ax * c; o[11] = robe[11]!;
}
