import { kit } from '../classes/kit';
import { EMBER, WAY } from '../items/cards';
import type { Brew } from '../player/weave';
import type { Realm } from '../realm/realm';
import type { Hero, Work } from '../realm/types';
import { floorAt, openAt, sees } from '../world/ground';
import type { Spot } from '../world/plan';

/** Guards, snares and walls of ice: what heroes set up and what then acts by itself. */

const MOST: Record<Work['kind'], number> = { guard: 3, snare: 6, wall: 15 };
const LONG: Record<Work['kind'], number> = { guard: 26, snare: 30, wall: 14 };
export const GUARD_FAR = 15;
const GUARD_EVERY = 0.55;
const ARMED = 0.35;
export const WALL_THICK = 0.72;
export const WALL_HIGH = 2.4;
const WALL_HP = 60;

function put(r: Realm, kind: Work['kind'], at: Spot, h: Hero, yaw: number, brew: Brew | null = null): Work {
  const w: Work = { id: r.id(), kind, x: at.x, y: at.y, z: at.z, by: h.id, yaw, hp: kind === 'wall' ? WALL_HP * r.power * (1 + (h.path === 'cryoarchitect' ? WAY.palisade.hp * h.boon.way : 0)) : 1, t: 0, long: LONG[kind], cool: 0.4, brew };
  // The oldest one makes room.
  const mine = r.works.filter((q) => q.kind === kind && q.by === h.id);
  if (mine.length >= MOST[kind] + (kind === 'guard' && h.boon.own ? EMBER.armoury.more : 0)) r.unwork(mine[0]!, false);
  r.stand(w);
  r.tell({ e: 'work', w: { ...w } });
  return w;
}

export function guard(r: Realm, h: Hero): void {
  // In front of the feet, or right there when there is no room.
  let at: Spot = { x: h.x, y: h.y, z: h.z };
  for (const d of [1.7, 1.2, -1.2]) {
    const [x, z] = [h.x + Math.cos(h.yaw) * d, h.z + Math.sin(h.yaw) * d];
    const y = floorAt(r.place, x, z);
    if (Math.abs(y - h.y) > 1.7 || !openAt(r.place, x, y + 0.8, z, 0.3)) continue;
    at = { x, y, z };
    break;
  }
  const f = floorAt(r.place, at.x, at.z);
  put(r, 'guard', { ...at, y: Number.isFinite(f) ? f : h.y }, h, h.yaw);
}
export const snare = (r: Realm, h: Hero, at: Spot, b: Brew | null): void => void put(r, 'snare', at, h, h.yaw, b);

/** A row of ice across the way one looks. The more frost, the longer. */
export function wall(r: Realm, h: Hero, to: Spot, b: Brew): void {
  const n = b.ice > 3 ? 7 : b.ice > 2.4 ? 5 : 4;
  const a = Math.atan2(to.z - h.z, to.x - h.x) + Math.PI / 2;
  for (let i = 0; i < n; i++) {
    const d = (i - (n - 1) / 2) * 1.25;
    const [x, z] = [to.x + Math.cos(a) * d, to.z + Math.sin(a) * d];
    const y = floorAt(r.place, x, z);
    if (Math.abs(y - to.y) > 1.6 || !openAt(r.place, x, y + 1, z, 0.1)) continue;
    put(r, 'wall', { x, y, z }, h, a, b);
  }
}

export function works(r: Realm, dt: number): void {
  for (const w of [...r.works]) {
    w.t += dt;
    w.cool -= dt;
    if (!r.auth) continue;
    const by = r.hero(w.by);
    if (!by || w.t > w.long) {
      r.unwork(w, false);
      continue;
    }
    if (w.kind === 'guard') aims(r, w, by, dt);
    else if (w.kind === 'snare') {
      if (w.t > ARMED && r.near(w.x, w.z, 1.1).some((f) => Math.abs(f.y - w.y) < 1.2)) springs(r, w, by);
    } else if (w.cool <= 0) {
      // Whoever stands before it and wants to get through beats against it.
      w.cool = 0.5;
      const n = r.near(w.x, w.z, WALL_THICK + 0.7).filter((f) => f.act !== 'sleep' && f.kind !== 'dummy' && f.stun <= 0).reduce((q, f) => q + f.dmg * 0.4, 0);
      if (n) chipped(r, w, n, null);
    }
  }
}

