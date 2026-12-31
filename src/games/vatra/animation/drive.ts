import { kit } from '../classes/kit';
import { plainLook } from '../equipment/types';
import { PLANS } from '../player/classes';
import { ROLL as ROLL_LONG } from '../player/moves';
import { FOES, isBoss } from '../realm/kinds';
import type { Foe, Hero } from '../realm/types';
import { leanOf } from '../stage/poses';
import type { Weight } from '../player/weight';
import { kindOf } from './feats';
import { grips, pushes, reach, THROWS, wayOf } from './grasp';
import { along as goesAlong, carry, hold, type Carried } from './carry';
import { runsAt, strideAt, strides } from './gait';
import { aimed, breathe, flinch, gesture, GESTURE, GESTURES, leaning, shift, sunk } from './layers';
import { libraryOf, SLOTS } from './library';
import { CARRIES, SWINGS, type Carries } from './manners';
import { ACT, AIR, aim, before, BROKEN, clamp, DOWN, going, LIES, MOVE, Mover, other, REEL, RISE, ROLL, SLEEP, TUMBLE } from './mover';
import { CHEST, ELBOW_L, FOOT_L, FOOT_R, HAND_L, HEAD, HEELS, HIPS, HOLD, LIFT, MIDDLE, SWAY, TILT, TOES, toward, UP, type Row } from './pack';
import { stepped } from './steps';

/** What a hero or one of the dead does, turned into how the body moves. Everything is read from the realm, nothing is written there. */
const { sin, cos, PI, atan2, hypot, min, max, abs, round, exp } = Math;
const DEG = 180 / PI;
const wrap = (a: number): number => atan2(sin(a), cos(a));
/** A beam stands as long as the button is held: however often the rules begin it anew, it is one thing. Two rolls are two things. */
const [ROLL2, DASH] = [12, 13] as const;
const BEAM = 40;
/** What a hero does where there are no stairs. Two kicks, one after the other, are two things. */
const [CLIMB, PULLED, KICK, KICK2, SWOOP, SLIDE, PLUNGE, STUCK, FINISH, FLUNG, THROW, CLIMBS] = [20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31] as const;
/** Seconds a kick is seen, a landing from high up is felt, and the weapon of a plunge stays in the ground. */
const [KICKED, LANDED, STAYS] = [0.42, 0.46, 0.4] as const;
/** From this speed on a landing goes into the knees, and from that one a hand has to help. Metres a second: 3 and 6 metres. */
const [HARD, HARDEST] = [11, 16.5] as const;
/** How deep somebody goes into the knees, and how much they lean into what they do. */
const HEFT: Readonly<Record<Weight, readonly [number, number]>> = { light: [0.86, 0.9], medium: [1, 1], heavy: [1.24, 1.22] };
/** Seconds somebody needs to get up again. */
const UPRIGHT = 0.8;
/** Nobody farther away than that is worked out in every picture. Metres. */
export const NEAR = 25;

/** What the drivers have to know about the world. */
export interface Around {
  under(x: number, z: number): number;
  /** 1 looks from above, 0 over the shoulder. */
  above: number;
  /** Where the eyes of whoever is hunted are. False: nobody. */
  eyes(id: number, out: { x: number; y: number; z: number }): boolean;
  /** The time of the rules, and how much of the step to it is over (0 to 1): the picture lies between two of their steps. See `Past`. */
  stamp?: number;
  alpha?: number;
  /** Chosen by whoever plays, 0 to 1: how softly one movement goes over into the next, and how much a body rocks. See maps/feel.ts. */
  smooth?: number;
  sway?: number;
  /** Whether somebody holds up a shield for a friend to jump on. */
  lifts?(h: Hero): boolean;
  /** So far away that whoever only walks needs a pose no more than twenty times a second, with everything in between drawn from two of them. */
  rare?: boolean;
}
/** What the middle of a slider (where it stands from the beginning) means is 1. */
const [SMOOTH, SWAYS] = [0.6, 0.6] as const;
const softOf = (a: Around): number => 0.55 + 0.45 * ((a.smooth ?? SMOOTH) / SMOOTH);
const swayOf = (a: Around): number => (a.sway ?? SWAYS) / SWAYS;
const eye = { x: 0, y: 0, z: 0 };
const FEET = [LIFT, FOOT_R, FOOT_R + 1, FOOT_R + 2, FOOT_L, FOOT_L + 1, FOOT_L + 2, TOES, TOES + 1, HEELS, HEELS + 1] as const;
const melts = (u: number): number => (u >= 1 ? 0 : (1 - u) * (1 - u) * (1 + 2 * u));

