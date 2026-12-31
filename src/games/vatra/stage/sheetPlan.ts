import type { BiomeId } from '../world/plan';
import lancet from './lancet.json';

/**
 * Pictures that hold eight things each: windows of coloured glass, cloths, doors with shutters, carved panels. scripts/vatra/pictures.py lays them
 * onto a grid, two rows of four. Here is how large they are and in which lands they are; what they are hung on is in ./sheets.ts.
 */
export interface Sheet {
  wide: number;
  high: number;
  /** How much of its field a thing fills, from side to side and from top to bottom. It is in the middle of it. */
  cell: readonly [number, number];
  /** Who needs it, and by how much its colours are lifted there. */
  lands: Readonly<Partial<Record<BiomeId, number>>>;
}
export const SHEETS = {
  glass: { wide: 4, high: 2, cell: lancet.cell as unknown as readonly [number, number], lands: { crypts: 1, catacombs: 1, nave: 1 } },
  banners: { wide: 4, high: 2, cell: [0.9512, 0.9798], lands: { crypts: 1.5, catacombs: 1.4, nave: 1.5, citadel: 1.5, canals: 1.5 } },
  doors: { wide: 4, high: 2, cell: [0.985, 0.992], lands: { citadel: 1.5, canals: 1.15 } },
  panels: { wide: 4, high: 2, cell: [0.985, 0.992], lands: { crypts: 1.75, catacombs: 1.4, nave: 0.6 } },
} as const satisfies Record<string, Sheet>;
export type SheetName = keyof typeof SHEETS;
export const SHEET_NAMES = Object.keys(SHEETS) as SheetName[];
export const isSheet = (name: string): name is SheetName => Object.hasOwn(SHEETS, name);
export const liftOf = (name: SheetName, land: BiomeId): number => (SHEETS[name] as Sheet).lands[land] ?? 1;
export const sheetsOf = (land: BiomeId): SheetName[] => SHEET_NAMES.filter((n) => (SHEETS[n] as Sheet).lands[land] !== undefined);
/** Doors are above, shutters below. */
export const DOORS = [0, 1, 2, 3] as const;
export const SHUTTERS = [4, 5, 6, 7] as const;
/** Panels something has hit. */
export const TORN = [2, 5] as const;

/* Everything in metres. */
/** A window: how wide its glass is, how high, and how far its sill is above the floor. */
export const WINDOW = { wide: 1.3, high: 1.3 * lancet.high, sill: 0.95, frame: 0.23 } as const;
export const CLOTH = { wide: 1.15, high: 3.17, off: 0.17 } as const;
export const PANEL = { wide: 1.5, high: 3, off: 0.13 } as const;

/** How thick a door is. */
export const THICK = 0.07;

/* ------------------------------------------------------------ houses */

/** Where a front has a door and windows: from the left to the right, from below to above. The same numbers as in stage/kits.ts `front`. */
export type Hole = readonly [x0: number, x1: number, y0: number, y1: number];
export const FRONT_DOORS: Readonly<Record<number, readonly Hole[]>> = { 0: [[-1.2, 0.1, 0, 2.5]], 2: [[-0.65, 0.65, 0, 2.45]], 4: [[-0.6, 0.6, 0, 2.15]] };
export const FRONT_WINDOWS: Readonly<Record<number, readonly Hole[]>> = {
  0: [[0.75, 1.45, 1.2, 2.3], [-1.05, -0.15, 3.7, 5.1], [0.65, 1.55, 3.7, 5.1]], 1: [[-1.4, -0.6, 1.15, 2.35], [0.5, 1.3, 1.15, 2.35], [-0.55, 0.45, 3.6, 5.15]], 2: [[-0.55, 0.55, 3.35, 5.2]], 5: [[-1.35, -0.55, 1.05, 2.05], [0.55, 1.35, 1.05, 2.05]],
};
/** The blind arch a city hung its colours into. */
export const BLIND = { shape: 3, y: 4.45 } as const;
