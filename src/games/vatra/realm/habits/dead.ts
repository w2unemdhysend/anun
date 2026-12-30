import { omen } from '../../enemies/omens';
import { prime } from '../../combat/ails';
import { openAt } from '../../world/ground';
import type { Place, Spot } from '../../world/plan';
import { FOES, isBoss, type Blow } from '../kinds';
import type { Realm } from '../realm';
import type { Foe, Hero } from '../types';
import { apart, aside, begin, litter, looks, pack, plain, strikes, towards, tread, wrap, type Habit } from './common';

/* Those who were soldiers, sailors and servants once. */

/** Metres between two of them in a row, and how far in front of the hero it stops. */
const GAP = 1.3;
const LINE = 3.3;
/** How much of the shield one blow takes, seconds until it is up again, and what gets through while it is up. */
const SPLITS = { heavy: 0.5, light: 0.13, soft: 0.035 } as const;
const DOWN = 3.6;
const THROUGH = 0.15;
const COVER = 1.15;
/** Whose place in the row is where: seen from the middle of the pack, side by side, facing the hero. */
interface Stand { row: boolean; ux: number; uz: number; back: number; i: number }
const places = new WeakMap<Foe, Stand>();
function line(r: Realm, f: Foe, h: Hero, to: Stand): void {
  const all = pack(r, f, 9);
  to.row = all.length > 1;
  if (!to.row) return;
  let [cx, cz] = [0, 0];
  for (const o of all) [cx, cz] = [cx + o.x / all.length, cz + o.z / all.length];
  const far = Math.hypot(h.x - cx, h.z - cz) || 1;
  [to.ux, to.uz] = [(h.x - cx) / far, (h.z - cz) / far];
  // Whoever stands farthest to one side takes the place on that side, so nobody walks through the row.
  const own = (o: Foe): number => (o.x - cx) * -to.uz + (o.z - cz) * to.ux + o.id * 1e-4;
  const at = own(f);
  to.i = -(all.length - 1) / 2;
  for (const o of all) if (own(o) < at) to.i++;
  to.back = Math.max(LINE, far - 1.6);
}
const lancer: Habit = {
  turns: [0.36, 0.42],
  lead: 1.1,
  picks(r, f, h, d) {
    const [thrust, run] = FOES.lancer.blows as [Blow, Blow];
    const near = d < thrust.near + h.r;
    if (aside(f, h.x, h.z) > (near ? 0.24 : 0.3) || (!near && (f.q > 0 || d < 5 || d > run.near))) return -1;
    const busy = pack(r, f, 9).filter((o) => o !== f && strikes(o)).length;
    if (busy >= 2) return -1;
    if (near) return 0;
    if (busy || !plain(r.place, f.x, f.y, f.z, h.x, h.z)) return -1;
    f.q = 6 + r.rnd() * 3;
    return 1;
  },
  goes(r, f, h, d) {
    if (d > 16) return false;
    let at = places.get(f);
    if (!at) places.set(f, (at = { row: false, ux: 0, uz: 0, back: 0, i: 0 }));
    // Where in the row it stands is worked out eight times a second.
    if ((r.beat + f.id) % 8 === 0) line(r, f, h, at);
    if (!at.row) return false;
    return towards(r, f, h.x - at.ux * at.back - at.uz * at.i * GAP, h.z - at.uz * at.back + at.ux * at.i * GAP, f.speed);
  },
  waits: (r) => 0.25 + r.rnd() * 0.9,
  always(_r, f, _h, _d, dt) {
    if (f.guard < 0 && (f.guard += dt) >= 0) f.guard = 1;
  },
  shell(f, front, o) {
    // The thrust opens it, and so does the moment after.
    if (f.guard <= 0 || f.act === 'hit' || f.act === 'rest' || f.act === 'dash' || front > COVER) return 1;
    f.guard -= o.soft ? SPLITS.soft : o.heavy ? SPLITS.heavy : SPLITS.light;
    return THROUGH;
  },
};
/** The shield hangs down: a moment in which it can do nothing about it. */
export function opened(f: Foe): void {
  f.guard = -DOWN;
  f.stun = Math.max(f.stun, 1);
}

