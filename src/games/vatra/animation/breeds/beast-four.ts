import type { Figure } from '../../stage/poses';
import type { Around } from '../drive';
import type { Foe } from '../../realm/types';
import type { Mover } from '../mover';
import { stepped } from '../steps';
import type { Beast } from './types';
import { abs, atan2, back, bone, clamp, cos, DEG, exp, frac, further, hang, hump, hypot, Leg, lerp, max, min, PI, pow, same, seat, sin, soft, spot, Springs, sqrt, turned, wrap, type M, type V } from './beast-bones';

/** How somebody on four legs is put together. Every place is one of the model as it stands: x to its left, y up, z ahead. Metres. */
export interface Built {
  /** Between which places the back bends: behind the ribs, in the loins, before the pelvis. */
  back: readonly [V, V, V];
  /** Neck, throat and head turn around these, and the jaw and the left ear. */
  neck: readonly V[];
  /** What these are called, if they are no neck. */
  names?: readonly string[];
  jaw?: V;
  ear?: V;
  tail: readonly V[];
  /** Legs on the left: from the body to elbow or knee, wrist or heel, foot, tip of the foot. */
  fore: readonly [V, V, V, V, V];
  hind: readonly [V, V, V, V, V];
  heel: number;
  /** How far the shoulder blade glides, metres. */
  glide: number;
  /** How long it is between two steps against others of its size, and how high it lifts its feet. */
  stride: number;
  lift: number;
  /** How far its back bends in a gallop, degrees, and how far it nods. */
  bends: number;
  nods: number;
  /** How far it stretches its neck forward when it races, degrees. */
  reach: number;
  /** A dog lands round in a circle, a deer across. */
  round: boolean;
  /** 0 as light as a cat, 1 the ground shakes. */
  heavy: number;
  /** How far apart a foot may be from its place before it steps, in heights of its hip. */
  patient: number;
}

/** Everything about the body that has a spring. Angles are degrees, the rest metres. */
export const [RISE, SIDE, FWD, PITCH, ROLL, FLEX, BEND, TWIST, NECK, NECKY, HEADP, HEADY, HEADR, JAW, EAR, EARS, TAIL, TAILY, PACE, GAIT, SLOPE, BASE, DROPF, DROPH, STEADY, CROUCH] = Array.from({ length: 26 }, (_, i) => i) as [
  number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number,
];
export const CHANNELS = 26;

/** A foot stands, swings by the beat of the gait, takes a step of its own, or is in the air with the body. */
export const [STANDS, SWINGS, STEPS, FREE] = [0, 1, 2, 3] as const;
export interface Foot {
  readonly leg: Leg;
  readonly fore: boolean;
  readonly left: boolean;
  mode: 0 | 1 | 2 | 3;
  /** In the world: where the ball of the foot is. */
  x: number;
  y: number;
  z: number;
  /** Which way it points, in the world, and how far its heel is up. */
  yaw: number;
  tip: number;
  /** From where it left the ground, and how. */
  fx: number;
  fy: number;
  fz: number;
  fyaw: number;
  ftip: number;
  /** How far it is on its way, 0 to 1, how much of a round that takes, and how many seconds a step of its own takes. */
  u: number;
  span: number;
  time: number;
  /** Where it is going to come down. */
  tx: number;
  ty: number;
  tz: number;
  asked: boolean;
  /** It comes out of the air: until it stands it goes along with the body. */
  along: boolean;
  high: number;
  was: number;
  fold: number;
  /** In the air: where it is held, against the body, and how much of it is. */
  readonly held: Springs;
  readonly want: [number, number, number, number];
  air: number;
}
const at: V = [0, 0, 0];
const hip: V = [0, 0, 0];
const eye = { x: 0, y: 0, z: 0 };
const pelvis: M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const [LF, RF, LH, RH] = [0, 1, 2, 3] as const;
/** When each foot comes down, in parts of a round: walking, trotting, in a gallop (across, and round in a circle). */
const BEAT = { walk: [0.25, 0.75, 0, 0.5], trot: [0.5, 1, 0, 0.5], across: [0.5, 1.62, 0, 0.12], round: [0.62, 1.5, 0, 0.12] } as const;
/** Metres a second below which nobody walks. */
const SLOW = 0.22;

/** Whoever goes on four feet. What a kind does beyond walking, standing and falling it does in `acts`. */
export abstract class Four implements Beast {
  readonly s = new Springs(CHANNELS, 12);
  readonly feet: Foot[] = [];
  /** How far the tail is behind the body: every piece, turned and raised. */
  private readonly wag = new Springs(12, 14);
  /** A round of all four feet, 0 to 1. */
  beat = 0;
  protected time = 0;
  /** Seconds of its own in this picture. */
  protected dt = 1 / 60;
  protected m!: Mover;
  protected f!: Foe;
  private made = false;
  protected j!: { s1: M; s2: M; s3: M; s4: M; neck: M[]; jaw: M; ears: M[]; tail: M[] };
  private readonly tall: number;
  private readonly high: readonly [number, number];
  /** It walks; it was in the air. */
  private walks = false;
  protected flew = false;
  /** Of its own: which side leads, how long its steps are. */
  private lead = 1;
  private own = 1;
  /** How far lying down (0 stands, 1 lies on its side) it is after it has been thrown. */
  protected lies = 0;
  private spin = 0;
  private side = 1;
  protected since = 0;
  /** How fast it goes up right now, and how high it was. */
  private rises = 0;
  private stood = 0;
  /** How far it has come since the last picture it was worked out for. */
  private goneX = 0;
  private goneZ = 0;
  private lastX = 0;
  private lastZ = 0;
  private twitch = 1;
  private ear = 0;
  /** The head goes after whoever it hunts: 1 as far as it can, 0 not at all. */
  protected looks = 1;
  protected turning = 0;
  /** The plan of every foot in the air. */
  constructor(readonly built: Built) {
    this.high = [built.fore[0][1], built.hind[0][1]];
    this.tall = (this.high[0] + this.high[1]) / 2;
  }

