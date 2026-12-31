import type { News } from '../realm/types';
import type { Figure } from '../stage/poses';
import { Feet, type Going } from './gait';
import { bearingOf, styleOf, type Bearing, type Carries } from './manners';
import { Grasp } from './grasp';
import { Mixer, Stop } from './mixer';
import { AT, CHEST, HAND_L, HAND_R, HEAD, HIPS, row, whole, type Row } from './pack';
import { joint, LIMBS, type Frame, type Solved } from './skeleton';
import { Floor, Past, Spring, Turn } from './springs';

const { sin, cos, hypot, max, min, exp } = Math;

/** Numbers for the states of a mixer. Blows count upwards from ACT, so that the same blow again is something new. */
export const [MOVE, ROLL, AIR, DOWN, REEL, BROKEN, TUMBLE, LIES, SLEEP, RISE, WIND_UP, HIT] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;
export const ACT = 100;

/** Filled again for everybody who walks. */
export const going: Going = { x: 0, y: 0, z: 0, turn: 0, aside: 0, ahead: 1, size: 1, vx: 0, vz: 0, vy: 0, speed: 0, quick: 1, loose: 0.1, under: () => NaN };
export const [aim, before, other] = [row(), row(), row()];

/** Numbers that are always the same for the same one, and different for the next. -1 to 1. */
export function odds(seed: number, n: number): Float32Array {
  const out = new Float32Array(n);
  let s = (Math.imul(seed + 1, 2654435761) ^ 0x5bd1e995) >>> 0;
  for (let i = 0; i < n; i++) {
    s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
    out[i] = ((s >>> 8) / 0xffffff) * 2 - 1;
  }
  return out;
}

