import { CARDS, type CardId } from '../items/cards';
import type { Offer } from '../items/economy';
import { GRADES, ITEMS, type Grade, type ItemId } from '../items/items';
import type { Binds } from '../player/binds';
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

/** What a key does with `n` cards: to the side, take the one that is looked at, or take one by its number. */
export type Deal = { by: -1 | 1 } | { take: number } | 'take';
/**
 * `still`: the world waits, so the keys for walking and for the hand are free and mean the cards. In a fight that goes on only the arrows,
 * Enter and the numbers do. `no`: one may take nothing, with 0.
 */
export function cardKey(n: number, code: string, binds: Binds, still: boolean, no = false): Deal | null {
  const digit = /^(?:Digit|Numpad)([0-9])$/.exec(code)?.[1];
  if (digit) return Number(digit) === 0 ? (no ? { take: -1 } : null) : Number(digit) <= n ? { take: Number(digit) - 1 } : null;
  if (code === 'ArrowLeft' || (still && binds.left.includes(code))) return { by: -1 };
  if (code === 'ArrowRight' || (still && binds.right.includes(code))) return { by: 1 };
  return code === 'Enter' || code === 'NumpadEnter' || (still && binds.use.includes(code)) ? 'take' : null;
}

/** On a card every sentence is a line of its own, three at most, and none of them needs a full stop. */
export function linesOf(text: string): string[] {
  const all = text.split(/(?<=[.!?…])\s+(?=\p{Lu})/u);
  const three = all.length > 3 ? [...all.slice(0, 2), all.slice(2).join(' ')] : all;
  return three.map((l) => l.trim().replace(/(?<!\.)\.$/, '')).filter(Boolean);
}