  private begin(m: Mover): void {
    this.made = true;
    const { built: b } = this;
    const out = m.joints;
    const mirror = (l: readonly V[]): V[] => l.map(([x, y, z]) => [-x, y, z]);
    const foot = (name: string, fore: boolean, left: boolean): Foot => {
      const places = (fore ? b.fore : b.hind) as readonly V[];
      return {
        leg: new Leg(name, fore, left ? places : mirror(places), out, b.heel), fore, left, mode: STANDS, x: 0, y: 0, z: 0, yaw: 0, tip: 0, fx: 0, fy: 0, fz: 0, fyaw: 0, ftip: 0,
        u: 0, span: 1, time: 0.2, tx: 0, ty: 0, tz: 0, asked: false, along: false, high: 0, was: 0, fold: 0, held: new Springs(5, 20), want: [0, 0, 0, 0], air: 0,
      };
    };
    this.feet.push(foot('l2', true, true), foot('l1', true, false), foot('l4', false, true), foot('l3', false, false));
    this.j = {
      s1: bone(out, 's1'), s2: bone(out, 's2'), s3: bone(out, 's3'), s4: bone(out, 's4'), neck: b.neck.map((_, i) => bone(out, b.names?.[i] ?? (i === b.neck.length - 1 ? 'head' : `s${5 + i}`))),
      jaw: bone(out, 'jaw'), ears: b.ear ? [bone(out, 'ear_l'), bone(out, 'ear_r')] : [], tail: b.tail.map((_, i) => bone(out, `t${i + 1}`)),
    };
    this.lead = m.own[0]! > 0 ? 1 : -1;
    this.own = 1 + 0.07 * m.own[1]!;
    this.beat = 0.5 + 0.5 * m.own[2]!;
    this.time = 30 * (1 + m.own[3]!);
    this.twitch = 1 + 2 * abs(m.own[4]!);
  }

  shift(x: number, y: number, z: number): void {
    for (const q of this.feet) {
      [q.x, q.y, q.z] = [q.x + x, q.y + y, q.z + z];
      [q.fx, q.fy, q.fz] = [q.fx + x, q.fy + y, q.fz + z];
      [q.tx, q.ty, q.tz] = [q.tx + x, q.ty + y, q.tz + z];
    }
    this.stood += y;
    this.lastX += x;
    this.lastZ += z;
  }

  drive(m: Mover, f: Foe, x: number, y: number, z: number, dt: number, far: boolean, slow: number, around: Around): void {
    this.m = m;
    this.f = f;
    if (!this.made) this.begin(m);
    const { s } = this;
    const { stamp, alpha } = around;
    const known = this.placed(m.place(x, y, z, m.faces.at(f.yaw, stamp, alpha, !m.known), dt, this.stiff), m);
    const flying = !f.grounded && f.vy !== 0 && f.act !== 'sleep' && y - around.under(x, z) > 0.2;
    m.follow(flying, 15, dt);
    // Far away it is worked out in every second picture only.
    m.behind += dt;
    if (far && known && !m.halves(dt)) return;
    dt = min(m.behind, 0.1);
    m.behind = 0;
    this.rises += ((dt > 0 && known ? (m.high.x - this.stood) / dt : 0) - this.rises) * 0.3;
    this.stood = m.high.x;
    [this.goneX, this.goneZ] = known ? [m.x - this.lastX, m.z - this.lastZ] : [0, 0];
    this.lastX = m.x;
    this.lastZ = m.z;
    if (!far) m.half = false;
    m.far = far;
    const t = m.stop.step(dt, f.hold > 0) * slow;
    this.time += t;
    this.dt = t;
    m.hurtF.step(0, 13, t);
    m.hurtL.step(0, 11, t);
    m.hurtR.step(0, 11, t);

    /* What it should do. */
    const long = max(0.01, f.long);
    this.since = max(0, m.times.at(f.t, stamp, alpha, m.did !== f.act) - m.stop.behind);
    m.did = f.act;
    const v = m.speed;
    const omega = clamp(-m.yaw.v, -9, 9);
    this.turning = omega;
    const ahead = m.vx.x * cos(m.yaw.x) + m.vz.x * sin(m.yaw.x);
    this.plain(t, v, omega, ahead, around);
    this.sleeping = 0;
    if (f.act === 'sleep') this.sleeps(1);
    else if (f.act === 'rise') this.sleeps(1 - soft(0.1, 0.72, this.since / long), this.since / long);
    else if (f.broken > 0) this.broken(min(1, f.broken), t);
    else if (f.act === 'wind' || f.act === 'hit' || f.act === 'rest' || f.act === 'dash' || f.act === 'daze') this.acts(f, this.since / long, t, v);
    else if (f.stun > 0.12) this.stunned(t);
    this.thrown(f, flying, t, v);
    if (m.hurtF.x || m.hurtL.x) this.aches(m);
    if (!known || f.act === 'sleep') {
      s.settle();
      this.anew(around);
    } else s.step(t);
    if (!far) this.wags(t, omega);

    this.gait(m, f, dt, t, v, omega, flying, around);
    this.body(m, far);
    this.after(t);
  }
  private placed(known: boolean, m: Mover): boolean {
    if (!known) m.reset();
    return known;
  }
  /** How stiffly it turns to where the rules have it look. */
  protected get stiff(): number {
    return 12;
  }

