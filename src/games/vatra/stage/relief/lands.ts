import type { Rgb } from '../fx';
import type { BiomeId } from '../../world/plan';

/** How the masons of a land worked, how its rock breaks, and what lies between their stones. Metres. */
export interface Craft {
  /** Height of a course and length of a stone in walls, from and to. */
  course: readonly [number, number];
  stone: readonly [number, number];
  /** How far stones stand out, how much their edges are cut off, and how many have fallen out. */
  out: number;
  bevel: number;
  lost: number;
  /** Width of a row and length of a slab on the ground. `setts`: small stones of a street. */
  row: readonly [number, number];
  slab: readonly [number, number];
  setts?: boolean;
  /** How much of the paving has been broken by the years: 1 as in a crypt. */
  tired: number;
  /**
   * Blocks of bare rock: how wide and how tall, how far they stand out, how much of their edges is gone (1: as usual), how crooked its cracks are,
   * and how thick its layers are, where it has any.
   */
  crag: { wide: readonly [number, number]; tall: readonly [number, number]; out: number; round: number; wild: number; beds?: number };
  /** Moss and lichen: its colour, and how much of it. */
  moss: Rgb;
  mossy: number;
}
const HALL: Craft = {
  course: [0.36, 0.62], stone: [0.55, 1.35], out: 0.055, bevel: 0.035, lost: 0.012, row: [0.78, 1.3], slab: [0.75, 1.7], tired: 1,
  crag: { wide: [0.55, 1.6], tall: [0.6, 2.9], out: 0.42, round: 1, wild: 1 }, moss: [0.05, 0.066, 0.022], mossy: 0.7,
};
export const CRAFT: Readonly<Record<BiomeId, Craft>> = {
  crypts: HALL,
  catacombs: { ...HALL, moss: [0.05, 0.036, 0.02], mossy: 0.25, crag: { wide: [0.4, 1.1], tall: [0.7, 2.8], out: 0.45, round: 0.9, wild: 0.8 } },
  nave: { ...HALL, course: [0.5, 0.8], stone: [0.8, 1.7], out: 0.03, lost: 0.004, row: [1, 1.5], slab: [1, 1.9], tired: 0.55, moss: [0.05, 0.03, 0.03], mossy: 0.12 },
  foundry: { ...HALL, course: [0.7, 1], stone: [1.2, 2.2], out: 0.02, lost: 0, row: [1.2, 1.6], slab: [1.2, 2], tired: 0.3, moss: [0.09, 0.04, 0.016], mossy: 0.35 },
  pinewood: { ...HALL, stone: [0.35, 0.95], course: [0.24, 0.46], out: 0.09, bevel: 0.06, moss: [0.045, 0.07, 0.022], mossy: 1, crag: { wide: [0.5, 1.7], tall: [0.4, 1.3], out: 0.5, round: 2, wild: 1.5 } },
  jungle: { ...HALL, course: [0.4, 0.66], stone: [0.6, 1.4], out: 0.08, bevel: 0.055, moss: [0.05, 0.088, 0.018], mossy: 1, crag: { wide: [0.6, 1.9], tall: [0.45, 1.5], out: 0.5, round: 2, wild: 1.4 } },
  ashwood: { ...HALL, stone: [0.35, 0.95], course: [0.24, 0.46], out: 0.09, bevel: 0.06, moss: [0.09, 0.075, 0.025], mossy: 0.7, crag: { wide: [0.5, 1.7], tall: [0.4, 1.3], out: 0.5, round: 2, wild: 1.5 } },
  fungal: { ...HALL, moss: [0.04, 0.07, 0.066], mossy: 0.7, crag: { wide: [0.7, 2.6], tall: [0.7, 2.6], out: 0.75, round: 2.2, wild: 2 } },
  citadel: { ...HALL, course: [0.32, 0.52], stone: [0.5, 1.1], out: 0.03, setts: true, row: [0.3, 0.42], slab: [0.32, 0.66], moss: [0.1, 0.1, 0.04], mossy: 0.35 },
  canals: { ...HALL, course: [0.32, 0.52], stone: [0.5, 1.2], out: 0.035, row: [0.6, 1], slab: [0.6, 1.4], tired: 0.5, moss: [0.05, 0.075, 0.035], mossy: 0.7 },
  astral: { ...HALL, course: [0.45, 0.7], stone: [0.7, 1.5], out: 0.04, tired: 0.5, moss: [0.05, 0.05, 0.12], mossy: 0.12 },
  coast: { ...HALL, course: [0.3, 0.55], stone: [0.45, 1.1], out: 0.08, bevel: 0.055, moss: [0.05, 0.06, 0.03], mossy: 0.5, crag: { wide: [0.38, 0.8], tall: [0.9, 3.4], out: 0.55, round: 0.7, wild: 0.45 } },
  dunes: { ...HALL, course: [0.36, 0.6], stone: [0.6, 1.3], out: 0.05, moss: [0.2, 0.13, 0.07], mossy: 0.2, crag: { wide: [0.8, 3.2], tall: [0.35, 1.1], out: 0.6, round: 1.5, wild: 0.8, beds: 0.55 } },
  glacier: { ...HALL, course: [0.5, 0.9], stone: [0.8, 1.8], out: 0.05, moss: [0.25, 0.31, 0.36], mossy: 0.3, crag: { wide: [0.6, 2.2], tall: [0.9, 3.2], out: 0.7, round: 0.8, wild: 1.7 } },
};