/** What the picture knows about how one body moves, from one frame to the next. */
export class Mover {
  readonly mix = new Mixer();
  readonly stop = new Stop();
  readonly feet: Feet;
  readonly bearing: Bearing;
  readonly joints: Solved = {};
  /** How it stands with everything on top. */
  readonly pose: Row = row();
  /** Where it is drawn: feet do not jump up a stair. */
  readonly high = new Spring();
  private readonly floor = new Floor();
  /** How fast it went up or down in the last picture. */
  fallen = 0;
  readonly yaw = new Turn();
  /** Which way the hips look against the rest. */
  readonly aside = new Turn();
  /** How much of a walk it is. 1: as fast as it goes by itself. */
  readonly pace = new Spring();
  readonly run = new Spring();
  readonly vx = new Spring();
  readonly vz = new Spring();
  readonly ahead = new Spring();
  readonly left = new Spring();
  /** Wounds: how far the body has given way. */
  readonly hurtF = new Spring();
  readonly hurtL = new Spring();
  readonly hurtR = new Spring();
  readonly sink = new Spring();
  readonly look = new Spring();
  readonly nod = new Spring();
  readonly over = new Spring();
  /** How free the arms are to swing with the steps. */
  readonly arms = new Spring(1);
  /** What lies in the left hand (manners.ts), and how much the arm is there for it. */
  thing: Carries | null = null;
  readonly bears = new Spring();
  /** How much of what only somebody does who stands on their feet: it dies away when they leave the ground. */
  readonly stands = new Spring(1);
  readonly leads = new Spring(1);
  readonly tense = new Spring();
  /** The speed that the legs of somebody far away show: whoever turns back has none for a moment, and that is a corner. */
  readonly brisk = new Spring();
  /** How far ahead and how far to the left it goes, seen from the body, -1 to 1. */
  readonly goF = new Spring(1);
  readonly goL = new Spring();
  readonly own: Float32Array;
  /** What the rules say changes sixty times a second, however many pictures there are: turns and times in between. */
  readonly faces = new Past(true);
  readonly times = new Past();
  readonly rests = new Past();
  /** What it did in the step before: a time that begins anew is not one that goes back. */
  did = '';
  x = 0;
  y = 0;
  z = 0;
  known = false;
  /** Its own time, which stands still for a blink in a hard blow. */
  time: number;
  turns = 0;
  lastT = 9;
  acts = 0;
  slot = -1;
  back = false;
  acting = false;
  rolled = 0;
  rolls = 0;
  /** It rolls over its back, and it walks backwards. */
  backwards = false;
  backs = false;
  /** The arms of whoever goes backwards swing the other way: half a round, which comes over a few steps. */
  against = 0;
  /** The fastest it has fallen since it left the ground. */
  fell = 0;
  /** Edges, walls and friends. */
  readonly grasp = new Grasp();
  /** What a hard landing still does: how hard (see the pose `landed`), and seconds since. */
  hard = 0;
  landed = 9;
  /** How much of a run there was in the jump, 0 to 1. */
  leapt = 0;
  /** What was left of a dash, and how long a slide had gone on, in the picture before. */
  dashed = 0;
  slid = 0;
  readonly slope = new Spring();
  /** How far down its knees let it, metres. */
  knees = 0.52;
  /** It is the second of two who end somebody. */
  second = false;
  /** For what has no hands: whether it is on a wall, where its foot is and how far away, which way it leads, and how high up it is by now. See wall.ts. */
  readonly wall = { on: false, foot: 0, far: 0, x: 1, z: 0, rise: 0, tilt: new Spring() };
  /** How much the hands are on an edge, and the foot on a wall. */
  readonly on = new Spring();
  readonly treads = new Spring();
  readonly idle = new Spring();
  readonly pant = new Spring();
  breath = 0;
  /** Seconds that still have to be worked out, for whoever is far away. */
  behind = 0;
  /** Thrown through the air: for so long, how far it has turned over, on which axis, and on which side it comes down. */
  tumbles = 0;
  way = 0;
  face = 1;
  crouch = 0;
  /** The feet stand in the world, or they do not, and what is left of the difference (and how fast that changed). */
  planted = false;
  loosened = 1;
  /** Seconds in which it still counts that somebody has braked hard. */
  braked = 0;
  readonly slack = new Float32Array(11);
  readonly slip = new Float32Array(11);
  /** How much of lying and getting up is still to come, 1 to 0. */
  lies = 0;
  spin = 0;
  gesture = -1;
  until = 3;
  gestures = 0;
  half = false;
  far = false;
  /** How long a picture takes, evened out. */
  private pace60 = 1 / 60;
  private pair = 1 / 30;
  /** The time from one pose to the next, evened out, how long ago the last one was, and when the next is due. */
  private gap = 1 / 30;
  private since = 0;
  private wait = 0;
  private spaced = false;
  private readonly trio: { a: number[]; b: number[]; o: number[] }[] = [];
  phase: number;
  private readonly sides = new Float32Array(LIMBS);
  private readonly older: Solved = {};
  private readonly newer: Solved = {};

  constructor(
    readonly kind: Figure,
    readonly frame: Frame,
    readonly id: number,
  ) {
    this.bearing = bearingOf(kind);
    const own = (this.own = odds(id * 31 + kind.length, 24));
    const { odd } = this.bearing;
    this.feet = new Feet({ long: this.bearing.long * (1 + 0.09 * own[0]! * odd), high: this.bearing.high * (1 + 0.2 * own[1]! * odd), wide: this.bearing.wide * (1 + 0.15 * own[2]! * odd), limp: this.bearing.limp * own[3]! * odd, drag: this.bearing.drag * (0.5 + 0.5 * own[4]!), style: this.bearing.style ?? styleOf(kind) });
    this.phase = 0.5 + 0.5 * own[5]!;
    this.feet.phase = this.phase;
    this.time = 40 * (1 + own[6]!);
    this.until = 3 + 3 * own[7]!;
    this.gestures = Math.floor(8 * (1 + own[8]!));
  }

