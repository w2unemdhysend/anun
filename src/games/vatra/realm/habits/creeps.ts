import { ground } from '../../alchemy/surfaces';
import { omen } from '../../enemies/omens';
import { floorAt, kindAt } from '../../world/ground';
import { PIT } from '../../world/plan';
import { FOES } from '../kinds';
import { arrives, change, circle, fan, litter, looks, plain, strikes, tread, vanish, type Habit } from './common';

/* Those who creep, fly or float. */

/** How high it circles, how low it comes, and where it rests: metres over the ground. */
const HIGH = 2.65;
const LOW = 0.45;
const TIRED = 0.95;
/** So many may come down at one hero at once. */
const SWOOPS = 2;
const bat: Habit = {
  turns: [1.2, 2],
  ahead: true,
  stands: 4,
  always(r, f, h, d) {
    const t = f.t / Math.max(0.01, f.long);
    let high = HIGH + 0.22 * Math.sin(r.time * 2.3 + f.id);
    if (f.act === 'wind') high = HIGH + 0.25 * t;
    else if (f.act === 'dash') high = LOW + (HIGH - LOW) * (2 * t - 1) ** 2;
    else if (f.act === 'rest') high = t < 0.8 ? TIRED : HIGH;
    // Tired it flutters near whoever it is after: that is when one gets it.
    if (f.act === 'rest' && t < 0.8 && d > 2.2) [f.wx, f.wz] = [((h.x - f.x) / d) * 3.2, ((h.z - f.z) / d) * 3.2];
    // Over a pit it keeps to the height of whoever it is after.
    const floor = floorAt(r.place, f.x, f.z);
    const under = kindAt(r.place, f.x, f.z) === PIT || !Number.isFinite(floor) ? h.safe.y : d < 9 && f.act === 'dash' ? Math.max(floor, h.safe.y) : floor;
    f.wy = Math.max(-15, Math.min(15, (under + high - f.y) * (f.act === 'dash' ? 16 : 4)));
  },
  picks(r, f, h, d) {
    // From right above it comes down as well, when nobody lets it get away.
    if (f.q > 0 || d < (f.q < -1 ? 0.6 : 3) || d > FOES.bat.blows[0]!.near || f.y < h.y + 1.6 || !looks(r, f, h)) return -1;
    return r.kin('bat').filter((o) => o !== f && o.target === f.target && strikes(o)).length >= SWOOPS ? -1 : 0;
  },
  goes: (r, f, h, d) => d < 11 && (f.q > -0.6 || d < 6) && looks(r, f, h) && circle(r, f, h, d, 6.6 - (f.id % 3) * 0.6, f.speed * 0.85),
  waits(r, f) {
    f.q = 0.8 + r.rnd() * 1.6;
    return 0;
  },
};

/** Seconds between two threads, and how far away it waits for somebody to stick in one. */
const THREADS = 4;
const spider: Habit = {
  turns: [1.3, 2],
  stands: 3,
  picks(r, f, h, d) {
    const stuck = r.mired(h) < 1;
    if ((stuck || d < 3.2) && d > 1.6 && d < FOES.spider.blows[0]!.near && plain(r.place, f.x, f.y, f.z, h.x, h.z)) return 0;
    if (stuck || f.q > 0 || d > FOES.spider.blows[1]!.near || d < 3 || !looks(r, f, h)) return d < 1.9 ? 0 : -1;
    f.q = THREADS + r.rnd() * 1.5;
    return 1;
  },
  // Who sticks is run down. Everybody else is waited for.
  goes: (r, f, h, d) => f.q > 0.6 && r.mired(h) === 1 && d < 9 && looks(r, f, h) && circle(r, f, h, d, 6.8, f.speed * 0.6),
  waits: (r) => r.rnd() * 0.3,
};

/** Part of its ring and of its harm that is left when somebody else has burst it. */
const EARLY = 0.6;
const puff: Habit = {
  turns: [1, 0.5],
  picks: (_r, f, h, d) => (d < FOES.puff.blows[0]!.near + h.r && Math.abs(h.y - f.y) < 1.6 ? 0 : -1),
  falls(r, f, _h, b) {
    // Its own end: everybody around has part in it, the other dead as well.
    f.n = 1;
    r.tell({ e: 'boom', x: f.x, y: f.y + 0.6, z: f.z, r: b.reach, how: 'spore', by: -1 });
    for (const o of r.heroes) {
      const [dx, dz] = [o.x - f.x, o.z - f.z];
      const d = Math.hypot(dx, dz) || 0.01;
      if (!o.down && d < b.reach + o.r * 0.5 && Math.abs(o.y - f.y) < 1.8) r.hurt(o, f.dmg * b.dmg, dx / d, dz / d, b.push, b.up, f);
    }
    for (const o of r.near(f.x, f.z, b.reach)) {
      if (o === f || Math.abs(o.y - f.y) > 2) continue;
      const d = Math.hypot(o.x - f.x, o.z - f.z) || 0.01;
      r.harm(o, f.dmg * 1.1, r.hero(f.by) ?? null, { dx: (o.x - f.x) / d, dz: (o.z - f.z) / d, push: 200, up: 60, how: 'splat' });
    }
    r.smash(f.x, f.y, f.z, b.reach);
    r.zone({ x: f.x, y: f.y, z: f.z }, 'spore', b.reach * 0.92, 5.5, 8, 0, -1);
    r.harm(f, 1e9, null, { how: 'burn' });
    return true;
  },
  dies(r, f, by) {
    // Fire on it sets off its spores as well.
    if (f.burning > 0) r.after(0.7, () => ground(r, 'fire', f, 1.4, by, 0.6));
    if (f.n) return;
    const b = FOES.puff.blows[0]!;
    omen(r, f, { r: b.reach * EARLY, long: 0.55, dmg: f.dmg * 0.5, push: 140, up: 60, hue: 'spore', leaves: 'spore', by: -1 });
  },
};

