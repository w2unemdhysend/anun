import { omen } from '../enemies/omens';
import { flight, throwAt, timeOf, type Speed } from '../physics/flight';
import { cellAt, floorAt, kindAt, openAt, vaultAt } from '../world/ground';
import { PIT, type Spot } from '../world/plan';
import type { Climb } from '../world/ways';
import { change, looks, plain, turnTo } from './habits/common';
import { FOES, flies, HEAVY, isBoss } from './kinds';
import type { Realm } from './realm';
import type { Foe, FoeKind, Hero } from './types';

/* What the dead do about somebody who stands where one cannot walk: light ones climb or jump, those with hands throw, the rest waits. */

/** Heavier than this, and no wall holds it. */
const LIGHT = 100;
/** Without hands: these throw nothing. The stag and the serpent have something of their own that reaches far. */
const HANDLESS: ReadonlySet<FoeKind> = new Set<FoeKind>(['crawler', 'hound', 'spider', 'puff', 'wisp', 'bat', 'scarab', 'stag', 'serpent', 'ogre', 'dummy']);
/** Up a wall in less time than others. */
const NIMBLE: ReadonlySet<FoeKind> = new Set<FoeKind>(['crawler', 'hound', 'stalker', 'spider', 'dancer']);
/** Seconds at the foot of a wall, before it goes on: from, and up to so much more. */
const WAIT = [0.8, 0.6] as const;
/** Seconds up a wall: the hold at its foot, and each metre. */
const [HOLD, METRE] = [0.35, 0.28];
/** This part of the time it goes straight up, then over the edge. */
const UPWARD = 0.78;
/** So far away from the foot of a wall it takes hold of it. */
const REACH = 1.1;
/** How far it may be from its way up the wall. Farther, and somebody has struck it off. */
const SLIPS = 0.35;
/** Seconds somebody is out of reach before the first rock, and between two. */
const [FIRST, ROCKS] = [2.2, 4.5];
const ROCK = { near: 24, reach: [1.3, 1.9], dmg: [0.55, 0.85], push: 260, up: 120, wind: 0.75, rest: 1 } as const;
/** No blow of its own: with this number the picture knows that a rock is on its way up. Three bits on the line, so 7 at most. */
export const THROW = 6;
/** Seconds until it looks again whether a rock gets there. */
const AGAIN = 0.6;
/** Those who only wait stand so far away from the wall, if they see somebody from there. */
const BACK = 4.5;
/** How far above an edge the top of a jump over a pit is. */
const ARC = 1.5;

interface Chase {
  /** The wall or the pit in front of it, as of the last look, and the one it is on now. */
  up: Climb | null;
  on: Climb | null;
  /** No way on foot leads to where the hero is. */
  cut: boolean;
  /** Seconds at the foot, seconds out of reach, seconds until the next rock. */
  wait: number;
  out: number;
  rock: number;
  throws: boolean;
  /** Where it should be on the wall. */
  x: number;
  y: number;
  z: number;
}
const chases = new WeakMap<Foe, Chase>();
const chaseOf = (r: Realm, f: Foe): Chase => {
  let c = chases.get(f);
  if (!c) chases.set(f, (c = { up: null, on: null, cut: false, wait: WAIT[0] + r.rnd() * WAIT[1], out: 0, rock: 0, throws: false, x: 0, y: 0, z: 0 }));
  return c;
};
const climbs = (f: Foe): boolean => f.mass <= LIGHT && !HEAVY.has(f.kind) && !isBoss(f.kind);
const far = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Where a hero stands, and for one who is in the air: where they come down. */
export function feetOf(r: Realm, h: Hero): Spot {
  if (h.m.climb) return h.m.climb.to;
  if (h.grounded) return h;
  const { land } = flight(r.place, h, h, r.g, 2);
  return kindAt(r.place, land.x, land.z) === PIT || !Number.isFinite(land.y) || land.y < -50 ? h.safe : land;
}

