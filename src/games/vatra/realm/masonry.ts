import { ground } from '../alchemy/surfaces';
import { pullUp } from '../player/parkour';
import { floorAt, kindAt, openAt } from '../world/ground';
import { VOID, type Secret, type Spot } from '../world/plan';
import { reliefOf } from '../world/reliefCraft';
import type { Realm } from './realm';
import type { Hero, News } from './types';

/** What the place itself does: walls that fall, bowls of fire that come down, chains that somebody lets hang. */

const { hypot, max, min, sin, cos, abs } = Math;

/** 0 hangs, 1 falls, 2 lies there and has burnt out. */
export type Hung = 0 | 1 | 2;
interface Works {
  secrets: boolean[];
  bowls: { state: Hung; y: number; v: number; by: number }[];
  lifts: boolean[];
}
const all = new WeakMap<Realm, Works>();
function works(r: Realm): Works {
  let w = all.get(r);
  if (!w) {
    const { secrets, hangings, lifts } = r.place;
    all.set(r, (w = { secrets: secrets.map(() => false), bowls: hangings.map((q) => ({ state: 0, y: q.y, v: 0, by: -1 })), lifts: lifts.map(() => false) }));
  }
  return w;
}

/* ------------------------------------------------------------ walls that hide something */

/** As high as a blow against such a wall still counts. */
const FACE = 5.6;
/** Metres from a point to the wall itself: it is a cell wide. */
function off(q: Secret, at: Spot): number {
  const [nx, nz] = [sin(q.turn), cos(q.turn)];
  const [dx, dz] = [at.x - q.x, at.z - q.z];
  return hypot(max(0, abs(dx * nz - dz * nx) - 2), dx * nx + dz * nz, max(0, q.y - 0.6 - at.y, at.y - q.y - FACE));
}
/** Somebody was thrown against a wall there, or something went up: what is half broken falls. */
export function jolted(r: Realm, at: Spot, reach: number, by: number): void {
  if (!r.auth || !r.place.secrets.length) return;
  const w = works(r);
  r.place.secrets.forEach((q, i) => {
    if (!w.secrets[i] && off(q, at) < reach) opens(r, i, by);
  });
}
function opens(r: Realm, i: number, by: number): void {
  const w = works(r);
  if (w.secrets[i]) return;
  w.secrets[i] = true;
  // The lines of the place were drawn as if it stood open, so floor is all that is missing.
  const { kind } = reliefOf(r.place);
  for (const c of r.place.secrets[i]!.shut) r.place.kind[c] = kind[c]!;
  r.tell({ e: 'secret', i, by });
}
/** Whether something stands behind a wall that is still shut: nobody reads its price, and nobody reaches it through the stone. */
export const shutIn = (r: Realm, q: { x: number; z: number }): boolean => r.place.secrets.length > 0 && kindAt(r.place, q.x, q.z) === VOID;
/** So hard a heavy blow has to be. */
const HEAVY = 700;
/** A heavy blow of a hero goes on until it meets stone. */
export function battered(r: Realm, h: Hero, s: { push: number; up: number; reach: number }): void {
  if (!r.auth || !r.place.secrets.length || s.push + s.up < HEAVY) return;
  const [x, y, z] = [h.x, h.y + 1.1, h.z];
  const way = { x: cos(h.yaw), z: sin(h.yaw) };
  for (let t = 0.6; t <= max(2.4, s.reach) + 0.6; t += 0.3)
    if (!openAt(r.place, x + way.x * t, y, z + way.z * t)) return jolted(r, { x: x + way.x * t, y, z: z + way.z * t }, 0.9, h.id);
}

/* ------------------------------------------------------------ bowls of fire */