  /** Standing and walking: the goals of everything as long as nothing else happens. */
  private plain(t: number, v: number, omega: number, ahead: number, around: Around): void {
    const { s, m, time } = this;
    const { to, fast } = s;
    const { own } = m;
    const fr = (v * v) / (9.81 * this.tall);
    const walk = soft(SLOW, 0.9 * sqrt(this.tall), v);
    fast.fill(11);
    fast[PACE] = 10;
    fast[GAIT] = 7;
    fast[SLOPE] = fast[BASE] = 13;
    fast[DROPF] = fast[DROPH] = 30;
    fast[ROLL] = 9;
    to[PACE] = walk;
    to[GAIT] = soft(0.32, 0.62, fr) + soft(2.0, 3.0, fr);
    const still = 1 - walk;
    const breath = sin(time * (2.1 + 0.3 * own[5]!) * (1 + 0.6 * walk));
    // Standing it shifts from one side to the other, never twice alike.
    const slow = sin(time * 0.53 + own[6]! * 3) + 0.6 * sin(time * 0.91 + own[7]! * 3);
    const run = min(1, s.x[GAIT]! / 1.4);
    to[RISE] = (0.004 * breath - 0.006) * this.tall - 0.035 * this.tall * run;
    to[SIDE] = still * slow * 0.012 * this.tall;
    to[FWD] = still * sin(time * 0.37 + own[8]! * 3) * 0.018 * this.tall;
    // Faster: the front comes up; slower: it goes down and the feet are braced.
    const push = clamp(m.ahead.x, -26, 26);
    to[PITCH] = 0.6 * breath - push * 0.22;
    to[FLEX] = -push * 0.12 + 2 * breath * still;
    const turn = clamp(omega * (0.45 + 0.55 * walk), -5, 5);
    to[BEND] = turn * 7;
    to[TWIST] = 0;
    // Into the curve, as far as the ground has to push it.
    to[ROLL] = -clamp(atan2(ahead * omega, 9.81) / DEG, -30, 30) * 0.62 + still * slow * 0.8;
    to[NECK] = 4 * walk * run + this.built.reach * walk * max(0, s.x[GAIT]! - 1) + 3 * own[9]! + 1.5 * breath * still + clamp(push * 0.3, -6, 6);
    to[NECKY] = turn * 6;
    to[HEADP] = 4 + 4 * own[10]!;
    to[HEADY] = turn * 13;
    to[HEADR] = 5 * own[11]!;
    to[JAW] = 5 + 9 * run * (0.6 + 0.4 * sin(time * 12)) + 3 * max(0, breath) * still;
    to[EAR] = 8 + 26 * run;
    to[EARS] = 0;
    to[TAIL] = 4 + 26 * run + 5 * own[12]!;
    to[TAILY] = still * 9 * sin(time * 1.3 + own[13]! * 3);
    to[STEADY] = 1;
    to[CROUCH] = 0;
    // An ear turns now and then.
    if ((this.twitch -= t) < 0) {
      this.twitch = 0.7 + 2.6 * frac(time * 7.31);
      this.ear = frac(time * 3.17) > 0.5 ? 1 : -1;
    }
    if (this.twitch < 0.16) to[EARS] = 24 * this.ear;
    fast[EARS] = 26;
    this.looks = 1;
    if (around.eyes(this.f.target, eye) && this.f.act !== 'sleep') this.seen = this.sees(m);
    else this.seen = false;
  }
  protected seen = false;
  protected gaze = 0;
  protected nod = 0;
  /** Where whoever it hunts is, seen from its breast: how far to its left, how far down. Degrees. */
  private sees(m: Mover): boolean {
    const [dx, dz] = [eye.x - m.x, eye.z - m.z];
    const d = hypot(dx, dz);
    if (d > 26 || d < 0.3) return false;
    this.gaze = -wrap(atan2(dz, dx) - m.yaw.x) / DEG;
    this.nod = atan2(m.high.x + this.eyes - eye.y + 0.35, d) / DEG;
    return true;
  }
  /** How high its own eyes are. */
  protected get eyes(): number {
    return this.tall * 1.3;
  }

