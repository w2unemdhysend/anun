import { CELL, RISE } from './plan';

/**
 * The measures everything is built by. They were tried in the game itself (docs/vatra/phase6.md says how), and they hang together:
 * a grid of four metres and a level of 1.9 give every height and every gap that a hero can just make, and none by accident.
 */

/** From the middle of one pier to the next, how thick a pier is, and what is free between two of them. */
export const BAY = CELL;
export const PIER = 0.9;
export const CLEAR = BAY - PIER;
/** Doors, windows, panels and banners are pictures twice as high as they are wide. */
export const OPENING = { wide: 1.92, high: 3.84 } as const;
/** Between the piers of a narrow way and between the walls of a wide one, metres. Both are two cells of the grid. */
export const TIGHT = { wide: 5.86, high: 5.5, pier: (2 * CELL - 5.86) / 2 } as const;
export const GRAND = { wide: 2 * CELL, high: [7.5, 9] } as const;

/** Levels: what one jumps on, what one jumps to and pulls oneself up (or walks up some stairs), what takes a kick off a wall, and what only light feet reach. */
export const LEDGE = 1;
export const STOREY = 2;
export const LOFT = 3;
export const ROOST = 4;
export const metres = (levels: number): number => levels * RISE;

/** Cells: what a running jump clears, and what takes an air dash. */
export const GAP = { run: 2, dash: 3 } as const;
/** Under the open sky there is something to be thrown against every so many metres. */
export const ANCHORS = [9, 12] as const;
/** The lower order of a wall ends here, and the upper one begins. Metres above the floor. */
export const ORDERS = { ground: [0, 4], upper: [4.2, 8.5], torch: 2.2 } as const;
/** The shaft over a hole in a vault: so high is it above the vault. */
export const SHAFT = [16, 20] as const;
