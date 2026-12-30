import type { ItemId } from '../items/items';
import { PLAN, type AffixId } from '../maps/waystones';
import { en } from './hall.en';
import { uk, type Hall } from './hall.uk';
import { itemText, thingsEn, thingsUk } from './items';

export { en, uk };
export type { Hall };

/** What an affix does, with the number the rules use. */
export function affixText(w: Hall, id: AffixId): string {
  const { mods, speed, hp, dmg, light, heal } = PLAN[id];
  const less = light ?? heal;
  const k = less !== undefined ? 1 - less : (mods?.packs ?? speed ?? hp ?? dmg ?? 1) - 1;
  return w.altar.affixes[id].replace('{0}', String(Math.round(k * 100)));
}

/** What `n` relics of a kind do, with the numbers the rules use. */
export const relicText = (w: Hall, id: ItemId, n = 1): string => itemText(w === uk ? thingsUk : thingsEn, id, n);