  /** Where it is now, and from that how fast it goes. False: it has been put somewhere else. */
  place(x: number, y: number, z: number, yaw: number, dt: number, stiff: number): boolean {
    const [mx, mz] = [x - this.x, z - this.z];
    const jump = !this.known || hypot(mx, mz) > 2.2;
    if (jump) {
      this.known = true;
      this.vx.set(0);
      this.vz.set(0);
      this.high.set(y);
      this.floor.clear();
      this.yaw.set(yaw);
      this.feet.lose(true);
    } else if (dt > 0) {
      const [ox, oz] = [this.vx.x, this.vz.x];
      this.vx.step(mx / dt, 34, dt);
      this.vz.step(mz / dt, 34, dt);
      const [ax, az] = [(this.vx.x - ox) / dt, (this.vz.x - oz) / dt];
      const [c, s] = [cos(this.yaw.x), sin(this.yaw.x)];
      this.ahead.step(ax * c + az * s, 13, dt);
      this.left.step(ax * s - az * c, 13, dt);
      this.yaw.step(yaw, stiff, dt);
    }
    this.x = x;
    this.y = y;
    this.z = z;
    return !jump;
  }
  /** The rules have moved it faster than it goes, and that is over: nobody has to catch their balance. */
  brakes(vx: number, vz: number): void {
    this.vx.set(vx);
    this.vz.set(vz);
    this.ahead.set(0);
    this.left.set(0);
  }
  /** How high it is drawn: see `Floor`. */
  follow(flies: boolean, fast: number, dt: number): void {
    const was = this.high.x;
    this.high.x = this.floor.step(this.y, this.speed, flies, fast, dt, 0.35);
    this.fallen = dt > 0 ? (this.high.x - was) / dt : 0;
  }
  /** Put somewhere else: nothing of what it did goes along. */
  reset(): void {
    this.mix.reset();
    this.stop.clear();
    this.feet.lose(true);
    this.planted = false;
    this.loosened = 1;
    this.sides.fill(0);
    for (const q of [this.ahead, this.left, this.hurtF, this.hurtL, this.hurtR, this.sink, this.aside, this.pace]) q.set(0);
    this.floor.clear();
    this.lies = this.tumbles = this.fell = 0;
    this.landed = 9;
    this.on.set(0);
    this.treads.set(0);
    this.wall.on = false;
    this.wall.rise = 0;
    this.wall.tilt.set(0);
    this.grasp.lose();
    this.half = false;
  }
  /** The world has been moved, and it goes along. */
  shift(x: number, y: number, z: number): void {
    this.x += x;
    this.y += y;
    this.z += z;
    this.high.x += y;
    this.floor.shift(y);
    this.feet.shift(x, y, z);
    this.grasp.shift(x, y, z);
  }
  /** News of a move that this body shows. */
  told(n: News): void {
    this.grasp.told(n, this);
  }
  get speed(): number {
    return hypot(this.vx.x, this.vz.x);
  }
  /** The speed seen from the body: ahead, and to the left. */
  local(out: { f: number; l: number }): void {
    const [c, s] = [cos(this.yaw.x), sin(this.yaw.x)];
    out.f = this.vx.x * c + this.vz.x * s;
    out.l = this.vx.x * s - this.vz.x * c;
  }

  /** A blow from outside: the way it pushes, in the world, and how hard. 1 staggers a man. */
  struck(dx: number, dz: number, hard: number): void {
    const n = hypot(dx, dz) || 1;
    const [c, s] = [cos(this.yaw.x), sin(this.yaw.x)];
    const k = min(1.5, hard) * this.bearing.soft * 16;
    const [f, l] = [(dx * c + dz * s) / n, (dx * s - dz * c) / n];
    this.hurtF.kick(f * k);
    this.hurtL.kick(l * k);
    this.hurtR.kick((this.turns++ % 2 ? 0.5 : -0.5) * k + l * k * 0.3);
  }

  /** Small things that make one of them differ from the next. */
  oddly(p: Row): void {
    const { own } = this;
    const k = this.bearing.odd;
    if (!k) return;
    p[HEAD] = p[HEAD]! + 7 * own[9]! * k;
    p[HEAD + 1] = p[HEAD + 1]! + 11 * own[10]! * k;
    p[HEAD + 2] = p[HEAD + 2]! + 6 * own[11]! * k;
    p[CHEST] = p[CHEST]! + 5 * own[12]! * k;
    p[CHEST + 1] = p[CHEST + 1]! + 6 * own[13]! * k;
    p[CHEST + 2] = p[CHEST + 2]! + 7 * own[14]! * k;
    p[HIPS + 1] = p[HIPS + 1]! + 3 * own[15]! * k;
    for (let i = 0; i < 3; i++) {
      const v = 0.045 * own[16 + i]! * k;
      p[AT + i] = p[AT + i]! + v;
      p[HAND_R + i] = p[HAND_R + i]! + v;
      p[HAND_L + i] = p[HAND_L + i]! + 0.06 * own[19 + i]! * k;
    }
  }

