import { signal } from '@preact/signals';
import type { GameId } from '../games/cores';
import type { Stats } from '../profile/stats';
import { textStore } from './storage';

/**
 * Advice for somebody's first match of a game: one short line at a time, right where it is needed. Each is given once,
 * and all of them are over with that match. People who have played before never see any, unless they ask for it.
 */
export interface Kept {
  /** What has been said already, by game. */
  seen: Record<string, string[]>;
  /** Games that need no more advice. */
  done: string[];
  /** Asked for in Settings: from then on the records do not matter. */
  again: boolean;
}

/** The card game and the advice to shout had another name until 2027. */
const nameOf = (id: string): string => (id === 'anun' ? 'adun' : id);
const words = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 40).map(nameOf) : []);

export function cleanKept(raw: unknown): Kept {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Kept>;
  const seen = Object.entries(r.seen && typeof r.seen === 'object' ? r.seen : {}).flatMap(([game, list]) => (words(list).length ? [[nameOf(game), words(list)] as const] : []));
  return { seen: Object.fromEntries(seen), done: words(r.done), again: r.again === true };
}

/** The records of the player tell who already knows a game. */
const PLAYED: Record<GameId, (s: Stats) => boolean> = {
  adun: (s) => s.rounds > 0,
  spygrid: (s) => s.gridWords > 0 || s.gridWins > 0,
  memes: (s) => s.memes > 0,
};

/** Whether there may still be advice in this game. Once it has begun it goes on to the end of the match. */
export const isOpen = (k: Kept, game: GameId, stats: Stats): boolean => !k.done.includes(game) && (k.again || !!k.seen[game] || !PLAYED[game](stats));

/** The first of the lines that suit the moment and have not been said yet. */
export const nextOf = (k: Kept, game: GameId, fits: readonly string[]): string | null => fits.find((id) => !k.seen[game]?.includes(id)) ?? null;

export const learn = (k: Kept, game: GameId, id: string): Kept => (k.seen[game]?.includes(id) ? k : { ...k, seen: { ...k.seen, [game]: [...(k.seen[game] ?? []), id] } });

export const finish = (k: Kept, game: GameId): Kept => (k.done.includes(game) ? k : { ...k, done: [...k.done, game] });

export const restart = (): Kept => ({ seen: {}, done: [], again: true });

/* ------------------------------------------------------------ in this browser */

const KEY = 'adun.lessons';
const read = (): unknown => {
  try {
    return JSON.parse(textStore('localStorage')?.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
};

export const kept = signal<Kept>(cleanKept(read()));

export function keep(next: Kept): void {
  if (next === kept.peek()) return;
  kept.value = next;
  try {
    textStore('localStorage')?.setItem(KEY, JSON.stringify(next));
  } catch {
    // A full or blocked store: then the advice comes once more after a reload.
  }
}
