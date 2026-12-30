import type { Rgb } from '../stage/fx';
import { LOOKS, type Look, type Skin } from '../stage/looks';
import type { BiomeId } from '../world/plan';

/** What stage/looks.ts does not say about a land: how light comes back from its ground, how wet it is, how long the eye stays open. */
export interface Light {
  /** Light from the side: walls and trees in a hall or a wood, the air at the horizon under the sky. */
  side: Rgb;
  /** The colour in which its ground sends back the light of lamps. */
  bounce: Rgb;
  /** 0 dry, 1 everything that lies low and level is under water. */
  wet: number;
  rain: number;
  expose: number;
  /** How high woods, cliffs or houses stand around it, as seen from the ground: 0.1 a line far away, 0.6 close and tall. */
  ring: number;
}
const of = (side: Rgb, bounce: Rgb, o: Partial<Light> = {}): Light => ({ side, bounce, wet: 0.2, rain: 0, expose: 1, ring: 0.3, ...o });

export const LIGHT: Readonly<Record<BiomeId, Light>> = {
  crypts: of([0.07, 0.076, 0.088], [0.66, 0.72, 0.84], { wet: 0.32, expose: 1.5 }),
  catacombs: of([0.09, 0.062, 0.055], [1, 0.5, 0.32], { wet: 0.06, expose: 1.75 }),
  nave: of([0.142, 0.136, 0.14], [0.95, 0.7, 0.58], { wet: 0.12, expose: 2.1 }),
  foundry: of([0.095, 0.08, 0.072], [0.9, 0.62, 0.42], { wet: 0.14, expose: 1.95 }),
  pinewood: of([0.056, 0.082, 0.104], [0.6, 0.66, 0.6], { wet: 0.34, ring: 0.62, expose: 1.25 }),
  jungle: of([0.09, 0.128, 0.07], [0.62, 0.92, 0.46], { wet: 0.5, ring: 0.7, expose: 1.1 }),
  ashwood: of([0.21, 0.122, 0.074], [1, 0.66, 0.42], { wet: 0.1, ring: 0.5, expose: 1.15 }),
  fungal: of([0.056, 0.11, 0.128], [0.5, 0.92, 0.9], { wet: 0.5, expose: 1.65 }),
  citadel: of([0.16, 0.122, 0.082], [1, 0.8, 0.56], { wet: 0.04, ring: 0.42 }),
  canals: of([0.098, 0.082, 0.088], [0.72, 0.76, 0.8], { wet: 0.66, ring: 0.42 }),
  astral: of([0.034, 0.03, 0.062], [0.66, 0.62, 0.9], { wet: 0.1, ring: 0.02 }),
  coast: of([0.108, 0.118, 0.128], [0.66, 0.7, 0.76], { wet: 0.88, rain: 0.7, ring: 0.16, expose: 1.15 }),
  dunes: of([0.19, 0.104, 0.056], [1, 0.62, 0.38], { wet: 0, ring: 0.3 }),
  glacier: of([0.165, 0.188, 0.216], [0.78, 0.9, 1], { wet: 0.24, ring: 0.24 }),
};

/** What lies on a surface or lets light through it: a clear film, how rough that is, light through it, fine hair. */
export interface Film {
  coat: number;
  coatRough: number;
  scatter: number;
  sheen: number;
}
const FILMS: Record<string, Film> = {
  obsidian: { coat: 0.9, coatRough: 0.1, scatter: 0, sheen: 0 },
  ice: { coat: 0.85, coatRough: 0.1, scatter: 0.42, sheen: 0 },
  flesh: { coat: 0.28, coatRough: 0.3, scatter: 0.4, sheen: 0 },
  snow: { coat: 0, coatRough: 0.3, scatter: 0.3, sheen: 0 },
  forest: { coat: 0, coatRough: 0.3, scatter: 0.08, sheen: 0.12 },
  litter: { coat: 0, coatRough: 0.3, scatter: 0.12, sheen: 0.06 },
  web: { coat: 0, coatRough: 0.3, scatter: 0.2, sheen: 0.12 },
};
const NONE: Film = { coat: 0, coatRough: 0.3, scatter: 0, sheen: 0 };
/** By what it is made of. */
export function film(skin: Skin | null): Film {
  if (!skin) return NONE;
  const how = skin.plain ?? skin.set;
  const name = typeof how === 'string' ? how : how.recipe;
  return Object.entries(FILMS).find(([k]) => name.includes(k))?.[1] ?? NONE;
}
export const lookOf = (land: BiomeId): Look => LOOKS[land];
