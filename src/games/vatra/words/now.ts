import { computed } from '@preact/signals';
import { lang } from '../../../app/settings';
import type { Gear } from '../equipment/types';
import { bagEn } from './bag.en';
import { bagUk } from './bag.uk';
import { en } from './en';
import { gearEn, gearUk, nameOf } from './gear';
import * as halls from './hall';
import { thingsEn, thingsUk } from './items';
import { modesEn, modesUk } from './modes';
import { screenEn } from './screen.en';
import { screenUk } from './screen.uk';
import { uk } from './uk';
import { worldEn, worldUk } from './world';

/** The words of the long night, in the language that is on. */
export const words = computed(() => (lang.value === 'uk' ? uk : en));
/** Those of the sanctuary and everything behind its portals. */
export const hall = computed(() => (lang.value === 'uk' ? halls.uk : halls.en));
/** Those of the modules, the seals and the ways out. */
export const modes = computed(() => (lang.value === 'uk' ? modesUk : modesEn));
/** Those of the items, the cards and what sells them. */
export const things = computed(() => (lang.value === 'uk' ? thingsUk : thingsEn));
/** Those of the screen: what is on in a run, what lies on the altar, the book, the page at the end. */
export const screen = computed(() => (lang.value === 'uk' ? screenUk : screenEn));
/** Those of gear: what it is called, what it gives, and the page of the bag. */
export const gear = computed(() => (lang.value === 'uk' ? gearUk : gearEn));
export const gearName = (g: Pick<Gear, 'base' | 'power'>): string => nameOf(gear.value, g);
/** Those of the weather, the Deck of Chaos and what happens on the road. */
export const world = computed(() => (lang.value === 'uk' ? worldUk : worldEn));
/** Those of the page of the bag, and of the pages beside it. */
export const bags = computed(() => (lang.value === 'uk' ? bagUk : bagEn));
