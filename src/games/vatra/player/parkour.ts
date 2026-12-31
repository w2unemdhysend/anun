import type { Realm } from '../realm/realm';
import type { Hero, Input } from '../realm/types';
import { floorAt, kindAt, openAt, postsNear, vaultAt, wallAt } from '../world/ground';
import { CELL, PIT, VOID, type Place, type Spot } from '../world/plan';
import { FINE, read, reliefOf } from '../world/reliefCraft';
import { STEP_UP } from '../world/ways';
import { PLANS } from './classes';
import { EARLY, JUMP, jumpSpeed, LATE, ROLL, roll, ROLL_SAFE, rollSpeed, type Moves } from './moves';
import { BURDEN, type Burden } from './weight';

/**
 * How a hero gets about: jumps, dodges, dashes in the air, kicks off walls, pulls itself over edges, slides downhill. The state is in `Hero.m`
 * (player/moves.ts), what weight changes is in player/weight.ts. Everything is forgiving: hands and feet reach a little farther than they
 * look, and a press that comes a moment too early or too late still counts. But nothing happens that nobody asked for.
 */

/** Out of a wall and up, metres a second, and so long the wish to go back into the wall does nothing. */
const KICK_OUT = 7.5;
const KICK_UP = 8.2;
const KICK_AWAY = 0.32;
/** Two kicks are never closer together than that. */
const KICK_AGAIN = 0.12;
/** How far from the body a wall may be to kick off it, and how high it has to be above the feet. */
const FOOT = 0.6;
const TALL = 1;
/** How far from the body an edge may be to be taken hold of, over a pit a little more, and how far behind it one comes to stand. */
const HAND = 0.6;
const STRETCH = 0.8;
const BEHIND = 0.45;
/** Lower edges are stepped on. */
const LOW = STEP_UP;
/** Of a climb: so much of the time it goes up, and from here on a blow or a dodge ends it on top. */
const UPWARD = 0.6;
const NEARLY = 0.62;
const QUICKEST = 0.13;
/** Metres a second on a chain. */
const HAUL = 7;
/** Seconds of a dash in the air, how much faster than on foot one comes out of it, and how long nothing hurts. */
export const DASH = 0.16;
const DASH_OUT = 1.6;
const DASH_SAFE = 0.2;
/** Downhill, metres a second at the beginning and later, and how steep it has to be. */
const SLIDE = 9.5;
const SLIDE_FAST = 12.5;
const STEEP = 0.2;
/** Seconds a slide goes on over even ground. */
const FLAT = 0.2;
/** Seconds in which a dodge that was pressed too early still counts. */
const DUCK = 0.12;
/** Down in a plunge, metres a second, and how long one hangs in the air before. */
export const PLUNGE = 26;
export const POISED = 0.1;

export const burdenOf = (h: Pick<Hero, 'dress'>): Burden => BURDEN[h.dress.weight];
/** The sure critical blow is ready. */
export function flows(h: Hero): void {
  h.m.flow = Math.max(h.m.flow, burdenOf(h).flow + h.boon.flow);
}
/** The feet have something under them again: everything one can do in the air is there anew. */
export function footed(m: Moves): void {
  m.kicks = m.dashes = m.hops = 0;
  m.sprung = m.borne = false;
}

/* ------------------------------------------------------------ what is around */

const slope = { x: 0, z: 0, k: 0, e: 0 };
/** The value of a field of distances, and the way in which it grows. */
function feel(f: Float32Array, w: number, d: number, x: number, z: number): void {
  const u = Math.max(1.3, Math.min(w - 2.301, x / FINE));
  const v = Math.max(1.3, Math.min(d - 2.301, z / FINE));
  const e = 0.6;
  slope.e = read(f, w, u, v);
  slope.x = read(f, w, u + e, v) - read(f, w, u - e, v);
  slope.z = read(f, w, u, v + e) - read(f, w, u, v - e);
  const l = Math.hypot(slope.x, slope.z);
  slope.k = l / (2 * e * FINE);
  if (l > 1e-6) {
    slope.x /= l;
    slope.z /= l;
  }
}

