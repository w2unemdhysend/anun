import type { Lang } from '../../app/settings';
import type { BotLevel } from '../types';
import { checkClue, plain } from './clue';
import { ENDLESS, type PlayerView } from './engine';
import { IDEAS, type Idea } from './words';

/** The bots think in ideas: "ocean" brings anchors, whales and pirates to mind. They see only what a person in their seat sees. */

/** "sailing" is close to "sail", "хвилею" to "хвиля". */
function near(a: string, b: string): boolean {
  const short = Math.min(a.length, b.length);
  if (short < 4) return false;
  let n = 0;
  while (n < short && a[n] === b[n]) n++;
  return n >= Math.max(4, short > 4 ? short - 1 : short);
}

const memo = new Map<string, { idea: Idea; weight: number }[]>();
/** Ideas a clue brings to mind, the obvious ones with more weight. */
function thinkOf(clue: string, lang: Lang): { idea: Idea; weight: number }[] {
  const key = `${lang}:${clue}`;
  let found = memo.get(key);
  if (!found) {
    found = IDEAS[lang].flatMap((idea) => {
      const names = idea.names.map(plain);
      const weight = names.includes(clue) ? 1 : names.some((n) => near(n, clue)) ? 0.8 : idea.words.has(clue) ? 0.45 : [...idea.words].some((w) => near(w, clue)) ? 0.35 : 0;
      return weight ? [{ idea, weight }] : [];
    });
    if (memo.size > 400) memo.clear();
    memo.set(key, found);
  }
  return found;
}

/** "7-letter": the way out when nothing fits, for words of the friends' own above all. */
const LETTERS: Record<Lang, string> = { en: 'letter', uk: 'літерні' };
const lengthOf = (clue: string): number | null => (/^\d+(-\p{L}+)?$/u.test(clue) ? parseInt(clue, 10) : null);

/** How much a clue points at each word, from 0 to about 1.4. */
function pull(clue: string, words: readonly string[], lang: Lang): number[] {
  const n = lengthOf(clue);
  if (n !== null) return words.map((w) => Number(plain(w).length === n));
  const ideas = thinkOf(plain(clue), lang);
  return words.map((w) => {
    const hits = ideas.filter(({ idea }) => idea.words.has(plain(w))).map((x) => x.weight);
    return hits.length ? Math.max(...hits) + 0.1 * (hits.length - 1) : 0;
  });
}

/** Whether bots would make anything of this clue. Shown to a captain who leads them. */
export const botsKnow = (clue: string, lang: Lang): boolean => lengthOf(clue) !== null || thinkOf(plain(clue), lang).length > 0;

const REACH: Record<BotLevel, number> = { chill: 2, smart: 3, ruthless: 4 };

export function chooseClue(v: PlayerView, level: BotLevel, random: () => number): { word: string; count: number } | null {
  const key = v.key;
  if (!key) return null;
  const hidden = v.words.flatMap((_, i) => (v.tiles[i] === null ? [i] : []));
  const words = hidden.map((i) => v.words[i]!);
  const used = new Set(v.log.filter((e) => e.word !== null).map((e) => plain(e.word!)));
  const lengths = [...new Set(words.map((w) => plain(w).length))];
  const names = IDEAS[v.lang].flatMap((idea) => {
    // Most ideas have nothing to do with this board: only the promising ones are looked at closely.
    const own = hidden.filter((i) => key[i] === v.team && idea.words.has(plain(v.words[i]!))).length;
    return own ? idea.names.slice(0, 4) : [];
  });
  const options = [...names, ...lengths.flatMap((n) => [`${n}-${LETTERS[v.lang]}`, String(n)])].flatMap((word, order) => {
    if ('error' in checkClue(word, words, v.lang)) return [];
    const force = pull(word, words, v.lang);
    let own = 0;
    // Saying the same thing twice is dull, but better than saying nothing.
    let score = used.has(plain(word)) ? -1 : 0;
    for (const [k, i] of hidden.entries()) {
      const f = force[k]!;
      if (!f) continue;
      const color = key[i]!;
      if (color === v.team) own++;
      else score -= color === 4 ? 6 * f : color === 3 ? 0.35 * f : 0.9 * f;
    }
    if (!own) return [];
    const count = Math.min(own, REACH[level]);
    // The first name of an idea is its plainest one. Counting letters is left for boards without a single idea.
    return [{ word, count, score: score + count - (lengthOf(word) === null ? 0.02 * (order % 4) : 3.2) + random() * (level === 'chill' ? 1.6 : 0.25) }];
  });
  const best = options.sort((a, b) => b.score - a.score)[0];
  if (best) return { word: best.word, count: best.count };
  // Boards that leave no legal word at all do not happen with real words, but a bot must never get stuck.
  for (let n = 1; n < 100; n++) if (!('error' in checkClue(String(n), words, v.lang))) return { word: String(n), count: 0 };
  return null;
}

const SLIPS: Record<BotLevel, number> = { chill: 0.2, smart: 0.07, ruthless: 0 };

/** The tile an agent would turn over next, or null to stop here. */
export function chooseGuess(v: PlayerView, level: BotLevel, random: () => number): number | null {
  if (!v.clue) return null;
  const { word, count } = v.clue;
  const hidden = v.words.flatMap((_, i) => (v.tiles[i] === null ? [i] : []));
  const words = hidden.map((i) => v.words[i]!);
  const best = (clue: string, floor: number): number | null => {
    const force = pull(clue, words, v.lang).map((f) => (f >= floor ? f + random() * 0.05 : 0));
    const top = force.indexOf(Math.max(...force));
    return force[top] ? hidden[top]! : null;
  };
  if (count === 0) return null;
  if (count === ENDLESS || v.hits < count) {
    const pick = best(word, 0.01);
    if (pick === null || random() >= SLIPS[level]) return pick;
    return hidden[Math.floor(random() * hidden.length)]!;
  }
  // One guess more than the number: for a word an earlier clue left behind.
  if (level === 'chill') return null;
  const old = v.log.slice(0, -1).filter((e) => e.team === v.team && e.word !== null && e.count > 0 && e.count < ENDLESS && e.hits.filter((h) => h.color === v.team).length < e.count);
  for (const e of old.reverse()) {
    const pick = best(e.word!, 0.8);
    if (pick !== null) return pick;
  }
  return null;
}