  /** The goals of a blow, a run, a wall. `u`: how far it is, 0 to 1. */
  protected abstract acts(f: Foe, u: number, t: number, v: number): void;
  protected after(_t: number): void {}
  protected stunned(t: number): void {
    const { to } = this.s;
    void t;
    const w = this.time * 3.1;
    to[NECK] = 26 + 4 * sin(w);
    to[HEADP] = 26 + 6 * sin(w * 0.8);
    to[HEADR] = 14 * sin(w * 0.6);
    to[ROLL] = 5 * sin(w * 0.7);
    to[SIDE] = 0.03 * sin(w * 0.7 + 1) * this.tall;
    to[RISE] = -0.06 * this.tall;
    to[JAW] = 16;
    to[EAR] = 40;
    to[TAIL] = -14;
    this.looks = 0;
  }
  /** Its strength is gone: it goes down in front and cannot hold its head. */
  protected broken(k: number, _t: number): void {
    const { to } = this.s;
    const w = this.time * 2.3;
    to[RISE] = -0.2 * this.tall * k;
    to[PITCH] = 12 * k;
    to[ROLL] = 6 * sin(w * 0.8);
    to[SIDE] = 0.05 * sin(w * 0.8 + 0.6) * this.tall;
    to[NECK] = 30 + 4 * sin(w * 2);
    to[HEADP] = 22 + 6 * sin(w * 1.3);
    to[HEADR] = 12 * sin(w * 0.7);
    to[JAW] = 20 + 9 * sin(w * 4.4);
    to[EAR] = 46;
    to[TAIL] = -22;
    to[FLEX] = 9 + 3 * sin(w * 4.4);
    this.looks = 0;
  }
  /** Lying with its legs under it and its nose at its flank. `k`: 1 asleep, 0 up. */
  protected sleeps(k: number, u = 0): void {
    const { to } = this.s;
    const side = this.lead;
    const d = this.built.back[1][1];
    to[RISE] = lerp(to[RISE]!, -(d - this.belly), k);
    for (const [c, v] of [[PITCH, 0], [FLEX, 8], [BEND, 26 * side], [NECK, 40], [NECKY, 34 * side], [HEADP, 16], [HEADY, 84 * side], [HEADR, -12 * side], [JAW, 2], [EAR, 30], [TAIL, this.curl], [TAILY, -46 * side], [ROLL, 0], [SIDE, 0], [FWD, 0]] as const) to[c] = lerp(to[c]!, v, k);
    if (u > 0.5) {
      // Up, and the ash is shaken off.
      const w = hump(0.5, 0.6, 0.8, 0.97, u);
      to[ROLL] = 15 * w * sin(this.time * 34);
      to[HEADR] = -26 * w * sin(this.time * 34 + 0.8);
      to[TWIST] = -12 * w * sin(this.time * 34);
      for (const c of [ROLL, HEADR, TWIST]) this.s.fast[c] = 60;
    }
    this.looks = 0;
    this.sleeping = k;
  }
  protected sleeping = 0;
  /** How high its middle is when it lies on its belly. */
  protected get belly(): number {
    return this.tall * 0.48;
  }
  /** How far the tail comes up so that it lies on the ground. */
  protected get curl(): number {
    return 44;
  }
  /** How high its middle is when it lies on its side. */
  protected get flank(): number {
    return this.tall * 0.26;
  }
  /** Through the air head over heels, down on its side, and up again. */
  private thrown(f: Foe, flying: boolean, t: number, v: number): void {
    const { m, s } = this;
    if (flying && f.thrown > 0 && f.act !== 'sleep' && f.act !== 'rise' && f.broken <= 0) {
      if (this.lies <= 0) this.side = m.vx.x * sin(m.yaw.x) - m.vz.x * cos(m.yaw.x) > 0 ? -1 : 1;
      this.lies = 1;
      this.spin += t * 330;
    } else if (this.lies > 0) {
      const quick = f.act === 'wind' || f.act === 'hit' || f.act === 'dash' ? 3 : f.stun > 0.3 ? 0.35 : v > 1.5 ? 1.7 : 1;
      this.lies = max(0, this.lies - t * quick * 1.05);
      if (this.spin > 0) this.spin = min(90, this.spin);
    }
    if (this.lies <= 0) {
      this.spin = 0;
      return;
    }
    const k = soft(0.05, 0.62, this.lies);
    const { to, fast } = s;
    // It never turns farther than onto its side, so it lands as it lies.
    const over = min(90, this.spin) * k;
    to[ROLL] = over * this.side;
    fast[ROLL] = 16;
    to[RISE] = lerp(to[RISE]!, flying ? -0.12 * this.tall : -(this.built.back[1][1] - this.flank), k);
    to[PITCH] = lerp(to[PITCH]!, flying ? 12 : 0, k);
    to[FLEX] = lerp(to[FLEX]!, flying ? 22 : 8, k);
    to[NECK] = lerp(to[NECK]!, flying ? 20 : 34, k);
    to[HEADR] = lerp(to[HEADR]!, over * 0.8 * this.side, k);
    to[JAW] = lerp(to[JAW]!, 26, k);
    to[TAIL] = lerp(to[TAIL]!, 34, k);
    to[STEADY] = 0;
    this.looks = 0;
    // Half up it puts its feet under it again.
    if (!flying && this.lies < 0.42) return;
    for (const q of this.feet) {
      const w = this.time * 13 + (q.fore ? 0 : 2) + (q.left ? 0 : PI);
      this.hold(q, q.leg.ball[0] * 0.35, (q.fore ? 0.24 : 0.2) * this.tall, q.leg.ball[2] + (q.fore ? 0.12 : -0.1) * this.tall + 0.14 * this.tall * sin(w) * (flying ? 1 : this.lies), 40, 16);
    }
  }
  private aches(m: Mover): void {
    const { to } = this.s;
    const [f, l, r] = [m.hurtF.x, m.hurtL.x, m.hurtR.x];
    to[PITCH] = to[PITCH]! - 10 * f;
    to[FWD] = to[FWD]! + 0.1 * this.tall * f;
    to[SIDE] = to[SIDE]! + 0.12 * this.tall * l;
    to[ROLL] = to[ROLL]! - 16 * l;
    to[BEND] = to[BEND]! + 14 * r;
    to[NECK] = to[NECK]! - 16 * f;
    to[HEADY] = to[HEADY]! + 34 * r;
    to[HEADR] = to[HEADR]! + 20 * l;
    to[EAR] = to[EAR]! + 30 * min(1, abs(f) + abs(l));
    for (const c of [PITCH, ROLL, NECK, HEADY, HEADR]) this.s.fast[c] = max(this.s.fast[c]!, 24);
  }

  /** Every piece of the tail goes after the one before it. */
  private wags(t: number, omega: number): void {
    const { wag, s, j, m, time } = this;
    const n = j.tail.length;
    if (!n) return;
    const { own } = m;
    const run = s.x[GAIT]! * s.x[PACE]!;
    for (let i = 0; i < n; i++) {
      const k = (i + 1) / n;
      const beat = this.beat * 2 * PI - i * 0.8;
      wag.fast[i] = wag.fast[6 + i] = max(7, 17 - 3 * i);
      wag.to[i] = s.x[TAILY]! * k - clamp(omega, -5, 5) * 13 * k + (5 * sin(time * 2.1 - i * 0.9 + own[14]!) + 9 * run * sin(beat)) * k;
      wag.to[6 + i] = s.x[TAIL]! * (0.45 + 0.55 * k) - clamp(this.rises, -4, 4) * 9 * k + 5 * run * cos(beat) * k;
    }
    wag.step(t);
  }