/** So near to the chain is near enough, metres. */
const CHAIN = 0.4;
/** The nearest that two stretches come to each other: a piece of the way of a shot, and something upright. */
function near(ax: number, ay: number, az: number, bx: number, by: number, bz: number, x: number, lo: number, hi: number, z: number): number {
  const [dx, dy, dz] = [bx - ax, by - ay, bz - az];
  // Seen from above first: where on its way is it beside the chain?
  const flat = dx * dx + dz * dz;
  let t = flat > 1e-9 ? ((x - ax) * dx + (z - az) * dz) / flat : 0.5;
  t = min(1, max(0, t));
  let best = 99;
  for (const e of [t, 0, 1]) {
    const [px, py, pz] = [ax + dx * e, ay + dy * e, az + dz * e];
    best = min(best, hypot(px - x, py - min(hi, max(lo, py)), pz - z));
  }
  return best;
}
/** A piece of the way of a shot, a beam, a chain of light. What it goes through comes down. */
export function pierced(r: Realm, ax: number, ay: number, az: number, bx: number, by: number, bz: number, who: number): void {
  const list = r.place.hangings;
  if (!r.auth || who < 0 || !list.length || max(ay, by) < 1) return;
  const w = works(r);
  for (let i = 0; i < list.length; i++) {
    const q = list[i]!;
    if (w.bowls[i]!.state || min(ax, bx) > q.x + 2 || max(ax, bx) < q.x - 2 || min(az, bz) > q.z + 2 || max(az, bz) < q.z - 2) continue;
    if (near(ax, ay, az, bx, by, bz, q.x, q.y - 0.1, q.y + 0.45, q.z) < q.r || near(ax, ay, az, bx, by, bz, q.x, q.y, q.top, q.z) < CHAIN) drops(r, i, who);
  }
}
function drops(r: Realm, i: number, by: number): void {
  const b = works(r).bowls[i]!;
  if (b.state) return;
  Object.assign(b, { state: 1, by, v: 0 });
  r.tell({ e: 'hanging', i, by, s: 1 });
}
/** What it does to whoever stands below, and how far. */
const BOWL = { r: 3.4, dmg: 88, push: 380, up: 260, oil: 2.9 } as const;
function lands(r: Realm, i: number): void {
  const q = r.place.hangings[i]!;
  const b = works(r).bowls[i]!;
  b.state = 2;
  if (!r.auth) return;
  const by = r.hero(b.by) ?? null;
  const at = { x: q.x, y: floorAt(r.place, q.x, q.z), z: q.z };
  r.tell({ e: 'hanging', i, by: b.by, s: 2 });
  r.blast({ ...at, y: at.y + 0.5 }, BOWL.r, BOWL.dmg * r.terms.hp, BOWL.push, BOWL.up, 'oil', by, { oil: 6, stun: 0.5 });
  // First the oil runs out, then the fire runs after it.
  ground(r, 'oil', at, BOWL.oil, by);
  r.after(0.22, () => ground(r, 'fire', at, BOWL.oil * 0.8, by));
}
/** Once a tick. */
export function quarry(r: Realm, dt: number): void {
  if (!r.place.hangings.length) return;
  works(r).bowls.forEach((b, i) => {
    if (b.state !== 1) return;
    b.v += r.g * dt;
    b.y -= b.v * dt;
    const q = r.place.hangings[i]!;
    const low = floorAt(r.place, q.x, q.z) + 0.3;
    if (b.y > low) return;
    b.y = low;
    lands(r, i);
  });
}
/** How it is with a bowl, for the picture. */
export const bowlOf = (r: Realm, i: number): Readonly<{ state: Hung; y: number }> | undefined => works(r).bowls[i];
/** What can be shot down: the middle of every bowl that still hangs, how big it is, and where its chain ends above. */
export function shootable(r: Realm): (Spot & { r: number; top: number; i: number })[] {
  const w = works(r);
  return r.place.hangings.flatMap((q, i) => (w.bowls[i]!.state ? [] : [{ x: q.x, y: q.y, z: q.z, r: q.r, top: q.top, i }]));
}

/* ------------------------------------------------------------ chains that pull one up */

const HAND = 1.7;
/** Which chain a hero could use now: `up` when it pulls them, not when they stand above and can let it down. */
export function chainAt(r: Realm, h: Hero): { i: number; up: boolean } | null {
  const { lifts } = r.place;
  if (!lifts.length || h.down || h.m.climb || !h.grounded) return null;
  const w = works(r);
  for (let i = 0; i < lifts.length; i++) {
    const l = lifts[i]!;
    if (w.lifts[i]) {
      if (hypot(h.x - l.x, h.z - l.z) < HAND && abs(h.y - l.y) < 1) return { i, up: true };
    } else if (hypot(h.x - l.to.x, h.z - l.to.z) < HAND + 0.6 && abs(h.y - l.to.y) < 1) return { i, up: false };
  }
  return null;
}
export const isDown = (r: Realm, i: number): boolean => works(r).lifts[i] ?? false;
/** A hand on a chain. Whoever stands above lets it down, whoever stands below is pulled up. */
export function haul(r: Realm, h: Hero): boolean {
  const c = r.auth ? chainAt(r, h) : null;
  if (!c) return false;
  r.tell({ e: 'lift', i: c.i, by: h.id });
  if (c.up) pullUp(r, h, r.place.lifts[c.i]!.to);
  else works(r).lifts[c.i] = true;
  return true;
}

/* ------------------------------------------------------------ over the line */

/** What has been used up already, for whoever comes later. */
export interface Used {
  secrets: number[];
  hangings: number[];
  lifts: number[];
}
export function usedUp(r: Realm): Used {
  const w = works(r);
  const which = (list: readonly unknown[], on: (n: number) => boolean): number[] => list.flatMap((_, i) => (on(i) ? [i] : []));
  return { secrets: which(w.secrets, (i) => w.secrets[i]!), hangings: which(w.bowls, (i) => w.bowls[i]!.state > 0), lifts: which(w.lifts, (i) => w.lifts[i]!) };
}
export function useUp(r: Realm, u: Used): void {
  const w = works(r);
  for (const i of u.secrets) if (r.place.secrets[i] && !w.secrets[i]) opens(r, i, -1);
  for (const i of u.hangings) if (w.bowls[i]) Object.assign(w.bowls[i]!, { state: 2, y: 0 });
  for (const i of u.lifts) if (r.place.lifts[i]) w.lifts[i] = true;
}
/** A guest does what the host has told. */
export function toldOf(r: Realm, n: News): void {
  const w = works(r);
  if (n.e === 'secret' && r.place.secrets[n.i]) opens(r, n.i, n.by);
  else if (n.e === 'hanging' && w.bowls[n.i]) {
    const b = w.bowls[n.i]!;
    if (n.s === 1 && !b.state) Object.assign(b, { state: 1, by: n.by, v: 0 });
    else if (n.s === 2) b.state = 2;
  } else if (n.e === 'lift' && r.place.lifts[n.i]) {
    const h = r.hero(n.by);
    if (!w.lifts[n.i]) w.lifts[n.i] = true;
    else if (h?.local) pullUp(r, h, r.place.lifts[n.i]!.to);
  }
}
