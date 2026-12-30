import type { Foe } from '../../realm/types';
import { P } from '../../stage/posing';
import type { Around } from '../drive';
import type { Mover } from '../mover';
import { stepped } from '../steps';
import { abs, atan2, clamp, cos, floor, further, hang, hump, max, min, PI, seat, sin, soft, spot, Springs, sqrt, turned, type M, type V } from './beast-bones';
import { Creep, hypot } from './creep-bones';
import { batFalls } from './creep-fall';
import { DEAD, type Breed } from './types';

/** How much of a beat goes down. */
const DOWN = 0.56;
/** Where the hem between arm and body hangs: this far from the foot to the tip of the last finger, and as far to the elbow. */
const HEM = [0.485, 0.218] as const;

const [PITCH, YAW, ROLL, BOB, AHEAD, FOLD, FLAP, WIDE, SWEEP, NOD, LOOK, JAW, EARS, LEGS, LIMP, OVER, SIDE] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];

/** One wing: an arm, a hand, three long fingers, and what the skin between arm and body needs. */
class Wing {
  /** Turns to the left are turns to the back only for the left one. */
  private readonly inv: readonly [readonly number[], readonly number[]];
  private readonly a: V = [0, 0, 0];
  private readonly b: V = [0, 0, 0];
  private readonly c: V = [0, 0, 0];
  private readonly d: V = [0, 0, 0];
  private readonly rest: readonly [V, V, V, V];
  constructor(readonly side: 1 | -1, private readonly n: readonly string[], private readonly at: Readonly<Record<string, V>>, private readonly o: Readonly<Record<string, M>>, private readonly foot: V, private readonly tip: V, hem: V) {
    const shoulder = at[n[0]!]!;
    const elbow = at[n[1]!]!;
    const wrist = at[n[2]!]!;
    this.rest = [shoulder, elbow, hem, wrist];
    // The three corners of each piece of skin, once and for all: how far along two of its edges every place of it lies.
    const inv = (p: V): readonly number[] => {
      const a = elbow[0] - p[0];
      const b = hem[0] - p[0];
      const c = elbow[2] - p[2];
      const d = hem[2] - p[2];
      const k = 1 / (a * d - b * c);
      return [d * k, -b * k, -c * k, a * k];
    };
    this.inv = [inv(shoulder), inv(wrist)];
  }
  /** flap: up from the shoulder; bend, hand: how the outer parts stand to the inner ones; fold 0 to 1; air: what presses against the skin; twist: its front edge down. */
  solve(chest: M, flap: number, bend: number, hand: number, fold: number, sweep: number, air: number, twist: number, flutter: number): void {
    const { side: s, n, at, o } = this;
    const arm = n[0]!;
    const fore = n[1]!;
    const wrist = n[2]!;
    further(o[arm]!, chest, s * (0.80 * fold + sweep), twist, s * flap);
    hang(o[arm]!, chest, at[arm]!);
    further(o[fore]!, o[arm]!, -s * 1.46 * fold, twist * 0.3, s * bend);
    hang(o[fore]!, o[arm]!, at[fore]!);
    further(o[wrist]!, o[fore]!, s * 0.90 * fold, twist * 0.4, s * hand * 0.5);
    hang(o[wrist]!, o[fore]!, at[wrist]!);
    // The fingers come together like a fan.
    this.finger(n[3]!, n[4]!, wrist, 1.14 * fold - 0.05, hand * 0.5, air, flutter);
    this.finger(n[5]!, n[6]!, wrist, 0.34 * fold, hand * 0.4, air * 1.15, -flutter);
    this.finger(n[7]!, n[8]!, wrist, -0.19 * fold, hand * 0.25, air * 0.8, flutter * 0.6);
  }
  private finger(a: string, b: string, on: string, yaw: number, up: number, air: number, flutter: number): void {
    const { side: s, at, o } = this;
    further(o[a]!, o[on]!, s * yaw, 0, s * (up + air * 0.35));
    hang(o[a]!, o[on]!, at[a]!);
    further(o[b]!, o[a]!, s * yaw * 0.12, 0, s * (air * 0.75 + flutter));
    hang(o[b]!, o[a]!, at[b]!);
  }
  /** The skin between arm, body and last finger: it goes where its three corners have gone. */
  web(leg: M, air: number, names: readonly [string, string]): void {
    const { a, b, c, d, n, o, at, rest } = this;
    const shoulder = rest[0];
    const elbow = rest[1];
    const wrist = rest[3];
    spot(a, o[n[0]!]!, shoulder[0], shoulder[1], shoulder[2]);
    spot(b, o[n[1]!]!, elbow[0], elbow[1], elbow[2]);
    const f = spot(c, leg, this.foot[0], this.foot[1], this.foot[2]);
    const fx = f[0];
    const fy = f[1];
    const fz = f[2];
    const t = spot(c, o[n[8]!]!, this.tip[0], this.tip[1], this.tip[2]);
    for (let k = 0; k < 3; k++) {
      const from = k === 0 ? fx : k === 1 ? fy : fz;
      const m = from + (t[k]! - from) * HEM[0];
      c[k] = m + (b[k]! - m) * HEM[1];
    }
    c[1] += air * 0.10;
    spot(d, o[n[2]!]!, wrist[0], wrist[1], wrist[2]);
    this.lay(o[names[0]]!, a, this.inv[0], at[names[0]]!, 1);
    this.lay(o[names[1]]!, d, this.inv[1], at[names[1]]!, -1);
  }
  private lay(m: M, p: V, i: readonly number[], pivot: V, turn: number): void {
    const { b, c } = this;
    const ex = b[0] - p[0];
    const ey = b[1] - p[1];
    const ez = b[2] - p[2];
    const gx = c[0] - p[0];
    const gy = c[1] - p[1];
    const gz = c[2] - p[2];
    let nx = ey * gz - ez * gy;
    let ny = ez * gx - ex * gz;
    let nz = ex * gy - ey * gx;
    const l = (sqrt(nx * nx + ny * ny + nz * nz) || 1) * turn * this.side;
    nx /= l;
    ny /= l;
    nz /= l;
    m[0] = ex * i[0]! + gx * i[2]!;
    m[4] = ey * i[0]! + gy * i[2]!;
    m[8] = ez * i[0]! + gz * i[2]!;
    m[2] = ex * i[1]! + gx * i[3]!;
    m[6] = ey * i[1]! + gy * i[3]!;
    m[10] = ez * i[1]! + gz * i[3]!;
    m[1] = nx;
    m[5] = ny;
    m[9] = nz;
    seat(m, b[0], b[1], b[2], pivot);
  }
}

