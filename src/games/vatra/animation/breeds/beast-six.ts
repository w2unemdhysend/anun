import type { Figure } from '../../stage/poses';
import type { Around } from '../drive';
import type { Foe } from '../../realm/types';
import type { Mover } from '../mover';
import { stepped } from '../steps';
import { Arm } from './beast-arms';
import { abs, atan2, bone, clamp, cos, frac, hang, lerp, max, min, PI, pow, sin, soft, spot, Springs, turned, wrap, type M, type V } from './beast-bones';

/** A foot stands, swings by the beat, takes a step of its own, or is held against the body. */
export const [STANDS, SWINGS, STEPS, HELD] = [0, 1, 2, 3] as const;
/** Leg by leg: front, middle, hind, always the left one first. The first, the fourth and the fifth step together, and so do the others. */
const FIRST = [true, false, false, true, true, false] as const;
const NAMES = ['l2', 'l1', 'l4', 'l3', 'l6', 'l5'] as const;

export class Claw {
  readonly bones: readonly [M, M, M];
  readonly arm: Arm;
  mode: 0 | 1 | 2 | 3 = STANDS;
  /** Where its tip is in the world, and which way it points. */
  x = 0;
  y = 0;
  z = 0;
  yaw = 0;
  fx = 0;
  fy = 0;
  fz = 0;
  fyaw = 0;
  tx = 0;
  ty = 0;
  tz = 0;
  asked = false;
  u = 0;
  span = 1;
  /** How high it is lifted. */
  lift = 1;
  was = 0;
  /** Held: which way thigh and shin point, seen from the body. On the way down again a rest of that is left, 1 to 0. */
  readonly held = new Springs(6, 18);
  rest = 0;
  asks = false;

  constructor(readonly name: string, readonly left: boolean, readonly at: readonly [V, V, V, V], out: Mover['joints']) {
    this.bones = [bone(out, name + 'a'), bone(out, name + 'b'), bone(out, name + 'c')];
    this.arm = new Arm([at[0], at[1], at[2]], this.bones[0], this.bones[1]);
  }
}

/** Six legs that carry one stiff body, three at a time. */
export class Six {
  readonly claws: Claw[];
  beat = 0;
  walks = false;
  private pull = 0;
  /** How the ground lies under them: how high against where the rules have it, how it falls to the front, and to the left. Metres, radians. */
  base = 0;
  slope = 0;
  tilt = 0;
  /** `places`: hip, knee, heel and tip of the left legs, from front to back. */
  constructor(places: readonly (readonly [V, V, V, V])[], out: Mover['joints'], readonly heavy: number) {
    this.claws = NAMES.map((n, i) => new Claw(n, i % 2 === 0, (i % 2 ? places[i >> 1]!.map(([x, y, z]): V => [-x, y, z]) : places[i >> 1]!) as [V, V, V, V], out));
  }
  /** All of them where they belong, at once. */
  anew(m: Mover, around: Around): void {
    for (const q of this.claws) {
      q.mode = STANDS;
      this.home(q, m.x, m.z, m.yaw.x);
      [q.x, q.z, q.yaw] = [q.tx, q.tz, m.yaw.x];
      q.y = ground(around, q.x, q.z, m.high.x);
    }
  }
  private home(q: Claw, x: number, z: number, yaw: number): void {
    const [c, w] = [sin(yaw), cos(yaw)];
    const bx = q.at[3][0];
    // The faster it goes, the more the front and the hind feet work beside the body: so far out they could not take long steps.
    const bz = q.at[3][2] * (1 - 0.17 * this.pull);
    q.tx = x + c * bx + w * bz;
    q.tz = z - w * bx + c * bz;
  }
  /** Against the body, thigh and shin like this (as the left leg would). */
  hold(q: Claw, hull: M, way: ArrayLike<number>, fast: number): void {
    const { held } = q;
    if (q.mode !== HELD) {
      q.arm.points(held.x, hull);
      held.v.fill(0);
      q.mode = HELD;
    }
    for (let i = 0; i < 6; i++) held.to[i] = i % 3 || q.left ? way[i]! : -way[i]!;
    held.fast.fill(fast);
    q.asks = true;
    q.rest = 1;
  }

