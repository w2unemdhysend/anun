import { P } from '../../stage/posing';
import type { Foe } from '../../realm/types';
import type { Around } from '../drive';
import type { Mover } from '../mover';
import { abs, acos, atan2, back, clamp, cos, further, hang, hump, max, min, PI, seat, sin, soft, spot, Springs, turned, wrap, type M, type V } from './beast-bones';
import { after, Creep, hypot } from './creep-bones';
import { Planted } from './creep-feet';
import { spiderFalls } from './creep-fall';
import { DEAD, type Breed } from './types';

/** How steeply the last link of a leg comes down: along the leg, and upwards. */
const STEEP = [0.34, 0.94] as const;
/** Which goes with which: 1, 3 on the right with 2, 4 on the left, and the other four half a round later. */
const TURNS = [0.03, 0.5, 0.97, 0.47, 0.53, 0.0, 0.48, 0.98];

/** One leg, worked out in the upright plane through its hip and its foot. Its knee is always the highest point. */
class Strut {
  /** Where it stands at rest, and which way that is from the hip. */
  private readonly ux: number;
  private readonly uz: number;
  private readonly A: number;
  private readonly B: number;
  private readonly D: number;
  private readonly wa: number;
  private readonly wb: number;
  private readonly wd: number;
  private readonly m: M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  constructor(readonly at: readonly [V, V, V, V], readonly tip: V, private readonly out: readonly [M, M, M, M]) {
    const [h, b, , d] = at;
    const n = hypot(tip[0] - h[0], tip[2] - h[2]);
    this.ux = (tip[0] - h[0]) / n;
    this.uz = (tip[2] - h[2]) / n;
    const r = (p: V): number => (p[0] - h[0]) * this.ux + (p[2] - h[2]) * this.uz;
    this.A = hypot(r(b), b[1] - h[1]);
    this.wa = atan2(b[1] - h[1], r(b));
    this.B = hypot(r(d) - r(b), d[1] - b[1]);
    this.wb = atan2(d[1] - b[1], r(d) - r(b));
    this.D = hypot(r(tip) - r(d), tip[1] - d[1]);
    this.wd = atan2(tip[1] - d[1], r(tip) - r(d));
  }
  /** x, y, z: where its foot is, in the space of the breast `on`. steep: 1 as it stands, 0 the last link lies along the leg. */
  solve(on: M, x: number, y: number, z: number, steep = 1): void {
    const { at, A, B, D } = this;
    const h = at[0];
    let px = x - h[0];
    let pz = z - h[2];
    let r = hypot(px, pz);
    if (r < 0.03) {
      px = this.ux;
      pz = this.uz;
      r = 0.03;
    } else {
      px /= r;
      pz /= r;
    }
    const v = y - h[1];
    const e = STEEP[0] + (1 - steep) * 0.45;
    let rd = r - D * e;
    let yd = v + D * STEEP[1] * (0.35 + 0.65 * steep);
    let n = hypot(rd, yd);
    const most = (A + B) * 0.997;
    if (n > most) {
      rd *= most / n;
      yd *= most / n;
      n = most;
    }
    // Folded up as far as it goes: then the foot is not quite where it should be, but nothing comes apart.
    const least = abs(A - B) + 0.03;
    if (n < least) {
      const k = least / max(n, 1e-4);
      rd *= k;
      yd *= k;
      n = least;
    }
    const up = atan2(yd, rd) + acos(clamp((A * A + n * n - B * B) / (2 * A * n), -1, 1));
    const kr = A * cos(up);
    const ky = A * sin(up);
    this.lay(0, up - this.wa, px, pz, h[0], h[1], h[2], on);
    const down = atan2(yd - ky, rd - kr) - this.wb;
    this.lay(1, down, px, pz, h[0] + px * kr, h[1] + ky, h[2] + pz * kr, on);
    // The third one is stiff with the second.
    const b = this.out[1];
    const c = this.out[2];
    for (let i = 0; i < 12; i++) c[i] = b[i]!;
    this.lay(3, atan2(v - yd, r - rd) - this.wd, px, pz, h[0] + px * rd, h[1] + yd, h[2] + pz * rd, on);
  }
  private lay(i: 0 | 1 | 3, a: number, px: number, pz: number, x: number, y: number, z: number, on: M): void {
    const { ux, uz, m } = this;
    const c = cos(a);
    const s = sin(a);
    m[0] = c * px * ux + pz * uz;
    m[1] = -s * px;
    m[2] = c * px * uz - pz * ux;
    m[4] = s * ux;
    m[5] = c;
    m[6] = s * uz;
    m[8] = c * pz * ux - px * uz;
    m[9] = -s * pz;
    m[10] = c * pz * uz + px * ux;
    seat(m, x, y, z, this.at[i]);
    after(this.out[i], on, m);
  }
}

