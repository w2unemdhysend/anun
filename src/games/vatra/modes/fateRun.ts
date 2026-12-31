import type { DriftEvent } from '../realm/types';
import { isWeather, type WeatherId } from '../world/weather';

/** What of it goes along with a party from place to place. */
export interface FateRun {
  /** The weather that was chosen at the altar, null: it comes as it likes. */
  sky: WeatherId | null;
  /** Sparks were put in: the Deck of Chaos is in the game until this run is over. */
  deck: boolean;
  /** What has happened last on the road, and lands since then. */
  last: DriftEvent | null;
  since: number;
  /** The number of the card that was turned last. */
  flips: number;
}
export const freshFate = (sky: WeatherId | null = null, deck = false): FateRun => ({ sky, deck, last: null, since: 0, flips: 0 });
export function readFate(v: unknown): FateRun {
  const r = (typeof v === 'object' && v ? v : {}) as Partial<Record<keyof FateRun, unknown>>;
  const n = (q: unknown): number => (typeof q === 'number' && Number.isFinite(q) ? Math.floor(Math.min(1e6, Math.max(0, q))) : 0);
  return { sky: isWeather(r.sky) ? r.sky : null, deck: r.deck === true, last: r.last === 'runner' || r.last === 'beacon' ? r.last : null, since: n(r.since), flips: n(r.flips) };
}
