import type { Lang } from '../../app/settings';

export const MAX_CLUE = 24;
export type ClueError = 'clueEmpty' | 'clueWords' | 'clueLong' | 'clueOnBoard' | 'clueForm';

/** Letters and digits only, so that "ice-cream" and "Icecream" are the same thing. */
export const plain = (w: string): string => w.normalize('NFC').toLocaleLowerCase('uk').replace(/[^\p{L}\p{M}\p{N}]/gu, '');

const ENDING = /[аеєиіїоуюяьй]$/;
/** Ukrainian words change their ending: "хвилі" gives "Хвиля" away as surely as the word itself. */
const sameWord = (a: string, b: string): boolean => a.length >= 4 && a.length === b.length && a.slice(0, -1) === b.slice(0, -1) && ENDING.test(a) && ENDING.test(b);

/** One word that does not say any word still lying face down, nor a piece of one. */
export function checkClue(raw: unknown, hidden: readonly string[], lang: Lang): { word: string } | { error: ClueError; with?: string } {
  const word = String(raw ?? '')
    .normalize('NFC')
    .trim();
  if (!word) return { error: 'clueEmpty' };
  if (/\s/.test(word)) return { error: 'clueWords' };
  if (word.length > MAX_CLUE) return { error: 'clueLong' };
  if (!/^[\p{L}\p{M}\p{N}]+(?:['’ʼ-][\p{L}\p{M}\p{N}]+)*$/u.test(word)) return { error: 'clueForm' };
  const clue = plain(word);
  for (const w of hidden) {
    // A phrase of the friends' own is protected word by word.
    const parts = [plain(w), ...w.split(/[ -]/).filter((p) => p.length > 2).map(plain)];
    if (parts.some((p) => p && (p.includes(clue) || clue.includes(p) || (lang === 'uk' && sameWord(p, clue))))) return { error: 'clueOnBoard', with: w };
  }
  return { word };
}