  /* Feet. */

  private anew(around: Around): void {
    const { m } = this;
    this.walks = this.flew = false;
    this.lies = this.spin = 0;
    this.wags(0.01, 0);
    this.wag.settle();
    for (const q of this.feet) {
      q.mode = STANDS;
      q.air = 0;
      q.tip = q.fold = 0;
      this.home(q, m.x, m.z, m.yaw.x);
      [q.x, q.z, q.yaw] = [q.tx, q.tz, m.yaw.x];
      const g = around.under(q.x, q.z);
      q.y = abs(g - m.high.x) < 1.2 ? g : m.high.x;
    }
  }
  /** Where a foot stands when the body stands at a place: into tx and tz. */
  private home(q: Foot, x: number, z: number, yaw: number, tight = 1): void {
    const [c, w] = [sin(yaw), cos(yaw)];
    const { s } = this;
    // Asleep they lie before it, with the knees beside its belly.
    const [bx, bz] = [q.leg.ball[0] * tight * (1 + 0.35 * this.sleeping) + s.x[SIDE]! * 0.5, q.leg.ball[2] + s.x[FWD]! * 0.5 + this.sleeping * (q.fore ? 0.3 : 0.34) * this.tall];
    q.tx = x + c * bx + w * bz;
    q.tz = z - w * bx + c * bz;
  }
  /** Held in the air: a place against the ribs (or the pelvis) as they are built, and how far the heel is up. */
  hold(q: Foot, x: number, y: number, z: number, tip: number, fast = 18): void {
    if (q.mode !== FREE) {
      // From where it is.
      const M = q.fore ? this.j.s1 : this.j.s4;
      const { m } = this;
      const [c, w] = [sin(m.yaw.x), cos(m.yaw.x)];
      const [dx, dz] = [q.x - m.x, q.z - m.z];
      back(at, M, c * dx - w * dz, q.y - m.high.x, w * dx + c * dz);
      const h = q.held;
      [h.x[0], h.x[1], h.x[2], h.x[3], h.x[4]] = [at[0], at[1], at[2], q.tip, q.fold];
      h.v.fill(0);
      q.mode = FREE;
    }
    const { to } = q.held;
    [to[0], to[1], to[2], to[3], to[4]] = [x, y, z, tip, q.fore ? tip * 0.7 : 0];
    q.held.fast.fill(fast);
    q.asked = true;
  }
  /** It goes to its place with a step of its own. */
  private step(q: Foot, mode: 1 | 2, time: number, high: number): void {
    q.mode = mode;
    q.u = 0;
    q.time = time;
    q.high = high;
    [q.fx, q.fy, q.fz, q.fyaw, q.ftip] = [q.x, q.y, q.z, q.yaw, q.tip];
    q.along = q.asked = false;
  }

  /** So far away from where it belongs that no leg gets there any more. */
  private stretched(q: Foot, much = 0.6): boolean {
    this.home(q, this.m.x, this.m.z, this.m.yaw.x);
    return (q.tx - q.x) ** 2 + (q.tz - q.z) ** 2 > (much * this.tall) ** 2;
  }