/** What it is in the middle of: on a wall, or with a rock in its hands. True: that was all for this step. */
export function chasing(r: Realm, f: Foe, h: Hero): boolean {
  const c = chases.get(f);
  if (f.act === 'climb') {
    if (!c?.on) return change(f, 'walk'), false;
    scales(f, c);
    return true;
  }
  if (!c?.throws) return false;
  if (f.act !== 'wind') {
    f.mode = 0;
    return (c.throws = false);
  }
  if (f.t < f.long * 0.7) {
    turnTo(f, Math.atan2(h.z - f.z, h.x - f.x), 0.06);
    [f.tx, f.ty, f.tz] = [h.x, h.y, h.z];
  }
  if (f.t < f.long) return true;
  c.throws = false;
  f.mode = 0;
  lob(r, f, h);
  change(f, 'rest', ROCK.rest);
  return true;
}

/** Straight up, then over the edge. */
function scales(f: Foe, c: Chase): void {
  const { foot, to } = c.on!;
  if (Math.hypot(f.x - c.x, f.y - c.y, f.z - c.z) > SLIPS) {
    c.on = null;
    return change(f, 'walk');
  }
  if (f.t >= f.long) {
    Object.assign(f, { x: to.x, y: to.y, z: to.z, vx: 0, vy: 0, vz: 0, grounded: true, rest: 0.3 });
    c.on = c.up = null;
    return change(f, 'walk');
  }
  const u = f.t / f.long;
  const over = Math.max(0, (u - UPWARD) / (1 - UPWARD));
  // Hand over hand: a little quicker and a little slower.
  const k = Math.min(1, u / UPWARD);
  const up = Math.min(1, Math.max(0, k - Math.sin(k * Math.PI * 6) * 0.025));
  [c.x, c.y, c.z] = [foot.x + (to.x - foot.x) * over, foot.y + (to.y + 0.02 - foot.y) * up, foot.z + (to.z - foot.z) * over];
  Object.assign(f, { x: c.x, y: c.y, z: c.z, vx: 0, vy: 0, vz: 0, wy: 0, grounded: false });
  turnTo(f, Math.atan2(to.z - foot.z, to.x - foot.x), 0.3);
}

/** Whether it takes up a rock now, instead of what it would do otherwise. */
export function throwsRock(r: Realm, f: Foe, h: Hero, d: number, dt: number): boolean {
  if (flies(f.kind)) return false;
  const c = chaseOf(r, f);
  if ((r.beat + f.id) % 12 === 0) sees(r, f, h, c);
  c.rock -= dt;
  c.out = c.cut ? c.out + dt : Math.max(0, c.out - dt * 3);
  if (HANDLESS.has(f.kind) || f.rest > 0 || c.rock > 0 || c.out < FIRST || d < 2.5 || d > ROCK.near) return false;
  // Whoever can get up there does that instead, and an archer has something better.
  if ((c.up && climbs(f)) || (FOES[f.kind].shy && !isBoss(f.kind)) || f.blind > 0) return false;
  // It does not have to see anybody, but the rock has to get there: over the edge and under the vault.
  if (!wayOf(r, f, h).gets) {
    c.rock = AGAIN;
    return false;
  }
  c.rock = ROCKS + r.rnd() * 2;
  c.throws = true;
  f.mode = THROW;
  change(f, 'wind', ROCK.wind);
  r.tell({ e: 'wind', id: f.id });
  return true;
}
/** Looks round for a way, a few times a second. */
function sees(r: Realm, f: Foe, h: Hero, c: Chase): void {
  const next = r.trail.next(f.x, f.z);
  c.up = next?.up ?? null;
  const apart = Math.abs(h.y - f.y) > 1.6;
  const at = cellAt(r.place, h.x, h.z);
  c.cut = !!c.up || (apart && (!next || (at >= 0 && r.place.loft[at] === 1)));
}

/** Too high for everybody: away from the foot of it, to where a stone gets over the edge. */
function drawsBack(r: Realm, f: Foe, h: Hero): boolean {
  const high = h.y - f.y;
  const d = far(f, h) || 1;
  if (high < 4 || HANDLESS.has(f.kind) || d > high * 0.8 + 3) return false;
  const [x, z] = [(f.x - h.x) / d, (f.z - h.z) / d];
  if (d < high * 0.8 + 2 && plain(r.place, f.x, f.y, f.z, f.x + x * 1.6, f.z + z * 1.6)) [f.wx, f.wz] = [x * f.speed, z * f.speed];
  turnTo(f, Math.atan2(-z, -x), 0.1);
  return true;
}