const were = new Float32Array(FEET.length);
/** Feet that stood in the world and now hang on the body again, or the other way round: they go on as they went, and what they differ by melts away. */
function stepping(m: Mover, p: Row, dt: number, on: boolean, quick: number, loose: number, around: Around): void {
  const { feet, slack, slip } = m;
  const left = (): void => {
    const k = melts(m.loosened);
    const g = m.loosened * MELTS * (1 - m.loosened) ** 2;
    for (let i = 0; i < FEET.length; i++) p[FEET[i]!] = p[FEET[i]!]! + slack[i]! * k + slip[i]! * g;
  };
  if (on) {
    if (m.loosened < 1) {
      left();
      m.loosened = 1;
    }
    for (let i = 0; i < FEET.length; i++) were[i] = p[FEET[i]!]!;
    going.x = m.x;
    going.y = m.high.x;
    going.z = m.z;
    going.turn = PI / 2 - m.yaw.x;
    going.aside = m.aside.x;
    going.ahead = m.backs ? -1 : 1;
    going.size = m.frame.grown;
    going.vx = m.vx.x;
    going.vz = m.vz.x;
    going.vy = m.fallen;
    going.speed = m.speed;
    going.quick = quick;
    going.loose = loose;
    going.under = around.under;
    feet.step(dt, m.frame, p, going);
    for (let i = 0; i < FEET.length; i++) {
      const gap = p[FEET[i]!]! - were[i]!;
      slip[i] = m.planted && dt > 0 ? clamp((gap - slack[i]!) / dt, -500, 500) : 0;
      slack[i] = gap;
    }
    m.planted = true;
    return;
  }
  if (m.planted) {
    m.planted = false;
    m.loosened = 0;
    // From here on they hang on the body, however fast it goes.
    for (let i = 1; i < 7; i++) slip[i] = clamp(slip[i]!, -5, 5);
    feet.lose();
  }
  if (m.loosened < 1) {
    m.loosened = min(1, m.loosened + dt / MELTS);
    left();
  }
}
/** Seconds that takes. */
const MELTS = 0.17;

/** Writes down that feet have come down, once for each time. */
function steps(m: Mover, id: number, hero: boolean, heavy: number, brakes: boolean): void {
  const { feet } = m;
  if (!feet.landed) return;
  const fast = runsAt(m.speed / Math.sqrt(m.frame.grown));
  for (let i = 0; i < 2; i++) {
    if (!(feet.landed & (1 << i))) continue;
    const { out } = feet.feet[i as 0 | 1];
    stepped({ who: m.kind, id, hero, x: out[0]!, y: out[1]!, z: out[2]!, left: i === 1, fast, heavy, scuff: brakes || !!(feet.scuffed & (1 << i)) });
  }
}
/** Steel on the feet, or not. */
const TREADS: Partial<Record<Hero['cls'], number>> = { warrior: 0.52, cleric: 0.46, artificer: 0.44, ranger: 0.32, reaper: 0.36, weaver: 0.34 };
/** One step of the rules, seconds. */
const TICK = 1 / 60;
const heavyOf = (mass: number): number => clamp(0.4 + 0.24 * Math.log2(mass / 80), 0, 1);

/** Whoever still leans over as a whole hangs on nothing in the world. */
const upright = (p: Row): boolean => abs(p[TILT]! - 360 * round(p[TILT]! / 360)) + abs(p[TILT + 1]!) < 5 && abs(p[UP]!) < 0.03;

/** The hips look where the legs go, the chest where the eyes are. Gives how far ahead and how far to the left somebody walks, -1 to 1. */
const along = { f: 1, l: 0 };
function asides(m: Mover, p: Row, dt: number, v: number, much: number): void {
  let to = 0;
  along.f = 1;
  along.l = 0;
  if (v > 0.6) {
    const side = -wrap(atan2(m.vz.x, m.vx.x) - m.yaw.x);
    m.backs = abs(side) > (m.backs ? 1.72 : 2.0);
    along.f = cos(side);
    along.l = sin(side);
    to = clamp(m.backs ? wrap(side - PI) : side, -1.2, 1.2) * 0.78;
  } else to = clamp(m.feet.turned(PI / 2 - m.yaw.x), -1, 1) * 0.42;
  // Whoever turns back stands for a moment and has no direction then: the body does not leap from one to the other.
  along.f = m.goF.step(along.f, 20, dt);
  along.l = m.goL.step(along.l, 20, dt);
  m.aside.step(to * much, 13, dt);
  const a = m.aside.x * DEG;
  p[HIPS + 2] = p[HIPS + 2]! + a;
  p[CHEST + 2] = p[CHEST + 2]! - a * 0.92;
}
/** Whoever turns looks there first; then the chest comes, and the hips last. `to`: how far it still has to turn, radians. */
function turning(m: Mover, p: Row, to: number, dt: number, chest: number): void {
  const a = clamp(m.look.step(-clamp(to, -1.1, 1.1) * DEG, 26, dt), -70, 70);
  p[HEAD + 2] = p[HEAD + 2]! + a * 0.5;
  p[CHEST + 2] = p[CHEST + 2]! + a * 0.32 * chest;
  p[HIPS + 2] = p[HIPS + 2]! - a * 0.18;
}
const carried: Carried = { phase: 0, much: 0, sway: 1, lean: 0, ahead: 1, left: 0, free: 0, bound: 0 };
/** Seconds before the ground in which the legs reach for it. */
const REACH = 0.16;
function landing(m: Mover, p: Row, y: number, vy: number, around: Around): void {
  if (vy > -0.5) return;
  const d = y - around.under(m.x, m.z);
  if (!(d < 3)) return;
  const k = clamp(1 - max(0, d) / (-vy * REACH), 0, 1);
  const q = k * k * (3 - 2 * k);
  for (const o of [FOOT_R, FOOT_L]) p[o + 2] = p[o + 2]! + (min(p[o + 2]!, 0.02) - p[o + 2]!) * q;
  for (const o of [TOES, TOES + 1]) p[o] = p[o]! + (min(p[o]!, 14) - p[o]!) * q;
}

