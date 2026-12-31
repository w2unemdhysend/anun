import { Gait, rolled, type Style } from './gaits';
import { FOOT_L, FOOT_R, HEELS, HIPS, LIFT, SWAY, TOES, type Row } from './pack';
import type { Frame } from './skeleton';
import { Spring } from './springs';

const { sin, cos, PI, max, min, sqrt, atan2, abs } = Math;
const DEG = 180 / PI;
const wrap = (a: number): number => atan2(sin(a), cos(a));
const part = (a: number): number => a - Math.floor(a);
const ease = (u: number): number => {
  const q = max(0, min(1, u));
  return q * q * (3 - 2 * q);
};

/** Metres that one whole round of both legs takes at this speed, for somebody of the size of a man. */
export const strideAt = (v: number): number => 0.5 + 0.63 * v ** 0.8;
/** What part of its round a foot is on the ground: walking more than half of it, so that there is always one. */
export const standsAt = (v: number): number => 0.62 - 0.3 * ease((v - 1.4) / 4.2);
/** How much of a run it is, 0 to 1. */
export const runsAt = (v: number): number => ease((v - 1.8) / 3);

/** How somebody walks. All of it as a part of what a man in good health does. */
export interface Manner {
  /** Length of the steps, how high the feet go, how far apart they are set. */
  long: number;
  high: number;
  wide: number;
  /** The left foot comes a little early or late, and is lifted less: it limps. */
  limp: number;
  drag: number;
  /** Which of the filmed ways to move it has, slow, middling and fast. See gaits.ts. */
  style?: Style;
}
export const SOUND: Manner = { long: 1, high: 1, wide: 1, limp: 0, drag: 0 };
const PLAIN: Style = ['walk', 'jog', 'sprint'];
const BACK: Style = ['back', 'backJog'];

/** Where somebody is and where they go, for their feet. One of these is filled again and again. */
export interface Going {
  x: number;
  y: number;
  z: number;
  turn: number;
  /** Which way the hips look against the rest, radians: positive is to the left. */
  aside: number;
  /** 1 walks ahead, -1 backwards: those steps are shorter, quicker and low. */
  ahead: number;
  size: number;
  vx: number;
  vz: number;
  /** How fast it goes up or down. */
  vy: number;
  speed: number;
  /** Steps in place are so much quicker: whoever strikes does not stroll. */
  quick: number;
  /** How far from its place a foot may stand. */
  loose: number;
  /** How high the ground is there; not a number where there is none. */
  under(x: number, z: number): number;
}

/** What a foot does right now: x, y, z, how far heel (or toes, below 0) is raised, and which way it looks. */
const MOVES = 5;
class Foot {
  /** Where it stands in the world, or stood before it was lifted. */
  x = 0;
  y = 0;
  z = 0;
  yaw = 0;
  /** How the ground leans there, degrees: more is down ahead. */
  slope = 0;
  air = false;
  /** Its own round, 0 to 1: it begins when it comes down. */
  round = 0;
  /** Where it will stand next. */
  readonly bx = new Spring();
  readonly by = new Spring();
  readonly bz = new Spring();
  /** Somebody who stands sets a foot elsewhere: from where, how far on its way it is, and how long that takes. */
  ax = 0;
  ay = 0;
  az = 0;
  ayaw = 0;
  u = 0;
  span = 0.24;
  toe = 0;
  rise = 0;
  /** What was shown last, and how fast it went. */
  readonly out = new Float32Array(MOVES);
  readonly speed = new Float32Array(MOVES);
  /** Something else began: it goes on from where it was and as fast as it was, and the difference dies away. */
  snap = false;
  readonly off = Array.from({ length: MOVES }, () => new Spring());
}
const PLACE = [FOOT_R, FOOT_L] as const;
const now = new Float32Array(5);
const raw = new Float32Array(MOVES);
/** How quickly what is left of the movement before dies away. */
const DIES = 17;
/** More than that no way is bent, radians a second: whoever turns on their heel does not run in a curve. */
const BENDS = 4;

/**
 * Two feet that stand where they stand. In a walk each of them is set down ahead, stays in its place in the world while the body
 * goes over it, and is lifted behind. Whoever stands moves a foot only when it is no longer under them.
 */
