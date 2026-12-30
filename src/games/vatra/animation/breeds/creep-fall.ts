import type { Joint } from '../../stage/poses';
import { Fall, type Bones } from './beast-fall';
import { clamp, cos, exp, max, min, sin, soft, sqrt, type M, type V } from './beast-bones';
import { placesOf, ROUND, tipsOf } from './creep-bones';
import type { Falling } from './types';

/**
 * How the five of them end. A spider draws its legs in and turns over, a snake lets go link by link from the head on, a bat comes down like a wet cloth:
 * they hang together by the bones of beast-fall.ts. A flame goes out, and what was in it drops. A puffball goes flat.
 */
type Throw = (i: number, x: number, y: number, z: number) => readonly [number, number, number];
type Worlds = readonly (readonly number[])[];
type Rod = readonly [number, number, number];
/** A rod that grows shorter: to which part of its length, between which seconds. Or, for two points that may not come nearer, when that is over. */
interface Pull {
  rod: number;
  to: number;
  from: number;
  till: number;
}

class Living extends Fall {
  private age = 0;
  private readonly rods0: Float64Array;
  private readonly apart0: Float64Array;
  constructor(b: Bones, private readonly draws: readonly Pull[], private readonly lets: readonly Pull[], names: readonly Joint[], world: Worlds, throwAt: Throw, size: number, private readonly frozen: boolean) {
    super(b, names, world, throwAt, size, frozen);
    this.rods0 = this['rods'].slice();
    this.apart0 = this['apart'].slice();
  }
  override step(dt: number, under: (x: number, z: number) => number): void {
    this.age += dt;
    if (!this.frozen) {
      for (const q of this.draws) this['rods'][q.rod] = this.rods0[q.rod]! * (1 + (q.to - 1) * soft(q.from, q.till, this.age));
      for (const q of this.lets) this['apart'][q.rod] = this.apart0[q.rod]! * (1 + (q.to - 1) * soft(q.from, q.till, this.age));
    }
    super.step(dt, under);
    // As long as something still pulls it does not lie still.
    if (this.age < 1.2) this.still = 0;
  }
}
/** Throws it, and turns it over at the same time: round its long side, with so many metres a second at one metre from the middle. */
const tipped = (throwAt: Throw, world: Worlds, names: readonly Joint[], on: Joint, turn: number): Throw => {
  const w = world[max(0, names.indexOf(on))]!;
  const [x0, y0, z0] = [w[3]!, w[7]!, w[11]!];
  // Its own side, and the way it looks.
  const [sx, sz] = [w[0]!, w[8]!];
  return (i, x, y, z) => {
    const v = throwAt(i, x, y, z);
    const a = (x - x0) * sx + (z - z0) * sz;
    const h = y - y0;
    return [v[0] - turn * h * sx, v[1] + turn * a, v[2] - turn * h * sz];
  };
};
const J = (s: string): Joint => s as Joint;

