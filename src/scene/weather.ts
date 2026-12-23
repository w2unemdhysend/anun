import { FULL_SHARDS } from '../perf/tiers';

/** One number for how hard it rains and one for the wind. Drops, waves on the puddles, mist and sound all follow them. */
export interface Weather {
  /** 0 is dry, 1 a downpour. */
  rain: number;
  /** Table units per second, sideways and towards the player. */
  wind: readonly [number, number];
}

/** `t` in seconds. Slow swells that do not line up, and a gust now and then. */
export function weather(t: number): Weather {
  const swell = 0.5 + 0.28 * Math.sin(t * 0.13) + 0.22 * Math.sin(t * 0.071 + 1.9);
  const gust = Math.max(0, Math.sin(t * 0.31 + 0.7) * Math.sin(t * 0.117 + 2.1)) ** 2;
  return {
    rain: 0.58 + 0.28 * swell + 0.14 * gust,
    wind: [2.2 + 2.4 * swell + 5 * gust + 0.8 * Math.sin(t * 0.19), 0.9 * Math.sin(t * 0.23 + 1) - 1.6 * gust],
  };
}

/** Drops on their way at once. `shards` is what the preset allows to float around a table. */
export const dropsOf = (shards: number): number => Math.round(2600 * (shards / FULL_SHARDS) ** 1.6);