export interface Face {
  /** Out of the wall, and how far it is from the skin. */
  nx: number;
  nz: number;
  far: number;
}
/** Something upright beside a body that one can kick off. Of several the one that is wished for (tx, tz). */
export function faceAt(p: Place, b: Spot & { r: number }, tx = 0, tz = 0, most = FOOT): Face | null {
  const r = reliefOf(p);
  let best: Face | null = null;
  let score = Infinity;
  const offer = (nx: number, nz: number, far: number): void => {
    const q = far + 0.35 * (tx * nx + tz * nz);
    if (far > most || q >= score) return;
    score = q;
    best = { nx, nz, far };
  };
  feel(r.wall, r.w, r.d, b.x, b.z);
  if (slope.e - b.r <= most) {
    // Between two walls there is no nearest one: then it is the one that is wished for.
    if (slope.k > 0.35) offer(slope.x, slope.z, slope.e - b.r);
    else if ((tx || tz) && wallAt(p, b.x + tx * (b.r + most), b.z + tz * (b.r + most)) < 0) offer(-tx, -tz, slope.e - b.r);
  }
  for (const f of [r.edge, r.pit]) {
    feel(f, r.w, r.d, b.x, b.z);
    if (slope.e >= 0 || slope.k < 0.35 || -slope.e - b.r > most) continue;
    if (floorAt(p, b.x + slope.x * (0.2 - slope.e), b.z + slope.z * (0.2 - slope.e)) < b.y + TALL) continue;
    offer(-slope.x, -slope.z, -slope.e - b.r);
  }
  const [i0, k0] = [Math.floor(b.x / CELL), Math.floor(b.z / CELL)];
  for (const q of postsNear(p, i0, k0)) {
    if (q.y < b.y + TALL) continue;
    const [dx, dz] = [b.x - q.x, b.z - q.z];
    const d = Math.hypot(dx, dz) || 1e-6;
    offer(dx / d, dz / d, d - q.r - b.r);
  }
  // Gates that are down, and walls with something behind them.
  for (let k = k0 - 1; k <= k0 + 1; k++)
    for (let i = i0 - 1; i <= i0 + 1; i++) {
      const c = k * p.w + i;
      if (i < 0 || k < 0 || i >= p.w || k >= p.d || p.kind[c] !== VOID || r.kind[c] === VOID) continue;
      const [dx, dz] = [b.x - Math.max(i * CELL, Math.min(b.x, (i + 1) * CELL)), b.z - Math.max(k * CELL, Math.min(b.z, (k + 1) * CELL))];
      const d = Math.hypot(dx, dz);
      if (d > 1e-6) offer(dx / d, dz / d, d - b.r);
    }
  return best;
}

export interface Ledge extends Spot {
  /** Towards the edge, and how far it is from the skin. */
  sx: number;
  sz: number;
  far: number;
  /** Metres above the feet. */
  rise: number;
}
/** Whether somebody can stand there. */
function room(p: Place, x: number, y: number, z: number, h: number): boolean {
  const kind = kindAt(p, x, z);
  return kind !== PIT && kind !== VOID && vaultAt(p, x, z) - y >= h + 0.06 && openAt(p, x, y + 0.9, z, 0.36);
}
/**
 * An edge in reach of the hands, not lower than what one steps on and not higher than `hold` above the feet, with room to stand behind it and
 * nothing above the head on the way. `tx tz` is where somebody wants to go, `k` how well that has to fit (1: straight on, 0: at a right angle).
 */
export function ledgeAt(p: Place, b: Spot & { r: number; h: number }, hold: number, tx: number, tz: number, k: number, most = HAND): Ledge | null {
  const r = reliefOf(p);
  let best: Ledge | null = null;
  for (const f of [r.edge, r.pit]) {
    feel(f, r.w, r.d, b.x, b.z);
    const { x: sx, z: sz, e } = slope;
    if (e >= 0 || slope.k < 0.35 || -e - b.r > most || tx * sx + tz * sz < k) continue;
    for (const behind of [BEHIND, 0.7, 0.3]) {
      const [x, z] = [b.x + sx * (behind - e), b.z + sz * (behind - e)];
      const y = floorAt(p, x, z);
      const rise = y - b.y;
      if (!(rise > LOW && rise <= hold)) continue;
      if (!room(p, x, y, z, b.h) || vaultAt(p, b.x, b.z) - y < b.h + 0.06) continue;
      if (!best || -e - b.r < best.far) best = { x, y, z, sx, sz, far: -e - b.r, rise };
      break;
    }
  }
  return best;
}