/** Numbers of its body, each on a spring. */
const [LOW, AHEAD, SIDE, PITCH, YAW, ROLL, BELLY, BELLY_YAW, TAIL, JAW, PALP, SLOPE, LEAN, OVER] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

export class Spider extends Creep {
  readonly legs: Strut[] = [];
  readonly feet: Planted;
  readonly body = new Springs(14, 12);
  /** Feet that hang on the body: where they are in the space of the breast. */
  readonly loose = new Springs(24, 20);
  /** Where each foot is right now, in the world. */
  readonly tip = new Float64Array(24);
  private readonly steep = new Float64Array(8).fill(1);
  private spin = 0;
  private yaw = 0;
  private fell = 0;
  private own: Float32Array | null = null;
  private readonly p: V = [0, 0, 0];
  private readonly q: V = [0, 0, 0];

  constructor() {
    super('spider');
    this.feet = new Planted(8, TURNS, 0.17, 0.62, [0.62, 0.15], { who: 'spider', hero: false, heavy: 0.1, scuff: false }, 0);
  }

  private around!: Around;
  private readonly under = (x: number, z: number): number => this.ground(this.around, x, z);

  protected override shifted(x: number, y: number, z: number): void {
    this.feet.shift(x, y, z);
    for (let i = 0; i < 24; i += 3) {
      this.tip[i]! += x;
      this.tip[i + 1]! += y;
      this.tip[i + 2]! += z;
    }
  }
  protected move(m: Mover, f: Foe, t: number, around: Around, anew: boolean): void {
    const { body, feet, at, bones, go, u, act, mode } = this;
    const { to, fast, x: now } = body;
    const own = (this.own ??= m.own);
    if (!this.legs.length)
      for (let i = 0; i < 8; i++) {
        const j = `l${i + 1}`;
        this.legs.push(new Strut(['a', 'b', 'c', 'd'].map((q) => at[j + q]!) as [V, V, V, V], this.tips[j]!, ['a', 'b', 'c', 'd'].map((q) => bones[j + q]!) as [M, M, M, M]));
      }
    if (anew) {
      feet.clock = 2 + own[5]!;
      this.spin = this.fell = 0;
      this.yaw = m.yaw.x;
    }
    const spin = t > 0 ? wrap(m.yaw.x - this.yaw) / t : 0;
    this.yaw = m.yaw.x;
    const v = m.speed;
    const flies = !f.grounded && (f.act === 'hit' || f.thrown > 0 || abs(f.vy) > 2.5);

    /* What it wants. */
    to.fill(0);
    fast.fill(11);
    let wide = 1 + 0.05 * own[1]!;
    let raised = 0;
    const calm = 1 - min(1, v / 2);
    const time = m.time;
    to[LOW] = -0.02 * min(1, v / 4) + 0.010 * calm * sin(time * 1.5) + 0.02 * own[2]!;
    to[PITCH] = -0.03 + 0.012 * calm * sin(time * 0.9 + 1);
    // The belly is heavy: it stays behind when it starts, swings out in a curve, and beats a little by itself.
    to[BELLY] = -0.06 + 0.035 * sin(time * 1.9) + clamp(m.ahead.x * 0.012, -0.25, 0.25);
    to[TAIL] = 0.05 * sin(time * 1.9 - 0.8);
    to[BELLY_YAW] = clamp(-spin * 0.10, -0.4, 0.4) + 0.05 * sin(time * 0.7 + own[3]! * 3);
    fast[BELLY] = fast[BELLY_YAW] = fast[TAIL] = 8;
    to[JAW] = 0.10 + 0.08 * max(0, sin(time * 2.3 + own[4]! * 3)) ** 3;
    to[PALP] = 0;
    const winds = act === 'wind';
    const hits = act === 'hit';
    if (this.sees && act !== 'sleep' && act !== 'rise') {
      const p = this.inside(this.p, this.eye.x, this.eye.y, this.eye.z);
      const a = atan2(p[0], p[2]);
      to[YAW] = abs(a) > 2.2 ? 0 : clamp(a, -0.32, 0.32);
      to[PITCH]! -= clamp(atan2(p[1] - 0.6, max(1, hypot(p[0], p[2]))), -0.3, 0.3) * 0.5;
    }
    if ((winds || hits) && mode === 0) {
      if (winds) {
        // It draws back, lifts its forelegs and shows its fangs. Just before the leap it goes down once more.
        const k = soft(0, 0.55, u);
        const last = soft(0.74, 1, u);
        to[LOW] = -0.10 * k - 0.11 * last;
        to[AHEAD] = -0.17 * k - 0.07 * last;
        to[PITCH] = -0.36 * k + 0.22 * last;
        to[BELLY] = 0.34 * k - 0.2 * last;
        to[JAW] = 0.75 * k;
        to[PALP] = -0.8 * k;
        raised = u > 0.06 ? k : 0;
        fast.fill(17);
      } else {
        to[PITCH] = -0.30 + 0.62 * soft(0.25, 0.9, u);
        to[LOW] = 0.05;
        to[BELLY] = 0.30 - 0.55 * soft(0.3, 0.9, u);
        to[JAW] = 0.95;
        to[PALP] = -0.9;
        fast.fill(20);
      }
    } else if ((winds || hits) && mode === 1) {
      // Head down, the belly comes over the back, and what it spins with looks at whoever it hunts.
      const k = winds ? soft(0, 0.58, u) : 1;
      const thrust = hits ? hump(0, 0.18, 0.35, 1, u) : 0;
      const strain = winds ? soft(0.55, 1, u) : 0;
      to[PITCH] = 0.50 * k - 0.10 * thrust;
      to[LOW] = 0.05 * k - 0.05 * strain + 0.03 * thrust;
      to[AHEAD] = -0.10 * k - 0.05 * strain + 0.14 * thrust;
      to[BELLY] = 1.22 * k - 0.16 * strain + 0.38 * thrust;
      to[TAIL] = 0.62 * k - 0.22 * strain + 0.30 * thrust;
      to[BELLY_YAW] = 0.02 * strain * sin(time * 47);
      to[JAW] = 0;
      to[PALP] = 0.5 * k;
      fast.fill(hits ? 26 : 13);
      wide *= 1 + 0.07 * k;
    } else if (act === 'rest') {
      to[LOW]! -= 0.07 * (1 - soft(0.5, 1, u));
      fast.fill(7);
    } else if (act === 'sleep' || act === 'rise') {
      // Folded up under itself, and then one pair of legs after the other.
      const k = act === 'sleep' ? 0 : soft(0.10, 0.95, u);
      wide *= 0.62 + 0.38 * k;
      to[LOW] = -0.21 * (1 - soft(0.35, 1, u) * (act === 'rise' ? 1 : 0));
      to[PITCH] = 0.10 * (1 - k);
      to[BELLY] = -0.10 * (1 - k);
      to[JAW] = 0;
      to[PALP] = 0.6 * (1 - k);
      fast.fill(9);
    }
    if (f.broken > 0) {
      to[LOW] = -0.33 + 0.012 * sin(time * 2.2);
      to[PITCH] = 0.12;
      to[ROLL] = 0.10 * (own[6]! > 0 ? 1 : -1);
      to[BELLY] = -0.16;
      to[JAW] = 0.5;
      wide = 1.18;
      raised = 0;
    } else if (f.stun > 0.12 && !winds && !hits && act !== 'sleep') {
      to[LOW] = -0.12;
      to[ROLL] = 0.13 * sin(time * 5.5);
      to[SIDE] = 0.07 * sin(time * 5.5 + 0.6);
      to[PITCH] = 0.10 * sin(time * 4.1);
      to[JAW] = 0.6;
      wide = 1.1;
      raised = 0;
    }
    // Thrown it turns over, and it lands on its back or on its feet.
    if (flies && f.thrown > 0) {
      const way = go.l * go.l > go.f * go.f ? (go.l > 0 ? -1 : 1) : 1;
      this.spin += t * 6.5 * way;
      to[OVER] = this.spin;
      fast[OVER] = 30;
      to[JAW] = 0.8;
    } else {
      if (this.spin) {
        // The nearest way back onto its feet.
        const whole = Math.round(this.spin / (2 * PI)) * 2 * PI;
        now[OVER]! -= whole;
        this.spin = 0;
      }
      fast[OVER] = 7;
    }

    /* The ground under it. */
    let front = 0;
    let rear = 0;
    let left = 0;
    let right = 0;
    let mean = 0;
    let count = 0;
    if (!flies)
      for (let i = 0; i < 8; i++) {
        if (feet.free[i]) continue;
        const h = feet.now[i * 3 + 1]! - this.Y;
        const x = this.legs[i]!.tip[0];
        const z = this.legs[i]!.tip[2];
        front += h * z;
        rear += z * z;
        left += h * x;
        right += x * x;
        mean += h;
        count++;
      }
    if (count > 3) {
      to[SLOPE] = clamp(-atan2(front, rear * this.size), -0.6, 0.6);
      to[LEAN] = clamp(atan2(left, right * this.size), -0.5, 0.5);
      to[LOW]! += clamp(mean / count / this.size, -0.2, 0.2) * 0.6;
    }
    fast[SLOPE] = fast[LEAN] = 10;
    // Back on the ground after a fall: it gives way in its knees.
    if (flies) this.fell = min(this.fell, f.vy);
    else if (this.fell < -1) {
      body.v[LOW]! += this.fell * 0.62;
      this.fell = 0;
    }
    if (anew) body.settle();
    else body.step(t);

    /* The breast. */
    const chest = bones.chest!;
    const hf = clamp(m.hurtF.x, -0.6, 0.6);
    const hl = clamp(m.hurtL.x, -0.6, 0.6);
    const hr = clamp(m.hurtR.x, -0.4, 0.4);
    const bob = min(1, v / 3) * 0.012;
    const beat = feet.clock * 2 * PI;
    const over = now[OVER]!;
    turned(chest, now[YAW]! - 0.5 * hr, now[PITCH]! + now[SLOPE]! + 0.30 * hf, now[ROLL]! + now[LEAN]! - 0.35 * hl + bob * 1.4 * sin(beat) + over);
    // Whoever turns over does so around the middle of the body, and there is little of it above the ground then.
    const back_ = 0.5 - 0.5 * cos(over);
    const c = at.chest!;
    // It gets up only when its feet are under it again.
    seat(chest, now[SIDE]! + 0.16 * hl + bob * 0.6 * sin(beat), max(0.17, c[1] + now[LOW]! - 0.12 * abs(hf) - 0.30 * back_ - 0.17 * min(1, abs(over) * 1.4) + bob * sin(beat * 2)) + 0.04 * sin(over) ** 2, c[2] + now[AHEAD]! + 0.20 * hf, c);

    /* Legs: those that stand, those that are lifted, and all of them in a leap. */
    const all = flies || abs(over) > 0.5;
    for (let i = 0; i < 8; i++) {
      const x = this.legs[i]!.tip[0];
      const z = this.legs[i]!.tip[2];
      const w = wide * 1;
      const p = this.outside(this.p, x * w, 0, z * w + (winds && mode === 0 ? -0.05 : 0));
      feet.home[i * 2] = p[0];
      feet.home[i * 2 + 1] = p[2];
    }
    this.around = around;
    const { under } = this;
    if (anew) feet.settle(under);
    for (let i = 0; i < 8; i++) {
      const fore = i % 4 === 0;
      const hangs = all || (fore && raised > 0);
      if (hangs) this.lifted(i, chest, m, hits, raised, back_, anew);
      else if (feet.free[i]) feet.lands(i, this.tip[i * 3]!, this.tip[i * 3 + 1]!, this.tip[i * 3 + 2]!, 0.10 + 0.02 * (i % 4));
      const o = this.loose;
      o.fast[i * 3] = o.fast[i * 3 + 1] = o.fast[i * 3 + 2] = all ? 19 + 2 * (i % 3) : 15;
    }
    this.loose.step(t);
    feet.move(t, m.vx.x, m.vz.x, spin, this.size, under, f.id, HEARD);
    for (let i = 0; i < 8; i++) {
      const p = i * 3;
      const l = this.q;
      const loose = feet.free[i]!;
      this.steep[i]! += ((loose ? 0.25 : 1) - this.steep[i]!) * min(1, t * 14);
      if (loose) {
        l[0] = this.loose.x[p]!;
        l[1] = this.loose.x[p + 1]!;
        l[2] = this.loose.x[p + 2]!;
      } else {
        this.inside(l, feet.now[p]!, feet.now[p + 1]!, feet.now[p + 2]!);
        back(l, chest, l[0], l[1], l[2]);
      }
      this.legs[i]!.solve(chest, l[0], l[1], l[2], this.steep[i]!);
      if (loose) {
        spot(l, chest, l[0], l[1], l[2]);
        this.outside(l, l[0], l[1], l[2]);
        this.tip[p] = l[0];
        this.tip[p + 1] = l[1];
        this.tip[p + 2] = l[2];
      } else for (let k = p; k < p + 3; k++) this.tip[k] = feet.now[k]!;
    }

    this.trunk(time, hf, hl);
  }