/* ------------------------------------------------------------------------------------------------------------------------------ spider */
const spiderBones = (): { b: Bones; draws: Pull[] } => {
  const [at, tips] = [placesOf('spider'), tipsOf('spider')];
  const points: [Joint, V, number][] = [
    ['chest', [0, 0.52, 0.34], 0.09], ['chest', [0.14, 0.5, 0.1], 0.07], ['chest', [-0.14, 0.5, 0.1], 0.07], ['chest', [0, 0.42, 0.12], 0.05], ['chest', [0, 0.53, -0.04], 0.06],
    [J('s2'), [0, 0.66, -0.36], 0.20], [J('s2'), [0, 0.52, -0.74], 0.12], [J('s2'), [0.2, 0.6, -0.5], 0.1], [J('s2'), [-0.2, 0.6, -0.5], 0.1],
  ];
  const rods: Rod[] = [];
  const all = (from: number, n: number): void => {
    for (let i = from; i < from + n; i++) for (let k = i + 1; k < from + n; k++) rods.push([i, k, 1]);
  };
  all(0, 5);
  all(5, 4);
  rods.push([4, 5, 1], [4, 6, 0.3], [0, 5, 0.25]);
  const apart: Rod[] = [[6, 0, 0.8], [6, 3, 0.75]];
  const joints: Bones['joints'] = { chest: [4, 0, 1], jaw_r: [4, 0, 1], jaw_l: [4, 0, 1], t1: [4, 0, 1], t2: [4, 0, 1], t3: [4, 0, 1], t4: [4, 0, 1], [J('s1')]: [4, 5, 1], [J('s2')]: [5, 6, 7] };
  const draws: Pull[] = [];
  for (let i = 0; i < 8; i++) {
    const l = `l${i + 1}`;
    const [hip, knee, heel, tip] = [at[l + 'a']!, at[l + 'b']!, at[l + 'd']!, tips[l]!];
    const n = points.length;
    points.push(['chest', hip, 0.03], [J(l + 'b'), knee, 0.03], [J(l + 'd'), heel, 0.025], [J(l + 'd'), tip, 0.012]);
    rods.push([n, 0, 1], [n, 4, 1], [n, 3, 1], [n, i < 4 ? 2 : 1, 1], [n, n + 1, 1], [n + 1, n + 2, 1], [n + 2, n + 3, 1]);
    apart.push([n, n + 2, 0.18], [n + 1, n + 3, 0.7]);
    // The knee folds, and the foot comes in under the breast. No two legs at the same moment.
    const late = 0.05 + 0.045 * ((i * 5) % 8);
    draws.push({ rod: rods.length, to: 0.34 + 0.03 * (i % 3), from: late, till: late + 0.55 });
    rods.push([n, n + 2, 0.10]);
    draws.push({ rod: rods.length, to: 0.22 + 0.04 * ((i * 3) % 4), from: late, till: late + 0.6 });
    rods.push([n + 3, 3, 0.12]);
    joints[J(l + 'a')] = [n, n + 1, 3];
    joints[J(l + 'b')] = joints[J(l + 'c')] = [n + 1, n + 2, 3];
    joints[J(l + 'd')] = [n + 2, n + 3, 3];
  }
  return { b: { points, rods, apart, joints }, draws };
};
let spiders: ReturnType<typeof spiderBones> | null = null;
export const spiderFalls = (names: readonly Joint[], world: Worlds, throwAt: Throw, size: number, frozen: boolean): Falling => {
  spiders ??= spiderBones();
  const side = Math.random() < 0.5 ? -1 : 1;
  const up: Throw = (i, x, y, z) => {
    const v = throwAt(i, x, y, z);
    return [v[0], v[1] + 2.1, v[2]];
  };
  return new Living(spiders.b, spiders.draws, [], names, world, frozen ? throwAt : tipped(up, world, names, 'chest', side * (4.6 + Math.random())), size, frozen);
};

/* ----------------------------------------------------------------------------------------------------------------------------- serpent */
const LINKS = 16;
const serpentBones = (): { b: Bones; lets: Pull[] } => {
  const at = placesOf('serpent');
  const points: [Joint, V, number][] = [];
  const rods: Rod[] = [];
  const apart: Rod[] = [];
  const lets: Pull[] = [];
  // Its middle, from the skull to the tip of the tail, and beside every link a point that says which way is up.
  for (let i = 0; i <= LINKS; i++) {
    const p = i < LINKS ? at[`s${i + 1}`]! : tipsOf('serpent').tail!;
    points.push([J(`s${min(i + 1, LINKS)}`), p, ROUND[i]! * 0.78]);
    if (i) rods.push([i - 1, i, 1]);
  }
  for (let i = 0; i < LINKS; i++) {
    const [p, q] = [points[i]![1], points[i + 1]![1]];
    points.push([J(`s${i + 1}`), [0.24, 0, (p[2] + q[2]) / 2], 0.04]);
    const n = LINKS + 1 + i;
    rods.push([n, i, 1], [n, i + 1, 1]);
    if (i) rods.push([n - 1, n, 0.35]);
  }
  const snout = points.length;
  const s = at.head!;
  points.push(['head', [0, -0.05, s[2] + 0.42], 0.10], ['head', [0.15, 0.02, s[2] + 0.1], 0.08]);
  rods.push([0, snout, 1], [0, snout + 1, 1], [snout, snout + 1, 1], [snout + 1, LINKS + 1, 0.2]);
  apart.push([snout, 1, 0.86]);
  for (let i = 0; i + 2 <= LINKS; i++) apart.push([i, i + 2, 0]);
  // What holds the neck up gives way from the head on, one link after the other.
  for (let i = 0; i < 5; i++)
    for (let k = i + 2; k <= 6; k++) {
      lets.push({ rod: apart.length, to: 0.2, from: 0.10 + 0.13 * i, till: 0.36 + 0.14 * i });
      apart.push([i, k, 0.98]);
    }
  const joints: Bones['joints'] = { chest: [0, 1, 17], head: [0, snout, snout + 1], jaw: [0, snout, snout + 1], t1: [0, snout, snout + 1], t2: [0, snout, snout + 1] };
  for (let i = 0; i < LINKS; i++) joints[J(`s${i + 1}`)] = [i, i + 1, LINKS + 1 + i];
  return { b: { points, rods, apart, joints }, lets };
};
let snakes: ReturnType<typeof serpentBones> | null = null;
class Snake extends Living {
  /** However it lay when it was hit, two links never fold together more sharply than this. */
  constructor(...a: ConstructorParameters<typeof Living>) {
    super(...a);
    const long = this['rods'][0]!;
    a[0].apart.forEach(([, , much], i) => {
      if (!much) this['apart'][i] = long * 1.62;
    });
  }
}
export const serpentFalls = (names: readonly Joint[], world: Worlds, throwAt: Throw, size: number, frozen: boolean): Falling => {
  snakes ??= serpentBones();
  const slack: Throw = (i, x, y, z) => {
    const v = throwAt(i, x, y, z);
    // The blow throws the raised part; the rest is too heavy.
    const k = i < 5 || i > 32 ? 0.7 : 0.12;
    return [v[0] * k, v[1] * k, v[2] * k];
  };
  return new Snake(snakes.b, [], snakes.lets, names, world, slack, size, frozen);
};

