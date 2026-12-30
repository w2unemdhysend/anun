import { dice } from '../audio/dice';
import type { Mods, Order } from '../world/dig';
import { BIOMES, type BiomeId } from '../world/plan';

/** A stone that opens the way to one dungeon. Its seed is the whole dungeon, its affixes make it harder and richer. */
export const AFFIXES = ['many', 'swift', 'stout', 'fierce', 'masters', 'frozen', 'thorned', 'oily', 'dark', 'thirst'] as const;
export type AffixId = (typeof AFFIXES)[number];
export interface AffixPlan {
  /** How much more ash and stones it brings, 0.2 is a fifth. */
  gain: number;
  mods?: Mods;
  speed?: number;
  hp?: number;
  dmg?: number;
  /** How much of the light is left. */
  light?: number;
  /** How much of a flask works. */
  heal?: number;
}
export const PLAN: Record<AffixId, AffixPlan> = {
  many: { gain: 0.3, mods: { packs: 1.4 } },
  swift: { gain: 0.2, speed: 1.22 },
  stout: { gain: 0.2, hp: 1.35 },
  fierce: { gain: 0.25, dmg: 1.3 },
  masters: { gain: 0.35, mods: { elites: 0.28 } },
  frozen: { gain: 0.12, mods: { ice: 2 } },
  thorned: { gain: 0.15, mods: { spikes: 1 } },
  oily: { gain: 0.12, mods: { barrels: 3 } },
  dark: { gain: 0.15, light: 0.55 },
  thirst: { gain: 0.2, heal: 0.6 },
};

export const RARITIES = ['plain', 'marked', 'rare'] as const;
export type Rarity = (typeof RARITIES)[number];
export const TOP = 10;
export interface Waystone {
  id: number;
  tier: number;
  seed: number;
  biome: BiomeId;
  rarity: Rarity;
  affixes: AffixId[];
}

const HOW_MANY: Record<Rarity, readonly [number, number]> = { plain: [0, 0], marked: [1, 2], rare: [3, 4] };
const clampTier = (t: number): number => Math.max(1, Math.min(TOP, Math.round(t)));

/** Everything about a stone comes out of its seed, so a stone can be sent as three numbers. */
export function stone(seed: number, tier: number, luck = 0): Waystone {
  const rnd = dice(seed ^ 0x51ed270b);
  const r = rnd() - luck;
  const rarity: Rarity = r < 0.12 ? 'rare' : r < 0.48 ? 'marked' : 'plain';
  const [a, b] = HOW_MANY[rarity];
  const list: AffixId[] = [...AFFIXES];
  const affixes: AffixId[] = [];
  for (let n = a + Math.floor(rnd() * (b - a + 1)); n > 0; n--) affixes.push(list.splice(Math.floor(rnd() * list.length), 1)[0]!);
  return { id: seed, tier: clampTier(tier), seed, biome: BIOMES[Math.floor(rnd() * BIOMES.length)]!, rarity, affixes };
}
/** The one that costs nothing: a plain stone of the first tier. */
export const plainStone = (seed: number): Waystone => ({ ...stone(seed, 1), rarity: 'plain', affixes: [] });

export const rerollCost = (s: Waystone): number => 6 + 4 * s.tier + 6 * RARITIES.indexOf(s.rarity);
/** The same tier, everything else new, and a little more likely to be a good one. */
export const reroll = (s: Waystone, seed: number): Waystone => stone(seed, s.tier, 0.12);

export interface Terms {
  hp: number;
  dmg: number;
  speed: number;
  light: number;
  heal: number;
  /** Times the ash and the chance of stones. */
  gain: number;
  order: Order;
}
/** What a stone means for the fight. */
export function terms(s: Waystone): Terms {
  const mods: Mods = {};
  const t: Terms = { hp: 1.2 ** (s.tier - 1), dmg: 1.11 ** (s.tier - 1), speed: 1, light: 1, heal: 1, gain: 1 + 0.18 * (s.tier - 1), order: { biome: s.biome, tier: s.tier, seed: s.seed, mods } };
  for (const id of s.affixes) {
    const a = PLAN[id];
    t.gain += a.gain;
    t.hp *= a.hp ?? 1;
    t.dmg *= a.dmg ?? 1;
    t.speed *= a.speed ?? 1;
    t.light *= a.light ?? 1;
    t.heal *= a.heal ?? 1;
    for (const [k, v] of Object.entries(a.mods ?? {}) as [keyof Mods, number][]) mods[k] = (mods[k] ?? 0) + v;
  }
  return t;
}

/** Whatever comes over a line or out of storage, or null when it is no stone. */
export function waystone(raw: unknown): Waystone | null {
  const r = raw as Partial<Waystone> | null;
  if (typeof r !== 'object' || !r || !Number.isInteger(r.seed) || !Number.isInteger(r.tier) || r.tier! < 1 || r.tier! > TOP) return null;
  if (!BIOMES.includes(r.biome!) || !RARITIES.includes(r.rarity!) || !Array.isArray(r.affixes) || r.affixes.length > 4 || !r.affixes.every((a) => AFFIXES.includes(a))) return null;
  return { id: r.seed!, tier: r.tier!, seed: r.seed!, biome: r.biome!, rarity: r.rarity!, affixes: [...new Set(r.affixes)] };
}

/** The places a stone can be laid into. */
export { MODULES, type ModuleId } from '../modes/modules';