  /** `t`: its own seconds, `dt`: those of the world. `free`: the body does not stand on them. */
  walk(m: Mover, f: Foe, dt: number, t: number, free: boolean, around: Around): void {
    const v = m.speed;
    this.walks = v > (this.walks ? 0.12 : 0.2) && !free;
    const stride = lerp(0.34, 0.84, soft(0, 3.4, v));
    this.pull = soft(0, 3, v);
    const rate = min(6, v / stride);
    if (this.walks) this.beat += rate * dt;
    const duty = min(lerp(0.62, 0.52, soft(0.5, 3, v)), 0.52 / stride);
    const omega = clamp(-m.yaw.v, -5, 5);
    let busy = 0;
    for (const q of this.claws) if (q.mode === SWINGS || q.mode === STEPS) busy++;
    let [all, front, hind, left, right] = [0, 0, 0, 0, 0];
    for (let i = 0; i < 6; i++) {
      const q = this.claws[i]!;
      // The hind pair is a little before the middle one, that a little before the front.
      const phase = frac(this.beat - (FIRST[i] ? 0 : 0.5) - 0.05 * (i >> 1) + 0.02 * m.own[i]!);
      const gone = this.walks ? frac(phase - q.was + 0.5) - 0.5 : 0;
      q.was = phase;
      if (q.mode === HELD) {
        if (!q.asks && !free) {
          q.mode = STEPS;
          q.u = q.lift = 0;
          q.asked = false;
          [q.fx, q.fy, q.fz, q.fyaw] = [q.x, q.y, q.z, q.yaw];
        }
        q.asks = false;
      }
      if (q.mode === STANDS) {
        this.home(q, m.x, m.z, m.yaw.x);
        const away = (q.tx - q.x) ** 2 + (q.tz - q.z) ** 2;
        const steps = this.walks ? phase >= duty && phase < duty + 0.6 * (1 - duty) : (away > 0.0144 || abs(wrap(q.yaw - m.yaw.x)) > 0.3) && busy < 3 && this.claws[i ^ 1]!.mode === STANDS;
        if (steps || away > 0.2) {
          q.mode = this.walks ? SWINGS : STEPS;
          q.u = 0;
          q.lift = 1;
          q.asked = false;
          q.span = max(0.2, 1 - phase);
          [q.fx, q.fy, q.fz, q.fyaw] = [q.x, q.y, q.z, q.yaw];
          busy++;
        }
      }
      if (q.mode === SWINGS || q.mode === STEPS) {
        let last: number;
        if (q.mode === SWINGS && this.walks) {
          q.u += max(0, gone) / q.span;
          last = ((1 - min(1, q.u)) * q.span) / max(0.3, rate);
        } else {
          // Out from under the shell it is a long way.
          const long = q.lift ? 0.15 : 0.3;
          q.u += t / long;
          last = (1 - min(1, q.u)) * long;
        }
        const lead = last + (this.walks ? duty / max(0.3, rate) / 2 : 0);
        const yaw = m.yaw.x - omega * last;
        const [ox, oz] = [q.tx, q.tz];
        this.home(q, m.x + m.vx.x * lead, m.z + m.vz.x * lead, yaw);
        if (!q.asked || (q.tx - ox) ** 2 + (q.tz - oz) ** 2 > 0.0004) {
          q.ty = ground(around, q.tx, q.tz, m.high.x);
          q.asked = true;
        }
        const u = min(1, q.u);
        const go = lerp(u, soft(0, 1, u), 0.6);
        q.x = lerp(q.fx, q.tx, go);
        q.z = lerp(q.fz, q.tz, go);
        q.y = lerp(q.fy, q.ty, soft(0, 0.8, u)) + q.lift * (0.09 + 0.05 * soft(1, 3, v)) * sin(PI * pow(u, 0.8));
        q.yaw = q.fyaw + wrap(yaw - q.fyaw) * go;
        if (q.u >= 1) {
          q.mode = STANDS;
          [q.x, q.y, q.z] = [q.tx, q.ty, q.tz];
          // Three feet come down at once: that is one sound, not three.
          if ((i === 2 || i === 3) && !m.far && f.act !== 'sleep') stepped({ who: f.kind as Figure, id: f.id, hero: false, x: q.x, y: q.y, z: q.z, left: q.left, fast: min(1, v / 3.4), heavy: this.heavy, scuff: false });
        }
      }
      const g = (q.mode === HELD ? m.high.x : q.mode === STANDS ? q.y : lerp(q.fy, q.ty, soft(0, 0.7, min(1, q.u)))) - m.high.x;
      all += g / 6;
      if (i < 2) front += g / 2;
      else if (i > 3) hind += g / 2;
      if (q.left) left += g / 3;
      else right += g / 3;
    }
    const long = this.claws[0]!.at[3][2] - this.claws[4]!.at[3][2];
    this.base = free ? 0 : clamp(all, -0.35, 0.35);
    this.slope = free ? 0 : -atan2(clamp(front - hind, -0.7, 0.7), long);
    this.tilt = free ? 0 : atan2(clamp(left - right, -0.5, 0.5), 2 * this.claws[2]!.at[3][0]);
  }

  /** The bones, when the body is where it is. */
  draw(m: Mover, hull: M, t: number): void {
    const [c, w] = [sin(m.yaw.x), cos(m.yaw.x)];
    for (const q of this.claws) {
      const [h, , e, tip] = q.at;
      const last = q.bones[2];
      spot(from, hull, h[0], h[1], h[2]);
      if (q.mode === HELD) {
        q.held.step(t);
        q.arm.point(from, q.held.x, hull, 1, 22 * t);
        for (let i = 0; i < 12; i++) last[i] = hull[i]!;
        hang(last, q.bones[1], e);
        // Where it is in the world, for when it comes down again.
        spot(p, last, tip[0], tip[1], tip[2]);
        q.x = m.x + c * p[0] + w * p[2];
        q.z = m.z - w * p[0] + c * p[2];
        q.y = m.high.x + p[1];
        q.yaw = m.yaw.x;
        continue;
      }
      const [dx, dz] = [q.x - m.x, q.z - m.z];
      turned(last, wrap(m.yaw.x - q.yaw), 0, 0);
      const [ox, oy, oz] = [e[0] - tip[0], e[1] - tip[1], e[2] - tip[2]];
      to[0] = c * dx - w * dz + last[0]! * ox + last[2]! * oz;
      to[1] = q.y - m.high.x + oy;
      to[2] = w * dx + c * dz + last[8]! * ox + last[10]! * oz;
      // Knees up and outwards.
      const px = q.left ? 0.45 : -0.45;
      for (let r = 0; r < 3; r++) out[r] = hull[r * 4]! * px + hull[r * 4 + 1]!;
      q.arm.solve(from, to, out);
      if (q.rest > 0) {
        q.rest = max(0, q.rest - t / 0.3);
        q.arm.point(from, q.held.x, hull, soft(0, 1, q.rest), 22 * t);
      }
      hang(last, q.bones[1], e);
    }
  }
}
const ground = (around: Around, x: number, z: number, high: number): number => {
  const g = around.under(x, z);
  return Number.isFinite(g) && abs(g - high) < 0.55 ? g : high;
};
const [p, from, to, out]: [V, V, V, V] = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
