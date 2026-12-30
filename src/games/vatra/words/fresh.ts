import { ITEMS, type ItemId } from '../items/items';
import type { Fresh } from '../progression/haul';
import { clockOf } from '../ui/pen';
import { en } from './forge.en';
import { uk } from './forge.uk';
import { en as hallEn, uk as hallUk } from './hall';
import { itemName, thingsEn, thingsUk } from './items';

/** One line for the page at the end of a run, or an empty one for a thing this version has no name for. */
export function freshLine(n: Fresh, lang: 'en' | 'uk'): string {
  const [w, hall, things] = lang === 'uk' ? [uk, hallUk, thingsUk] : [en, hallEn, thingsEn];
  const { news } = w;
  switch (n.k) {
    case 'reward':
      return news.reward(w.rewards[n.id][0]);
    case 'atlas':
      return news.atlas;
    case 'best':
      return news[n.what](n.n);
    case 'class':
      return n.n ? news.mastery(hall.classes[n.id].name, w.mastery.steps[n.n - 1]!) : '';
    case 'land':
      return news.land(hall.biomes[n.id]);
    case 'master':
      return news.master(hall.foes[n.id as keyof typeof hall.foes]);
    case 'time':
      return news.time(hall.biomes[n.id], clockOf(n.n));
    case 'item':
      return Object.hasOwn(ITEMS, n.id) ? news.item(itemName(things, n.id as ItemId)) : '';
  }
}
