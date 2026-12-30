import { FOE_ITEMS, foeGains } from '../items/items';
import { dice } from '../audio/dice';
import type { Realm } from '../realm/realm';
import { EVOLVES } from './seals';

/** The seal of evolution: every few minutes the dead find something of what heroes find, and all of them have it from then on. */

export interface Form {
  hp: number;
  dmg: number;
  speed: number;
}
const PLAIN: Form = { hp: 1, dmg: 1, speed: 1 };
/** What the things of the dead do for somebody who is made now. */
export function formOf(r: Realm): Form {
  if (!r.sealed('evolution')) return PLAIN;
  const g = foeGains(r.foeItems);
  return { hp: g.hp, dmg: g.dmg, speed: g.speed };
}
export const evolved = (r: Realm): number => Object.values(r.foeItems).reduce<number>((n, k) => n + (k ?? 0), 0);

/** Only where it is decided. */
export function evolve(r: Realm): void {
  if (!r.sealed('evolution')) return;
  const n = evolved(r);
  if (Math.floor((r.run.time + r.time) / EVOLVES) <= n) return;
  const id = FOE_ITEMS[Math.floor(dice(r.run.seed ^ Math.imul(n + 1, 0x27d4eb2f))() * FOE_ITEMS.length)]!;
  r.foeItems[id] = (r.foeItems[id] ?? 0) + 1;
  r.tell({ e: 'evolve', id });
  r.tell({ e: 'sign', what: 'evolved', n: n + 1 });
}