/** Seconds until it leaves another cold light behind, and until it can go away again. */
const LEAVES = 1.25;
const AWAY = 3.6;
const wisp: Habit = {
  turns: [1.6, 2.4],
  always(r, f, _h, d) {
    if (f.k > 0 || f.act !== 'walk' || d > 13) return;
    f.k = LEAVES;
    litter(r, f, 'cold', 0.75, 3.4, 7);
  },
  picks(r, f, h, d) {
    if (d < FOES.wisp.blows[1]!.near && f.q <= 0) return vanish(r, f, h, 5.5, 8, 1);
    return d < FOES.wisp.blows[0]!.near && looks(r, f, h) ? 0 : -1;
  },
  goes: (r, f, h, d) => d < 11 && looks(r, f, h) && circle(r, f, h, d, 7.4, f.speed * 0.75),
  falls(_r, f, h, b) {
    if (b.does === 'blink') arrives(f, h, AWAY);
    return b.does === 'blink';
  },
  waits: (r) => 0.3 + r.rnd() * 0.8,
};
/** Seconds between two dives, how long it is under the ground at the most, and how long the ring is seen before it comes up. */
const DIVES = 8;
const UNDER = 3;
const COMES = 0.75;
const serpent: Habit = {
  turns: [0.7, 0.8],
  picks(r, f, h, d) {
    const [bite, spit, coil] = FOES.serpent.blows;
    if (f.q <= 0 && d < 20 && (d > 6 || r.rnd() < 0.3) && Math.abs(h.y - f.y) < 1.4 && (d < 7 || plain(r.place, f.x, f.y, f.z, h.x, h.z))) {
      f.q = DIVES + r.rnd() * 3;
      return 3;
    }
    if (d < coil!.near + h.r && r.rnd() < 0.5) return 2;
    if (d < bite!.near && Math.abs(h.y - f.y) < 1.2 && plain(r.place, f.x, f.y, f.z, h.x, h.z)) return 0;
    if (f.k > 0 || d > spit!.near || !looks(r, f, h)) return -1;
    f.k = 3;
    return 1;
  },
  falls(r, f, h, b) {
    if (b.does === 'shoot') {
      fan(r, f, h, b, 'venom', 14, 0.52, 1.9);
      return true;
    }
    if (b.does !== 'dive') return false;
    change(f, 'dive', UNDER);
    f.n = 0;
    r.tell({ e: 'boom', x: f.x, y: f.y + 0.2, z: f.z, r: 1.6, how: 'slam', by: -1 });
    return true;
  },
  always(r, f, h, d) {
    if (f.act !== 'dive') return;
    const b = FOES.serpent.blows[3]!;
    if (f.n) {
      // It has been heard: there it comes up.
      if (f.t < f.long) return true;
      change(f, 'hit', b.hit);
      f.met = [];
      r.tell({ e: 'nova', x: f.x, y: f.y, z: f.z, r: b.reach + 1, how: 'slam', by: -1 });
      return true;
    }
    if (f.t < UNDER && d > 0.9) {
      const [x, z] = [(h.x - f.x) / d, (h.z - f.z) / d];
      f.yaw = Math.atan2(z, x);
      const v = Math.min(b.fast!, Math.max(2, d * 5));
      if (tread(r, f, x, z, v)) return true;
      const to = r.trail.next(f.x, f.z);
      const l = to ? Math.hypot(to.x - f.x, to.z - f.z) || 1 : 1;
      if (to && tread(r, f, (to.x - f.x) / l, (to.z - f.z) / l, v)) return true;
    }
    f.n = 1;
    change(f, 'dive', COMES);
    [f.vx, f.vz] = [0, 0];
    omen(r, f, { r: b.reach, long: COMES, dmg: f.dmg * b.dmg, push: b.push, up: b.up, hue: 'force', by: f.id });
    return true;
  },
  waits: (r) => r.rnd() * 0.4,
};
export const creeps = { spider, serpent, bat, wisp, puff };