/** How far down the ground is, Infinity over a pit or where there is none. */
export function overGround(p: Place, b: Spot): number {
  const f = floorAt(p, b.x, b.z);
  return Number.isFinite(f) && kindAt(p, b.x, b.z) !== PIT ? b.y - f : Infinity;
}
/** Whether it goes down that way, evenly enough to slide. */
export function downhill(p: Place, b: Spot, dx: number, dz: number): boolean {
  const at = (d: number): number => b.y - floorAt(p, b.x + dx * d, b.z + dz * d);
  const [one, two] = [at(0.9), at(1.8)];
  return one > 0.9 * STEEP && one < 0.95 && two > 1.8 * STEEP && two < 1.9 && two > one && kindAt(p, b.x + dx * 1.8, b.z + dz * 1.8) !== PIT;
}

/* ------------------------------------------------------------ one step */

/** Remembers what was pressed. Also while the hero cannot do anything about it for a moment. */
export function pressed(m: Moves, inp: Input | undefined): void {
  if (!inp) return;
  if (inp.jump) m.want = 0;
  if (inp.roll) m.duck = 0;
  if (inp.primary && !m.down) m.hit = 0;
  m.down = inp.primary;
}
/** Everything that goes on by itself, for every hero, also for those who are played elsewhere. */
export function elapse(h: Hero, dt: number): void {
  const { m } = h;
  m.kicked = Math.min(9, m.kicked + dt);
  m.want = Math.min(9, m.want + dt);
  m.duck = Math.min(9, m.duck + dt);
  m.hit = Math.min(9, m.hit + dt);
  m.loose = Math.max(0, m.loose - dt);
  // On the way down it waits for the blow.
  if (m.plunge !== null) m.fell += dt;
  else if (m.flow > 0) m.flow = Math.max(0, m.flow - dt);
  if (m.climb) m.climb.t = Math.min(m.climb.long, m.climb.t + dt);
  if (m.slide > 0) {
    m.slide += dt;
    flows(h);
  }
  if (m.dash > 0 && (m.dash = Math.max(0, m.dash - dt)) === 0) {
    flows(h);
    if (h.local) {
      // Out of it with some of its speed, and with weight again.
      const v = Math.min(Math.hypot(h.vx, h.vz), PLANS[h.cls].speed * pace(h) * DASH_OUT);
      [h.vx, h.vy, h.vz] = [m.dx * v, 0, m.dz * v];
    }
  }
  if (!h.local) {
    // Where somebody from elsewhere stands is told by the packets, and what follows from it is the same as here.
    m.air = h.grounded ? 0 : m.air + dt;
    if (h.grounded) footed(m);
    if (m.climb && m.climb.t >= m.climb.long) m.climb = null;
  }
  const quiet = h.grounded && !m.act && m.roll <= 0 && !m.climb && Math.hypot(h.vx, h.vz) < 0.6;
  m.still = quiet ? Math.min(9, m.still + dt) : 0;
}

/** Lets go of whatever it is doing with hands and feet. */
export function letGo(h: Hero): void {
  const { m } = h;
  if (m.climb) m.loose = 0.25;
  Object.assign(m, { climb: null, dash: 0, slide: 0, plunge: null, fell: 0 });
  h.wy = undefined;
}

/** Everything a press of jump or dodge can become, and hands that take hold of an edge. `x z`: the wish, `len` how strong it is. */
export function parkour(r: Realm, h: Hero, inp: Input, x: number, z: number, len: number): void {
  const { m } = h;
  if (h.stun > 0 || m.finish) return;
  const b = burdenOf(h);
  if (m.climb) {
    hanging(r, h, inp, x, z, len);
    if (m.climb) return;
  }
  if (m.duck <= DUCK) dodge(r, h, inp, x, z, len, b);
  if (m.want <= EARLY) jump(r, h, x, z, len, b);
  if (!m.climb) grab(r, h, inp, x, z, len, b);
}