/** The way of a flight that has nothing to do with where somebody looks. */
const flightOf = (m: Mover, h: Hero): number | null => {
  const { climb, dash, kicked, slide } = h.m;
  if (climb) return wayOf(m.grasp);
  if (dash > 0 || slide > 0) return atan2(h.m.dz, h.m.dx) + (m.backwards ? PI : 0);
  if (kicked < 0.5 && !h.grounded && !h.m.act) return hypot(h.vx, h.vz) > 1 ? atan2(h.vz, h.vx) : m.yaw.x;
  return null;
};
/** What lies on top of a landing from high up: into the knees, and a hand on the ground if nobody goes on running. */
function lands(m: Mover, p: Row, kind: ReturnType<typeof kindOf>, h: Hero, dt: number, free: boolean): void {
  if (m.landed >= LANDED) return;
  m.landed += dt;
  const u = m.landed / LANDED;
  if (u >= 1) return void (m.landed = 9);
  if (!free) m.hard *= exp(-dt * 14);
  // Down in a tenth of a second, a moment there, and up again.
  const k = (1 - (1 - clamp(u / 0.24, 0, 1)) ** 2) * (1 - clamp((u - 0.42) / 0.58, 0, 1) ** 2 * (3 - 2 * clamp((u - 0.42) / 0.58, 0, 1)));
  const runs = m.pace.x;
  libraryOf(h.cls, kind === 'blade').landed(other, kind, m.hard * (1 - 0.5 * runs));
  const much = k * (1 - 0.45 * runs);
  toward(p, other, much, 0, FOOT_R);
  toward(p, other, much * (1 - runs), FOOT_R, TOES + 2);
  toward(p, other, much, TOES + 2);
}

/** The left arm carries what lies in it, and leaves the shaft for it. */
function carries(p: Row, c: Carries, much: number, walks: number): void {
  for (let i = 0; i < 3; i++) {
    p[HAND_L + i] = p[HAND_L + i]! + (c.stand[i]! + (c.run[i]! - c.stand[i]!) * walks - p[HAND_L + i]!) * much;
    p[ELBOW_L + i] = p[ELBOW_L + i]! + (c.elbow[i]! - p[ELBOW_L + i]!) * much;
  }
  p[HOLD] = p[HOLD]! * (1 - much);
}

