import type { Foe } from '../../realm/types';
import { P } from '../../stage/posing';
import type { Around } from '../drive';
import type { Mover } from '../mover';
import { abs, atan2, clamp, cos, further, hang, max, min, PI, seat, sin, soft, spot, Springs, sqrt, turned, wrap, type M, type V } from './beast-bones';
import { Creep, swell, hypot } from './creep-bones';
import { Planted } from './creep-feet';
import { puffFalls } from './creep-fall';
import { DEAD, type Breed } from './types';

const [LOW, TALL, BIG, PITCH, YAW, ROLL, SIDE, BENT_X, BENT_Z, LID, GLOW, OVER] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
/** The middle of the ball: it turns over around this one when it is thrown. */
const MIDDLE = 0.7;
/** It sits low on its stubs, and is that much rounder for it. */
const SITS = 0.135;
const ROUNDER = 1.09;

export class Puff extends Creep {
  readonly feet = new Planted(2, [0, 0.5], 0.10, 0.34, [0.34, 0.12], { who: 'puff', hero: false, heavy: 0.3, scuff: false }, 0);
  readonly body = new Springs(12, 12);
  readonly roots = new Springs(8, 13);
  private spin = 0;
  private yaw = 0;
  private fell = 0;
  private down = [1, 1];
  /** Its feet in the space of the body. */
  private readonly ankle: readonly [V, V] = [[0, 0, 0], [0, 0, 0]];
  private readonly q: V = [0, 0, 0];
  private readonly ball: M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

  constructor() {
    super('puff');
    this.stiff = 11;
  }

  protected override shifted(x: number, y: number, z: number): void {
    this.feet.shift(x, y, z);
  }
  private around!: Around;
  private readonly under = (x: number, z: number): number => this.ground(this.around, x, z);

