import { prime } from '../combat/ails';
import type { Realm } from '../realm/realm';
import type { Foe, Hero, Zone } from '../realm/types';
import { floorAt } from '../world/ground';
import { brushAt, waterAt } from '../world/nature';
import type { Spot } from '../world/plan';

/** What an element can be when it meets the ground. */
export type Touch = 'fire' | 'water' | 'oil' | 'frost' | 'storm';
const { hypot, max, min } = Math;

/** To how many the lightning in the water gets, and how far. */
const CASCADE = 12;
const CASCADE_FAR = 17;
/** Seconds that dry brush burns, and after which it has set fire to what stands beside it. */
const BRUSH_BURNS = 4.5;
const BRUSH_SPREADS = 1.1;

const under = (r: Realm, at: Spot): Spot => {
  const f = floorAt(r.place, at.x, at.z);
  return { x: at.x, y: Number.isFinite(f) ? f : at.y, z: at.z };
};
const over = (z: Zone, at: Spot, r: number): boolean => hypot(z.x - at.x, z.z - at.z) < z.r + r && Math.abs(z.y - at.y) < 1.6;
const take = (r: Realm, kind: Zone['kind'], at: Spot, rad: number): Zone[] => r.zones.filter((z) => z.kind === kind && over(z, at, rad));

/** An element comes down on the ground at a place. What is there already decides what comes of it. */
export function ground(r: Realm, el: Touch, where: Spot, rad: number, by: Hero | null, much = 1): void {
  if (!r.auth) return;
  const at = under(r, where);
  if (Math.abs(where.y - at.y) > 2.2) return;
  const id = by?.id ?? -1;
  const pools = take(r, 'water', at, rad * 0.6);
  const wet = pools.length > 0 || waterAt(r.place, at.x, at.y, at.z);
  switch (el) {
    case 'fire': {
      const oil = take(r, 'oil', at, rad * 0.7);
      const spores = take(r, 'spore', at, rad * 0.7);
      for (const z of [...oil, ...spores]) {
        r.unzone(z);
        blaze(r, z, max(3, z.r + 1), by, 46 * much);
      }
      const b = brushNear(r, at, rad);
      for (const i of b) if (kindle(r, i, id)) r.tell({ e: 'react', what: 'blaze', ...spotOf(r.place.brush[i]!), r: r.place.brush[i]!.r, by: id });
      if (wet) steam(r, at, max(2.6, rad * 1.2), id);
      for (const z of pools) r.unzone(z);
      // Threads burn like nothing else, and then they are gone.
      for (const z of take(r, 'web', at, rad * 0.7)) {
        r.unzone(z);
        r.zone(z, 'fire', z.r * 0.8, 1.6, 11, 0, id);
      }
      return;
    }
    case 'water':
      for (const z of take(r, 'fire', at, rad)) {
        r.unzone(z);
        steam(r, z, z.r + 0.8, id);
      }
      for (const i of r.place.brush.keys()) if (r.brush[i] === 1 && hypot(r.place.brush[i]!.x - at.x, r.place.brush[i]!.z - at.z) < rad + r.place.brush[i]!.r) r.quench(i);
      soak(r, at, rad, 5);
      if (!wet) r.zone(at, 'water', max(1.6, rad), 7, 0, 0, id);
      return;
    case 'oil':
      if (!take(r, 'oil', at, 0).some((z) => z.r >= rad * 0.8)) r.zone(at, 'oil', max(1.6, rad), 8, 0, 0, id);
      if (take(r, 'fire', at, rad * 0.5).length) ground(r, 'fire', at, rad, by, much);
      return;
    case 'frost': {
      const size = wet ? max(3, rad * 1.7) : rad;
      r.freeze(at, size, id);
      for (const z of pools) r.unzone(z);
      if (!wet) return;
      r.tell({ e: 'react', what: 'slick', ...at, r: size, by: id });
      // Whoever stands in it freezes to the ground for a moment.
      for (const f of r.near(at.x, at.z, size)) {
        if (Math.abs(f.y - at.y) > 1.2) continue;
        prime(f.ail, 'chilled', 4);
        r.harm(f, 10 * much, by, { stun: 0.7, how: 'hit' });
      }
      return;
    }
    case 'storm':
      if (wet) cascade(r, at, by, 26 * much);
  }
}
const spotOf = (q: Spot): Spot => ({ x: q.x, y: q.y, z: q.z });