  /** A foot in the air: where it wants to be, in the space of the breast. */
  private lifted(i: number, chest: M, m: Mover, hits: boolean, raised: number, back_: number, anew: boolean): void {
    const { loose, feet, u } = this;
    const x = this.legs[i]!.tip[0];
    const z = this.legs[i]!.tip[2];
    const p = i * 3;
    if (!feet.free[i]) {
      feet.free[i] = 1;
      const l = this.inside(this.q, this.tip[p]!, this.tip[p + 1]!, this.tip[p + 2]!);
      back(l, chest, l[0], l[1], l[2]);
      for (let k = 0; k < 3; k++) {
        loose.x[p + k] = l[k]!;
        loose.v[p + k] = 0;
      }
    }
    const side = i < 4 ? -1 : 1;
    if (raised > 0) {
      // Threatening: the forelegs high and apart, beating slowly.
      loose.to[p] = side * (0.36 + 0.05 * sin(m.time * 9 + side));
      loose.to[p + 1] = 0.55 + 0.62 * raised + 0.05 * sin(m.time * 11 + side * 2);
      loose.to[p + 2] = 0.98 - 0.10 * raised;
    } else if (hits) {
      // Drawn in as it leaves the ground, spread wide before it comes down.
      const out = soft(0.30, 0.68, u);
      const w = 0.52 + 0.66 * out;
      loose.to[p] = x * w;
      loose.to[p + 1] = 0.30 - 0.34 * out;
      loose.to[p + 2] = z * w + 0.16 * out + (i % 4 === 0 ? 0.10 * out : 0) - 0.14 * (1 - out);
    } else {
      // On its back they kick, thrown they are half drawn in.
      const kick = back_ * 0.16 * sin(m.time * 17 + i * 1.9);
      const w = 0.50 + kick;
      loose.to[p] = x * w;
      loose.to[p + 1] = 0.34 + 0.5 * kick;
      loose.to[p + 2] = z * w;
    }
    if (anew) for (let k = p; k < p + 3; k++) loose.x[k] = loose.to[k]!;
  }