/** Up, and a hero cannot do that twice. */
function leap(r: Realm, h: Hero, vy: number): void {
  const { m } = h;
  h.grounded = false;
  h.vy = vy;
  Object.assign(m, { want: 9, sprung: true, slide: 0 });
  r.tell({ e: 'jump', by: h.id, x: h.x, y: h.y, z: h.z });
}

function jump(r: Realm, h: Hero, x: number, z: number, len: number, b: Burden): void {
  const { m } = h;
  const p = r.place;
  if (m.plunge !== null) return;
  if (m.roll > 0) {
    if (!m.leapt && ROLL - m.roll > 0.07 && (h.grounded || m.air < LATE)) outOfRoll(r, h);
    return;
  }
  if (h.grounded || (m.air < LATE && !m.sprung && h.thrown <= 0)) {
    return leap(r, h, jumpSpeed(22) * r.lift);
  }
  const [tx, tz] = len > 0.15 ? [x / len, z / len] : toward(h);
  if (m.dash <= 0) {
    // A second press beside an edge is a wish to be up there.
    if (climb(r, h, ledgeAt(p, h, b.hold, tx, tz, len > 0.15 ? 0.35 : 0), b)) return;
    // Nearly on the ground: the jump waits for it.
    if (h.vy < 0 && overGround(p, h) < -h.vy * EARLY) return;
  }
  if (m.kicks < b.kicks && m.kicked > KICK_AGAIN) {
    const f = faceAt(p, h, tx, tz);
    if (f) return kick(r, h, f, x, z);
  }
  if (m.dash > 0 || m.hops >= h.boon.hops + (h.path === 'windrunner' ? 1 : 0)) return;
  // Once more, out of the empty air, and towards wherever one wants to go.
  m.hops++;
  h.sure = 0;
  h.thrown = 0;
  if (len > 0.15) [h.vx, h.vz] = [x * PLANS[h.cls].speed * 1.25, z * PLANS[h.cls].speed * 1.25];
  leap(r, h, Math.max(h.vy, jumpSpeed(22, JUMP * 0.9)));
}
/** Where a body is on its way to, nothing when it goes nowhere. */
function toward(h: Hero): [number, number] {
  const v = Math.hypot(h.vx, h.vz);
  return v > 0.7 ? [h.vx / v, h.vz / v] : [0, 0];
}

function outOfRoll(r: Realm, h: Hero): void {
  // Out of the roll into the air, with all its speed.
  h.m.leapt = true;
  h.m.roll = 0;
  h.m.duck = 9;
  leap(r, h, jumpSpeed(22, JUMP * 0.85) * r.lift);
}

function kick(r: Realm, h: Hero, f: Face, x: number, z: number): void {
  const { m } = h;
  // What went along the wall is kept, and one can lean a little to where one wants to go.
  const [ax, az] = [-f.nz, f.nx];
  const fast = PLANS[h.cls].speed;
  const along = Math.max(-9, Math.min(9, h.vx * ax + h.vz * az)) * 0.8 + (x * ax + z * az) * fast * 0.35;
  const out = KICK_OUT + Math.max(0, x * f.nx + z * f.nz) * 0.6;
  Object.assign(h, { vx: f.nx * out + ax * along, vy: Math.max(h.vy * 0.25 + KICK_UP * 0.9, KICK_UP) * burdenOf(h).lift, vz: f.nz * out + az * along, grounded: false, thrown: 0, sure: 0, wy: undefined, yaw: Math.atan2(f.nz, f.nx) });
  Object.assign(m, { kicks: m.kicks + 1, kicked: 0, kx: f.nx, kz: f.nz, dash: 0, dashes: 0, want: 9, sprung: true, loose: 0.12, plunge: null });
  flows(h);
  r.tell({ e: 'kick', by: h.id, x: h.x - f.nx * (h.r + f.far), y: h.y + 0.35, z: h.z - f.nz * (h.r + f.far), nx: f.nx, nz: f.nz });
}