export class Feet {
  readonly feet = [new Foot(), new Foot()] as const;
  /** The round of both of them: it begins when the right one comes down. */
  phase = 0;
  readonly gait: Gait;
  private readonly aft = new Gait(BACK);
  private walks = false;
  /** For which part of the round a foot stood in the picture before; 0: it does not walk. */
  private stood = 0;
  private known = false;
  private readonly drop = new Spring();
  /** How the way it goes is bent, radians a second. */
  private readonly bend = new Spring();
  /** How much quicker the steps are for a moment. */
  private hurry = 1;
  private wasX = 0;
  private wasZ = 0;
  /** How much of it goes backwards: whoever turns around changes their steps over a few of them. */
  aback = 0;
  /** Which feet have come down in this picture (1 right, 2 left), and which of them only turned on the spot. */
  landed = 0;
  scuffed = 0;
  constructor(readonly manner: Manner = SOUND) {
    this.gait = new Gait(manner.style ?? PLAIN);
  }

  /** They have been somewhere else: in the air, on the floor, in another place. The next step begins from where they are in the pose. */
  lose(quiet = false): void {
    this.known = false;
    this.walks = false;
    this.stood = 0;
    this.landed = this.scuffed = 0;
    this.quiet = quiet;
    for (const q of this.feet) q.air = true;
  }
  /** Whoever was far away went on with their round, and their feet take it up where it is. */
  resume(phase: number): void {
    this.sets(phase);
    this.goes = true;
  }
  /** Steps begin with the foot that is free, wherever the body was in its round: the body catches up with them, it does not leap. */
  private sets(phase: number): void {
    const gap = part(this.beat - phase + 0.5) - 0.5;
    this.phase = part(phase);
    this.late.set(gap, this.late.v);
  }
  /** Where it comes down it stays, however fast it came. */
  private brakes(q: Foot, size: number): void {
    const n = sqrt(q.speed[0]! ** 2 + q.speed[2]! ** 2) / (1.1 * size);
    if (n > 1) for (const k of [0, 2]) q.speed[k] = q.speed[k]! / n;
  }
  private readonly late = new Spring();
  /** The round as hips, chest and arms go through it. */
  get beat(): number {
    return part(this.phase + this.late.x);
  }
  private quiet = true;
  private goes = false;
  shift(x: number, y: number, z: number): void {
    for (const q of this.feet) {
      q.x += x;
      q.ax += x;
      q.bx.x += x;
      q.out[0] = q.out[0]! + x;
      q.y += y;
      q.ay += y;
      q.by.x += y;
      q.out[1] = q.out[1]! + y;
      q.z += z;
      q.az += z;
      q.bz.x += z;
      q.out[2] = q.out[2]! + z;
    }
  }
  /** How far the feet look past the body, radians: positive is to the left. */
  turned(turn: number): number {
    const at = PI / 2 - turn;
    return this.known ? -(wrap(this.feet[0].yaw - at) + wrap(this.feet[1].yaw - at)) / 2 : 0;
  }
  get walking(): boolean {
    return this.walks;
  }
  /** When the left foot comes down in the round of both. */
  private get other(): number {
    return this.gait.other + this.manner.limp;
  }
  /** Where a foot is in the round of the body. */
  private at(i: 0 | 1): number {
    return part(this.phase - (i ? this.other : 0));
  }