  protected move(m: Mover, f: Foe, t: number, around: Around, anew: boolean): void {
    const { body, feet, roots, bones, at, act, u, q, go } = this;
    const { to, fast, x: now, v: pace } = body;
    const { own, time } = m;
    const v = m.speed;
    if (anew) {
      feet.clock = 1 + own[4]!;
      this.spin = this.fell = 0;
      this.yaw = m.yaw.x;
    }
    const spin = t > 0 ? wrap(m.yaw.x - this.yaw) / t : 0;
    this.yaw = m.yaw.x;
    const flies = !f.grounded && (f.thrown > 0 || abs(f.vy) > 2.5);
    const walks = min(1, v / 1.6);

    to.fill(0);
    fast.fill(10);
    // It breathes slowly, and at every step it sinks into itself and comes up again.
    const breath = sin(time * 1.7 + own[2]! * 5);
    const beat = feet.clock * 2 * PI;
    to[TALL] = 1 + 0.018 * breath * (1 - walks) + 0.065 * walks * cos(beat * 2);
    to[BIG] = 1 + 0.016 * breath;
    to[LOW] = 0.025 * walks * cos(beat * 2);
    to[ROLL] = 0.23 * walks * sin(beat) + 0.02 * sin(time * 0.8 + own[3]! * 4) * (1 - walks);
    to[SIDE] = -0.05 * walks * sin(beat);
    to[YAW] = 0.10 * walks * cos(beat) + clamp(spin * 0.06, -0.3, 0.3);
    to[PITCH] = clamp(go.f * 0.045, -0.12, 0.16);
    // What is soft stays behind: the top leans back when it starts, and goes on when it stops.
    to[BENT_X] = clamp(-m.left.x * 0.014, -0.16, 0.16);
    to[BENT_Z] = clamp(-m.ahead.x * 0.016, -0.2, 0.2);
    fast[BENT_X] = fast[BENT_Z] = 8;
    fast[TALL] = fast[LOW] = 15;
    fast[ROLL] = fast[SIDE] = 13;
    to[LID] = 0.05 + 0.03 * breath;
    if (this.sees && act !== 'sleep') {
      const p = this.inside(q, this.eye.x, this.eye.y, this.eye.z);
      const a = atan2(p[0], p[2]);
      if (abs(a) < 2.2) to[YAW]! += clamp(a, -0.5, 0.5) * 0.6;
    }
    let wide = 1;
    if (act === 'wind') {
      // Four breaths, each deeper than the one before. The skin tightens until what is inside shines through.
      const k = u * u * (1.6 - 0.6 * u);
      const pump = 0.5 - 0.5 * cos(u * PI * 8);
      to[BIG] = 1 + 0.46 * k + 0.05 * pump * (1 - k);
      to[TALL] = 1 + 0.10 * pump * (1 - 0.6 * u) - 0.06 * soft(0, 0.15, u) * (1 - u);
      to[GLOW] = 0.5 * soft(0, 0.22, u) + 0.5 * soft(0.2, 1, u);
      to[LOW] = -0.05 * soft(0, 0.2, u) + 0.10 * soft(0.7, 1, u);
      to[LID] = 0.05 + 0.75 * soft(0.55, 1, u);
      const shake = soft(0.45, 1, u);
      to[ROLL] = 0.035 * shake * sin(time * 41);
      to[BENT_X] = 0.03 * shake * sin(time * 37 + 1);
      to[BENT_Z] = 0.03 * shake * cos(time * 33);
      to[YAW] = 0.05 * shake * sin(time * 29);
      wide = 1 + 0.25 * soft(0, 0.3, u);
      fast.fill(16);
      fast[ROLL] = fast[BENT_X] = fast[BENT_Z] = 40;
    } else if (act === 'hit') {
      to[BIG] = 1.5;
      to[GLOW] = 1;
      to[LID] = 1;
      fast.fill(30);
    } else if (act === 'sleep' || act === 'rise') {
      // It sits there like any mushroom, with its feet under it.
      const k = act === 'sleep' ? 0 : soft(0.15, 0.55, u);
      to[LOW] = -0.19 * (1 - k);
      to[TALL] = act === 'rise' ? 1 + 0.14 * sin(PI * soft(0.3, 0.9, u)) : 0.93 + 0.012 * breath;
      to[BIG] = 1.03;
      to[ROLL] = act === 'rise' ? 0.14 * sin(u * 26) * (1 - u) : 0.06 * own[5]!;
      to[LID] = 0;
      wide = 1.12;
    }
    if (f.broken > 0) {
      to[LOW] = -0.23;
      to[TALL] = 0.76 + 0.02 * sin(time * 2.3);
      to[BIG] = 1.08;
      to[PITCH] = 0.20;
      to[ROLL] = 0.16 * (own[6]! > 0 ? 1 : -1);
      to[LID] = 0.4;
      wide = 1.3;
    } else if (f.stun > 0.12 && act !== 'wind' && act !== 'sleep') {
      to[ROLL] = 0.22 * sin(time * 4.6);
      to[PITCH] = 0.16 * cos(time * 4.6);
      to[BENT_X] = -0.14 * sin(time * 4.6 - 0.9);
      to[LOW] = -0.05;
      wide = 1.15;
    }
    if (flies && f.thrown > 0) {
      this.spin += t * 7.5 * (go.f < 0 ? -1 : 1);
      to[OVER] = this.spin;
      fast[OVER] = 30;
    } else {
      if (this.spin) {
        now[OVER]! -= Math.round(this.spin / (2 * PI)) * 2 * PI;
        this.spin = 0;
      }
      fast[OVER] = 8;
    }
    // Every push goes through it like through a pudding.
    if (t > 0) {
      pace[BENT_X]! += clamp(m.hurtL.x, -0.6, 0.6) * 26 * t;
      pace[BENT_Z]! += clamp(m.hurtF.x, -0.6, 0.6) * 26 * t;
      pace[TALL]! -= min(0.6, hypot(m.hurtF.x, m.hurtL.x)) * 14 * t;
    }
    if (flies) this.fell = min(this.fell, f.vy);
    else if (this.fell < -1) {
      pace[TALL]! += this.fell * 0.55;
      pace[LOW]! += this.fell * 0.28;
      this.fell = 0;
    }
    for (let i = 0; i < 2; i++) {
      const over = feet.over[i]!;
      if (over >= 1 && this.down[i]! < 1) pace[TALL]! -= 0.30 + 0.35 * walks;
      this.down[i] = over;
    }
    if (anew) body.settle();
    else body.step(t);

    /* Feet. */
    const free = flies || abs(now[OVER]!) > 0.4;
    for (let i = 0; i < 2; i++) {
      const p = at[ANKLE[i]!]!;
      const w = this.outside(q, p[0] * wide * 1.12, 0, p[2]);
      feet.home[i * 2] = w[0];
      feet.home[i * 2 + 1] = w[2];
    }
    this.around = around;
    const { under } = this;
    if (anew) feet.settle(under);
    const hips = bones.hips!;
    const slope = free ? 0 : clamp((feet.now[1]! + feet.now[4]!) / 2 - this.Y, -0.3, 0.3) / this.size;
    const over = now[OVER]!;
    turned(hips, now[YAW]! * 0.4, now[PITCH]! * 0.5 + over, now[ROLL]! * 0.7);
    const h = at.hips!;
    // Turned over, the middle of the ball stays where it is.
    const ox = -hips[1]! * (MIDDLE - h[1]);
    const oy = MIDDLE - hips[5]! * (MIDDLE - h[1]);
    const oz = -hips[9]! * (MIDDLE - h[1]);
    const k = min(1, abs(over) * 1.2);
    seat(hips, now[SIDE]! + ox * k, max(0.15, (h[1] - SITS + now[LOW]! + slope * 0.8) * (1 - k) + oy * k), oz * k, h);
    for (let i = 0; i < 2; i++) {
      const b = at[ANKLE[i]!]!;
      const e = this.ankle[i]!;
      if (free) {
        // They kick in the air.
        spot(e, hips, b[0] * 1.15, b[1] + 0.03 + 0.05 * sin(time * 15 + i * PI), b[2] + 0.09 * sin(time * 15 + i * PI + 1));
        feet.free[i] = 1;
      } else if (feet.free[i]) {
        const w = this.outside(q, e[0], e[1] - b[1], e[2]);
        feet.lands(i, w[0], w[1], w[2], 0.09);
      }
    }
    feet.move(t, m.vx.x, m.vz.x, spin, this.size, under, f.id, LOUD);
    for (let i = 0; i < 2; i++) {
      const thigh = bones[THIGH[i]!]!;
      const foot = bones[ANKLE[i]!]!;
      const a = at[THIGH[i]!]!;
      const b = at[ANKLE[i]!]!;
      const e = this.ankle[i]!;
      let tilt = 0;
      if (!free) {
        const w = i * 3;
        this.inside(e, feet.now[w]!, feet.now[w + 1]!, feet.now[w + 2]!);
        e[1] += b[1];
        // The toes hang as it lifts the foot, and point up before it comes down.
        const o = feet.over[i]!;
        tilt = o < 1 ? 0.55 * sin(2 * PI * o) * (0.3 + 0.7 * walks) : 0;
      }
      // The leg reaches from the hip to the ankle, however far that is: a root is no bone.
      const p = spot(q, hips, a[0], a[1], a[2]);
      const dx = e[0] - p[0];
      const dy = e[1] - p[1];
      const dz = e[2] - p[2];
      const rx = b[0] - a[0];
      const ry = b[1] - a[1];
      const rz = b[2] - a[2];
      const long = sqrt(dx * dx + dy * dy + dz * dz);
      const rest = sqrt(rx * rx + ry * ry + rz * rz);
      const s = clamp(long / rest, 0.35, 1.5);
      turned(thigh, 0, atan2(-dz, -dy) - atan2(-rz, -ry), -(atan2(-dx, hypot(dy, dz)) - atan2(-rx, hypot(ry, rz))));
      if (free) further(thigh, hips, 0, 0, 0);
      const fat = 1.12 * min(1.35, 1 / sqrt(s));
      swell(thigh, fat, s, fat);
      seat(thigh, p[0], p[1], p[2], a);
      if (free) further(foot, hips, 0, 0.5, 0);
      else turned(foot, now[YAW]! * 0.3, tilt, 0);
      swell(foot, 1.12, 1, 1.12);
      seat(foot, e[0], e[1], e[2], b);
    }

    /* The ball: turned, blown up, pressed together, and bent like something soft. */
    const chest = bones.chest!;
    const { ball } = this;
    further(ball, hips, now[YAW]! * 0.6, now[PITCH]! * 0.5, now[ROLL]! * 0.3);
    const big = now[BIG]! * ROUNDER;
    const tall = clamp(now[TALL]!, 0.5, 1.5);
    const flat = big / sqrt(tall);
    this.soft(chest, ball, flat, big * tall, now[BENT_X]!, now[BENT_Z]!);
    hang(chest, hips, at.chest!);
    // What is inside it: dark, and under that what glows. It presses outwards.
    const glow = clamp(now[GLOW]!, 0, 1.2);
    this.inner(bones.s1!, chest, 1 - 0.010 * glow, at.s1!);
    this.inner(bones.t1!, chest, 0.965 + 0.145 * glow, at.t1!);
    const head = bones.head!;
    further(head, chest, 0, -0.12 * now[LID]!, 0);
    const lid = now[LID]!;
    swell(head, 1 + 0.35 * lid, 1 + 0.5 * lid, 1 + 0.35 * lid);
    hang(head, chest, at.head!);

    /* Roots that hang around it swing. */
    for (let i = 0; i < 4; i++) {
      roots.to[i * 2] = clamp(-m.ahead.x * 0.03 - go.f * 0.10, -0.6, 0.6) + 0.12 * walks * sin(beat * 2 + i) + 0.05 * sin(time * 1.3 + i * 2);
      roots.to[i * 2 + 1] = clamp(-m.left.x * 0.03, -0.5, 0.5) - now[ROLL]! * 0.9 + 0.04 * sin(time * 1.1 + i);
    }
    if (anew) roots.settle();
    else roots.step(t);
    for (let i = 0; i < 4; i++) {
      const r = bones[ROOTS[i]!]!;
      further(r, hips, 0, -roots.x[i * 2]!, roots.x[i * 2 + 1]!);
      hang(r, hips, at[ROOTS[i]!]!);
    }
  }

  /** o = a, wider, higher, and with its top pushed aside. */
  private soft(o: M, a: M, wide: number, high: number, x: number, z: number): void {
    for (let r = 0; r < 12; r += 4) {
      const p = a[r]!;
      const q = a[r + 1]!;
      const s = a[r + 2]!;
      o[r] = p * wide;
      o[r + 1] = q * high + p * x + s * z;
      o[r + 2] = s * wide;
    }
  }
  private inner(o: M, on: M, much: number, p: V): void {
    for (let i = 0; i < 12; i++) o[i] = on[i]! * (i % 4 === 3 ? 1 : much);
    hang(o, on, p);
  }
}
const THIGH = ['l1a', 'l2a'];
const ANKLE = ['l1b', 'l2b'];
const ROOTS = ['t2', 't3', 't4', 't5'];
const LOUD = (): boolean => true;

/** A mushroom on two stubs. It comes close, swells and bursts. */
export const puff: Breed = {
  size: 1,
  bearing: { ...DEAD, floats: true },
  pose: () => P({}),
  falls: puffFalls,
  beast: () => new Puff(),
};