function dodge(r: Realm, h: Hero, inp: Input, x: number, z: number, len: number, b: Burden): void {
  const { m } = h;
  if (m.plunge !== null || m.dash > 0) return;
  if (m.roll > 0) {
    if (!m.leapt && ROLL - m.roll > 0.07) outOfRoll(r, h);
    return;
  }
  let [dx, dz] = len > 0.15 ? [x / len, z / len] : [Math.cos(h.yaw), Math.sin(h.yaw)];
  if (inp.dodges === 'aim') {
    const [ax, az] = [h.aim.x - h.x, h.aim.z - h.z];
    const a = Math.hypot(ax, az);
    if (a > 0.3) [dx, dz] = [ax / a, az / a];
  }
  if (h.grounded || (m.air < LATE && !m.sprung)) {
    if (m.slide <= 0 && m.charges >= 1 && downhill(r.place, h, dx, dz)) {
      Object.assign(m, { charges: m.charges - 1, slide: 1e-4, flat: 0, dx, dz, act: null, safe: Math.max(m.safe, ROLL_SAFE), duck: 9 });
      h.thrown = 0;
      flows(h);
      r.tell({ e: 'slide', by: h.id, x: h.x, y: h.y, z: h.z, dx, dz });
    } else if (roll(m, dx, dz)) {
      m.slide = 0;
      m.duck = 9;
      h.thrown = 0;
      r.tell({ e: 'roll', by: h.id, x: h.x, y: h.y, z: h.z, dx: m.dx, dz: m.dz });
    }
    return;
  }
  if (m.dashes > 0 || m.charges < 1) return;
  Object.assign(m, { charges: m.charges - 1, dash: DASH, dashes: 1, dx, dz, act: null, safe: Math.max(m.safe, DASH_SAFE), duck: 9, sprung: true });
  Object.assign(h, { thrown: 0, sure: 0, vx: dx * (b.dash / DASH), vy: 0, vz: dz * (b.dash / DASH) });
  r.dives.delete(h.id);
  r.tell({ e: 'dash', by: h.id, x: h.x, y: h.y, z: h.z, dx, dz });
}

/* ------------------------------------------------------------ over an edge */

function climb(r: Realm, h: Hero, l: Ledge | null, b: Burden): boolean {
  if (!l) return false;
  const { m } = h;
  const long = Math.max(QUICKEST, b.climb * Math.min(1, 0.4 + (0.6 * l.rise) / b.hold));
  m.climb = { t: 0, long, from: { x: h.x, y: h.y, z: h.z }, to: { x: l.x, y: l.y, z: l.z } };
  Object.assign(m, { want: 9, dash: 0, roll: 0, slide: 0, plunge: null, act: null });
  Object.assign(h, { vx: 0, vy: 0, vz: 0, wx: 0, wz: 0, thrown: 0, sure: 0, grounded: false, wy: undefined, yaw: Math.atan2(l.sz, l.sx) });
  r.tell({ e: 'climb', by: h.id, x: h.x, y: h.y, z: h.z, tx: l.x, ty: l.y, tz: l.z, long });
  return true;
}
/** A chain pulls somebody up to `to`: straight up first, and over there at the end. */
export function pullUp(r: Realm, h: Hero, to: Spot): void {
  onChain(h, to);
  r.tell({ e: 'launch', by: h.id, from: -1, x: h.x, y: h.y, z: h.z, how: 'chain' });
}
/** Both hands on it. Without a word: for friends the word has come already. */
export function onChain(h: Hero, to: Spot): void {
  const { m } = h;
  letGo(h);
  const long = Math.max(0.5, Math.hypot(to.x - h.x, to.y - h.y, to.z - h.z) / HAUL);
  m.climb = { t: 0, long, from: { x: h.x, y: h.y, z: h.z }, to: { x: to.x, y: to.y, z: to.z }, chain: true };
  Object.assign(m, { roll: 0, act: null, want: 9 });
  Object.assign(h, { vx: 0, vy: 0, vz: 0, thrown: 0, sure: 0, grounded: false });
}