export function driveHero(m: Mover, h: Hero, x: number, y: number, z: number, dt: number, around: Around): void {
  const { roll, act, climb, dash, kicked, slide, plunge, finish } = h.m;
  const { grasp } = m;
  const { look, weight } = h.dress ?? plainLook(h.cls);
  const kind = kindOf(h.cls, look.main);
  const lib = libraryOf(h.cls, kind === 'blade');
  const [deep, leans] = HEFT[weight];
  m.knees = 0.3 + 0.2 * deep;
  const rolls = roll > 0 && h.down <= 0;
  if (rolls && (m.rolled <= 0 || roll > m.rolled + 0.05)) {
    m.rolls++;
    m.stop.clear();
    m.backwards = abs(wrap(atan2(h.m.dz, h.m.dx) - m.yaw.x)) > 2.1;
  }
  m.rolled = rolls ? roll : 0;
  const ahead = atan2(h.m.dz, h.m.dx) + (m.backwards ? PI : 0);
  const { stamp, alpha } = around;
  const soft = (m.mix.soft = softOf(around));
  const sway = swayOf(around);
  const faces = m.faces.at(h.yaw, stamp, alpha, !m.known);
  if (climb) grasp.finds(climb.from, climb.to, around.under);
  else grasp.let();
  if (m.did === 'climb' && !climb) m.brakes(h.vx, h.vz);
  if ((dash > 0 && m.dashed <= 0) || (slide > 0 && m.slid <= 0)) m.backwards = abs(wrap(atan2(h.m.dz, h.m.dx) - m.yaw.x)) > 2.3;
  m.dashed = dash;
  m.slid = slide;
  const flight = rolls || h.down > 0 ? null : flightOf(m, h);
  if (!m.place(x, y, z, rolls ? ahead : (flight ?? faces), dt, (rolls || flight !== null ? 30 : h.down > 0 ? 6 : 27) / (0.6 + 0.4 * soft))) m.reset();
  const t = m.stop.step(dt, h.hold > 0);
  m.time += t;
  const v = min(m.speed, 14);
  const { speed } = PLANS[h.cls];
  const hangs = !!climb || dash > 0 || plunge !== null;
  const flying = !hangs && !h.grounded && (h.m.air > 0.08 || abs(h.vy) > 1.8);
  if (climb) m.fell = 0;
  else if (flying || plunge !== null) m.fell = min(m.fell, h.vy);
  else if (m.fell < -2) {
    const falls = m.fell < -HARD && grasp.stuck > 1;
    if (falls) [m.hard, m.landed] = [clamp(0.35 + (0.65 * (-m.fell * (0.6 + 0.4 * deep) - HARD)) / (HARDEST - HARD), 0.3, 1), 0];
    // Both together never go down faster than the fall went.
    m.sink.kick(clamp(m.fell, -13, 0) * 0.62 * min(deep, falls ? 0.8 : 2));
    m.fell = 0;
  } else m.fell = 0;
  if (h.grounded || climb) m.leapt = min(1, v / (speed * 1.35));
  grasp.flung = max(0, grasp.flung - (h.grounded ? dt * 4 : dt));
  grasp.throws = max(0, grasp.throws - dt);
  if (grasp.stuck < 9) grasp.stuck += dt;
  // Up a stair the body comes after the feet.
  m.follow(flying || hangs, 15, dt);

  let state: number = MOVE;
  let span = 0.17;
  let whirls = 0;
  let lead = 1;
  if (h.down > 0) {
    m.lies = 1;
    state = DOWN;
    const down = m.rests.at(h.down, stamp, alpha, m.did !== 'down', TICK);
    lib.down(aim, down / 0.75);
    if (m.mix.begins(state)) lib.down(before, (down - dt) / 0.75);
  } else if (m.lies > 0) {
    m.lies = act || rolls || v > 1.2 || flying || hangs ? 0 : max(0, m.lies - dt / UPRIGHT);
    if (m.lies > 0) {
      state = RISE;
      lib.up(aim, 1 - m.lies);
      before.set(aim);
    }
  }
  if (state === MOVE) {
    if (rolls) {
      state = m.rolls % 2 ? ROLL : ROLL2;
      span = 0.12;
      const u = 1 - m.rests.at(roll, stamp, alpha, m.did !== `roll${m.rolls}`, -TICK) / ROLL_LONG;
      lib.roll(aim, m.backwards ? 1 - u : u);
      lib.roll(before, m.backwards ? 1 - u + dt / ROLL_LONG : u - dt / ROLL_LONG);
      aim[SWAY + 2] = before[SWAY + 2] = -wrap(ahead - m.yaw.x) * DEG;
    } else if (climb) {
      span = 0.12;
      if (climb.chain) {
        state = PULLED;
        lib.pulled(aim, kind);
      } else {
        // How far the edge is over the feet says what the body does; only the last of it is a matter of time.
        state = CLIMB;
        const u = m.times.at(climb.t, stamp, alpha, m.did !== 'climb', TICK) / climb.long;
        lib.climb(aim, kind, 0.7 * clamp(1 - reach(m).up / 2.02, 0, 1) + 0.3 * clamp((u - 0.62) / 0.38, 0, 1));
      }
      before.set(aim);
    } else if (finish) {
      state = FINISH;
      span = 0.12;
      const u = m.times.at(finish.t, stamp, alpha, m.did !== 'finish', TICK) / finish.long;
      // Of two the one who joins the other comes from above. Whoever was first hears of it when they are at it already.
      if (m.did !== 'finish') m.second = finish.duo;
      lib.finish(aim, kind, m.second, u);
      lib.finish(before, kind, m.second, u - dt / finish.long);
      lead = 0.4;
    } else if (act) {
      const n = SLOTS.indexOf(act.slot);
      const skill = kit(h, act.slot);
      const beam = skill.kind === 'beam';
      const anew = !m.acting || act.t < m.lastT - 0.02 || n !== m.slot;
      const late = max(0, m.times.at(act.t, stamp, alpha, anew, TICK) - m.stop.behind);
      if (anew) {
        m.acts++;
        m.slot = n;
        m.back = h.swing % 2 === 1;
      }
      m.lastT = act.t;
      const u = beam ? 0.5 : late / act.long;
      const at = skill.at / skill.long;
      state = beam ? BEAM + n : ACT + (m.acts & 1023);
      span = beam ? 0.16 : 0.12;
      lib.act(aim, n, m.back, u, at);
      if (m.mix.begins(state)) lib.act(before, n, m.back, beam ? u : u - dt / act.long, at);
      if (skill.kind === 'whirl') {
        const w = clamp((u - at * 0.6) / (0.96 - at * 0.6), 0, 1);
        whirls = 360 * round(act.long * 2.2) * (w * 0.6 + 0.4 * w * w * (3 - 2 * w));
        aim[TILT + 2] = aim[TILT + 2]! + whirls;
        before[TILT + 2] = before[TILT + 2]! + whirls;
      }
      lead = 0.4;
    } else if (plunge !== null) {
      state = PLUNGE;
      span = 0.12;
      const fell = m.times.at(h.m.fell, stamp, alpha, m.did !== 'plunge', TICK);
      lib.plunge(aim, kind, fell / 0.2);
      // What is about to hit the ground is on its way there already.
      const d = y - around.under(x, z);
      if (d < 3.4 && h.vy < -4) {
        const k = 1 - clamp(d / 3.4, 0, 1) ** 1.4;
        toward(aim, lib.stuck(other, kind, 0), k, 0, FOOT_R);
        toward(aim, other, k, TOES + 2);
      }
      landing(m, aim, y, h.vy, around);
      before.set(aim);
    } else if (dash > 0) {
      state = SWOOP;
      span = 0.12;
      lib.dash(aim, kind, 1 - dash / 0.16);
      if (m.backwards) aim[TILT] = -0.6 * aim[TILT]!;
      before.set(aim);
    } else if (flying) {
      span = h.vy > 0 ? 0.12 : 0.18;
      if (kicked < KICKED) {
        state = grasp.foot ? KICK2 : KICK;
        lib.kick(aim, kind, grasp.foot, kicked / KICKED);
        before.set(aim);
      } else if (grasp.flung > 0 && grasp.flight < 2) {
        state = FLUNG;
        lib.flung(aim, kind, grasp.flight as 0 | 1, 1 - grasp.flung / (grasp.flight ? 0.9 : 0.7));
        before.set(aim);
      } else {
        state = AIR;
        lib.air(aim, h.vy);
        if (m.leapt > 0.02) toward(aim, lib.leap(other, kind, h.vy), m.leapt);
        before.set(aim);
      }
      landing(m, aim, y, h.vy, around);
    } else if (grasp.stuck < STAYS && h.stun <= 0.05 && (v < 2.5 || grasp.stuck < 0.1)) {
      state = STUCK;
      span = 0.14;
      lib.stuck(aim, kind, grasp.stuck / STAYS);
      before.set(aim);
    } else if (slide > 0) {
      state = SLIDE;
      span = 0.16;
      lib.slide(aim, kind);
      sloping(m, aim, around);
      before.set(aim);
    } else if (h.stun > 0.05 || h.thrown > 0.2) {
      state = REEL;
      lib.reel(aim);
      before.set(aim);
    } else if (grasp.throws > 0 || around.lifts?.(h)) {
      state = THROW;
      span = 0.16;
      // Whoever only waits for the friend stands low under the shield.
      lib.throws(aim, kind, grasp.throws > 0 ? grasp.throwing : 0, grasp.throws > 0 ? 1 - grasp.throws / THROWS : 0);
      before.set(aim);
    } else {
      aim.set(lib.stand);
      m.against += ((m.backs ? 0.5 : 0) - m.against) * (1 - exp(-dt * 8));
      lib.walk(other, m.feet.beat + m.against, 0);
      toward(aim, other, m.pace.x);
      // Whoever runs is no longer low in the knees from standing on guard: the run has its own height.
      aim[LIFT] = aim[LIFT]! * (1 - 0.85 * m.pace.x);
      before.set(aim);
      span = 0.22;
    }
  }
  m.acting = !!act && !rolls;
  m.did = h.down > 0 ? 'down' : rolls ? `roll${m.rolls}` : climb ? 'climb' : finish ? 'finish' : plunge !== null ? 'plunge' : '';
  const legs = !flying && (state === MOVE || state === REEL || state === THROW || state === STUCK || state >= BEAM) && !whirls;
  m.pace.step(legs ? min(1, v / (speed * 0.5)) : 0, 16, dt);
  m.run.step(legs ? runsAt(v) : 0, 14, dt);
  // Whoever strikes on the run keeps the legs of the run.
  if (state >= ACT) for (const q of [aim, before]) q[LIFT] = q[LIFT]! * (1 - 0.55 * m.pace.x);

  const p = m.pose;
  p.set(m.mix.step(state, aim, t, span, before));

  /* What lies on top. */
  // Nothing of it is ever taken away at once, or there would be a jump: when the feet leave the ground it dies away.
  const walks = m.pace.x;
  const thing = h.dress?.tuck ? undefined : CARRIES[look.off];
  const bears = m.bears.step(thing && state === MOVE ? 1 : 0, 14, dt);
  if (thing) m.thing = thing;
  if (m.thing && bears > 0.002) carries(p, m.thing, bears, walks);
  const strikes = state >= BEAM;
  const stands = m.stands.step(flying || hangs || rolls || h.down > 0 || whirls || slide > 0 ? 0 : 1, 22, dt);
  lands(m, p, kind, h, dt, state === MOVE);
  hold(p, m.frame);
  asides(m, p, dt, legs ? v : 0, legs ? 1 : 0);
  turning(m, p, rolls || whirls || h.down > 0 ? 0 : clamp(wrap(faces - m.yaw.x), flight === null ? -PI : -0.7, flight === null ? PI : 0.7), dt, strikes ? 0.4 : 1);
  leaning(p, m.ahead.x * (0.75 + 0.25 * m.pace.x) * min(1.25, sway) * stands * leans, m.left.x * min(1.25, sway) * stands * leans);
  // Whoever strikes has the arms for that, and whoever is hit has none.
  const swinging = m.arms.step(strikes || (state >= CLIMB && state <= CLIMBS) || state === REEL ? 0 : 1, 14, dt);
  goesAlong(p, m.frame, 0.35 + 0.45 * swinging);
  if (walks > 0.01) {
    const swings = SWINGS[h.cls]!;
    carried.phase = m.feet.beat;
    carried.much = walks * stands;
    carried.sway = sway * (0.5 + 0.5 * swinging);
    carried.lean = (leanOf(h.cls) * (0.35 + 0.65 * m.run.x) + max(0, v / speed - 1.05) * 22) * m.leads.step(lead, 16, dt) * stands;
    carried.ahead = along.f;
    carried.left = along.l;
    carried.free = swings[0] * swinging * min(1, 0.4 + 0.6 * sway) * (m.thing ? 1 - bears * (1 - m.thing.swings) : 1);
    carried.bound = swings[1] * swinging;
    carry(p, m.frame, m.feet.gait.at(v), carried, true);
  }
  const calm = state === MOVE && !walks && m.landed > 1 ? 1 : 0;
  m.idle.step(state === MOVE ? 1 - min(1, m.pace.x * 3) : 0, calm ? 4 : 11, dt);
  m.pant.step(v > speed * 0.7 || state >= ACT || rolls ? 1 : 0, v > 2 ? 1.2 : 0.45, dt);
  m.breath += t * (1.75 + 2.3 * m.pant.x);
  breathe(p, m.breath, (0.8 + 0.8 * m.pant.x) * (1 - 0.6 * walks) * stands);
  if (m.idle.x > 0.01) {
    shift(p, m.time, m.idle.x * min(1.3, sway));
    // The guard bends the back. The eyes stay up.
    p[HEAD] = p[HEAD]! - max(0, p[HIPS]! + p[CHEST]! + p[HEAD]! - 3) * 0.85 * m.idle.x;
  }
  // Now and then something small that only this class does.
  if (m.idle.x > 0.97) {
    m.until -= dt;
    if (m.until < 0) {
      m.gesture = 0;
      m.gestures++;
      m.until = GESTURE + GESTURES + 5 * abs(sin(m.gestures * 12.9 + h.id));
    }
  } else if (m.gesture < 0) m.until = max(m.until, 2.5);
  if (m.gesture >= 0) {
    m.gesture += dt / GESTURE;
    if (m.gesture >= 1 || m.idle.x < 0.05) m.gesture = -1;
    else {
      other.set(p);
      gesture(h.cls, other, m.gesture, m.gestures);
      toward(p, other, m.idle.x);
    }
  }
  // Eyes and weapon follow what is aimed at. From above that is always the ground, and nobody stares at the ground.
  const up = clamp(atan2(h.aim.y - (y + 1.4), max(1.8, hypot(h.aim.x - x, h.aim.z - z))), -0.65, 0.75) * (1 - 0.75 * around.above);
  m.nod.step(h.down > 0 || rolls || (state >= CLIMB && state <= CLIMBS) ? 0 : up, 18, dt);
  m.over.step(strikes && !whirls ? 1 : 0.25, 16, dt);
  aimed(p, m.nod.x * (h.down > 0 ? 0 : stands), m.over.x);
  wounds(m, p, t);
  stepping(m, p, dt, legs && upright(p), strikes ? 1.7 : 1, strikes ? 0.17 : 0.1, around);
  // Heavy ones are often in the air just then: the first foot that comes down after it is the one that scuffs.
  m.braked = m.ahead.x < -9 && v < speed * 0.8 ? 0.35 : max(0, m.braked - dt);
  steps(m, h.id, true, TREADS[h.cls] ?? 0.38, m.braked > 0);
  if (m.feet.landed) m.braked = 0;
  // A whirl turns on the balls of the feet.
  if (whirls) p[TOES] = p[TOES + 1] = 24;
  holds(m, h, p, dt);
  m.solve(p, dt);
}
/** Hands and feet on what the world has there: the edge that is climbed, the wall that was kicked. */
function holds(m: Mover, h: Hero, p: Row, dt: number): void {
  const { climb, kicked } = h.m;
  const climbs = climb && !climb.chain ? climb : null;
  const { up, on } = climbs ? reach(m) : NOWHERE;
  // They let go once the chest is over it and the body stands on its first foot.
  const much = m.on.step(climbs ? clamp((up + 0.02) / 0.24, 0, 1) * clamp((on + 0.3) / 0.2, 0, 1) : 0, climbs ? 60 : 26, dt);
  // The first foot stands on top until the other one has come.
  const treads = m.treads.step(climbs ? 1 - clamp((up - 0.56) / 0.34, 0, 1) : 0, climbs ? 45 : 24, dt);
  if (much > 0.002 || treads > 0.002) grips(m, p, min(1, much), min(1, treads));
  if (m.grasp.kicked) {
    const k = kicked < 0.24 ? clamp(kicked / 0.03 + 0.25, 0, 1) * (1 - clamp((kicked - 0.1) / 0.14, 0, 1)) : 0;
    if (kicked > 0.24) m.grasp.kicked = false;
    else if (!h.grounded) pushes(m, p, k);
  }
}
/** The same for one of the dead that comes up after somebody. */
function clings(m: Mover, p: Row, climbs: boolean, dt: number): void {
  if (!climbs && m.on.x < 0.002 && m.treads.x < 0.002) return;
  const { up, on } = climbs ? reach(m) : NOWHERE;
  const much = m.on.step(climbs ? clamp((1.9 - up) / 0.3, 0, 1) * clamp((up + 0.02) / 0.24, 0, 1) * clamp((on + 0.3) / 0.2, 0, 1) : 0, 26, dt);
  const treads = m.treads.step(climbs ? 1 - clamp((up - 0.56) / 0.34, 0, 1) : 0, 26, dt);
  if (much > 0.002 || treads > 0.002) grips(m, p, min(1, much), min(1, treads));
}
const NOWHERE = { up: 0, on: 0 };
/** Somebody who slides lies as the ground does. */
function sloping(m: Mover, p: Row, around: Around): void {
  const [c, s] = [cos(m.yaw.x), sin(m.yaw.x)];
  const [a, b] = [around.under(m.x + c * 0.5, m.z + s * 0.5), around.under(m.x - c * 0.5, m.z - s * 0.5)];
  const d = abs(a - b) < 1.2 ? b - a : 0;
  p[TILT] = p[TILT]! + m.slope.step(atan2(d, 1) * DEG, 14, 1 / 60);
}

