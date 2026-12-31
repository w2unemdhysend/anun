import type { Lang } from '../../../app/settings';
import { HIGH, doomed } from '../player/parkourCombat';
import { overGround } from '../player/parkour';
import type { Weight } from '../player/weight';
import { chainAt } from '../realm/masonry';
import type { Realm } from '../realm/realm';
import type { Hero } from '../realm/types';
import type { Spot } from '../world/plan';

/** What the page says about the own hero in the middle of a fight. Without a page and without a clock. */

/** What the hand or a heavy blow would do right now: end somebody who is broken, alone or with a friend, take hold of a chain, or let it down first. */
export type Deed = 'finish' | 'duo' | 'chain' | 'lower';
export function deedOf(r: Realm, h: Hero): { what: Deed; at: Spot; high: number } | null {
  if (h.down || h.gone) return null;
  const f = doomed(r, h);
  if (f) return { what: r.heroes.some((o) => o !== h && o.m.finish?.foe === f.id) ? 'duo' : 'finish', at: f, high: f.h };
  const chain = chainAt(r, h);
  return chain && { what: chain.up ? 'chain' : 'lower', at: chain.up ? r.place.lifts[chain.i]! : r.place.lifts[chain.i]!.to, high: 2.4 };
}

/** Whole metres of a fall that would count as a plunge, 0 when it would not. While one plunges: from where it began. */
export function fallOf(r: Realm, h: Hero): number {
  if (h.m.plunge !== null) return Math.round(h.m.plunge - (r.place ? h.y - overGround(r.place, h) : h.y));
  if (h.grounded || h.down || h.m.climb) return 0;
  const high = overGround(r.place, h);
  return high >= HIGH && high < 60 ? Math.round(high) : 0;
}
/** The next blow is a sure critical one. */
export const flows = (h: Hero): boolean => h.m.flow > 0 && !h.down;
export const heftOf = (h: Hero): Weight => h.dress.weight;
/** So many charges of a dodge there are to be seen. */
export const slots = (own: number, more: number): number => own + Math.max(0, Math.round(more));

/** Health is rounded up: whoever still stands has at least one. */
export function amounts(n: number, lang: Lang): string {
  const s = String(Math.max(0, Math.ceil(n - 1e-6)));
  return s.length < 4 ? s : s.replace(/\B(?=(\d{3})+$)/g, lang === 'uk' ? '\u202f' : ',');
}