/** Hands take hold of an edge by themselves, when somebody wants to get there and will not get there without them. */
function grab(r: Realm, h: Hero, inp: Input, x: number, z: number, len: number, b: Burden): void {
  const { m } = h;
  if (m.loose > 0 || m.plunge !== null || m.roll > 0 || h.sure || r.dives.has(h.id)) return;
  const key = inp.climb;
  if (h.grounded) {
    // On its feet nobody climbs by accident.
    if (m.slide > 0 || !(key || inp.climbs === 'always') || len < 0.3 || m.act) return;
    climb(r, h, ledgeAt(r.place, h, b.hold, x / len, z / len, 0.75, 0.14), b);
    return;
  }
  // Over a pit everybody wants to hold on to something.
  const falls = kindAt(r.place, h.x, h.z) === PIT;
  if (!key && inp.climbs !== 'always' && ((!m.sprung && !falls) || (inp.climbs === 'hold' && !inp.held))) return;
  // Who swings a weapon has no hand free.
  if (m.act && !key && !falls) return;
  const wants = len > 0.15;
  const [tx, tz] = wants ? [x / len, z / len] : toward(h);
  if (!tx && !tz && !key) return;
  const l = ledgeAt(r.place, h, b.hold, tx, tz, wants ? 0.5 : 0.6, falls ? STRETCH : HAND);
  if (!l) return;
  // The jump itself goes over it.
  if (!key && h.vy > 0 && m.dash <= 0 && h.vy ** 2 / (2 * r.g) + LOW - 0.1 >= l.rise) return;
  climb(r, h, l, b);
}

/** While the hands have an edge or a chain: one can always let go. */
function hanging(r: Realm, h: Hero, inp: Input, x: number, z: number, len: number): void {
  const { m } = h;
  const c = m.climb!;
  const u = c.t / c.long;
  const [sx, sz] = [Math.cos(h.yaw), Math.sin(h.yaw)];
  const into = len > 0.15 ? (x * sx + z * sz) / len : 1;
  if (m.want <= EARLY) {
    m.want = 9;
    if (!c.chain && u > NEARLY && into > -0.3) return void (atop(h), leap(r, h, jumpSpeed(22) * r.lift));
    letGo(h);
    const fast = PLANS[h.cls].speed * 1.15;
    if (into < -0.3) return kick(r, h, { nx: -sx, nz: -sz, far: 0.05 }, x, z);
    [h.vx, h.vz] = [x * fast, z * fast];
    return leap(r, h, jumpSpeed(22) * r.lift);
  }
  if (m.duck <= DUCK) {
    if (!c.chain && u > NEARLY && into > -0.3) return atop(h);
    if (m.charges < 1) return;
    letGo(h);
    // Away from it: into the rock there is no way.
    if (into > 0.2) m.dashes = 1;
    else m.dashes = 0;
    return;
  }
  // A blow near the end: the hero is on top at once.
  if (!c.chain && u > NEARLY && (m.hit <= 0.2 || (inp.heavy && h.cool.heavy <= 0) || (inp.special && h.cool.special <= 0))) atop(h);
}

/** Up there, on both feet, and on with what is left of the speed. */
function atop(h: Hero): void {
  const { m } = h;
  const c = m.climb!;
  Object.assign(h, { x: c.to.x, y: c.to.y, z: c.to.z, vy: 0, grounded: true });
  m.climb = null;
  footed(m);
  m.air = 0;
  flows(h);
}
/** Takes a body along on its way up. False when it does not climb. */
export function climbing(h: Hero): boolean {
  const { m } = h;
  const c = m.climb;
  if (!c) return false;
  const u = c.t / c.long;
  const [px, py, pz] = [h.x, h.y, h.z];
  const split = c.chain ? 0.86 : UPWARD;
  const up = Math.min(1, u / split);
  const y = c.chain ? up * up * (3 - 2 * up) : 1 - (1 - up) ** 1.6;
  const from = c.chain ? split : 0.42;
  const on = Math.max(0, (u - from) / (1 - from));
  const over = on * on * (3 - 2 * on);
  // First close to the wall: from where it was seen no arm would reach the edge.
  const far = Math.hypot(c.to.x - c.from.x, c.to.z - c.from.z);
  const near = c.chain || far < 0.01 ? 0 : Math.max(0, far - BEHIND - h.r - 0.06) / far;
  const close = Math.min(1, u / 0.3);
  const k = near * close * (2 - close) + (1 - near) * over;
  h.x = c.from.x + (c.to.x - c.from.x) * k;
  h.y = c.from.y + (c.to.y + 0.02 - c.from.y) * y;
  h.z = c.from.z + (c.to.z - c.from.z) * k;
  h.grounded = false;
  if (c.t >= c.long) {
    const [sx, sz] = [Math.cos(h.yaw), Math.sin(h.yaw)];
    atop(h);
    // On with the wish, or to a stand.
    const go = Math.max(0, h.wx * sx + h.wz * sz) * 0.85;
    [h.vx, h.vz] = [sx * go, sz * go];
  } else [h.vx, h.vy, h.vz] = [(h.x - px) * 60, (h.y - py) * 60, (h.z - pz) * 60];
  return true;
}

