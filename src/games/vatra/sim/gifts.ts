import { BOONS, CHARMS, CRAFTS, type GiftId, type Hero, type Offer } from '../types';
import { GIFTS, OFFERS, ROOM } from './data';

/** How likely a gift is among the offers. What one already has comes more often, so a hero grows in one direction. */
const LIKELY = { held: 1.7, craft: 1.5, charm: 1.15, boon: 1 };

/** Three different gifts one hero can take now, fewer when hardly anything is left. */
export function offersFor(hero: Pick<Hero, 'cls' | 'gifts'>, random: () => number): Offer[] {
  const held = { boon: 0, charm: 0, craft: 0 };
  for (const id in hero.gifts) held[GIFTS[id as GiftId].kind]++;
  const open = {
    boon: held.boon < ROOM.boons,
    charm: held.charm < ROOM.charms && held.charm + held.craft < ROOM.fighting,
    craft: held.charm + held.craft < ROOM.fighting,
  };
  const pool: { gift: GiftId; level: number; weight: number }[] = [];
  for (const gift of [...BOONS, ...CHARMS, ...CRAFTS[hero.cls]] as GiftId[]) {
    const { kind, max } = GIFTS[gift];
    const level = hero.gifts[gift] ?? 0;
    if (level < max && (level || open[kind])) pool.push({ gift, level: level + 1, weight: LIKELY[kind] * (level ? LIKELY.held : 1) });
  }
  const offers: Offer[] = [];
  while (offers.length < OFFERS && pool.length) {
    let at = random() * pool.reduce((sum, one) => sum + one.weight, 0);
    const i = Math.max(0, pool.findIndex((one) => (at -= one.weight) < 0));
    const [one] = pool.splice(i, 1);
    offers.push({ gift: one!.gift, level: one!.level, max: GIFTS[one!.gift].max });
  }
  return offers;
}
