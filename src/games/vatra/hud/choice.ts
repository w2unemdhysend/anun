import { CARDS, type CardId } from '../items/cards';
import type { Offer } from '../items/economy';
import { GRADES, ITEMS, type Grade, type ItemId } from '../items/items';
import type { Hero } from '../realm/types';

/** Choosing: a card on every level, an item under the seal of command, what goes under the millstones. No page and no clock in here. */

export interface Choice {
  id: number;
  of: Offer['of'];
  list: readonly (CardId | ItemId)[];
  /** How many the hero or the party has of each already. */
  have: readonly number[];
  /** Further ones that wait behind this one. */
  more: number;
}
/** Fingers that are striking right now shall not choose anything by accident. In seconds. */
export const DEAF = 0.45;

export function choiceOf(offers: readonly Offer[], seat: number, h: Pick<Hero, 'cards'>, items: Partial<Record<string, number>>, owed = 0): Choice | null {
  const own = offers.filter((o) => o.seat === seat);
  const o = own[0];
  if (!o) return null;
  return { id: o.id, of: o.of, list: o.list, have: o.list.map((id) => (o.of === 'card' ? (h.cards[id as CardId] ?? 0) : (items[id] ?? 0))), more: own.length - 1 + owed };
}
export const gradeOf = (of: Offer['of'], id: CardId | ItemId): Grade => (of === 'card' ? CARDS[id as CardId].grade : ITEMS[id as ItemId].grade);

/** Which one a key means, or null when it means none. -1 is the refusal. */
export function keyed(c: Choice, code: string): number | null {
  const n = Number(/^(?:Digit|Numpad)([0-9])$/.exec(code)?.[1] ?? NaN);
  if (Number.isNaN(n)) return null;
  if (n === 0) return c.of === 'scrap' ? -1 : null;
  return n <= c.list.length ? n - 1 : null;
}
/** The next one to the left or the right, around the end. */
export const beside = (c: Choice, at: number, by: -1 | 1): number => (at + by + c.list.length) % c.list.length;
/** The rarest one is looked at first, and of equals the first. */
export function best(c: Choice): number {
  const worth = c.list.map((id) => GRADES.indexOf(gradeOf(c.of, id)));
  return worth.indexOf(Math.max(...worth));
}
