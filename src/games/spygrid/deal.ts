import type { Lang } from '../../app/settings';
import { BLACK, NEUTRAL, type Color, type Mode, type Rules, type Size } from './engine';
import { PACKS } from './words';

export const teamsOf = (mode: Mode): number => ({ duel: 2, trio: 3, coop: 1 })[mode];
export const sizeOf = (r: Pick<Rules, 'size'>): number => r.size * r.size;

/** Words per team in turn order. Whoever starts has one more to find. */
const SHARES: Record<Mode, Record<Size, readonly number[]>> = {
  duel: { 4: [6, 5], 5: [9, 8], 6: [13, 12] },
  trio: { 4: [4, 3, 3], 5: [6, 5, 5], 6: [9, 8, 8] },
  coop: { 4: [6], 5: [10], 6: [15] },
};
/** Turns a co-op team has to find them all. */
export const TURNS: Record<Size, number> = { 4: 4, 5: 6, 6: 8 };

export function shuffled<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** The colours of a board in order, still to be shuffled. */
export function dealKey(r: Pick<Rules, 'size' | 'mode' | 'blacks'>, first: number): Color[] {
  const shares = SHARES[r.mode][r.size];
  const key = shares.flatMap((n, i) => Array<Color>(n).fill(((first + i) % shares.length) as Color));
  key.push(...Array<Color>(r.blacks).fill(BLACK));
  return [...key, ...Array<Color>(sizeOf(r) - key.length).fill(NEUTRAL)];
}

/* ------------------------------------------------------------ words */

export const MAX_CUSTOM = 150;
/** Longer ones would not be readable on a phone. */
export const MAX_WORD = 16;

const same = (w: string): string => w.toLocaleLowerCase('uk');

/** The friends' own words: one per line, or separated by commas. Short phrases are welcome. */
export function customWords(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/[\n,;]+/)) {
    const word = raw
      .normalize('NFC')
      .replace(/[^\p{L}\p{M}\p{N}'’ʼ \-]/gu, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_WORD)
      .trim();
    if (word.length < 2 || seen.has(same(word))) continue;
    seen.add(same(word));
    out.push(word[0]!.toLocaleUpperCase('uk') + word.slice(1));
    if (out.length >= MAX_CUSTOM) break;
  }
  return out;
}

/**
 * Words for one board. A word comes back only after everything in the chosen packs has been on the table.
 * Own words get up to half of the board, or all of it when no pack is chosen, so inside jokes really turn up.
 */
export function dealWords(rules: Rules, lang: Lang, used: readonly string[], random: () => number): { words: string[]; used: string[] } {
  const n = sizeOf(rules);
  const own = customWords(rules.custom);
  const mine = new Set(own.map(same));
  const chosen = rules.packs.flatMap((id) => PACKS[lang][id]).filter((w) => !mine.has(same(w)));
  // Too few own words and no pack: the classic ones help out.
  const packs = chosen.length + own.length >= n ? chosen : PACKS[lang].classic.filter((w) => !mine.has(same(w)));
  const seen = new Set(used);
  const words: string[] = [];
  const draw = (pool: readonly string[], want: number): void => {
    const free = pool.filter((w) => !words.includes(w));
    let fresh = shuffled(free.filter((w) => !seen.has(w)), random);
    if (fresh.length < want) {
      // The rest of the pool first, then it starts over.
      words.push(...fresh);
      want -= fresh.length;
      for (const w of pool) seen.delete(w);
      fresh = shuffled(free.filter((w) => !fresh.includes(w)), random);
    }
    words.push(...fresh.slice(0, want));
  };
  const share = Math.min(own.length, rules.packs.length ? Math.ceil(n / 2) : n);
  draw(own, share);
  draw(packs, Math.min(n - share, packs.length));
  if (words.length < n) draw(own, n - words.length);
  for (const w of words) seen.add(w);
  return { words: shuffled(words, random), used: [...seen] };
}
