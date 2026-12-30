import { turned, type Cards } from '../items/cards';
import { PLANS, type Skill } from '../player/classes';
import type { Slot } from '../player/moves';
import type { Hero } from '../realm/types';
import type { PathId } from './paths';

/** Skills that a path turns into something else. */
const MORE: Partial<Record<PathId, Partial<Record<Slot, Skill>>>> = {
  // The ground opens farther and wider.
  titan: { special: { ...PLANS.warrior.special, reach: 12.5, r: 2.2, push: 760 } },
  // Light that stands as long as the button is held.
  inquisitor: { primary: { kind: 'beam', long: 0.3, at: 0.04, cool: 0, dmg: 52, push: 0, up: 0, reach: 17, r: 0.42, how: 'light' } },
  whirl: { special: { ...PLANS.reaper.special, long: 1.4, reach: 5.2, r: 5.2, dmg: 27, blood: 0.14 } },
  striker: { special: { ...PLANS.artificer.special, recoil: 24 }, primary: { ...PLANS.artificer.primary, recoil: 4.5 } },
};
/** What a button does in the hands of this hero. */
export function kit(h: Pick<Hero, 'cls' | 'path'> & { cards?: Cards }, slot: Slot): Skill {
  const base = (h.path && MORE[h.path]?.[slot]) || PLANS[h.cls][slot];
  return h.cards ? turned(h.cards, h.cls, h.path, slot, base) : base;
}
