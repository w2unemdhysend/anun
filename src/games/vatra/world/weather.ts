import { covered } from './beyond';
import { luck } from './chance';
import { cellAt } from './ground';
import type { BiomeId, Place } from './plan';

/** The weather over a land. The host says which one it is, and it is the same for everybody. */
export const WEATHERS = ['clear', 'storm', 'ash'] as const;
export type WeatherId = (typeof WEATHERS)[number];
export const isWeather = (v: unknown): v is WeatherId => WEATHERS.includes(v as WeatherId);

/** Seconds of a run until it may turn. */
export const TURN = 150;
/** How often a storm and ash come to a land. Where there is a vault a storm is only felt under a hole in it, and seldom chosen. */
const OFTEN: Readonly<Record<BiomeId, readonly [storm: number, ash: number]>> = {
  crypts: [0.22, 0], catacombs: [0.18, 0], nave: [0.25, 0], fungal: [0.15, 0], foundry: [0, 0.55],
  pinewood: [0.36, 0.06], jungle: [0.45, 0], ashwood: [0.1, 0.45], citadel: [0.34, 0.1], canals: [0.45, 0], astral: [0.3, 0.1], coast: [0.5, 0], dunes: [0.05, 0.55], glacier: [0.36, 0],
};
/** Over these no hole is needed. */
const CLOSED: ReadonlySet<BiomeId> = new Set(['crypts', 'catacombs', 'nave', 'fungal', 'foundry']);

/**
 * Which weather there is in a land at this moment of a run. Worked out from the seed alone, so every browser gets the same. `sky`: what was
 * chosen at the altar, null when it comes as it likes. `holes`: the vault is broken somewhere.
 */
export function weatherAt(land: BiomeId, seed: number, time: number, sky: WeatherId | null = null, holes = true): WeatherId {
  if (sky) return sky;
  // The first stretch is only half as long: so there is a turn in every run that lasts a while.
  const n = Math.floor(time / TURN + 0.5);
  const [storm, ash] = OFTEN[land];
  const q = luck(n, 31, seed | 0);
  if (q < storm) return holes || !CLOSED.has(land) ? 'storm' : 'clear';
  return q < storm + ash ? 'ash' : 'clear';
}

/** Whether rain gets there: nothing above, or a hole in the vault. */
export function underSky(p: Place, x: number, z: number): boolean {
  const c = cellAt(p, x, z);
  if (c < 0) return false;
  return !covered(p, c) || p.breaches.some((b) => (b.x - x) ** 2 + (b.z - z) ** 2 < b.r * b.r);
}

/** What a kind of damage is. Most of it is told by what it leaves on somebody, see `kindOf` in modes/fate.ts. */
export type Kind = 'storm' | 'frost' | 'fire' | 'void';
/** Times the damage in wet clothes. Fire does less only while it rains: whoever stands in a puddle still burns above it. */
export const WET = { storm: 1.3, frost: 1.15 } as const;
export const RAINED = 0.8;
/** Shadow and void in the ash, how much more often something rare is found in it, and how far one is noticed by the dead. */
export const ASHEN = { void: 1.12, rare: 1.2, sight: 0.78 } as const;
