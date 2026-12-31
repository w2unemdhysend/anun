import { dice } from '../audio/dice';
import type { ChaosCard } from '../realm/types';

/** The Deck of Chaos: every so many seconds of a run a card turns over, and for a while it counts for everybody. */
export const CHAOS = ['plus', 'reverse', 'skip', 'wild'] as const satisfies readonly ChaosCard[];
export const EVERY = 90;
export const OPEN = 30;

/** Card number `n`, from 1 on. Each of the four comes once in every round of four, and never the same one twice in a row. */
export function cardAt(seed: number, n: number): ChaosCard {
  const round = Math.floor((n - 1) / CHAOS.length);
  return shuffled(seed, round)[(n - 1) % CHAOS.length]!;
}
function shuffled(seed: number, round: number): ChaosCard[] {
  const rnd = dice((seed ^ Math.imul(round + 1, 0x9e3779b1)) >>> 0);
  const out: ChaosCard[] = [...CHAOS];
  for (let i = out.length - 1; i > 0; i--) {
    const k = Math.floor(rnd() * (i + 1));
    [out[i], out[k]] = [out[k]!, out[i]!];
  }
  // The last one of the round before must not begin this one.
  if (round > 0 && out[0] === shuffled(seed, round - 1)[CHAOS.length - 1]) [out[0], out[1]] = [out[1]!, out[0]!];
  return out;
}

export interface Turned {
  /** Which card this is, counted from the beginning of the run. 0: none yet. */
  n: number;
  card: ChaosCard | null;
  /** Seconds it still lies open, and seconds until the next one. */
  open: number;
  next: number;
}
/** What lies on the table after so many seconds of a run. */
export function turned(seed: number, time: number): Turned {
  const n = Math.max(0, Math.floor(time / EVERY));
  const into = Math.max(0, time) - n * EVERY;
  const open = n > 0 ? Math.max(0, OPEN - into) : 0;
  return { n, card: open > 0 ? cardAt(seed, n) : null, open, next: EVERY - into };
}
