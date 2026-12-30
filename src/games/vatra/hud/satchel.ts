import { count, GRADES, isShard, ITEM_IDS, ITEMS, SHARDS, type Grade, type ItemId, type Satchel, type ShardId } from '../items/items';

export type Carried = readonly (readonly [ItemId, number])[];

/** What a party carries, the rarest first, and within a grade as the items are listed. */
export function carried(s: Satchel): Carried {
  return ITEM_IDS.flatMap((id): [ItemId, number][] => (count(s, id) > 0 ? [[id, count(s, id)]] : [])).sort((a, b) => GRADES.indexOf(ITEMS[b[0]].grade) - GRADES.indexOf(ITEMS[a[0]].grade));
}
/** So many fit. When there are more, the last place says how many are missing. */
export function fold(all: Carried, room: number): { shown: Carried; rest: number } {
  if (all.length <= room) return { shown: all, rest: 0 };
  const shown = all.slice(0, Math.max(0, room - 1));
  return { shown, rest: all.length - shown.length };
}
export const gradeOfThing = (id: ItemId | ShardId): Grade => (isShard(id) ? GRADES[SHARDS.indexOf(id)]! : ITEMS[id].grade);
