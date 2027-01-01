/** Totals that only grow. */
export const COUNTS = [
  'matches',
  'onlineWins',
  'botWins',
  'friendMatches',
  'hosted',
  'ruledWins',
  'rounds',
  'points',
  'actions',
  'wild4',
  'wildFinish',
  'cleanRounds',
  'jumps',
  'swaps',
  'shouts',
  'catches',
  'bluffs',
  'stickers',
  'gridWins',
  'gridWords',
  'memes',
  'memeFives',
  'memeWins',
] as const;
/** Personal bests. */
export const PEAKS = ['stack', 'bestRound', 'table', 'combo', 'ownStickers', 'bestMeme', 'vatra'] as const;
export type CountId = (typeof COUNTS)[number];
export type PeakId = (typeof PEAKS)[number];

export interface Stats extends Record<CountId | PeakId, number> {
  /** Matches played with a house rule on, by "game:rule". */
  rules: Record<string, number>;
}

/**
 * What one player has just achieved, in words that suit any game. Games report these; the profile
 * decides what they are worth and never needs to know a card from a word.
 */
export interface Deeds {
  add?: Partial<Record<CountId, number>>;
  peak?: Partial<Record<PeakId, number>>;
  round?: { won: boolean };
  /** House rules the match was played with, by the game's own names. */
  match?: { won: boolean; rules: string[] };
}

export const freshStats = (): Stats => ({ ...(Object.fromEntries([...COUNTS, ...PEAKS].map((k) => [k, 0])) as Record<CountId | PeakId, number>), rules: {} });

const whole = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(1e9, Math.floor(v)) : 0);

export function cleanStats(raw: unknown): Stats {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Stats>;
  const out = freshStats();
  for (const k of [...COUNTS, ...PEAKS]) out[k] = whole(r[k]);
  for (const [saved, n] of Object.entries(r.rules && typeof r.rules === 'object' ? r.rules : {}).slice(0, 80)) {
    // The card game had another name until 2027.
    const key = saved.replace(/^anun:/, 'adun:');
    if (/^[\w-]{1,24}:[\w-]{1,24}$/.test(key) && whole(n)) out.rules[key] = whole((out.rules[key] ?? 0) + whole(n));
  }
  return out;
}

export const wins = (s: Stats): number => s.onlineWins + s.botWins;
export const winRate = (s: Stats): number | null => (s.matches ? wins(s) / s.matches : null);

export function favouriteRule(s: Stats): { game: string; rule: string; n: number } | null {
  let best: [string, number] | null = null;
  for (const e of Object.entries(s.rules)) if (!best || e[1] > best[1]) best = e;
  if (!best) return null;
  const [game, rule] = best[0].split(':') as [string, string];
  return { game, rule, n: best[1] };
}