export class Bat extends Creep {
  readonly body = new Springs(17, 10);
  /** The outer parts of the wings and the lower half of the body come after the rest. */
  readonly lag = new Springs(4, 16);
  private readonly wings: Wing[] = [];
  /** Beats since it was born. */
  beats = 0;
  private spin = 0;
  private air = 0;
  private flap = 0;
  private readonly p: V = [0, 0, 0];

  constructor() {
    super('bat');
    this.floats = true;
    this.stiff = 12;
  }

  protected move(m: Mover, f: Foe, t: number, _around: Around, anew: boolean): void {
    const { body, bones, at, tips, act, mode, u, go, p } = this;
    const { to, fast, x: now } = body;
    const { own, time } = m;
    if (!this.wings.length)
      for (const s of [-1, 1] as const) {
        const side = s < 0 ? 'r' : 'l';
        const [a, b, c, w, l] = s < 0 ? ['l1', 'l2', 'l3', 's1', 'l4'] : ['l5', 'l6', 'l7', 's3', 'l8'];
        this.wings.push(new Wing(s, [`wing_${side}`, `wing_${side}1`, `wing_${side}2`, `${a}a`, `${a}b`, `${b}a`, `${b}b`, `${c}a`, `${c}b`], at, bones, tips[l!]!, tips[c!]!, tips[w!]!));
      }
    if (anew) {
      this.beats = own[1]! * 2 + 3;
      this.spin = 0;
    }
    const v = m.speed;
    const climbs = clamp(f.vy, -4, 4);
    const lies = f.grounded && (f.stun > 0 || f.broken > 0);
    const falls = !f.grounded && f.thrown > 0;

    to.fill(0);
    fast.fill(8);
    // Standing in the air it hangs upright on its wings, going fast it lies flat.
    to[PITCH] = -0.62 + 0.17 * min(5, abs(go.f)) - 0.05 * climbs;
    to[ROLL] = clamp(-m.left.x * 0.055 - go.l * 0.10, -0.85, 0.85);
    to[WIDE] = 0.78 - 0.045 * min(6, v) + 0.06 * max(0, climbs);
    to[FLAP] = 0.12;
    to[FOLD] = 0.04;
    to[LEGS] = 0.35 - 0.10 * min(3, v);
    to[JAW] = 0.06;
    to[EARS] = 0.06 * sin(time * 3.7 + own[2]! * 4) + (sin(time * 0.9 + own[3]! * 5) > 0.93 ? 0.3 : 0);
    // How often it beats: more to climb and to stand, less where the way itself carries it.
    let often = 3.5 - 0.16 * min(6, v) + 0.32 * max(0, climbs) + 0.35 * own[4]!;
    if (this.sees && act !== 'sleep') {
      const q = this.inside(p, this.eye.x, this.eye.y, this.eye.z);
      to[LOOK] = clamp(atan2(q[0], q[2]), -0.8, 0.8);
      to[NOD] = clamp(atan2(0.45 - q[1], max(0.8, hypot(q[0], q[2]))), -0.6, 0.9);
    }
    if (act === 'wind' && mode === 0) {
      // It rears up, and its wings go high: from there it will let itself fall.
      const k = soft(0, 0.45, u);
      const held = soft(0.5, 0.85, u);
      to[PITCH] = -0.75 * k - 0.25 * held;
      to[WIDE] = 0.85 * (1 - 0.75 * held);
      to[FLAP] = 0.12 + 0.72 * held;
      to[BOB] = 0.12 * k + 0.08 * held;
      to[AHEAD] = -0.12 * k - 0.10 * held;
      to[JAW] = 0.75 * k;
      to[EARS] = -0.7 * k;
      to[LEGS] = 0.9 * k;
      often = 4.6;
      fast.fill(13);
    } else if (act === 'hit' || act === 'dash') {
      // Down with half closed wings, then wide open and flat over the ground, claws first, and up again.
      const w = act === 'dash' ? 0.5 : u;
      const dives = 1 - soft(0.16, 0.36, w);
      const ends = soft(0.68, 1, w);
      to[PITCH] = 0.62 * dives + 0.02 - 0.65 * ends;
      to[FOLD] = 0.52 * dives;
      to[SWEEP] = 0.22 * dives;
      to[FLAP] = 0.30 * dives + 0.16;
      to[WIDE] = 0.05 + 0.85 * ends;
      to[JAW] = 0.85 * (1 - ends);
      to[EARS] = -0.9;
      to[LEGS] = 1.25 * hump(0.22, 0.42, 0.62, 0.9, w);
      often = 1.2 + 3.4 * ends;
      fast.fill(17);
      fast[ROLL] = 12;
    } else if (act === 'rest') {
      // It has lost its way through the air: heavy, deep beats close above the ground.
      const k = 1 - soft(0.72, 1, u);
      to[PITCH] = -0.62 - 0.12 * k;
      to[WIDE] = 0.80 + 0.22 * k;
      to[ROLL]! += 0.16 * k * sin(time * 5.1);
      to[BOB] = 0.04 * k * sin(time * 3.7);
      to[NOD]! += 0.25 * k;
      to[JAW] = 0.35 * k;
      to[LEGS] = 0.7;
      often = 2.7;
    } else if (act === 'sleep' || act === 'rise') {
      // It crouches on its wrists, with its wings laid together.
      const k = act === 'sleep' ? 0 : soft(0.15, 0.7, u);
      to[PITCH] = -0.35 * (1 - k) - 0.5 * k;
      to[FOLD] = 0.94 * (1 - k);
      to[FLAP] = -0.62 * (1 - k) + 0.2 * k;
      to[WIDE] = 0.9 * soft(0.45, 0.8, u) * (act === 'rise' ? 1 : 0);
      to[BOB] = -0.045 * (1 - k) + 0.006 * sin(time * 1.4);
      to[LOOK]! *= k;
      to[NOD] = 0.65 * (1 - k);
      to[EARS] = -0.5 * (1 - k);
      to[LEGS] = 0.6;
      often = 4;
    }
    if (falls) {
      this.spin += t * 6 * (go.l < 0 ? -1 : 1);
      to[OVER] = this.spin;
      fast[OVER] = 30;
      to[WIDE] = 0.05;
      to[FLAP] = 0.7;
      to[FOLD] = 0.35;
      to[LIMP] = 1;
      to[JAW] = 0.8;
      fast[LIMP] = 16;
    } else {
      if (this.spin) {
        now[OVER]! -= Math.round(this.spin / (2 * PI)) * 2 * PI;
        this.spin = 0;
      }
      fast[OVER] = 7;
    }
    if (lies) {
      // On the ground it is a heap of leather that now and then tries to get up.
      const tries = max(0, sin(time * 2.1 + own[5]! * 3)) ** 4 * (f.broken > 0 ? 0.5 : 1);
      to[PITCH] = 0.10;
      to[ROLL] = 0.18 * (own[6]! > 0 ? 1 : -1);
      to[BOB] = -0.235 + 0.05 * tries;
      to[FLAP] = -0.10 + 0.30 * tries;
      to[WIDE] = 0.20 * tries;
      to[FOLD] = 0.36;
      to[LIMP] = 1 - 0.6 * tries;
      to[NOD] = 0.35 - 0.3 * tries;
      to[LOOK] = 0.3 * sin(time * 1.3);
      to[JAW] = 0.45;
      to[LEGS] = 0.1;
      often = 5;
      fast.fill(11);
    } else if (f.stun > 0.12 && !falls && act === 'walk') {
      to[ROLL]! += 0.45 * sin(time * 6.3);
      to[PITCH]! += 0.25 * sin(time * 5.2 + 1);
      to[WIDE] = 0.9;
      to[NOD] = 0.5;
      to[JAW] = 0.5;
      often = 5;
    }
    if (anew) body.settle();
    else body.step(t);

    /* The beat. Where it is hit it misses one: the wings give way and the whole of it drops a little. */
    const hf = clamp(m.hurtF.x, -0.8, 0.8);
    const hl = clamp(m.hurtL.x, -0.8, 0.8);
    const hr = clamp(m.hurtR.x, -0.5, 0.5);
    const hurt = min(1, 2.2 * hypot(hf, hl));
    const before = this.beats;
    this.beats += often * t * (1 - 0.85 * hurt) * (0.6 + 0.4 * min(1, now[WIDE]! * 3));
    const q = this.beats - floor(this.beats);
    const down = q < DOWN;
    const a = down ? (PI * q) / DOWN : PI + (PI * (q - DOWN)) / (1 - DOWN);
    // 1 high, -1 low; and how fast it goes up there.
    const high = cos(a);
    const rises = -sin(a) * (down ? 1 : DOWN / (1 - DOWN));
    const lifts = down ? 0 : sin(a - PI);
    const wide = max(0, now[WIDE]!) * (1 - 0.7 * hurt);
    if (floor(this.beats) !== floor(before) && wide > 0.35 && !lies && !anew) {
      const w = this.outside(p, 0, 0.4, 0);
      stepped({ who: 'bat', id: f.id, hero: false, x: w[0], y: w[1], z: w[2], left: false, fast: min(1, v / 6), heavy: 0, scuff: false });
    }
    const flap = now[FLAP]! + wide * (high * 0.92 + 0.10);
    const rate = t > 0 && !anew ? clamp((flap - this.flap) / t, -22, 22) : 0;
    this.flap = flap;
    // The air holds against the skin: downwards it bellies up, upwards it hangs.
    const { lag } = this;
    lag.fast[0] = 34;
    lag.to[0] = clamp(-rate * 0.030, -0.42, 0.55);
    lag.fast[1] = 24;
    lag.to[1] = clamp(-rate * 0.026, -0.40, 0.50);
    lag.fast[2] = 11;
    lag.to[2] = clamp(-m.ahead.x * 0.02 + 0.3 * hf - 0.02 * climbs, -0.5, 0.5);
    lag.fast[3] = 9;
    lag.to[3] = clamp(-m.left.x * 0.02 + 0.3 * hl, -0.4, 0.4);
    if (anew) lag.settle();
    else lag.step(t);
    this.air = lag.x[0]!;

    /* Body. It goes against its wings: up when they press down. */
    const chest = bones.chest!;
    const over = now[OVER]!;
    turned(chest, now[YAW]! + hr, now[PITCH]! + 0.06 * wide * rises + 0.55 * hf, now[ROLL]! - 0.7 * hl + over);
    const c = at.chest!;
    const bx = now[SIDE]! + 0.14 * hl;
    const by = c[1] + now[BOB]! - 0.075 * wide * high - 0.10 * hurt;
    const bz = c[2] + now[AHEAD]! + 0.18 * hf;
    seat(chest, bx, max(0.10, by), bz, c);
    const hips = bones.hips!;
    further(hips, chest, lag.x[3]!, 0.10 * wide * high + lag.x[2]! - 0.12 * now[LEGS]!, 0);
    hang(hips, chest, at.hips!);
    const head = bones.head!;
    // The head stays where it looks, whatever the rest does.
    further(head, chest, now[LOOK]! - now[YAW]! - hr * 0.6, clamp(now[NOD]! - now[PITCH]! - 0.05 * wide * rises, -0.7, 1.3) - 0.3 * hf, -clamp(now[ROLL]!, -0.6, 0.6) * 0.7);
    hang(head, chest, at.head!);
    further(bones.jaw!, head, 0, now[JAW]! * 0.8, 0);
    hang(bones.jaw!, head, at.jaw!);
    for (let s = -1; s < 2; s += 2) {
      const ear = s < 0 ? 'ear_r' : 'ear_l';
      const e = now[EARS]!;
      further(bones[ear]!, head, s * 0.12 * sin(time * 2.9 + s), min(0, e) * 0.8 - 0.1 * lag.x[2]!, -s * (0.10 * e + 0.05 * sin(time * 2.3 + s * 2)));
      hang(bones[ear]!, head, at[ear]!);
      const la = s < 0 ? 'l4a' : 'l8a';
      const lb = s < 0 ? 'l4b' : 'l8b';
      const legs = now[LEGS]! + 0.10 * wide * high + 0.05 * sin(time * 4 + s);
      further(bones[la]!, hips, -s * 0.10 * now[LEGS]!, -legs * 0.8, 0);
      hang(bones[la]!, hips, at[la]!);
      further(bones[lb]!, bones[la]!, 0, -legs * 0.35, 0);
      hang(bones[lb]!, bones[la]!, at[lb]!);
    }

    /* Wings. Down they are spread, up they come close to the body. */
    const limp = now[LIMP]!;
    for (const w of this.wings) {
      const s = w.side;
      // The one on the inner side of a curve beats less, and the one that was hit gives way.
      const one = wide * (1 + 0.18 * s * clamp(now[ROLL]!, -1, 1));
      const struck = hurt * (0.45 + 0.4 * s * clamp(hl * 2, -1, 1));
      const flutter = 0.05 * sin(time * 31 + s * 2) * min(1, v / 5) + 0.02 * sin(time * 23 + s);
      const fold = clamp(now[FOLD]! + 0.40 * lifts * min(1, one * 1.3) + struck * 0.5 + 0.07 * limp * s * own[7]!, 0, 0.98);
      const up = now[FLAP]! + one * (high * 0.92 + 0.10) - 0.35 * limp * (lies ? 1 : -0.6);
      // Up: the elbow leads and the hand hangs. Down: all of it is one sail.
      const bend = lag.x[1]! * 0.75 - 0.42 * lifts * one - (lies ? 0.0 : 0.35 * limp);
      const hand = lag.x[1]! * 0.9 - 0.30 * lifts * one + (lies ? 0.12 : 0.5 * limp);
      w.solve(chest, up, bend, hand, fold, now[SWEEP]! - 0.10 * high * one, this.air, 0.16 * wide * -rises * 0.6, flutter);
      w.web(bones[s < 0 ? 'l4b' : 'l8b']!, this.air + flutter, s < 0 ? WEBS[0] : WEBS[1]);
    }
  }
}
const WEBS = [['s1', 's2'], ['s3', 's4']] as const;

/** Leather and bones. It circles, and it comes down. */
export const bat: Breed = {
  size: 1,
  bearing: { ...DEAD, floats: true },
  pose: () => P({}),
  falls: batFalls,
  beast: () => new Bat(),
};