  /** Puts the feet of the pose where they belong, and lowers the hips as far as the legs need it. */
  step(dt: number, f: Frame, p: Row, g: Going): void {
    const { feet, manner, gait, aft } = this;
    this.landed = this.scuffed = 0;
    this.late.step(0, 12, dt);
    const c = cos(g.turn);
    const s = sin(g.turn);
    const { size } = g;
    // Somebody twice as large walks as a man would who is slower.
    const v = g.speed / sqrt(size);
    const back = (this.aback += (max(0, -g.ahead) - this.aback) * (1 - Math.exp(-dt * 9)));
    const stride = strideAt(v) * size * manner.long * (1 - 0.3 * back);
    gait.at(v);
    if (back > 0.01) aft.at(v);
    const stands = gait.stands + (back > 0.01 ? (aft.stands - gait.stands) * back : 0);
    /** So far ahead of the hips a foot is set down. */
    const travel = stands * stride * (gait.reach + (back > 0.01 ? (aft.reach - gait.reach) * back : 0));
    const leg = (f.size.thigh + f.size.shin) * size;
    /** And so far behind them it leaves the ground again. */
    const leaves = max(0.42 * leg, stands * stride - travel);
    const [dx, dz] = g.speed > 0.05 ? [g.vx / g.speed, g.vz / g.speed] : [s, c];
    if (!this.known) {
      this.known = true;
      this.drop.set(0);
      this.bend.set(0);
      this.hurry = 1;
      [this.wasX, this.wasZ] = [g.vx, g.vz];
      // On the run the foot that is ahead comes down now, and the other one is on its way.
      this.walks = v > 0.55;
      const ahead: 0 | 1 = p[FOOT_R + 1]! < p[FOOT_L + 1]! ? 0 : 1;
      if (this.walks && !this.goes) this.sets(ahead ? this.other : 0);
      for (let i = 0; i < 2; i++) {
        const q = feet[i]!;
        const o = PLACE[i]!;
        const [lx, lf] = [p[o]! * size, -p[o + 1]! * size];
        q.x = g.x + c * lx + s * lf;
        q.z = g.z - s * lx + c * lf;
        q.y = this.ground(q.x, q.z, g);
        q.yaw = PI / 2 - g.turn;
        q.toe = p[TOES + i]!;
        q.rise = 0;
        q.slope = 0;
        q.out[0] = q.x;
        q.out[1] = g.y + p[o + 2]! * size;
        q.out[2] = q.z;
        q.out[3] = q.toe;
        q.out[4] = q.yaw;
        // Until now it went along with the body.
        q.speed.fill(0);
        q.speed[0] = g.vx;
        q.speed[1] = max(-9, min(0, g.vy));
        q.speed[2] = g.vz;
        q.snap = true;
        q.air = false;
        if (this.walks) {
          q.round = this.at(i as 0 | 1);
          // Where it was set down, if it stands: so far behind the place where it would be set down now.
          if (q.round < stands) {
            const lx = (i ? 1 : -1) * f.size.hip * manner.wide * size;
            const far = travel - q.round * stride;
            [q.x, q.z] = [g.x + c * lx + dx * far, g.z - s * lx + dz * far];
            q.y = this.ground(q.x, q.z, g);
          }
        }
        if (!this.quiet && (this.walks ? i === ahead : true)) this.landed |= 1 << i;
      }
      this.goes = false;
      this.quiet = true;
    }
    if (this.walks ? v < 0.34 : v > 0.55) {
      this.walks = !this.walks;
      for (const q of feet) q.snap = true;
      if (this.walks) {
        // The foot that is farther behind goes first, or the one that is on its way already.
        const behind = (q: Foot): number => (q.out[0]! - g.x) * dx + (q.out[2]! - g.z) * dz;
        const flying = feet[0].air ? (feet[1].air ? -1 : 0) : feet[1].air ? 1 : -1;
        const first: 0 | 1 = flying === 0 || flying === 1 ? flying : behind(feet[0]) <= behind(feet[1]) ? 0 : 1;
        const at = stands + (flying >= 0 ? (1 - stands) * min(0.5, feet[first].u) : 0);
        this.sets(at + (first ? this.other : 0));
        for (let i = 0; i < 2; i++) {
          const q = feet[i]!;
          q.round = this.at(i as 0 | 1);
          q.x = q.out[0]!;
          q.z = q.out[2]!;
          q.y = this.ground(q.x, q.z, g);
          q.yaw = q.out[4]!;
          if (q.air && q.round < stands) {
            this.landed |= 1 << i;
            this.brakes(q, size);
          }
        }
      } else
        for (const q of feet) {
          q.x = q.out[0]!;
          q.z = q.out[2]!;
          q.y = this.ground(q.x, q.z, g);
          q.yaw = q.out[4]!;
          if (q.round > stands) this.lift(q, 0.2);
          else q.air = false;
        }
    }
    // Which way the feet look, and where each of them would stand.
    const look = PI / 2 - g.turn - g.aside;
    const [hc, hs] = [cos(g.turn + g.aside), sin(g.turn + g.aside)];
    const runs = runsAt(v);
    // Whoever turns around has a foot far behind all at once: they take quicker steps for a moment, or the leg would drag it along.
    // The way of this one picture does not count: after a long one everybody would seem late.
    let late = 0;
    if (this.walks)
      for (let i = 0; i < 2; i++) {
        const q = feet[i]!;
        if (q.air) continue;
        const lx = (i ? 1 : -1) * f.size.hip * (1 - 0.45 * runs) * manner.wide * size;
        const [ox, oz] = [g.x + hc * lx - q.x, g.z - hs * lx - q.z];
        if (ox * dx + oz * dz > 0) late = max(late, (sqrt(ox * ox + oz * oz) - g.speed * dt) / leaves - 1);
      }
    this.hurry += (min(2.4, 1 + 8 * late) - this.hurry) * (1 - Math.exp(-dt * 20));
    const full = stride / max(0.05, g.speed) / this.hurry;
    if (this.walks) this.phase = part(this.phase + dt / full);
    // Whoever runs in a curve comes down on it, and not where they would be if they had run straight on.
    const turns = this.walks && dt > 0 && g.speed > 0.8 ? (this.wasX * g.vz - this.wasZ * g.vx) / (dt * g.speed * g.speed) : 0;
    this.bend.step(max(-BENDS, min(BENDS, turns)), 14, dt);
    [this.wasX, this.wasZ] = [g.vx, g.vz];
    let need = 0;
    for (let i = 0; i < 2; i++) {
      const q = feet[i]!;
      const o = PLACE[i]!;
      /** How much of the weight is on it. */
      let bears = 1;
      // The body is somewhere else by now, and what the foot stood on is out of its reach.
      if (abs(q.y - g.y) > size * 1.6) {
        q.y = q.ay = this.ground(q.x, q.z, g);
        q.snap = true;
      }
      if (this.walks) {
        const lx = (i ? 1 : -1) * f.size.hip * (1 - 0.45 * runs) * manner.wide * size;
        // Whoever slows down stands on each foot for longer. A foot that is on its way stays on its way, as far as it was.
        const long = this.stood;
        if (long > 0 && long !== stands) q.round = q.round < long ? (q.round / long) * stands : stands + ((q.round - long) / (1 - long)) * (1 - stands);
        // Each foot keeps its own time and only leans on that of the body: whoever slows down does not pull it back.
        const late = part(this.at(i as 0 | 1) - q.round + 0.5) - 0.5;
        let go = (dt / full) * max(0.35, min(2.4, 1 + 3.2 * late));
        // Left too far behind by a sudden turn: it has to come now, whoever's turn it is.
        if (q.round < stands) {
          const over = sqrt((q.x - g.x) ** 2 + (q.z - g.z) ** 2) / (leg * 0.92) - 1;
          if (over > 0) go = max(go, min(stands + 0.02 - q.round, dt * (2 + 22 * over)));
        }
        // And in the air no foot dawdles, however slow the body has become.
        else go = max(go, (dt * (1 - stands)) / (0.46 * sqrt(size)));
        const stood = q.round < stands;
        q.round += go;
        if (q.round >= 1 && !stood) {
          q.round = min(q.round - 1, stands * 0.5);
          q.x = q.bx.x;
          q.y = q.by.x;
          q.z = q.bz.x;
          q.yaw = look;
          q.slope = this.leans(q.x, q.z, look, g);
          this.landed |= 1 << i;
          q.snap = true;
          this.brakes(q, size);
        }
        q.air = q.round >= stands;
        // Where the hips will be when it comes down, and so far ahead of them.
        const left = (1 - q.round) * full;
        const curve = this.bend.x * left * 0.5;
        const tx = g.x + (g.vx - g.vz * curve) * left + hc * lx + dx * travel;
        const tz = g.z + (g.vz + g.vx * curve) * left - hs * lx + dz * travel;
        const fast = q.air && !q.snap ? 24 : 1e4;
        const bx = q.bx.step(tx, fast, dt);
        const bz = q.bz.step(tz, fast, dt);
        const by = q.by.step(this.ground(bx, bz, g), fast, dt);
        gait.foot(i as 0 | 1, warped(q.round, stands, gait.stands), now, 1 - back);
        if (back > 0.01) aft.foot(i as 0 | 1, warped(q.round, stands, aft.stands), now, back, true);
        const [way, high, toe] = [now[0]!, now[1]!, now[2]!];
        const u = (q.round - stands) / (1 - stands);
        const k = ease(u * 1.4);
        // How high the filmed foot goes over the ground is that of somebody in good health.
        const lifts = q.air ? 1 + (manner.high * (i ? 1 - manner.drag : 1) - 1) * sin(PI * min(1, u)) : 1;
        // It rolls over its ball the way it looks, whichever way the body goes.
        const roll = now[4]! * size;
        const [fx, fz] = [q.x + cos(q.yaw) * roll, q.z + sin(q.yaw) * roll];
        raw[0] = fx + (bx - fx) * way;
        raw[2] = fz + (bz - fz) * way;
        // Over a slope the foot goes as the ground does; over a step it has to be up before it is there.
        raw[1] = q.y + (by - q.y) * (q.air ? way : 0) + high * lifts * size + (q.air ? max(0, by - q.y) * 0.35 * sin(PI * min(1, u)) : 0);
        if (q.air) {
          // Up steep stairs it stays below the hip: a leg folded up to nothing would throw its knee about.
          const [hx, hz] = [g.x + hc * (i ? 1 : -1) * f.size.hip * size, g.z - hs * (i ? 1 : -1) * f.size.hip * size];
          const near = leg * 0.44;
          const least = near * max(0, 1 - ((raw[0]! - hx) ** 2 + (raw[2]! - hz) ** 2) / (near * near));
          const hip = g.y + (f.size.hipz + p[LIFT]!) * size;
          raw[1] = hip - softly(hip - raw[1]!, least, 0.12 * size);
        }
        raw[3] = toe + q.slope * (q.air ? 1 - k : 1);
        raw[4] = q.air ? q.yaw + wrap(look - q.yaw) * ease(u) : q.yaw;
        bears = q.air ? ease((q.round - 0.9) / 0.1) : 1 - ease((q.round / stands - 0.7) / 0.3);
      } else {
        const mate = feet[i ? 0 : 1];
        const [lx, lf] = [p[o]! * size, -p[o + 1]! * size];
        const tx = g.x + hc * lx + hs * lf;
        const tz = g.z - hs * lx + hc * lf;
        const off = sqrt((q.x - tx) ** 2 + (q.z - tz) ** 2) / size;
        const askew = abs(wrap(look - q.yaw));
        if (!q.air && (off > g.loose || askew > 0.6) && (!mate.air || off > 0.42 || (g.quick > 1.4 && mate.u > 0.4))) {
          this.lift(q, max(0.13, min(0.34, 0.17 + off * 0.22)) / g.quick);
          q.bx.set(tx);
          q.bz.set(tz);
          q.by.set(this.ground(tx, tz, g));
        }
        if (q.air) {
          q.u = min(1, q.u + dt / q.span);
          const bx = q.bx.step(tx, 24, dt);
          const bz = q.bz.step(tz, 24, dt);
          const by = q.by.step(this.ground(bx, bz, g), 24, dt);
          const k = ease(q.u);
          const way = sqrt((bx - q.ax) ** 2 + (bz - q.az) ** 2);
          raw[0] = q.ax + (bx - q.ax) * k;
          raw[2] = q.az + (bz - q.az) * k;
          raw[1] = q.ay + (by - q.ay) * ease(q.u * 1.4) + (0.035 * size + way * 0.16 + max(0, by - q.ay) * 0.3) * sin(PI * q.u) ** 2;
          raw[4] = q.ayaw + wrap(look - q.ayaw) * k;
          raw[3] = q.toe + 20 * sin(PI * q.u) ** 2;
          bears = ease((q.u - 0.7) / 0.3);
          if (q.u >= 1) {
            q.air = false;
            q.x = bx;
            q.y = by;
            q.z = bz;
            const turnedBy = abs(wrap(look - q.ayaw));
            q.yaw = look;
            q.slope = this.leans(bx, bz, look, g);
            this.landed |= 1 << i;
            if (turnedBy > 0.3 && way < 0.3 * size) this.scuffed |= 1 << i;
          }
        } else {
          raw[0] = q.x;
          raw[1] = q.y;
          raw[2] = q.z;
          raw[4] = q.yaw;
          raw[3] = q.toe;
        }
        // The pose may raise a heel or a foot by itself.
        const soft = 1 - Math.exp(-dt * 16);
        const heel = q.air ? 0 : 1;
        q.toe += (p[TOES + i]! * heel + q.slope * heel - q.toe) * soft;
        q.rise += (max(0, p[o + 2]!) * heel + (p[TOES + i]! > 25 ? 0.1 * heel : 0) - q.rise) * soft;
        raw[1] = raw[1]! + q.rise * size;
      }
      // Whatever has just begun goes on from what there was.
      const { out, speed, off } = q;
      if (q.snap) {
        q.snap = false;
        for (let n = 0; n < MOVES; n++) {
          const fast = n < 3 ? 6 * size : 400;
          const by = max(-fast, min(fast, speed[n]!));
          const gap = out[n]! + by * dt - raw[n]!;
          off[n]!.set(n === 4 ? wrap(gap) : gap, by);
        }
      } else for (let n = 0; n < MOVES; n++) off[n]!.step(0, DIES, dt);
      for (let n = 0; n < MOVES; n++) {
        let next = raw[n]! + off[n]!.x;
        // Whatever it brings along, the ground stops it.
        const ground = q.air ? min(q.y, q.by.x) : q.y;
        if (n === 1 && next < ground) {
          next = ground;
          off[1]!.set(ground - raw[1]!);
        }
        const by = n === 4 ? wrap(next - out[n]!) : next - out[n]!;
        speed[n] = dt > 0 ? by / dt : 0;
        out[n] = next;
      }
      // Back into the space of the figure.
      const [ex, ez] = [(out[0]! - g.x) / size, (out[2]! - g.z) / size];
      const [lx, lf] = [c * ex - s * ez, s * ex + c * ez];
      p[o] = lx;
      p[o + 1] = -lf;
      p[o + 2] = (out[1]! - g.y) / size;
      p[TOES + i] = out[3]!;
      p[HEELS + i] = -wrap(out[4]! - (PI / 2 - g.turn)) * DEG - p[HIPS + 2]! * 0.5;
      if (bears <= 0) continue;
      const long = (f.size.thigh + f.size.shin) * 0.982;
      const [ax, ay] = [lx - (i ? 1 : -1) * f.size.hip - p[SWAY]!, -lf - p[SWAY + 1]!];
      const room = p[o + 2]! + 0.11 + sqrt(max(0.05, long * long - ax * ax - ay * ay));
      need = min(need, max(-0.42, min(0, room - f.size.hipz - p[LIFT]!)) * bears);
    }
    this.stood = this.walks ? stands : 0;
    // Down quickly, or the leg would be too short; up again softly.
    p[LIFT] = p[LIFT]! + this.drop.step(need, need < this.drop.x ? 30 : 13, dt);
  }

