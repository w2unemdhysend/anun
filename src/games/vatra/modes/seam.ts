import { dearness } from '../items/economy';
import { along, between, endOf } from '../maps/passage';
import type { Realm } from '../realm/realm';
import type { News } from '../realm/types';
import type { Spot } from '../world/plan';
import { farther } from './onward';

/** From one place of the drift to the next, in one moment: everybody and everything in the tunnel goes along. */

/** How far apart the same stones lie in both places. Null when they do not belong together. */
export function seamOf(from: Realm, to: Realm): Spot | null {
  const [out, into] = [endOf(from.place, 'out'), endOf(to.place, 'in')];
  return out && into && out.seed === into.seed && out.dir === into.dir ? between(out, into) : null;
}
const shift = (q: Spot, by: Spot): void => void Object.assign(q, { x: q.x + by.x, y: q.y + by.y, z: q.z + by.z });
const shiftAll = (q: Spot & { ox: number; oy: number; oz: number }, by: Spot): void => {
  shift(q, by);
  Object.assign(q, { ox: q.ox + by.x, oy: q.oy + by.y, oz: q.oz + by.z });
};

/** Moves the heroes over, with whatever flies, lies and stands around them. The old place is empty after it. Gives back the way it went. */
export function crossOver(from: Realm, to: Realm): Spot | null {
  const by = seamOf(from, to);
  if (!by) return null;
  const out = endOf(from.place, 'out')!;
  const inside = (q: Spot): boolean => along(out, q) >= 0;
  from.toll.done = true;
  // The items, the level and all the rest are those of this moment, and not of the one in which the new place was made.
  to.resume(farther(from.carry()));
  to.heroes.splice(0);
  for (const h of from.heroes.splice(0)) {
    // Whoever lies on the ground gets up at the beginning of the new place.
    if (!inside(h)) Object.assign(h, { x: to.place.start.x - by.x, y: to.place.start.y - by.y, z: to.place.start.z - by.z, vx: 0, vy: 0, vz: 0 });
    shiftAll(h, by);
    shift(h.aim, by);
    h.safe = inside({ ...h.safe }) ? { x: h.safe.x + by.x, y: h.safe.y + by.y, z: h.safe.z + by.z } : { x: h.x, y: h.y, z: h.z };
    h.camp = { ...to.place.start };
    to.heroes.push(h);
  }
  for (const [id, dive] of from.dives) to.dives.set(id, dive);
  for (const s of from.shots.splice(0)) {
    if (!inside(s)) continue;
    shiftAll(s, by);
    to.shots.push(to.auth ? { ...s, id: to.id() } : s);
  }
  if (!to.auth) return by;
  for (const [seat, n] of from.wide) to.wide.set(seat, n);
  to.dear = dearness(to);
  for (const f of from.foes.splice(0)) {
    if (f.hp <= 0 || !inside(f)) continue;
    shiftAll(f, by);
    Object.assign(f, { id: to.id(), tx: f.tx + by.x, ty: f.ty + by.y, tz: f.tz + by.z, gx: f.gx + by.x, gz: f.gz + by.z, home: null, room: -3 });
    to.foes.push(f);
  }
  for (const z of from.zones.splice(0)) {
    if (!inside(z)) continue;
    shift(z, by);
    to.zones.push({ ...z, id: to.id() });
  }
  for (const w of [...from.works]) {
    if (!inside(w)) continue;
    from.unwork(w, false);
    shift(w, by);
    to.stand({ ...w, id: to.id() });
  }
  for (const d of from.drops.splice(0)) {
    // Ash, stones and souls went into the run already.
    if ((d.kind !== 'chest' && d.kind !== 'globe') || !inside(d)) continue;
    shiftAll(d, by);
    to.drops.push({ ...d, id: to.id() });
  }
  for (const l of from.loot.splice(0)) if (inside(l)) to.lay(l.what, { x: l.x + by.x, y: l.y + by.y, z: l.z + by.z }, l.seat);
  return by;
}

/** What was told in the old place and is only looked at in the new one. */
export function shiftNews(n: News, by: Spot): void {
  const at = n as unknown as Record<string, unknown>;
  const move = (q: Record<string, unknown>): void => {
    for (const [k, d] of [['x', by.x], ['y', by.y], ['z', by.z], ['ox', by.x], ['oy', by.y], ['oz', by.z], ['tx', by.x], ['ty', by.y], ['tz', by.z]] as const) if (typeof q[k] === 'number') q[k] = (q[k] as number) + d;
  };
  move(at);
  // Copies: the thing itself has moved already.
  for (const k of ['s', 'd', 'z', 'w', 'o', 'f']) if (typeof at[k] === 'object' && at[k]) move((at[k] = { ...(at[k] as object) }) as Record<string, unknown>);
  if (Array.isArray(at.pts)) at.pts = at.pts.map((p: Spot) => ({ x: p.x + by.x, y: p.y + by.y, z: p.z + by.z }));
}