function aims(r: Realm, w: Work, by: Hero, dt: number): void {
  const eye = { x: w.x, y: w.y + 1.05, z: w.z };
  let [best, far] = [null as (typeof r.foes)[number] | null, GUARD_FAR];
  for (const f of r.near(w.x, w.z, GUARD_FAR)) {
    const d = Math.hypot(f.x - w.x, f.z - w.z);
    if (f.act === 'sleep' || f.act === 'dive' || d >= far || !sees(r.place, eye.x, eye.y, eye.z, f.x, f.y + f.h * 0.55, f.z)) continue;
    [best, far] = [f, d];
  }
  if (!best) return;
  const to = Math.atan2(best.z - w.z, best.x - w.x);
  const d = Math.atan2(Math.sin(to - w.yaw), Math.cos(to - w.yaw));
  w.yaw += Math.max(-dt * 9, Math.min(dt * 9, d));
  if (w.cool > 0 || Math.abs(d) > 0.2) return;
  w.cool = GUARD_EVERY * (by.cls === 'artificer' && by.boon.own ? EMBER.armoury.every : 1);
  const v = 32;
  const [dx, dy, dz] = [best.x - eye.x, best.y + best.h * 0.55 - eye.y, best.z - eye.z];
  const n = Math.hypot(dx, dy, dz) || 1;
  r.shoot({ by: by.id, look: 'slug', x: eye.x + (dx / n) * 0.5, y: eye.y, z: eye.z + (dz / n) * 0.5, vx: (dx / n) * v, vy: (dy / n) * v, vz: (dz / n) * v, r: 0.15, dmg: 13 * (by.path === 'swarm' ? 1 + WAY.drill * by.boon.way : 1), push: 90, up: 0, pierce: 0, blast: 0, fall: 0, life: 0.6, brew: null, home: -1, heavy: false, bounce: 0, ail: null, det: false, tool: true });
}

/** Somebody has stepped on it. */
function springs(r: Realm, w: Work, by: Hero): void {
  const s = kit(by, by.cls === 'weaver' ? 'special' : 'heavy');
  const b = w.brew;
  r.unwork(w, true);
  const at = { x: w.x, y: w.y + 0.3, z: w.z };
  r.blast(at, s.r!, s.dmg * (b?.dmg ?? 1), s.push * (b?.push ?? 1), s.up + (b?.up ?? 0), b?.how ?? (s.how === 'oil' ? 'slam' : (s.how ?? 'force')), by, { burn: b?.burn ?? 0, chill: b?.chill ?? 0, wet: b?.wet ?? 0, oil: b?.oil ?? 0, stun: b?.stun ?? 0, ail: s.ail, lasts: s.lasts });
  if (b) r.flare({ ...at, y: w.y, id: -1 }, b, by, s.dmg);
}

/** Walls in a circle take harm. From a hero one heavy blow is enough. */
export function chip(r: Realm, at: Spot, rad: number, n: number, by: Hero | null): void {
  for (const w of [...r.works]) if (w.kind === 'wall' && r.works.includes(w) && Math.hypot(w.x - at.x, w.z - at.z) < rad + WALL_THICK && at.y > w.y - 1.5 && at.y < w.y + WALL_HIGH + rad) chipped(r, w, n * (by ? 2 : 1), by);
}
function chipped(r: Realm, w: Work, n: number, by: Hero | null): void {
  w.hp -= n;
  if (w.hp > 0) return;
  r.unwork(w, true);
  const h = by ?? r.hero(w.by) ?? null;
  // It bursts into splinters, and takes its neighbours along.
  r.after(0.03, () => r.blast({ x: w.x, y: w.y + 0.8, z: w.z }, 2.9, (by ? 46 : 18) * (1 + (h?.path === 'cryoarchitect' ? WAY.palisade.dmg * h.boon.way : 0)), 420, 150, 'cold', h, { chill: 3 }));
}