/** At the foot of a wall or at a rim: it waits a moment and goes on. False: nothing of that is in front of it. */
export function follows(r: Realm, f: Foe, h: Hero, dt: number): boolean {
  const c = chases.get(f);
  // On its way over a pit.
  if (f.sure && !f.grounded) return true;
  if (!c || !f.grounded) return false;
  if (!c.up) return c.cut && drawsBack(r, f, h);
  const { foot, to, high, leap } = c.up;
  if (far(f, foot) > (climbs(f) ? REACH : BACK) || Math.abs(f.y - foot.y) > 0.6) return false;
  if (FOES[f.kind].shy && looks(r, f, h)) return false;
  turnTo(f, Math.atan2(to.z - f.z, to.x - f.x), dt * 6);
  if (!climbs(f)) return far(f, foot) < REACH || looks(r, f, h);
  // Close to the wall, so that hands and stone meet.
  const near = far(f, foot);
  if (near > 0.12) [f.wx, f.wz] = [((foot.x - f.x) / near) * Math.min(f.speed, near * 6), ((foot.z - f.z) / near) * Math.min(f.speed, near * 6)];
  if ((c.wait -= dt) > 0 || near > 0.4) return true;
  // One after the other.
  for (const o of r.foes) if (o !== f && o.act === 'climb' && chases.get(o)?.on === c.up) return true;
  c.wait = WAIT[0] + r.rnd() * WAIT[1];
  if (leap) {
    Object.assign(f, throwAt(f, to, r.g, ARC), { grounded: false, sure: timeOf(f, to, r.g, ARC) + 0.1 });
    return true;
  }
  c.on = { foot: { x: f.x, y: f.y, z: f.z }, to, high };
  [c.x, c.y, c.z] = [f.x, f.y, f.z];
  change(f, 'climb', (HOLD + METRE * high) * (NIMBLE.has(f.kind) ? 0.7 : 1));
  return true;
}

/** An arc to where the hero will be, if they go on like that for a little while. */
function wayOf(r: Realm, f: Foe, h: Hero): { from: Spot; to: Spot; v: Speed; long: number; gets: boolean } {
  const from = { x: f.x + Math.cos(f.yaw) * 0.3, y: Math.min(f.y + f.h + 0.3, vaultAt(r.place, f.x, f.z) - 0.7), z: f.z + Math.sin(f.yaw) * 0.3 };
  const [x, z] = [h.x + h.vx * 0.4, h.z + h.vz * 0.4];
  const y = floorAt(r.place, x, z);
  const to = Number.isFinite(y) && Math.abs(y - h.y) < 2 && openAt(r.place, x, y + 0.8, z, 0.2) ? { x, y, z } : { x: h.x, y: h.grounded ? h.y : h.safe.y, z: h.z };
  const over = Math.max(0.35, Math.min(1.4 + far(from, to) * 0.13, Math.min(vaultAt(r.place, f.x, f.z), vaultAt(r.place, to.x, to.z)) - Math.max(from.y, to.y) - 0.8));
  const v = throwAt(from, to, r.g, over);
  return { from, to, v, long: timeOf(from, to, r.g, over), gets: far(flight(r.place, from, v, r.g).land, to) < 1 };
}
/** A rock, and a mark where it comes down. */
function lob(r: Realm, f: Foe, h: Hero): void {
  const big = climbs(f) ? 0 : 1;
  const { from, to, v, long } = wayOf(r, f, h);
  r.shoot({ by: -1, look: 'rock', ...from, ...v, r: big ? 0.4 : 0.22, dmg: 0, push: 0, up: 0, pierce: 0, blast: 0, fall: 1, life: long + 0.4, brew: null, home: -1, heavy: !!big, bounce: 0, ail: null, det: false });
  omen(r, to, { r: ROCK.reach[big]!, long, dmg: f.dmg * ROCK.dmg[big]!, push: ROCK.push, up: ROCK.up, hue: 'force', by: -1 });
}