/* --------------------------------------------------------------------------------------------------------------------------------- bat */
const batBones = (): Bones => {
  const [at, tips] = [placesOf('bat'), tipsOf('bat')];
  const points: [Joint, V, number][] = [
    ['chest', [0, 0.40, 0.12], 0.08], ['chest', at.wing_l!, 0.04], ['chest', at.wing_r!, 0.04], ['chest', [0, 0.30, 0.02], 0.05], ['hips', [0, 0.33, -0.20], 0.06], ['head', [0, 0.44, 0.33], 0.06], ['head', [0.07, 0.50, 0.19], 0.05],
  ];
  const rods: Rod[] = [];
  for (let i = 0; i < 4; i++) for (let k = i + 1; k < 4; k++) rods.push([i, k, 1]);
  rods.push([4, 3, 1], [4, 1, 0.6], [4, 2, 0.6], [5, 0, 1], [6, 0, 1], [5, 6, 1], [5, 3, 0.15], [6, 2, 0.2]);
  const apart: Rod[] = [[5, 3, 0.8], [4, 0, 0.85]];
  const joints: Bones['joints'] = { chest: [3, 0, 1], hips: [3, 4, 1], head: [0, 5, 6], jaw: [0, 5, 6], ear_r: [0, 5, 6], ear_l: [0, 5, 6] };
  for (const [side, top, a, b, c, w, l] of [['r', 2, 'l1', 'l2', 'l3', ['s1', 's2'], 'l4'], ['l', 1, 'l5', 'l6', 'l7', ['s3', 's4'], 'l8']] as const) {
    const arm = `wing_${side}`;
    const n = points.length;
    const [elbow, wrist, foot, hem] = [n, n + 1, n + 2, n + 3];
    points.push([J(arm + '1'), at[arm + '1']!, 0.02], [J(arm + '2'), at[arm + '2']!, 0.02], [J(l + 'b'), tips[l]!, 0.02], [J(w[0]), tips[w[0]]!, 0.008]);
    rods.push([top, elbow, 1], [elbow, wrist, 1], [4, foot, 1], [3, foot, 0.2], [hem, elbow, 1], [hem, top, 0.8], [hem, wrist, 0.6], [hem, foot, 0.6]);
    apart.push([top, wrist, 0.45], [elbow, 3, 0.7]);
    joints[J(arm)] = [top, elbow, hem];
    joints[J(arm + '1')] = [elbow, wrist, hem];
    joints[J(arm + '2')] = [wrist, elbow, hem];
    joints[J(w[0])] = [elbow, hem, top];
    joints[J(w[1])] = [elbow, hem, wrist];
    joints[J(l + 'a')] = joints[J(l + 'b')] = [4, foot, top];
    [a, b, c].forEach((q, i) => {
      const k = points.length;
      points.push([J(q + 'b'), at[q + 'b']!, 0.012], [J(q + 'b'), tips[q]!, 0.008]);
      rods.push([wrist, k, 1], [k, k + 1, 1], [k, elbow, 0.12], i ? [k, k - 2, 0.5] : [k, elbow, 0.3], i ? [k + 1, k - 1, 0.5] : [k + 1, wrist, 0.3]);
      if (i === 2) rods.push([k + 1, hem, 0.6], [k, hem, 0.4]);
      apart.push([wrist, k + 1, 0.7]);
      joints[J(q + 'a')] = [wrist, k, elbow];
      joints[J(q + 'b')] = [k, k + 1, elbow];
    });
  }
  return { points, rods, apart, joints };
};
let bats: Bones | null = null;
export const batFalls = (names: readonly Joint[], world: Worlds, throwAt: Throw, size: number, frozen: boolean): Falling =>
  new Fall((bats ??= batBones()), names, world, tipped(throwAt, world, names, 'chest', (Math.random() - 0.5) * 9), size, frozen);