  private gait(m: Mover, f: Foe, dt: number, t: number, v: number, omega: number, flying: boolean, around: Around): void {
    const { s, feet, built, tall } = this;
    const run = clamp(s.x[GAIT]!, 0, 2);
    const fr = (v * v) / (9.81 * tall);
    const stride = max(0.4 * tall, tall * 2.3 * pow(max(fr, 1e-6), 0.3)) * built.stride * this.own;
    const rate = v / stride;
    const { walk, trot } = BEAT;
    const race = built.round ? BEAT.round : BEAT.across;
    this.walks = v > (this.walks ? SLOW * 0.7 : SLOW) && !flying && this.sleeping < 0.3;
    if (this.walks) this.beat += rate * dt;
    // A foot carries only as long as the leg reaches from one end of the step to the other.
    const duty = min(run < 1 ? lerp(0.64, 0.46, run) : lerp(0.46, 0.3, run - 1), (0.94 * tall) / stride);
    const [tr, ga] = [min(1, run), max(0, run - 1)];
    let busy = 0;
    for (const q of feet) if (q.mode === SWINGS || q.mode === STEPS) busy++;
    const base = lerp(built.lift, built.lift * 1.7, tr) * lerp(1, 1.5, ga) * tall;
    const omg = clamp(omega, -4, 4);
    const landed = this.flew && !flying;
    let [sunkF, sunkH] = [0, 0];
    for (let i = 0; i < 4; i++) {
      const q = feet[i]!;
      const { leg } = q;
      // Whoever leads with the other foot does everything the other way round.
      const k = this.lead > 0 ? i : i ^ 1;
      const off = ga > 0 ? lerp(trot[k]!, race[k]!, ga) : lerp(walk[k]!, trot[k]!, tr);
      const p = frac(this.beat - off);
      const dp = this.walks ? frac(p - q.was + 0.5) - 0.5 : 0;
      q.was = p;
      if (flying && q.mode !== FREE) this.hold(q, leg.ball[0] * 0.9, 0.26 * tall, leg.ball[2] + (q.fore ? 0.16 : -0.2) * tall, 34, 14);
      else if (q.mode === FREE && !q.asked && !flying) {
        this.step(q, STEPS, landed ? 0.09 + 0.05 * (i & 1) : this.lies > 0 ? 0.36 : 0.2, landed ? 0 : 0.05 * tall);
        q.along = true;
      }

      if (q.mode === STANDS) {
        if (this.walks) {
          const late = p - duty;
          if ((late >= 0 && late < 0.6 * (1 - duty)) || this.stretched(q)) {
            // Whoever starts like a stone from a sling leaves no foot behind.
            const left = this.stretched(q, 0.95);
            this.step(q, SWINGS, 0, base * (q.fore ? 1 : 0.85));
            q.along = left;
            q.span = max(0.24, 1 - p);
          }
        } else if (this.sleeping < 0.3) {
          this.home(q, m.x, m.z, m.yaw.x);
          const far = hypot(q.tx - q.x, q.tz - q.z) + 0.25 * tall * abs(wrap(q.yaw - m.yaw.x));
          const across = feet[i ^ 3]!.mode;
          if (far > built.patient * tall * (busy ? 1.7 : 1) && (busy === 0 || (busy === 1 && (across === STEPS || far > 0.45 * tall)))) {
            this.step(q, STEPS, 0.2 + 0.05 * tall, 0.09 * tall);
            busy++;
          }
        }
      }
      if (q.mode === SWINGS || q.mode === STEPS) {
        let left: number;
        if (q.mode === SWINGS && this.walks) {
          q.u += max(0, dp) / max(0.08, q.span);
          left = ((1 - min(1, q.u)) * q.span) / max(0.2, rate);
        } else {
          // Nobody stops with a foot in the air.
          const time = q.mode === STEPS ? q.time : 0.26;
          q.u += t / time;
          left = (1 - min(1, q.u)) * time;
        }
        // Where the body will be when the foot comes down, and as far before it as it will go over the foot.
        const lead = left + (this.walks ? duty / max(0.2, rate) / 2 : 0);
        const yaw = m.yaw.x - omg * left;
        const [ox, oz] = [q.tx, q.tz];
        this.home(q, m.x + m.vx.x * lead, m.z + m.vz.x * lead, yaw, 1 - 0.42 * min(1, run * 0.6));
        if (!q.asked || (q.tx - ox) ** 2 + (q.tz - oz) ** 2 > 0.0004) {
          const g = around.under(q.tx, q.tz);
          q.asked = Number.isFinite(g) && abs(g - m.high.x) < 0.75 * tall;
          q.ty = q.asked ? g : m.high.x;
        }
        if (q.along) {
          q.fx += this.goneX;
          q.fz += this.goneZ;
        }
        const u = min(1, q.u);
        // On a long way it runs along with the body from the start, or it would be left behind first and then shot far ahead.
        const [ex, ez] = q.along ? [q.tx - m.vx.x * left, q.tz - m.vz.x * left] : [q.tx, q.tz];
        const way = hypot(ex - q.fx, ez - q.fz);
        const go = lerp(min(1, u / 0.97), soft(0, 0.96, u), min(1, (2.2 * tall) / max(way, 0.1)));
        q.x = lerp(q.fx, ex, go);
        q.z = lerp(q.fz, ez, go);
        const up = q.high + max(0, q.ty - q.fy) * 0.35;
        q.y = lerp(q.fy, q.ty, soft(0, 0.75, u)) + up * sin(PI * pow(u, 0.85));
        q.yaw = q.fyaw + wrap(yaw - q.fyaw) * go;
        // The foot hangs, folds, and stretches again before it comes down.
        const hangs = hump(0, 0.4, 0.5, 0.95, u);
        q.tip = lerp(q.ftip, 0, soft(0, 0.5, u)) + (q.fore ? 62 : 46) * hangs * min(1, q.high / (0.12 * tall)) - 14 * hump(0.7, 0.93, 0.95, 1, u) * tr;
        q.fold = (q.fore ? lerp(52, 105, tr) : -8) * hangs * min(1, q.high / (0.12 * tall));
        if (q.u >= 1) {
          q.mode = STANDS;
          [q.x, q.y, q.z] = [q.tx, q.ty, q.tz];
          q.fold = 0;
          if (f.act !== 'sleep' && !m.far) stepped({ who: f.kind as Figure, id: f.id, hero: false, x: q.x, y: q.y, z: q.z, left: q.left, fast: min(1, run), heavy: built.heavy * (landed ? 1.4 : q.high > 0.1 * tall ? 1 : 0.6), scuff: false });
        }
      }
      q.asked = q.mode === FREE ? false : q.asked;
      const g = q.mode === FREE ? m.high.x : q.mode === STANDS ? q.y : lerp(q.fy, q.ty, soft(0, 0.6, min(1, q.u)));
      if (q.fore) sunkF += (g - m.high.x) / 2;
      else sunkH += (g - m.high.x) / 2;
    }
    this.flew = flying;
    // The back goes along with the ground under its feet.
    const long = built.fore[0][2] - built.hind[0][2];
    if (flying) sunkF = sunkH = 0;
    s.to[SLOPE] = -atan2(clamp(sunkF - sunkH, -0.6 * tall, 0.6 * tall), long) / DEG;
    s.to[BASE] = clamp((sunkF + sunkH) / 2, -0.4 * tall, 0.4 * tall);
  }