/** Everybody around gets wet: oil goes, and fire on them goes out. */
export function soak(r: Realm, at: Spot, rad: number, seconds: number): void {
  for (const f of r.near(at.x, at.z, rad)) {
    if (Math.abs(f.y - at.y) > 2) continue;
    prime(f.ail, 'wet', seconds);
    f.burning = 0;
  }
}

/** Lightning runs through the water and finds everybody whose feet are in it. */
export function cascade(r: Realm, at: Spot, by: Hero | null, dmg: number): void {
  const all = r
    .near(at.x, at.z, CASCADE_FAR)
    .filter((f) => f.ail.wet > 0 && Math.abs(f.y - at.y) < 2.5)
    .sort((p, q) => hypot(p.x - at.x, p.z - at.z) - hypot(q.x - at.x, q.z - at.z))
    .slice(0, CASCADE);
  if (!all.length) return;
  r.tell({ e: 'react', what: 'cascade', x: at.x, y: at.y, z: at.z, r: min(CASCADE_FAR, hypot(all.at(-1)!.x - at.x, all.at(-1)!.z - at.z) + 1), by: by?.id ?? -1 });
  r.tell({ e: 'chain', pts: [{ x: at.x, y: at.y + 0.2, z: at.z }, ...all.slice(0, 11).map((f) => ({ x: f.x, y: f.y + f.h * 0.55, z: f.z }))], by: by?.id ?? -1 });
  for (const f of all) r.harm(f, dmg, by, { stun: 0.45, el: 'storm' });
}

/** Hot fog: it scalds, it wets, and nobody can aim out of it. */
export function steam(r: Realm, at: Spot, rad: number, by: number): void {
  if (r.zones.some((z) => z.kind === 'steam' && z.t < 1 && hypot(z.x - at.x, z.z - at.z) < rad * 0.6)) return;
  r.zone(at, 'steam', rad, 5, 13, 0, by);
  r.tell({ e: 'react', what: 'steam', x: at.x, y: at.y, z: at.z, r: rad, by });
}

/** Oil or spores go up: the hardest throw there is. */
export function blaze(r: Realm, at: Spot, rad: number, by: Hero | null, dmg: number): void {
  const id = by?.id ?? -1;
  r.tell({ e: 'react', what: 'blaze', x: at.x, y: at.y, z: at.z, r: rad, by: id });
  r.blast({ x: at.x, y: at.y + 0.4, z: at.z }, rad, dmg, 620, 430, 'oil', by, { burn: 7 });
  r.zone(at, 'fire', max(1.6, rad * 0.65), 4, 13, 0, id);
}

export const brushNear = (r: Realm, at: Spot, rad: number): number[] => {
  const i = brushAt(r.place, at.x, at.y, at.z);
  return r.place.brush.flatMap((q, k) => (k === i || (hypot(q.x - at.x, q.z - at.z) < q.r + rad * 0.5 && Math.abs(q.y - at.y) < 1) ? [k] : []));
};
/** Sets fire to a patch of dry brush. It has a memory of its own: 0 dry, 1 burning, 2 gone. */
export function kindle(r: Realm, i: number, by: number): boolean {
  if (r.brush[i] !== 0) return false;
  const q = r.place.brush[i]!;
  r.burn(i, BRUSH_BURNS);
  r.zone(q, 'fire', q.r, BRUSH_BURNS, 15, 0, by);
  r.after(BRUSH_SPREADS, () => {
    if (r.brush[i] === 0) return;
    r.place.brush.forEach((o, k) => hypot(o.x - q.x, o.z - q.z) < o.r + q.r + 1.6 && Math.abs(o.y - q.y) < 1.6 && kindle(r, k, by));
  });
  return true;
}

/** What a kind of ground does to somebody of the dead who stands in it, every 0.4 seconds. */
export function lies(z: Zone, f: Foe): void {
  switch (z.kind) {
    case 'oil':
      return prime(f.ail, 'oiled', 3);
    case 'spore':
      return prime(f.ail, 'oiled', 3);
    case 'water':
      prime(f.ail, 'wet', 3);
      f.burning = 0;
      return;
    case 'cold':
      return prime(f.ail, 'chilled', 1);
    case 'steam':
      f.blind = 0.7;
      // Hot fog wets, but it does not wash the oil away.
      f.ail.wet = max(f.ail.wet, 1.5);
      return;
    case 'well':
      return prime(f.ail, 'marked', 2.5);
    default:
  }
}