/* -------------------------------------------------------------------------------------------------------------------------- wisp, puff */
/** Those two have nothing that could hang together: every joint goes its own way, but not at random. */
abstract class Ending implements Falling {
  readonly out: number[][];
  still = 0;
  protected age = 0;
  protected readonly from: readonly (readonly number[])[];
  protected readonly v: [number, number, number];
  /** Where the middle of it is, and how far it has gone since it died. */
  protected readonly o: V;
  protected readonly went: V = [0, 0, 0];
  constructor(protected readonly names: readonly Joint[], world: Worlds, throwAt: Throw, protected readonly size: number, on: string) {
    this.from = world.map((w) => [...w]);
    this.out = world.map((w) => [...w]);
    const w = world[max(0, names.indexOf(J(on)))]!;
    const p = placesOf(on === 'hips' ? 'puff' : 'wisp')[on]!;
    this.o = [0, 4, 8].map((r) => w[r]! * p[0] + w[r + 1]! * p[1] + w[r + 2]! * p[2] + w[r + 3]!) as unknown as V;
    this.v = [...throwAt(0, this.o[0], this.o[1], this.o[2])];
  }
  shift(x: number, y: number, z: number): void {
    [this.o[0], this.o[1], this.o[2]] = [this.o[0] + x, this.o[1] + y, this.o[2] + z];
    for (const m of [...this.out, ...(this.from as number[][])]) [m[3], m[7], m[11]] = [m[3]! + x, m[7]! + y, m[11]! + z];
  }
  protected fly(dt: number, under: (x: number, z: number) => number, thick: number, bounce: number): boolean {
    const { v, o, went } = this;
    v[1] -= 17 * dt;
    for (let i = 0; i < 3; i++) {
      went[i]! += v[i]! * dt;
    }
    const g = under(o[0] + went[0], o[2] + went[2]);
    if (!Number.isFinite(g) || g - (o[1] + went[1]) > 0.9) {
      if (!Number.isFinite(g)) return false;
      // A wall.
      went[0] -= v[0] * dt;
      went[2] -= v[2] * dt;
      v[0] = v[2] = 0;
      return false;
    }
    if (o[1] + went[1] > g + thick) return false;
    went[1] = g + thick - o[1];
    v[1] = v[1] < -1.2 ? -v[1] * bounce : 0;
    const k = exp(-dt * 7);
    v[0] *= k;
    v[2] *= k;
    return true;
  }
  /** o = the joint as it was when it died, made so much wider and higher around p, turned, and moved. */
  protected put(i: number, p: V, wide: number, high: number, turn: M | null, x: number, y: number, z: number): void {
    const [f, o] = [this.from[i]!, this.out[i]!];
    for (let c = 0; c < 4; c++) {
      let a = f[c]! - (c === 3 ? p[0] : 0);
      let b = f[4 + c]! - (c === 3 ? p[1] : 0);
      let e = f[8 + c]! - (c === 3 ? p[2] : 0);
      if (turn) [a, b, e] = [turn[0]! * a + turn[1]! * b + turn[2]! * e, turn[4]! * a + turn[5]! * b + turn[6]! * e, turn[8]! * a + turn[9]! * b + turn[10]! * e];
      o[c] = a * wide + (c === 3 ? p[0] + x : 0);
      o[4 + c] = b * high + (c === 3 ? p[1] + y : 0);
      o[8 + c] = e * wide + (c === 3 ? p[2] + z : 0);
    }
  }
  abstract step(dt: number, under: (x: number, z: number) => number): void;
}