  solve(p: Row, dt = 1): Solved {
    whole(p);
    return joint(this.frame, p, this.joints, this.sides, dt);
  }
  /** Whether this picture is one of every second: for a beast that works itself out less often when it is far away. */
  halves(_dt: number): boolean {
    return (this.half = !this.half);
  }
  /**
   * For whoever is far away: worked out so many times a second, however many pictures there are, and what is shown lies between the last two poses, as
   * far along as the time is. So nobody stands still for a picture. True: this picture needs a new pose. They do not all come in the same one.
   * Another `every` than before comes little by little: what is shown runs a quarter faster or slower until then, and never waits.
   */
  due(dt: number, every: number): boolean {
    this.pace60 += (min(0.1, dt) - this.pace60) * 0.15;
    this.wait -= dt;
    if (!this.spaced) {
      this.spaced = true;
      for (const t of this.trio) copy(t.b, t.o);
      this.since = 0;
      this.gap = every;
      this.wait = every * 0.5 * (1 + this.own[22]!);
      return true;
    }
    this.gap += max(-0.25 * dt, min(0.25 * dt, every - this.gap));
    if (this.wait > dt * 0.5) return false;
    this.wait = max(0, this.wait + this.gap);
    return true;
  }
  /** It is near again. */
  nears(): void {
    this.spaced = false;
  }
  between(p: Row | null, dt: number): Solved {
    if (p) {
      const { trio, newer } = this;
      for (const t of trio) copy(t.a, t.b);
      whole(p);
      joint(this.frame, p, newer, this.sides, dt);
      this.follows(newer, dt);
    } else this.since += dt;
    return this.blend();
  }
  /** A new pose is there, so long after the last one. */
  private follows(from: Solved, dt: number): void {
    const { older, newer, joints } = this;
    for (const j in from) {
      const k = j as keyof Solved;
      if (older[k]) continue;
      const b = (newer[k] ??= [...from[k]!]);
      // Whatever was shown until now is what it comes from.
      this.trio.push({ a: (older[k] = [...(joints[k] ?? b)]), b, o: (joints[k] ??= [...b]) });
    }
    this.pair = max(1e-3, dt);
    this.since = 0;
  }
  private blend(): Solved {
    // As late as the next pose will be, so that there is always one ahead.
    const k = max(0, min(1.15, 1 - (max(0, this.gap - this.pace60) - this.since) / this.pair));
    for (const { a, b, o } of this.trio) for (let i = 0; i < 12; i++) o[i] = a[i]! + (b[i]! - a[i]!) * k;
    return this.joints;
  }
  /** A beast that is far away writes its joints when it likes. Before that it finds them as it has left them, and afterwards nobody sees it wait. */
  finds(): void {
    if (this.spaced) for (const t of this.trio) copy(t.o, t.b);
  }
  evens(dt: number): void {
    const { trio, joints } = this;
    this.pace60 += (min(0.1, dt) - this.pace60) * 0.15;
    if (!this.spaced) {
      this.spaced = true;
      this.gap = this.pace60 * 2;
      this.since = 0;
      for (const t of trio) copy(t.b, t.o);
    }
    this.since += dt;
    let moved = !trio.length;
    for (const { b, o } of trio) if (o[3] !== b[3] || o[7] !== b[7] || o[11] !== b[11] || o[1] !== b[1] || o[6] !== b[6]) moved = true;
    if (moved) {
      for (const { a, b, o } of trio) {
        copy(a, b);
        copy(b, o);
      }
      this.follows(joints, this.since);
      this.gap += (this.pair - this.gap) * 0.3;
    }
    this.blend();
  }
}
function copy(a: number[], b: readonly number[]): void {
  for (let i = 0; i < 12; i++) a[i] = b[i]!;
}
export const follow = (v: number, to: number, fast: number, dt: number): number => v + (to - v) * (1 - exp(-fast * dt));
export const clamp = (v: number, a: number, b: number): number => max(a, min(b, v));
