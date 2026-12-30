import { computed } from '@preact/signals';
import { lang } from '../../../app/settings';
import { en } from './en';
import * as halls from './hall';
import { thingsEn, thingsUk } from './items';
import { modesEn, modesUk } from './modes';
import { screenEn } from './screen.en';
import { screenUk } from './screen.uk';
import { uk } from './uk';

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
