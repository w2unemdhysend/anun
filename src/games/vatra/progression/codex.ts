import { HEAVY, LETTER } from '../realm/kinds';
import type { FoeKind } from '../realm/types';
import { BiomeRegistry } from '../world/biomes/registry';
import { BIOMES, type BiomeId } from '../world/plan';
import { MASTERS, type LandLog, type Ledger } from './forge';

/** What the ground of a land does to people. The words for them stand in words/forge. */
export const HAZARDS = ['lava', 'chasm', 'deep', 'abyss', 'ice', 'flood', 'pools', 'shore', 'brush', 'pods', 'caps', 'low', 'gears', 'steams', 'gusts'] as const;
export type HazardId = (typeof HAZARDS)[number];

export interface Page {
  id: BiomeId;
  /** Somebody was there. Until then only the closed page is shown. */
  known: boolean;
  log: LandLog | null;
  foes: FoeKind[];
  master: FoeKind;
  hazards: HazardId[];
  /** The land one comes through to get there. */
  from: BiomeId;
}

/** Straight from the rules of the land, so the page never says something else than the game does. */
export function hazardsOf(id: BiomeId): HazardId[] {
  const { pit, nature } = BiomeRegistry[id];
  return HAZARDS.filter((h) => h === pit || Boolean(nature[h as keyof typeof nature]));
}
export function pageOf(l: Ledger, id: BiomeId): Page {
  const { crowd, keepers, boss, from } = BiomeRegistry[id];
  // The big ones last: they lead the others, and one of them keeps the middle of the way.
  const foes = [...new Set([...[...crowd.join('')].map((c) => LETTER[c]!).filter((k) => !HEAVY.has(k)), ...keepers])];
  return { id, known: l.open || Boolean(l.lands[id]), log: l.lands[id] ?? null, foes, master: boss, hazards: hazardsOf(id), from };
}
export const pagesOf = (l: Ledger): Page[] => BIOMES.map((id) => pageOf(l, id));

/** Every master there is, with how often it fell. */
export const trophies = (l: Ledger): { id: FoeKind; n: number }[] => MASTERS.map((id) => ({ id, n: l.masters[id] ?? 0 }));