  /** Belly, jaws and the two short arms: all that hangs on the breast. */
  trunk(time: number, hf: number, hl: number): void {
    const { at, bones } = this;
    const now = this.body.x;
    const chest = bones.chest!;
    further(bones.s1!, chest, now[BELLY_YAW]! + 0.35 * hl, now[BELLY]! - 0.35 * hf, 0);
    hang(bones.s1!, chest, at.s1!);
    further(bones.s2!, bones.s1!, now[BELLY_YAW]! * 0.6 + 0.2 * hl, now[TAIL]! - 0.2 * hf, 0);
    hang(bones.s2!, bones.s1!, at.s2!);
    const jaw = now[JAW]!;
    for (let k = 0; k < 2; k++) {
      const side = k ? 1 : -1;
      const j = bones[k ? 'jaw_l' : 'jaw_r']!;
      further(j, chest, side * jaw * 0.42, -jaw * 0.62, 0);
      hang(j, chest, at[k ? 'jaw_l' : 'jaw_r']!);
      const a = k ? bones.t3! : bones.t1!;
      const b = k ? bones.t4! : bones.t2!;
      const feel = sin(time * 3.1 + side * 1.3);
      further(a, chest, side * (0.10 + 0.10 * feel), now[PALP]! * 0.8 + 0.10 * sin(time * 2.3 + side), 0);
      hang(a, chest, at[k ? 't3' : 't1']!);
      further(b, a, side * 0.05 * feel, now[PALP]! * 0.7 + 0.20 * sin(time * 3.7 + side * 2) - 0.1, 0);
      hang(b, a, at[k ? 't4' : 't2']!);
    }
  }
}
const HEARD = (i: number): boolean => i % 4 === 1;

/** Eight legs, a pale body, and threads. */
export const spider: Breed = {
  size: 1,
  bearing: { ...DEAD, floats: true },
  pose: () => P({}),
  falls: spiderFalls,
  beast: () => new Spider(),
};