/** Seconds in which the anchor is out, and how far a chain reaches before it meets stone. */
const OUT = 0.6;
const WET = 3;
export function chainOf(p: Place, f: Spot & { yaw: number }, far: number): number {
  let t = 1;
  while (t < far && openAt(p, f.x + Math.cos(f.yaw) * t, f.y + 0.9, f.z + Math.sin(f.yaw) * t)) t += 0.4;
  return Math.min(far, t);
}
const drowned: Habit = {
  always(r, f, _h, d) {
    if ((r.beat + f.id * 7) % 30) return;
    // Everything around it drips.
    for (const o of r.near(f.x, f.z, WET)) prime(o.ail, 'wet', 1.5);
    if (f.k <= 0 && d < 14 && !r.zones.some((z) => z.kind === 'water' && apart(z, f) < 1.4)) {
      f.k = 2.6;
      litter(r, f, 'water', 1.5, 7, 0);
    }
  },
  picks(r, f, h, d) {
    const [swing, anchor] = FOES.drowned.blows as [Blow, Blow];
    if (d < swing.near + f.r + h.r - 0.4) return 0;
    if (f.q > 0 || d < 3.6 || d > anchor.near || !looks(r, f, h)) return -1;
    f.q = 6 + r.rnd() * 2;
    return 1;
  },
  falls(_r, f, _h, b) {
    f.n = 0;
    return b.does === 'anchor';
  },
  hits(r, f, _h, b) {
    if (b.does !== 'anchor' || f.met.length) return;
    // It flies out in the first half and is pulled back in the second.
    const far = Math.min(1, f.t / (f.long * OUT)) * chainOf(r.place, f, b.reach);
    const [c, s] = [Math.cos(f.yaw), Math.sin(f.yaw)];
    for (const h of r.heroes) {
      const [dx, dz] = [h.x - f.x, h.z - f.z];
      const u = dx * c + dz * s;
      if (h.down || h.gone || u < 0.6 || u > far + h.r || Math.abs(dx * s - dz * c) > b.half + h.r || Math.abs(h.y - f.y) > 1.3) continue;
      if (!r.hurt(h, f.dmg * b.dmg, 0, 0, 0, 0, f)) continue;
      f.met.push(h.id);
      // To the length of an arm. The ground holds back whoever slides on it.
      const d = Math.hypot(dx, dz) || 1;
      const v = Math.max(0, d - 2 + 1.9) / 0.47;
      if (d > 2.4) r.shoved(h, (-dx / d) * v * h.mass, 0, (-dz / d) * v * h.mass);
      f.n = 1;
      return;
    }
  },
  over(r, f, h, b) {
    if (b.does !== 'anchor' || !f.n) return false;
    f.n = 0;
    // And there the blow waits already.
    begin(r, f, h, 0, 1, 0.6);
    return true;
  },
};

/** Metres behind the others, seconds between two blessings and two callings, and how much of the health a shield is worth. */
const BEHIND = 3.6;
const BLESS = 7;
const RAISES = 5;
const VEIL = 0.3;
const HEALS = 0.08;
const own = (r: Realm, f: Foe, far: number): Foe[] => r.foes.filter((o) => (o.x - f.x) ** 2 + (o.z - f.z) ** 2 < far * far && o !== f && o.hp > 0 && o.act !== 'sleep' && o.act !== 'dive' && o.kind !== 'censer' && o.kind !== 'dummy' && !isBoss(o.kind) && Math.abs(o.y - f.y) < 3);
const censer: Habit = {
  picks(r, f, h, d) {
    if (d < 2.2 + h.r) return 1;
    if (d > 24) return -1;
    if (f.q <= 0) {
      if (own(r, f, FOES.censer.blows[2]!.reach).some((o) => o.veil <= 0)) {
        f.q = BLESS;
        return 2;
      }
      f.q = 0.6;
    }
    if (f.k > 0) return -1;
    f.k = 0.7;
    if (r.awake() >= r.most || r.foes.some((o) => o.raised === f.id && o.hp > 0) || !grave(r, f)) return -1;
    f.k = RAISES;
    return 0;
  },
  goes(r, f, h, d) {
    // The others are asked for now and then only.
    if ((r.beat + f.id) % 20 === 0) {
      const all = own(r, f, 15).filter((o) => apart(o, h) < 16);
      if (!all.length) {
        f.to = null;
        return false;
      }
      let [cx, cz] = [0, 0];
      for (const o of all) [cx, cz] = [cx + o.x / all.length, cz + o.z / all.length];
      const l = Math.hypot(cx - h.x, cz - h.z) || 1;
      const far = Math.max(7, l + BEHIND);
      f.to = { x: h.x + ((cx - h.x) / l) * far, y: f.y, z: h.z + ((cz - h.z) / l) * far };
    }
    if (d < 5 || !f.to) return false;
    return towards(r, f, f.to.x, f.to.z, f.speed);
  },
  falls(r, f, _h, b) {
    if (b.does === 'mend') {
      for (const o of own(r, f, b.reach)) {
        o.veil = Math.max(o.veil, o.max * VEIL);
        o.veiler = f.id;
        o.hp = Math.min(o.max, o.hp + o.max * HEALS);
      }
      r.tell({ e: 'nova', x: f.x, y: f.y, z: f.z, r: b.reach, how: 'light', by: -1 });
      return true;
    }
    if (b.does !== 'call') return false;
    const at = grave(r, f);
    if (!at) return true;
    r.graves.splice(r.graves.indexOf(at), 1);
    const o = r.spawn('bones', at.x, at.y, at.z);
    if (!o) return true;
    Object.assign(o, { act: 'rise', long: 1.1, room: f.room, raised: f.id, target: f.target });
    r.tell({ e: 'nova', x: at.x, y: at.y, z: at.z, r: 2.2, how: 'light', by: -1 });
    return true;
  },
  waits: (r) => r.rnd() * 0.5,
  dies(r, f) {
    for (const o of r.foes) if (o.veiler === f.id) Object.assign(o, { veil: 0, veiler: -1 });
  },
};
/** The last one who fell near enough to be called back. */
function grave(r: Realm, f: Foe): Spot | null {
  for (let i = r.graves.length - 1; i >= 0; i--) if (apart(r.graves[i]!, f) < 15 && Math.abs(r.graves[i]!.y - f.y) < 3) return r.graves[i]!;
  return null;
}

