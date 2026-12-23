import type { Lang } from '../../../app/settings';
import { plain } from '../clue';
import type { PackId } from '../engine';
import { en } from './en';
import { uk } from './uk';

export interface WordBook {
  /** Words by pack, separated by spaces. */
  packs: Record<PackId, string>;
  /** What belongs together: words that name the idea, and words on the board it brings to mind. This is all the bots know. */
  ideas: readonly (readonly [names: string, words: string])[];
}

const BOOKS: Record<Lang, WordBook> = { en, uk };
const split = (s: string): string[] => s.trim().split(/\s+/);
const perLang = <T>(f: (b: WordBook) => T): Record<Lang, T> => ({ en: f(BOOKS.en), uk: f(BOOKS.uk) });

export const PACKS = perLang((b) => Object.fromEntries(Object.entries(b.packs).map(([id, words]) => [id, split(words)])) as Record<PackId, string[]>);

export interface Idea {
  names: string[];
  words: ReadonlySet<string>;
}
/** Ideas may mention words that are in no pack: they still help a bot to understand a clue. */
export const IDEAS = perLang((b) => b.ideas.map(([names, words]): Idea => ({ names: split(names), words: new Set(split(words).map(plain)) })));
