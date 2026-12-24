import { signal } from '@preact/signals';
import type { Dict } from '../../i18n/uk';
import { DRAW2, rankOf, REVERSE, SKIP, WILD, WILD4, type Rules } from './engine';

/** What the table can tell about its own rules and cards while a match is on. */

type Texts = Dict['games']['anun'];
const HOUSE = ['stacking', 'sevenZero', 'jumpIn', 'drawToMatch', 'forcePlay', 'bluffing'] as const;
export type House = (typeof HOUSE)[number];

/** The house rules that are on, in the order of the lobby. */
export const inForce = (r: Rules): House[] => HOUSE.filter((k) => (k === 'stacking' ? r.stacking !== 'off' : r[k]));

export interface RuleLine {
  key: House | 'format' | 'timer';
  name: string;
  text: string;
}
/** Everything that holds in this match, in words. */
export const ruleLines = (tr: Texts['rules'], r: Rules): RuleLine[] => [
  ...inForce(r).map((key) => ({ key, name: tr[key].name, text: key === 'stacking' ? tr.stacking[r.stacking] : tr[key].on })),
  { key: 'format', name: tr.format.name, text: tr.format[r.format] },
  { key: 'timer', name: tr.timer.name, text: r.timer ? tr.timer.on(r.timer) : tr.timer.off },
];

/** What a card does under these rules, or null for a plain number. */
export function cardNote({ notes }: Texts, id: number, r: Rules, players: number): string | null {
  switch (rankOf(id)) {
    case SKIP:
      return notes.skip;
    case REVERSE:
      return players === 2 ? notes.reverseTwo : notes.reverse;
    case DRAW2:
      return r.stacking === 'off' ? notes.draw2 : notes.draw2Stack;
    case WILD:
      return notes.wild;
    case WILD4:
      return r.bluffing ? notes.wild4Bluff : notes.wild4;
    case 7:
      return r.sevenZero ? notes.seven : null;
    case 0:
      return r.sevenZero ? notes.zero : null;
    default:
      return null;
  }
}

/** The card somebody has stayed on long enough to want to know more, or -1. */
export const inspect = signal(-1);
let timer: ReturnType<typeof setTimeout> | undefined;
/** Every other card starts the wait anew, so sliding over the hand never makes notes flicker. */
export function linger(card: number, ms: number): void {
  clearTimeout(timer);
  inspect.value = -1;
  if (card >= 0) timer = setTimeout(() => (inspect.value = card), ms);
}