/** The flame shrinks upwards and is gone. The kernel drops, bounces and rolls a little, and the soot comes down after it. */
class Out extends Ending {
  private roll = 0;
  private readonly turn: M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  step(dt: number, under: (x: number, z: number) => number): void {
    if (dt <= 0) return;
    this.age += dt;
    const { went, v, turn, o, names, age } = this;
    const lies = this.fly(dt, under, 0.10 * this.size, 0.34);
    const speed = sqrt(v[0] ** 2 + v[2] ** 2);
    this.roll += (speed * (lies ? 9 : 4) + (lies ? 0 : 3)) * dt;
    this.still = lies && speed < 0.05 && v[1] === 0 && age > 1 ? this.still + dt : 0;
    const n = speed > 1e-3 ? 1 / speed : 0;
    // It rolls the way it goes: around an axis that lies across that way.
    const [ax, az] = n ? [v[2] * n, -v[0] * n] : [1, 0];
    const [c, s] = [cos(this.roll), sin(this.roll)];
    turn[0] = c + ax * ax * (1 - c);
    turn[1] = -az * s;
    turn[2] = ax * az * (1 - c);
    turn[4] = az * s;
    turn[5] = c;
    turn[6] = -ax * s;
    turn[8] = turn[2]!;
    turn[9] = ax * s;
    turn[10] = c + az * az * (1 - c);
    const gone = soft(0, 0.42, age);
    const small = max(0.001, 1 - gone);
    // It stays with the kernel at first and is torn off it while it goes out.
    const trails = 1 - 0.45 * gone;
    for (let i = 0; i < names.length; i++) {
      const j = names[i]!;
      if (j === 'chest') this.put(i, o, 1, 1, turn, went[0], went[1], went[2]);
      else if (j[0] === 't' || j[0] === 's') this.put(i, o, small * small, max(0.001, small * (1 + 0.9 * gone)), null, went[0] * trails, 0.45 * gone + went[1] * 0.3, went[2] * trails);
      else {
        const late = 0.25 + 0.2 * (j.charCodeAt(1) % 3);
        const k = max(0.001, 1 - soft(0.9, 1.6, age + late * 0.5));
        this.put(i, o, k * (1 + 0.5 * gone), k * max(0.12, 1 - gone), null, went[0] * 0.8, went[1] - 0.02, went[2] * 0.8);
      }
    }
  }
}
export const wispFalls = (names: readonly Joint[], world: Worlds, throwAt: Throw, size: number): Falling => new Out(names, world, throwAt, size, 'chest');

/** Air and spores go out of it. When it has burst by itself only a torn skin is left, and what glowed in it is gone. */
class Flat extends Ending {
  private readonly burst: boolean;
  private readonly foot: V;
  private high = 1;
  private pace = 0;
  constructor(names: readonly Joint[], world: Worlds, throwAt: Throw, size: number) {
    super(names, world, throwAt, size, 'hips');
    const c = this.from[max(0, names.indexOf('chest'))]!;
    this.burst = sqrt(c[0]! ** 2 + c[4]! ** 2 + c[8]! ** 2) > 1.36 * size;
    this.foot = [this.o[0], this.o[1] - 0.2 * size, this.o[2]];
    if (this.burst) this.v.fill(0);
  }
  override shift(x: number, y: number, z: number): void {
    super.shift(x, y, z);
    [this.foot[0], this.foot[1], this.foot[2]] = [this.foot[0] + x, this.foot[1] + y, this.foot[2] + z];
  }
  step(dt: number, under: (x: number, z: number) => number): void {
    if (dt <= 0) return;
    this.age += dt;
    const { went, names, age, foot, burst } = this;
    const lies = this.fly(dt, under, 0.20 * this.size, 0.1);
    this.still = lies && age > 1.6 ? this.still + dt : 0;
    // Like a cushion somebody has sat on: too low at first, then a little up again.
    const to = burst ? 0.13 : 0.30;
    const n = Math.ceil(dt * 120);
    for (let i = 0; i < n; i++) {
      this.pace += ((to - this.high) * (burst ? 190 : 60) - this.pace * (burst ? 17 : 8.5)) * (dt / n);
      this.high = clamp(this.high + this.pace * (dt / n), 0.08, 1.2);
    }
    const flat = 1 - this.high;
    const wide = 1 + (burst ? 0.12 : 0.34) * flat;
    const dim = max(0.001, burst ? 1 - soft(0, 0.12, age) : 1 - 0.75 * soft(0.1, 0.9, age));
    for (let i = 0; i < names.length; i++) {
      const j = names[i]!;
      const glows = j === 't1' || j === 's1';
      const legs = j[0] === 'l';
      if (glows && burst) this.put(i, foot, dim, dim, null, went[0], went[1], went[2]);
      else if (glows) this.put(i, foot, wide * (j === 't1' ? 0.4 + 0.6 * dim : 0.97), this.high * (j === 't1' ? 0.3 + 0.7 * dim : 0.96), null, went[0], went[1], went[2]);
      else if (legs) this.put(i, foot, 1 + 0.25 * flat, max(0.3, this.high), null, went[0], went[1], went[2]);
      else this.put(i, foot, wide, this.high, null, went[0], went[1], went[2]);
    }
  }
}
export const puffFalls = (names: readonly Joint[], world: Worlds, throwAt: Throw, size: number): Falling => new Flat(names, world, throwAt, size);