/* ------------------------------------------------------------ how fast, and where to */

/** Moves of their own have the hero in hand: then the wish only leans a little on it. False: on foot as always. */
export function carried(r: Realm, h: Hero, x: number, z: number, len: number, dt: number): boolean {
  const { m } = h;
  const b = burdenOf(h);
  h.wy = undefined;
  if (m.climb) {
    // Remembered for the moment in which it stands on top.
    const fast = PLANS[h.cls].speed * b.speed;
    [h.wx, h.wz] = [x * fast, z * fast];
    return true;
  }
  if (m.dash > 0) {
    const v = b.dash / DASH;
    // Along a wall it goes on as fast as the wall lets it.
    const into = h.vx * m.dx + h.vz * m.dz;
    if (into < v * 0.25 && m.dash < DASH - 0.02) {
      m.dash = 1e-6;
      return false;
    }
    Object.assign(h, { vx: m.dx * v, vy: 0, vz: m.dz * v, wx: m.dx * v, wz: m.dz * v, wy: 0 });
    return true;
  }
  if (m.plunge !== null) {
    const poised = m.fell < POISED;
    h.wy = poised ? 0 : -PLUNGE;
    h.vy = poised ? 0 : -PLUNGE;
    const v = poised ? 3 : 5;
    [h.wx, h.wz] = [x * v, z * v];
    [h.vx, h.vz] = [h.wx, h.wz];
    return true;
  }
  if (m.slide > 0) {
    if (len > 0.3) {
      // Leans into the wish. Against it one brakes.
      const [ox, oz] = [m.dx, m.dz];
      const k = Math.min(1, dt * 3.2);
      const [nx, nz] = [ox + (x / len) * k, oz + (z / len) * k];
      const l = Math.hypot(nx, nz);
      if (l > 0.2) [m.dx, m.dz] = [nx / l, nz / l];
      if ((x * ox + z * oz) / len < -0.6 && m.slide > 0.25) m.slide = 0;
    }
    m.flat = h.grounded && downhill(r.place, h, m.dx, m.dz) ? 0 : m.flat + dt;
    if (m.flat > FLAT || !h.grounded) m.slide = 0;
    if (m.slide > 0) {
      const v = Math.min(SLIDE_FAST, SLIDE + m.slide * 9) * (m.flat > 0 ? 1 - (0.45 * m.flat) / FLAT : 1) * r.mired(h);
      Object.assign(h, { vx: m.dx * v, vz: m.dz * v, wx: m.dx * v, wz: m.dz * v });
      return true;
    }
  }
  if (m.roll > 0) {
    const v = rollSpeed(m);
    [h.wx, h.wz] = [m.dx * v, m.dz * v];
    if (h.stun <= 0 && h.thrown <= 0) [h.vx, h.vz] = [h.wx, h.wz];
    return true;
  }
  return false;
}
/** Right after a kick the wish to go into the wall is a finger that is still on the key, and nothing else. */
export function awayFromWall(h: Hero): void {
  const { m } = h;
  if (m.kicked >= KICK_AWAY) return;
  const into = h.wx * m.kx + h.wz * m.kz;
  if (into < 0) [h.wx, h.wz] = [h.wx - into * m.kx, h.wz - into * m.kz];
  // With nothing left of it the speed stays as it is.
  if (Math.hypot(h.wx, h.wz) < 0.5) h.wx = h.wz = 0;
}
/** Times the speed of the feet: what one wears. */
export const pace = (h: Hero): number => burdenOf(h).speed;