  /** From all of that to the joints. */
  private body(m: Mover, far: boolean): void {
    const { s, built: b, j, tall, feet } = this;
    const { x } = s;
    const [pace, run] = [x[PACE]!, clamp(x[GAIT]!, 0, 2)];
    const [tr, ga] = [min(run, 2 - run), max(0, run - 1)];
    const w = 2 * PI * this.beat;
    // What the steps do to the back: in a trot it goes up twice in a round, in a gallop it closes and opens once.
    const g = ga * pace;
    const open = cos(w - 2 * PI * 0.93);
    const flex = (x[FLEX]! + b.bends * g * (0.28 + open)) * DEG;
    const nod = b.nods * g * cos(w - 2 * PI * 0.62);
    const pitch = (x[PITCH]! + x[SLOPE]! + nod) * DEG;
    const bob = tall * pace * (0.008 * max(0, 1 - run) * cos(2 * w - 0.6) + 0.02 * tr * cos(2 * (w - 2 * PI * 0.47)) + 0.032 * ga * cos(2 * (w - 2 * PI * 0.43)));
    const swayed = pace * (1 - ga) * sin(w - 0.6) * this.lead;
    const roll = (x[ROLL]! + 1.8 * swayed) * DEG;
    const bend = (x[BEND]! + 3.4 * swayed) * DEG;
    const twist = (x[TWIST]! - 2.4 * swayed) * DEG;
    const lift = x[RISE]! + x[BASE]! + bob;
    // Leaning it goes over its feet, not around its middle; lying on its side it does not.
    const lean = clamp(roll, -0.7, 0.7);
    const [k1, k2, k3] = b.back as [V, V, V];
    const steady = x[STEADY]!;
    const [cx, cy, cz] = [x[SIDE]! - sin(lean) * tall * 0.72 * steady, k2[1] + lift - (1 - cos(lean)) * tall * 0.8 * steady, k2[2] + x[FWD]!];
    const [p1, p4] = [pitch + flex * 0.5, pitch - flex * 0.5];
    const [y1, y4] = [bend * 0.5, -bend * 0.5];
    const [r1, r4] = [roll + twist * 0.5, roll - twist * 0.5];
    seat(turned(j.s2, y1 * 0.34, lerp(pitch, p1, 0.34), lerp(roll, r1, 0.34)), cx, cy, cz, k2);
    seat(turned(j.s3, y4 * 0.34, lerp(pitch, p4, 0.34), lerp(roll, r4, 0.34)), cx, cy, cz, k2);
    hang(turned(j.s1, y1, p1, r1), j.s2, k1);
    hang(turned(j.s4, y4, p4, r4), j.s3, k3);
    // No leg is longer than it is: the body goes down as far as the foot farthest away asks for.
    if (!far) this.reaches(m);
    if (x[DROPF]! > 1e-4 || x[DROPH]! > 1e-4) {
      const [df, dh] = [x[DROPF]!, x[DROPH]!];
      const base = b.fore[0][2] - b.hind[0][2];
      const share = (z: number): number => dh + ((df - dh) * (z - b.hind[0][2])) / base;
      j.s1[7] = j.s1[7]! - share(b.fore[0][2]);
      j.s2[7] = j.s2[7]! - share(k1[2]);
      j.s3[7] = j.s3[7]! - share(k3[2]);
      j.s4[7] = j.s4[7]! - share(b.hind[0][2]);
    }

    this.head(j.s1, y1, p1, r1, nod, open * g);

    /* The tail. */
    let up = j.s4;
    const wag = this.wag.x;
    for (let i = 0; i < j.tail.length; i++) {
      const o = j.tail[i]!;
      if (far) turned(o, y4 - x[TAILY]! * DEG, p4 + x[TAIL]! * DEG * (0.5 + 0.2 * i), r4);
      else turned(o, y4 - wag[i]! * DEG, p4 * 0.6 + wag[6 + i]! * DEG, r4 * (1 - 0.2 * i));
      hang(o, up, b.tail[i]!);
      up = o;
    }

    /* The legs. */
    const [c, sn] = [sin(m.yaw.x), cos(m.yaw.x)];
    for (const q of feet) {
      const { leg } = q;
      const M = q.fore ? j.s1 : j.s4;
      const [h, , , foot] = leg.at as [V, V, V, V];
      let [bx, by, bz] = [0, 0, 0];
      q.air = clamp(q.air + (q.mode === FREE ? 0.2 : -0.2), 0, 1);
      if (q.mode === FREE) {
        q.held.step(this.dt);
        const { x: v } = q.held;
        spot(at, M, v[0]!, v[1]!, v[2]!);
        [bx, by, bz] = at;
        // Not into the ground.
        by = max(by, 0.02 * tall);
        [q.tip, q.fold] = [v[3]!, v[4]!];
        // Where that is in the world.
        q.x = m.x + c * bx + sn * bz;
        q.z = m.z - sn * bx + c * bz;
        q.y = m.high.x + by;
        q.yaw = m.yaw.x;
      } else {
        const [dx, dz] = [q.x - m.x, q.z - m.z];
        bx = c * dx - sn * dz;
        bz = sn * dx + c * dz;
        by = q.y - m.high.x;
      }
      // The shoulder blade glides along the ribs with the foot.
      spot(hip, M, h[0], h[1], h[2] + (q.fore ? b.glide * clamp((bz - hip[2]) / (0.45 * tall), -1, 1) : 0));
      let { tip } = q;
      if (q.mode === STANDS) {
        // Behind the body the heel comes up first.
        const behind = (hip[2] - bz - (q.fore ? 0.02 : -0.02) * tall) / tall;
        tip = q.tip = 34 * soft(0.12, 0.5, behind) * (1 - 0.5 * this.sleeping);
      }
      const d = leg.now[3];
      if (q.air > 0) further(d, M, 0, tip * DEG, 0);
      if (q.air < 1) {
        const yaw = wrap(m.yaw.x - q.yaw);
        const slope = q.fore ? p1 : p4;
        turned(q.air > 0 ? pelvis : d, yaw, (tip + x[SLOPE]! * 0.8) * DEG + (slope - x[SLOPE]! * DEG) * 0.1, 0);
        if (q.air > 0) mix(d, pelvis, q.air);
      }
      // From the ball of the foot to where it begins.
      const [ax, ay, az] = [foot[0] - leg.ball[0], foot[1] - leg.ball[1], foot[2] - leg.ball[2]];
      at[0] = bx + d[0]! * ax + d[1]! * ay + d[2]! * az;
      at[1] = by + d[4]! * ax + d[5]! * ay + d[6]! * az;
      at[2] = bz + d[8]! * ax + d[9]! * ay + d[10]! * az;
      leg.solve(hip, at, M, q.fold * DEG);
    }
  }
  /** How far the front and the back have to come down so that every foot that carries can stay where it is. */
  private reaches(m: Mover): void {
    const { s, feet, j } = this;
    const [c, sn] = [sin(m.yaw.x), cos(m.yaw.x)];
    let [df, dh] = [0, 0];
    for (const q of feet) {
      if (q.mode === FREE) continue;
      const { leg } = q;
      const [h, , , foot] = leg.at as [V, V, V, V];
      spot(hip, q.fore ? j.s1 : j.s4, h[0], h[1], h[2]);
      const [dx, dz] = [q.x - m.x, q.z - m.z];
      const [bx, bz] = [c * dx - sn * dz, sn * dx + c * dz + (foot[2] - leg.ball[2])];
      const flat = (bx - hip[0]) ** 2 + (bz - hip[2]) ** 2;
      const most = leg.long * 0.965;
      const top = q.y - m.high.x + foot[1] + sqrt(max(0.05 * most * most, most * most - flat));
      const need = clamp(hip[1] - top, 0, 0.4 * this.tall);
      const k = q.mode === STANDS ? 1 : soft(0.75, 1, q.u);
      if (q.fore) df = max(df, need * k);
      else dh = max(dh, need * k);
    }
    s.to[DROPF] = df;
    s.to[DROPH] = dh;
    // What a foot asks for cannot wait.
    if (df > s.x[DROPF]!) s.x[DROPF] = lerp(s.x[DROPF]!, df, 0.6);
    if (dh > s.x[DROPH]!) s.x[DROPH] = lerp(s.x[DROPH]!, dh, 0.6);
  }