  private lift(q: Foot, span: number): void {
    q.air = true;
    q.u = 0;
    q.span = span;
    [q.ax, q.ay, q.az, q.ayaw] = [q.x, q.y, q.z, q.yaw];
    q.bx.set(q.x);
    q.by.set(q.y);
    q.bz.set(q.z);
  }
  /** How high the ground is where a foot will stand; where there is none, or far below, as high as the body. */
  private ground(x: number, z: number, g: Going): number {
    const y = g.under(x, z);
    return Number.isFinite(y) && abs(y - g.y) < g.size * 0.8 ? y : g.y;
  }
  /** How the ground leans under a foot that looks that way, degrees. */
  private leans(x: number, z: number, yaw: number, g: Going): number {
    const [ax, az] = [cos(yaw) * 0.12, sin(yaw) * 0.12];
    const [a, b] = [g.under(x - ax, z - az), g.under(x + ax, z + az)];
    const d = a - b;
    return Number.isFinite(d) && abs(d) < 0.16 ? atan2(d, 0.24) * DEG : 0;
  }
}
/** The larger of two, without a corner where one takes over from the other. */
const softly = (a: number, b: number, w: number): number => (a >= b + w ? a : a <= b - w ? b : b + (a - b + w) ** 2 / (4 * w));
/** The same moment of a round in which the foot stands for another part of it. */
const warped = (x: number, from: number, to: number): number => (x < from ? (x / from) * to : to + ((x - from) / (1 - from)) * (1 - to));

/** The same legs without a memory: for whoever is so far away that nobody sees whether a foot slides. */
export function strides(p: Row, f: Frame, phase: number, v: number, much: number, manner: Manner, gait: Gait): void {
  gait.at(v);
  const long = strideAt(v) * manner.long;
  for (let i = 0; i < 2; i++) {
    const o = PLACE[i]!;
    const own = part(phase - (i ? gait.other + manner.limp : 0));
    gait.foot(i as 0 | 1, own, now);
    const high = now[1]! * (own > gait.stands ? manner.high * (i ? 1 - manner.drag : 1) : 1);
    p[o] = p[o]! + ((i ? 1 : -1) * f.size.hip * manner.wide - p[o]!) * much;
    p[o + 1] = p[o + 1]! + (-now[3]! * long - p[o + 1]!) * much;
    p[o + 2] = p[o + 2]! + (high - p[o + 2]!) * much;
    p[TOES + i] = p[TOES + i]! + (now[2]! - p[TOES + i]!) * much;
  }
}
export { rolled };
