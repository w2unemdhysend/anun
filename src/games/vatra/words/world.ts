import { EVERY, OPEN } from '../modes/deck';
import { ASHEN, RAINED, WET } from '../world/weather';
import { worldEn } from './world.en';
import { worldUk, type World } from './world.uk';

export { worldEn, worldUk };
export type { World };

/** The numbers of the rules, in the order in which the words ask for them. */
const NUMBERS = [WET.storm - 1, WET.frost - 1, 1 - RAINED, ASHEN.rare - 1, ASHEN.void - 1].map((n) => Math.round(n * 100)).concat(EVERY, OPEN);
/** Puts them into a line about the weather or the deck. */
export const worldText = (line: string): string => line.replace(/\{(\d)\}/g, (_, i: string) => String(NUMBERS[Number(i)]));