function wounds(m: Mover, p: Row, t: number): void {
  const [a, b, c] = [m.hurtF.step(0, 10.5, t), m.hurtL.step(0, 10.5, t), m.hurtR.step(0, 9, t)];
  if (abs(a) + abs(b) + abs(c) > 0.002) flinch(p, a, b, c);
  const s = m.sink.step(0, 12, t);
  // Never lower than knees go, whatever else is bent already.
  if (abs(s) > 0.0005) sunk(p, clamp(s, max(-0.42, min(0, -m.knees - p[LIFT]!)), 0.1));
}

/** One of the dead. False: it stands as it stood in the picture before. */
export function driveFoe(m: Mover, f: Foe, x: number, y: number, z: number, dt: number, far: boolean, slow: number, around: Around): void {
  const kind = f.kind as Exclude<Foe['kind'], 'dummy'>;
  const lib = libraryOf(kind);
  const { bearing } = m;
  const boss = isBoss(f.kind);
  const { stamp, alpha } = around;
  const soft = (m.mix.soft = softOf(around));
  const sway = swayOf(around);
  const faces = m.faces.at(f.yaw, stamp, alpha, !m.known);
  if (!m.place(x, y, z, faces, dt, (boss ? 9 : 14) / (0.6 + 0.4 * soft))) m.reset();
  const flying = !f.grounded && f.vy !== 0 && f.act !== 'climb' && y - around.under(x, z) > 0.22;
  m.follow(flying || bearing.floats || f.act === 'climb', 13, dt);
  const size = m.frame.grown;
  const v = min(m.speed, 16);
  const own = v / Math.sqrt(size);
  const stride = strideAt(own) * size * m.feet.manner.long;
  // Far away it is worked out less often.
  m.behind += dt;
  m.phase += bearing.floats ? dt * 0.27 + (v * dt) / (kind === 'crawler' ? 1.45 : 4 * size) : (v * dt) / stride;
  if (far) {
    if (!m.due(dt, around.rare && f.act === 'walk' ? 1 / 20 : 1 / 30)) return void m.between(null, dt);
    dt = m.behind;
    if (!m.far) m.phase = m.feet.phase;
  } else if (m.far) {
    m.nears();
    m.feet.resume(m.phase);
  }
  m.far = far;
  m.behind = 0;
  const t = m.stop.step(dt, f.hold > 0) * slow;
  m.time += t;

  let state: number = MOVE;
  let span = 0.2;
  const long = max(0.01, f.long);
  /** How long it has been at it, at the moment of this picture. */
  const since = m.times.at(f.t, stamp, alpha, m.did !== f.act, TICK);
  const climbs = f.act === 'climb';
  if (climbs && m.did !== 'climb') m.grasp.before(x, y, z, f.yaw, f.h, around.under);
  m.did = f.act;
  const small = !boss && f.mass < 200;
  let tense = 0;
  if (f.act !== 'sleep' && f.act !== 'rise' && f.broken <= 0 && f.act !== 'dash' && !boss) {
    if (flying && f.thrown > 0 && small) {
      if (m.tumbles <= 0) {
        // It turns over the way it flies.
        const way = -wrap(atan2(f.vz, f.vx) - m.yaw.x) * DEG;
        m.face = abs(way) > 90 ? -1 : 1;
        m.way = m.face < 0 ? wrap((way + 180) / DEG) * DEG : way;
        m.spin = 0;
      }
      m.tumbles += t;
      m.spin += t * (150 + 60 * min(4, hypot(f.vx, f.vz) / 3)) * m.face;
      state = TUMBLE;
    } else if (m.tumbles > 0.12) {
      m.tumbles = 0;
      if (!flying) m.lies = 1;
    } else m.tumbles = 0;
  } else m.tumbles = 0;
  if (m.lies > 0) {
    // Down it lies for a moment, unless it has something better to do.
    const up = f.act === 'wind' || f.act === 'hit' || f.stun > 0.3 ? (f.stun > 0.3 ? 0.4 : 3) : v > 1.5 && f.thrown <= 0 ? 1.7 : 1;
    m.lies = max(0, m.lies - (t * up) / 0.85);
    if (state !== TUMBLE && m.lies > 0) state = f.act === 'wind' || f.act === 'hit' ? MOVE : LIES;
    if (state !== LIES && state !== TUMBLE) m.lies = 0;
  }

  if (f.broken > 0) {
    state = BROKEN;
    m.crouch += t;
    lib.broken(aim, min(1, m.crouch / 3));
    before.set(aim);
  } else m.crouch = 0;
  if (state === TUMBLE) {
    lib.reel(aim);
    aim[TILT] = m.spin;
    aim[SWAY + 2] = m.way;
    aim[MIDDLE] = 0.85;
    before.set(aim);
    before[TILT] = m.spin - 200 * dt * m.face;
  } else if (state === LIES) {
    lib.up(aim, clamp(1.35 - m.lies * 1.35, 0, 1));
    if (m.face > 0) aim[TILT] = -aim[TILT]!;
    before.set(aim);
  } else if (state === MOVE) {
    if (f.act === 'sleep') {
      state = SLEEP;
      lib.sleep(aim);
      before.set(aim);
    } else if (f.act === 'rise') {
      state = RISE;
      lib.rise(aim, since / long);
      before.set(aim);
    } else if (f.act === 'wind' || f.act === 'hit') {
      const hits = f.act === 'hit';
      if (!m.acting || (!hits && f.t < m.lastT - 0.02)) m.acts++;
      m.acting = true;
      m.lastT = hits ? 0 : f.t;
      // Drawing back and striking are one movement.
      state = ACT + (m.acts & 1023) + (hits && !lib.joins(f.mode) ? 1024 : 0);
      span = hits ? 0.12 : 0.2;
      const u = max(0, since - m.stop.behind) / long;
      if (hits) lib.hit(aim, f.mode, u);
      else {
        lib.wind(aim, f.mode, u);
        tense = clamp((u - 0.62) / 0.38, 0, 1);
      }
      before.set(aim);
    } else if (climbs && !bearing.floats) {
      // Hand over hand as fast as the rules lift it, and the last bit as heroes do it.
      state = CLIMBS;
      span = 0.18;
      const { up } = reach(m);
      lib.scales(aim, y / (1.15 * size));
      const over = clamp((1.75 - up) / 0.3, 0, 1);
      if (over > 0) toward(aim, lib.climb(other, 'maul', 0.7 * clamp(1 - up / 2.02, 0, 1) + 0.3 * clamp((since / long - 0.8) / 0.2, 0, 1)), over);
      before.set(aim);
    } else if ((f.thrown > 0.05 || f.stun > 0.12) && !boss && f.act !== 'dash') {
      state = REEL;
      span = 0.12;
      lib.reel(aim);
      before.set(aim);
    } else {
      const dash = f.act === 'dash';
      state = dash ? DASH : MOVE;
      const phase = far || bearing.floats ? m.phase : m.feet.beat;
      if (dash) lib.walk(aim, phase, 1);
      else {
        aim.set(lib.stand);
        lib.walk(other, phase, 0);
        toward(aim, other, bearing.floats ? 1 : m.pace.x);
        if (!bearing.floats) aim[LIFT] = aim[LIFT]! * (1 - 0.6 * m.pace.x);
      }
      before.set(aim);
      span = 0.2;
    }
  }
  if (state < ACT) m.acting = false;
  const legs = !bearing.floats && !flying && (state === MOVE || state === DASH || state === REEL || state >= ACT);
  m.pace.step(legs ? min(1, v / max(0.6, FOES[f.kind].speed * 0.45)) : 0, 9, dt);
  const p = m.pose;
  p.set(m.mix.step(state, aim, t, span, before));
  // The longer it holds, the more it draws itself together.
  const k = m.tense.step(tense, 26, t);
  p[CHEST + 2] = p[CHEST + 2]! - 5 * k;
  p[CHEST] = p[CHEST]! - 3 * k;
  p[LIFT] = p[LIFT]! - 0.02 * k;

  const awake = state !== SLEEP && state !== LIES && state !== TUMBLE;
  if (state !== SLEEP && state !== TUMBLE) m.oddly(p);
  const walks = bearing.floats ? 0 : m.pace.x;
  m.brisk.step(own, 14, dt);
  const stands = m.stands.step(legs ? 1 : 0, 18, dt);
  const swinging = m.arms.step(state >= ACT || state === REEL ? 0 : 1, 14, dt);
  carried.phase = far ? m.phase : m.feet.beat;
  carried.much = walks;
  carried.sway = sway * (0.35 + 0.35 * swinging) * (state === TUMBLE ? stands : 1);
  carried.lean = bearing.lean;
  carried.free = carried.bound = 0;
  if (far) {
    if (walks > 0.02) {
      strides(p, m.frame, m.phase, m.brisk.x, walks, m.feet.manner, m.feet.gait);
      carried.ahead = 1;
      carried.left = 0;
      carry(p, m.frame, m.feet.gait, carried);
    }
  } else {
    hold(p, m.frame);
    if (!bearing.floats) asides(m, p, dt, legs ? v : 0, legs ? (boss ? 0.6 : 1) : 0);
    leaning(p, m.ahead.x * 0.8 * min(1.25, sway) * stands, m.left.x * 0.8 * min(1.25, sway) * stands);
    goesAlong(p, m.frame, 0.35 + 0.45 * swinging);
    if (walks > 0.02) {
      carried.ahead = along.f;
      carried.left = along.l;
      carry(p, m.frame, m.feet.gait.at(own), carried, true);
    }
    // Whatever is left in them still makes them draw breath, or it looks as if it did.
    m.breath += t * (1.1 + 0.5 * m.own[20]!);
    if (awake) breathe(p, m.breath, boss ? 1.3 : 1);
    m.idle.step(state === MOVE ? 1 - m.pace.x : 0, 5, dt);
    if (m.idle.x > 0.02) shift(p, m.time * (boss ? 0.6 : 0.9), m.idle.x * 1.15 * min(1.3, sway));
  }
  if (awake) {
    // It looks at whoever it is after.
    let [to, nod] = [0, 0];
    if (state !== BROKEN && state !== RISE && around.eyes(f.target, eye)) {
      const [ex, ez] = [eye.x - x, eye.z - z];
      const d = hypot(ex, ez);
      if (d < 30) {
        to = -wrap(atan2(ez, ex) - m.yaw.x) * DEG;
        to = abs(to) > 130 ? 0 : clamp(to, -bearing.looks, bearing.looks);
        nod = clamp(-atan2(eye.y - (m.high.x + f.h * 0.92), max(1.2, d)) * DEG, -30, 34);
      }
    }
    const turns = clamp(m.look.step(to, bearing.quick, dt), -90, 90);
    p[HEAD + 2] = p[HEAD + 2]! + turns * 0.72;
    p[CHEST + 2] = p[CHEST + 2]! + turns * 0.2 * swinging;
    p[HEAD] = p[HEAD]! + m.nod.step(nod, bearing.quick, dt) * 0.7;
  }
  wounds(m, p, t);
  if (!far && !bearing.floats) clings(m, p, climbs, dt);
  if (!far) {
    stepping(m, p, dt, legs && upright(p), state >= ACT ? 1.5 : 1, state >= ACT ? 0.16 : 0.1, around);
    steps(m, f.id, false, heavyOf(f.mass), false);
  } else if (m.planted) stepping(m, p, dt, false, 1, 0.1, around);
  if (far) m.between(p, dt);
  else m.solve(p, dt);
}
