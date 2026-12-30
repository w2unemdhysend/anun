import { wallAt } from '../../world/ground';
import { FOES, type Blow } from '../kinds';
import type { Realm } from '../realm';
import type { Foe, Hero } from '../types';
import { aside, change, circle, litter, looks, pack, plain, strikes, tread, turnTo, wrap, type Habit } from './common';

/* Those who run on four feet, and one that rolls. */

/** Metres at which a pack circles, how many of it may attack at once, and seconds between two howls. */
const RING = 5.4;
const TWO = 2;
const HOWLS = 13;
const hound: Habit = {
  turns: [1.5, 3],
  ahead: true,
  stands: 1.5,
  picks(r, f, h, d) {
    if (f.q > 0 && d > 2.4) return -1;
    const all = pack(r, f, 18);
    if (f.q <= 0 && f.k <= 0 && all.length > 2 && d > 4 && d < 15 && looks(r, f, h) && !all.some((o) => o.haste > 0 || (o.act === 'wind' && o.mode === 2))) {
      for (const o of all) o.k = HOWLS;
      return 2;
    }
    const busy = all.filter((o) => o !== f && o.mode < 2 && strikes(o));
    if (busy.length >= TWO) {
      // Two are at it: the others go on circling.
      f.q = Math.max(f.q, 0.3);
      return -1;
    }
    // The second one comes from another side.
    if (busy[0] && all.length > 2 && Math.abs(wrap(Math.atan2(f.z - h.z, f.x - h.x) - Math.atan2(busy[0].z - h.z, busy[0].x - h.x))) < 1.2) return -1;
    const [leap, bite] = FOES.hound.blows as [Blow, Blow];
    if (d < bite.near + f.r + h.r - 0.4) return 1;
    return d > 2 && d < leap.near && plain(r.place, f.x, f.y, f.z, h.x, h.z) ? 0 : -1;
  },
  // Whose turn it has been for a while runs straight there: nobody gets away by walking backwards.
  goes: (r, f, h, d) => d < 9 && (f.q > -0.6 || d < RING - 1) && looks(r, f, h) && circle(r, f, h, d, RING - 0.4 * (f.id % 3 ? 1 : 0), f.speed * (f.q > 0 ? 0.62 : 0.8)),
  waits(r, f) {
    // Those who have bitten let the others have their turn.
    f.q = (pack(r, f, 18).length > 2 ? 1.3 + r.rnd() * 1.6 : 0.5 + r.rnd() * 0.8) * (f.haste > 0 ? 0.6 : 1);
    if (r.rnd() < 0.4) f.side = -f.side;
    return 0;
  },
  dies(r, f) {
    // What glowed between its ribs. Not out of a wet coat.
    if (f.ail.wet <= 0 && f.ail.chilled <= 0) litter(r, f, 'fire', 0.75, 2.4, 9);
  },
};

/** How wide it curves around the hero, how near it comes for a thrust with its antlers, and how sharply it can turn at a gallop. */
const WIDE = 9;
const CLOSE = 3.4;
const CURVE = 2.1;
const stag: Habit = {
  steady: true,
  ahead: true,
  steers: true,
  stands: 3,
  lead: 0.7,
  past: 3.6,
  turns: [1, 1.1],
  picks(r, f, h, d) {
    // Once from near, and then away again. Whoever stays at its heels makes it turn round.
    const hunted = f.q < -1.2;
    if (d > 8.5 || hunted) f.n = 0;
    if (!f.n && d < CLOSE + 0.7 && aside(f, h.x, h.z) < (hunted ? 3.2 : 1.8)) {
      f.n = 1;
      f.q = Math.max(f.q, hunted ? 1.2 : 0);
      return 1;
    }
    if (f.q <= 0 && d > (hunted ? 4 : 6) && d < 17 && plain(r.place, f.x, f.y, f.z, h.x, h.z)) {
      f.q = 5 + r.rnd() * 2;
      return 0;
    }
    if (f.k > 0 || d < 7 || d > 21 || !looks(r, f, h)) return -1;
    f.k = 3.2 + r.rnd() * 1.6;
    return 2;
  },
  goes: rides,
  winds(r, f, h, b, d, dt) {
    // It throws from the gallop, and only stops to lower its antlers.
    if (b.does === 'shoot') rides(r, f, h, d, dt);
  },
  hits(r, f, h, b, dt) {
    if (b.does === 'shoot') rides(r, f, h, Math.hypot(h.x - f.x, h.z - f.z) || 1, dt);
  },
  waits: (r) => r.rnd() * 0.3,
  bumps(r, f) {
    f.stun = 0;
    r.jar(f, 60);
    if (f.broken <= 0) change(f, 'daze', 2.4);
    return true;
  },
};
/** Along wide curves, always forwards. */
function rides(r: Realm, f: Foe, h: Hero, d: number, dt: number): boolean {
  if (d > 24 || !looks(r, f, h)) return false;
  const to = Math.atan2(h.z - f.z, h.x - f.x);
  // Sideways at its distance, inwards from far away and outwards from near.
  let way = to + f.side * (Math.PI / 2 - Math.max(-1.1, Math.min(1.3, (d - (f.n ? WIDE : CLOSE)) / (f.n ? 5 : 3))));
  const free = (a: number): boolean => wallAt(r.place, f.x + Math.cos(a) * 3, f.z + Math.sin(a) * 3) > f.r + 0.2;
  if (!free(way)) {
    f.side = -f.side;
    way = to - f.side * -(Math.PI / 2);
    if (!free(way)) way = to;
  }
  turnTo(f, way, dt * CURVE * (d < 5 ? 1.6 : 1));
  if (tread(r, f, Math.cos(f.yaw), Math.sin(f.yaw), f.speed)) return true;
  f.side = -f.side;
  turnTo(f, to, dt * 5);
  return false;
}

/** So often it comes off a wall, and how straight it has to hit one to end on its back. */
const BOUNCES = 2;
const HEAD_ON = 0.86;
const ROLLED = 0.15;
const scarab: Habit = {
  steady: true,
  stands: 1.9,
  picks(r, f, h, d) {
    if (d < FOES.scarab.blows[1]!.near + f.r + h.r - 0.3) return 1;
    if (f.q > 0 || d < 3 || d > FOES.scarab.blows[0]!.near || !plain(r.place, f.x, f.y, f.z, h.x, h.z)) return -1;
    f.q = 4.5 + r.rnd() * 1.5;
    f.n = 0;
    return 0;
  },
  bumps(_r, f, e) {
    f.stun = 0;
    if (f.n >= BOUNCES || e.speed / FOES.scarab.blows[0]!.fast! > HEAD_ON) {
      change(f, 'daze', 2);
      return true;
    }
    f.n++;
    const [x, z] = [Math.cos(f.yaw), Math.sin(f.yaw)];
    const into = x * e.nx + z * e.nz;
    f.yaw = Math.atan2(z - 2 * into * e.nz, x - 2 * into * e.nx);
    // Off the wall it may hit the same one again.
    f.met = [];
    return true;
  },
  // Dizzy after a roll it stands there open.
  shell: (f, front) => (f.act === 'daze' ? 1.5 : f.act === 'dash' ? ROLLED : f.act !== 'rest' && front < 1.25 ? 0.45 : 1),
};
export const beasts = { hound, stag, scarab };
