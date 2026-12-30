import type { Tier } from '../../../perf/tiers';

/** How many of the dead are on their feet at once. The machine of the host decides, for everybody in the place. */
export const MOST_FOES: Record<Tier, number> = { lite: 35, low: 55, balanced: 85, high: 120, ultra: 160 };
/** Shots, ground that is something else, and marks of danger: whatever is oldest goes first. */
export const MOST_SHOTS = 220;
export const MOST_ZONES = 48;
export const MOST_OMENS = 40;