  /** Neck and head: they stay where they are while the back goes up and down, and look at whoever is hunted. */
  protected head(ribs: M, yaw: number, pitch: number, roll: number, nod: number, open: number): void {
    const { s, built: b, j } = this;
    const { x } = s;
    const n = b.neck.length;
    const look = this.look();
    const hy = (x[HEADY]! + look[0]) * DEG;
    const hp = (x[HEADP]! + look[1]) * DEG + pitch * 0.2;
    const hr = x[HEADR]! * DEG + roll * 0.25;
    const [ny, np] = [(x[NECKY]! + look[0] * 0.25) * DEG, (x[NECK]! - nod * 0.9 + 5 * open) * DEG];
    let up = ribs;
    for (let i = 0; i < n; i++) {
      const o = j.neck[i]!;
      const k = (i + 1) / n;
      if (i === n - 1) turned(o, hy, hp, hr);
      else turned(o, lerp(yaw, hy, k * 0.7) + ny * 0.5, lerp(pitch, hp * 0.4, k * 0.5) + np * (1 - 0.35 * i), lerp(roll, hr, k * 0.6));
      hang(o, up, b.neck[i]!);
      up = o;
    }
    if (b.jaw) hang(further(j.jaw, up, 0, max(0, x[JAW]!) * DEG, 0), up, b.jaw);
    else same(j.jaw, up);
    if (b.ear) {
      const [e, side] = [x[EAR]! * DEG, x[EARS]!];
      const [l, r] = j.ears as [M, M];
      hang(further(l, up, max(0, side) * DEG * 1.4, -e - max(0, side) * DEG, e * 0.35), up, b.ear);
      ear[0] = -b.ear[0];
      ear[1] = b.ear[1];
      ear[2] = b.ear[2];
      hang(further(r, up, min(0, side) * DEG * 1.4, -e + min(0, side) * DEG, -e * 0.35), up, ear);
    }
  }
  private readonly lookX = new Springs(2, 7);
  /** Degrees. */
  protected get turns(): number {
    return 72;
  }
  /** How far the head turns to whoever it hunts, and how far it nods. */
  protected look(): Springs['x'] {
    const l = this.lookX;
    const k = this.seen ? this.looks : 0;
    l.to[0] = abs(this.gaze) > 150 ? 0 : clamp(this.gaze, -this.turns, this.turns) * k;
    l.to[1] = clamp(this.nod, -26, 34) * k;
    l.step(this.dt);
    return l.x;
  }
}
const ear: V = [0, 0, 0];
/** o = o as far as k says, and the rest of it p. Only the turn, and nearly one. */
function mix(o: M, p: M, k: number): void {
  for (let c = 0; c < 3; c++) {
    let [x, y, z] = [lerp(p[c]!, o[c]!, k), lerp(p[4 + c]!, o[4 + c]!, k), lerp(p[8 + c]!, o[8 + c]!, k)];
    if (c === 1) {
      const d = x * o[0]! + y * o[4]! + z * o[8]!;
      x -= o[0]! * d;
      y -= o[4]! * d;
      z -= o[8]! * d;
    }
    const n = hypot(x, y, z) || 1;
    if (c < 2) [o[c], o[4 + c], o[8 + c]] = [x / n, y / n, z / n];
  }
  o[2] = o[4]! * o[9]! - o[8]! * o[5]!;
  o[6] = o[8]! * o[1]! - o[0]! * o[9]!;
  o[10] = o[0]! * o[5]! - o[4]! * o[1]!;
}
export { exp, LF, RF, LH, RH };
