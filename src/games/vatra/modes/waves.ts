import { affixOf } from '../enemies/champions';
import { locals, summon } from '../enemies/shrine';
import { HEAVY, isBoss, LETTER, letterOf } from '../realm/kinds';
import type { Realm } from '../realm/realm';
import type { Foe, FoeKind } from '../realm/types';
import { floorAt, openAt } from '../world/ground';
import { keepersOf } from '../world/biomes/registry';
import { luck } from '../world/chance';
import type { Pack, Spot } from '../world/plan';
import type { Heat } from './intensity';

/** Those who were called belong to no room, and they do not lie down again. */
export const CALLED = -3;

/** Some of those who live here come up around a point. Gives back how many have found room. */
export function send(r: Realm, at: Spot, n: number, near: number, far: number, champions = 0): number {
  let made = summon(r, at, Math.max(0, n - champions), near, far, CALLED, locals(r));
  for (let i = 0; i < champions; i++) {
    const got = summon(r, at, 1, near, far, CALLED, keepersOf(r.place.biome));
    if (!got) continue;
    made += got;
    const f = r.foes.at(-1)!;
    Object.assign(f, { elite: true, affix: affixOf(f.id, r.terms.order.tier) });
  }
  return made;
}
/** A master comes up out of the ground, as near to a point as there is room for it. */
export function master(r: Realm, kind: FoeKind, at: Spot, near: number, share = 1): Foe | null {
  const q = room(r, at, near, 1.5, 1.8);
  const f = q && r.spawn(kind, q.x, q.y, q.z);
  return f ? Object.assign(f, { act: 'rise', t: 0, long: 1.6, room: CALLED, hp: f.hp * share, max: f.max * share }) : null;
}
/** Whoever belongs to the wave and has stayed away from everybody sinks into the ground and comes up again nearer. Else a wave could wait for somebody who hangs in a corner. */
export function gather(r: Realm, at: Spot, near: number): void {
  for (const f of r.foes) {
    if (f.hp <= 0 || f.room !== CALLED || f.act !== 'walk' || r.heroes.some((h) => !h.down && !h.gone && Math.hypot(h.x - f.x, h.z - f.z) < near + 5)) continue;
    const q = room(r, at, near, f.r + 0.25, f.h * 0.4);
    if (q) Object.assign(f, { ...q, ox: q.x, oy: q.y, oz: q.z, vx: 0, vy: 0, vz: 0, act: 'rise', t: 0, long: 1.2, hung: 0 });
  }
}
/** Seconds in which nobody of them falls until the first ones are fetched, and until the next look. */
const WAITS = 20;
const AGAIN = 10;
export class Patience {
  private many = 0;
  private t = 0;
  step(r: Realm, at: Spot, many: number, dt: number): void {
    this.t = many === this.many ? this.t + dt : 0;
    this.many = many;
    if (!many || this.t < WAITS) return;
    this.t = WAITS - AGAIN;
    gather(r, at, 12);
  }
}
/** A spot about so far from a point where somebody that thick can stand. */
function room(r: Realm, at: Spot, near: number, fat: number, up: number): Spot | null {
  const a0 = r.rnd() * 6.28;
  for (let n = 0; n < 60; n++) {
    const a = a0 + n * 0.9;
    const d = near + (n % 5) * 1.5;
    const [x, z] = [at.x + Math.cos(a) * d, at.z + Math.sin(a) * d];
    const y = floorAt(r.place, x, z);
    if (Math.abs(y - at.y) <= 1.6 && openAt(r.place, x, y + up, z, fat)) return { x, y, z };
  }
  return null;
}
export const called = (r: Realm): number => r.foes.reduce((n, f) => n + (f.room === CALLED && f.hp > 0 ? 1 : 0), 0);
/** Whoever was called crumbles. */
export function dismiss(r: Realm): void {
  for (const f of [...r.foes]) if (f.hp > 0 && f.act !== 'sleep' && f.kind !== 'dummy' && !isBoss(f.kind)) r.harm(f, 1e9, null, { how: 'burn' });
}

/** Who waits in a pack once the run is hot: more of the same, and more often with a champion. The same on both ends of a line. */
export function crowdOf(pack: Pack, n: number, heat: Heat, seed: number, lead: FoeKind = 'knight'): { kinds: string[]; elite: boolean } {
  const elite = pack.elite || luck(n, 77, seed) < heat.elites;
  const kinds = elite && !pack.elite ? [letterOf(lead), ...pack.kinds] : [...pack.kinds];
  const common = kinds.filter((k) => !HEAVY.has(LETTER[k]!));
  for (let more = Math.floor(pack.kinds.length * (heat.many - 1) + luck(n, 78, seed)), i = 0; more > 0 && common.length; more--, i++) kinds.push(common[Math.floor(luck(n, i, seed ^ 0x55) * common.length)]!);
  return { kinds, elite };
}