/** Seconds of the second slash and of the whirl after it, how likely it steps aside, and how often. */
const SECOND = 0.24;
const THIRD = 0.44;
const LIGHT_FEET = 0.4;
const dancer: Habit = {
  turns: [1.6, 2.4],
  always(r, f, h, d) {
    // Somebody in front of it lifts an arm. Once for every blow of theirs.
    if (f.k > 0 || (f.act !== 'walk' && !(f.act === 'rest' && f.mode !== 1)) || d > 4 || !h.m.act || h.m.act.done || f.met[0] === h.swing) return;
    f.met = [h.swing];
    if (aside(f, h.x, h.z) > 0.9 || Math.abs(wrap(Math.atan2(f.z - h.z, f.x - h.x) - h.yaw)) > 0.7 || r.rnd() > LIGHT_FEET) return;
    f.side = r.rnd() < 0.5 ? -1 : 1;
    f.k = 2.4;
    begin(r, f, h, 3);
    return true;
  },
  picks(r, f, h, d) {
    f.n = 0;
    const [slash, , run] = FOES.dancer.blows as [Blow, Blow, Blow];
    if (d < slash.near + f.r + h.r - 0.3) return 0;
    if (f.q > 0 || d < 4 || d > run.near || !plain(r.place, f.x, f.y, f.z, h.x, h.z)) return -1;
    f.q = 4.5 + r.rnd() * 2;
    return 2;
  },
  winds(r, f, h, b, d) {
    // It goes along with whoever steps back.
    if (b.does === 'swing' && d > 1.5) tread(r, f, (h.x - f.x) / d, (h.z - f.z) / d, f.speed * 0.75);
  },
  falls(r, f, h, b) {
    if (b.does !== 'step') return false;
    const a = Math.atan2(h.z - f.z, h.x - f.x) + (Math.PI / 2) * f.side;
    [f.tx, f.tz] = [Math.cos(a), Math.sin(a)];
    if (tread(r, f, f.tx, f.tz, b.fast!)) [f.vx, f.vz] = [f.wx, f.wz];
    return true;
  },
  hits(r, f, _h, b) {
    if (b.does === 'step') tread(r, f, f.tx, f.tz, b.fast!);
  },
  over(r, f, h, b) {
    if (f.mode > 1 || b.does !== 'swing') return false;
    if (f.mode === 1 || h.down || apart(f, h) > 4.4) return false;
    f.side = f.n ? 1 : -1;
    f.n++;
    begin(r, f, h, f.n > 1 ? 1 : 0, 1, f.n > 1 ? THIRD : SECOND);
    return true;
  },
  waits: (r) => r.rnd() * 0.4,
};

/** Seconds between two strokes on the bell, between two rounds of them, and between two callings. */
const STROKE = 0.8;
const RINGS = 5;
const CALLS = 11;
const ringer: Habit = {
  turns: [0.17, 0.24],
  picks(r, f, h, d) {
    const [swing, bell, all] = FOES.ringer.blows as [Blow, Blow, Blow];
    if (d < swing.near + f.r + h.r - 0.4 && aside(f, h.x, h.z) < 0.9) return 0;
    if (f.k <= 0) {
      f.k = 1;
      if (d < all.near && r.near(f.x, f.z, all.reach).filter((o) => o !== f && o.act !== 'sleep' && o.kind !== 'dummy' && o.haste <= 0).length > 1) {
        f.k = CALLS;
        return 2;
      }
    }
    if (f.q > 0 || d > bell.near || Math.abs(h.y - f.y) > 1.6) return -1;
    f.q = RINGS + r.rnd() * 2;
    return 1;
  },
  falls(_r, f, _h, b) {
    f.n = 0;
    return b.does === 'wave';
  },
  hits(r, f, _h, b) {
    if (b.does !== 'wave' || f.n >= b.many! || f.t < f.n * STROKE) return;
    f.n++;
    r.tell({ e: 'nova', x: f.x, y: f.y + 1, z: f.z, r: 2.4, how: 'force', by: -1 });
    omen(r, f, { shape: 'wave', r: b.reach, long: 0.05, fast: b.fast!, dmg: f.dmg * b.dmg, push: b.push, up: b.up, hue: 'force', by: f.id });
  },
  // All its iron is in front.
  shell: (_f, front) => (front > 1.9 ? 1.6 : 1),
};
export const dead = { lancer, drowned, censer, dancer, ringer };
