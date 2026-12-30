import { ground } from '../alchemy/surfaces';
import { dice } from '../audio/dice';
import { omen } from '../enemies/omens';
import type { Realm } from '../realm/realm';
import { BiomeRegistry } from '../world/biomes/registry';
import { floorAt, kindAt, openAt } from '../world/ground';
import { STEAM_EVERY } from '../world/nature';
import { CELL, FLOOR, RISE, type Disc, type Patch, type Place, type RoomPlan, type Spot } from '../world/plan';

/** What the ground of a gauntlet turns into, another thing every few waves. low: nothing weighs much. */
export const HAZARDS = ['spikes', 'steam', 'ice', 'oil', 'fire', 'low'] as const;
export type HazardId = (typeof HAZARDS)[number];

/** In which order they come: first what this land is known for. */
export function hazardsOf(p: Place, seed: number): HazardId[] {
  const n = BiomeRegistry[p.biome].nature;
  const own: HazardId[] = [];
  if ((n.ice ?? 0) > 1) own.push('ice');
  if (n.steams) own.push('steam');
  if (n.low) own.push('low');
  if (n.brush || BiomeRegistry[p.biome].pit === 'lava') own.push('fire');
  const rnd = dice(seed ^ 0x3c6ef372);
  const rest = HAZARDS.filter((h) => !own.includes(h)).map((h) => ({ h, k: rnd() })).sort((a, b) => a.k - b.k).map((q) => q.h);
  return [...own, ...rest];
}

/** The hazard that is on, and what of it lies in the place. Where it lies comes from the seed, so nobody has to be told. */
export class Hazard {
  id: HazardId | null = null;
  private laid: (() => void)[] = [];
  private due = 0;
  constructor(private readonly r: Realm) {}

  /** Another one, or none. The same seed lays it out in the same way everywhere. */
  set(id: HazardId | null, seed: number): void {
    if (id === this.id) return;
    for (const undo of this.laid.splice(0)) undo();
    this.id = id;
    this.due = 1.5;
    const { place } = this.r;
    const rnd = dice(seed ^ 0x1b873593);
    const spots = (n: number, apart: number): Spot[] => scatter(place, rnd, n, apart);
    const lay = <T extends object>(list: T[], add: T[]): void => {
      list.push(...add);
      this.laid.push(() => {
        for (const q of add) {
          const i = list.indexOf(q);
          if (i >= 0) list.splice(i, 1);
        }
      });
    };
    if (id === 'spikes')
      lay(place.spikes, spots(16, 5.5).flatMap((q) => {
        // Lines of four, each with a moment of its own.
        const [at, across] = [rnd() * 3, rnd() < 0.5];
        return [-3, -1, 1, 3].map((d) => [q.x + (across ? d : 0), q.z + (across ? 0 : d)] as const).map(([x, z]) => ({ x, y: floorAt(place, x, z), z, at })).filter((s) => Math.abs(s.y - q.y) < 0.6 && kindAt(place, s.x, s.z) === FLOOR);
      }));
    else if (id === 'steam') lay(place.steams, spots(15, 6).map((q) => ({ ...q, at: rnd() * STEAM_EVERY })));
    else if (id === 'ice') lay<Disc>(place.ice, spots(8, 8).map((q) => ({ x: q.x, z: q.z, r: 4 + rnd() * 2.5 })));
    else if (id === 'low') lay<Patch>(place.low, spots(5, 13).map((q) => ({ ...q, r: 7.5 + rnd() * 2 })));
  }
  /** Oil and fire come out of the ground by themselves. Only where it is decided. */
  step(dt: number, hard: number): void {
    const { r } = this;
    if ((this.id !== 'oil' && this.id !== 'fire') || (this.due -= dt) > 0) return;
    const who = r.heroes.filter((h) => !h.down && !h.gone);
    const h = who[Math.floor(r.rnd() * who.length)];
    if (!h) return;
    const near = around(r, h, this.id === 'fire' ? 7 : 11);
    if (this.id === 'fire') {
      this.due = 1.7;
      for (const q of near.slice(0, 2)) omen(r, q, { r: 2.6, long: 1.5, dmg: 13 * hard, push: 260, up: 160, hue: 'fire', leaves: 'fire', by: -1 });
      return;
    }
    this.due = 2.6;
    for (const q of near.slice(0, 3)) ground(r, 'oil', q, 2.6, null);
    // Now and then somebody drops a spark into it.
    if (r.rnd() < 0.4 && near[0]) omen(r, near[0], { r: 2.2, long: 1.8, dmg: 12 * hard, push: 300, up: 180, hue: 'fire', leaves: 'fire', by: -1 });
  }
}

/** Free ground all over the largest room, no two of them close together. */
function scatter(p: Place, rnd: () => number, n: number, apart: number): Spot[] {
  const r = p.rooms.reduce((a: RoomPlan, b) => (b.w * b.d > a.w * a.d ? b : a));
  const out: Spot[] = [];
  for (let go = 0; out.length < n && go < n * 30; go++) {
    const [x, z] = [(r.x + 1 + rnd() * (r.w - 2)) * CELL, (r.z + 1 + rnd() * (r.d - 2)) * CELL];
    const y = floorAt(p, x, z);
    if (kindAt(p, x, z) !== FLOOR || Math.abs(y - r.level * RISE) > 0.6 || !openAt(p, x, y + 0.8, z, 0.5) || out.some((q) => Math.hypot(q.x - x, q.z - z) < apart)) continue;
    out.push({ x, y, z });
  }
  return out;
}
function around(r: Realm, at: Spot, far: number): Spot[] {
  const out: Spot[] = [];
  for (let i = 0; i < 10; i++) {
    const [a, d] = [r.rnd() * 6.28, Math.sqrt(r.rnd()) * far];
    const [x, z] = [at.x + Math.cos(a) * d, at.z + Math.sin(a) * d];
    const y = floorAt(r.place, x, z);
    if (Math.abs(y - at.y) < 1.6 && openAt(r.place, x, y + 0.8, z, 0.3)) out.push({ x, y, z });
  }
  return out;
}
