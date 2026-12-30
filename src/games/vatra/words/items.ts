import { CARDS, type CardId } from '../items/cards';
import { gains, isShard, ITEMS, type ItemId, type ShardId } from '../items/items';
import { thingsEn } from './items.en';
import { thingsUk, type Things } from './items.uk';

export { thingsEn, thingsUk };
export type { Things };

/** Puts the numbers of the rules into a line. A tenth is still worth a word. */
export const filled = (w: Things, line: string, n: readonly number[]): string =>
  // A number and its unit stay on one line.
  line.replace(/\{(\d)\}( (?=[смsm](?![\p{L}\d])))?/gu, (_, i: string, gap?: string) => String(Math.round((n[Number(i)] ?? 0) * 10) / 10).replace('.', w === thingsUk ? ',' : '.') + (gap ? '\u00a0' : ''));

/** What `n` of an item do together. */
export function itemText(w: Things, id: ItemId | ShardId, n = 1): string {
  if (isShard(id)) return w.shards[id][1];
  const many = Math.max(1, n);
  return filled(w, w.relics[id][1], ITEMS[id].tells(gains({ [id]: many }), many));
}
export const itemName = (w: Things, id: ItemId | ShardId): string => (isShard(id) ? w.shards[id][0] : w.relics[id][0]);
/** What a card does once one has `n` of it. */
export const cardText = (w: Things, id: CardId, n = 1): string => filled(w, w.cards[id][1], CARDS[id].tells(Math.max(1, Math.min(CARDS[id].most, n))));
