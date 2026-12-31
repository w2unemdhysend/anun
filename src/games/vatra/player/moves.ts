import type { Spot } from '../world/plan';

/** What a hero can do besides fighting: roll, leap, sprint. Everything here is numbers, so that both cameras and both ends of a line play by the same rules. */

/** Seconds: the whole roll, and how long nothing can touch the hero in it. */
export const ROLL = 0.42;
export const ROLL_SAFE = 0.28;
/** Metres a second at its start and at its end. */
const ROLL_FAST = 13.5;
const ROLL_SLOW = 7;
export const MAX_CHARGES = 3;
/** Seconds until one charge is back. */
export const CHARGE = 1.6;
/** After a leap over the edge there is a moment in which one can still jump, and a jump that was wished for too early is kept for a moment. */
export const LATE = 0.12;
export const EARLY = 0.14;
/** How high a jump takes one, in metres, under normal gravity: 9.2 metres a second. */
export const JUMP = 9.2 ** 2 / (2 * 22);
export const SPRINT = 1.45;

export type Slot = 'primary' | 'heavy' | 'special';
export interface Act {
  slot: Slot;
  /** Seconds since it began, and how many there are. */
  t: number;
  long: number;
  /** The blow itself has happened. */
  done: boolean;
  /** Everything it hits is hit critically. */
  flow?: boolean;
}
export interface Moves {
  charges: number;
  /** What is left of the roll, and of the time in which nothing hurts. */
  roll: number;
  safe: number;
  dx: number;
  dz: number;
  act: Act | null;
  /** Seconds since the feet left the ground. */
  air: number;
  /** Has jumped out of this roll already. */
  leapt: boolean;
  /** How often it has jumped in the air already. */
  hops: number;
  /* What follows belongs to player/parkour.ts. */
  /** Has left the ground by its own will, with a jump or something like it, and not over an edge. */
  sprung: boolean;
  /** Pulls itself over an edge: from where to where, seconds since it began, and how many there are. `chain`: a chain does the pulling. */
  climb: { t: number; long: number; from: Spot; to: Spot; chain?: boolean } | null;
  /** Kicks off walls since the feet have left the ground, and seconds since the last one. */
  kicks: number;
  kicked: number;
  /** Away from the wall it has kicked off. */
  kx: number;
  kz: number;
  /** So long it takes hold of no edge: it has just let one go by its own will. */
  loose: number;
  /** Seconds that are left of a dash through the air, towards dx, dz. In it nothing pulls down. And how many there were since the feet or a wall gave the last push. */
  dash: number;
  dashes: number;
  /** Seconds since a dodge has become a slide down a slope, towards dx, dz. 0: it does not slide. And for how long there was no slope any more. */
  slide: number;
  flat: number;
  /** Seconds since a jump was wished for: it is still good a moment later. The same for a dodge, for a blow that was pressed just now, and whether that button is down. */
  want: number;
  duck: number;
  hit: number;
  down: boolean;
  /** Seconds for which it has stood there and done nothing: a warrior holds the shield for others then. */
  still: number;
  /** A friend has thrown it up, and its feet have not touched the ground since. */
  borne: boolean;
  /** Seconds in which the next blow is a sure critical one. */
  flow: number;
  /** Comes straight down: from this height of the world, and for so many seconds already. */
  plunge: number | null;
  fell: number;
  /** Ends somebody who is broken: seconds since it began, how many there are, and whom. */
  finish: { t: number; long: number; foe: number; duo: boolean } | null;
}

export const moves = (): Moves => ({ charges: MAX_CHARGES, roll: 0, safe: 0, dx: 0, dz: 0, act: null, air: 0, leapt: false, hops: 0, sprung: false, climb: null, kicks: 0, kicked: 9, kx: 0, kz: 0, loose: 0, dash: 0, dashes: 0, slide: 0, flat: 0, want: 9, duck: 9, hit: 9, down: false, still: 0, borne: false, flow: 0, plunge: null, fell: 0, finish: null });

/** Begins a roll, if there is a charge for it. It breaks off whatever the hero was doing. */
export function roll(m: Moves, dx: number, dz: number): boolean {
  if (m.roll > 0 || m.charges < 1) return false;
  const n = Math.hypot(dx, dz) || 1;
  Object.assign(m, { charges: m.charges - 1, roll: ROLL, safe: ROLL_SAFE, dx: dx / n, dz: dz / n, act: null, leapt: false });
  return true;
}

export const rollSpeed = (m: Moves): number => ROLL_SLOW + (ROLL_FAST - ROLL_SLOW) * (m.roll / ROLL) ** 1.4;

export function tick(m: Moves, dt: number, faster = 1, most = MAX_CHARGES): void {
  if (m.roll > 0) m.roll = Math.max(0, m.roll - dt);
  else m.charges = Math.min(most, m.charges + (dt / CHARGE) * faster);
  m.safe = Math.max(0, m.safe - dt);
}

/** The speed upwards that takes one `high` metres up. */
export const jumpSpeed = (g: number, high = JUMP): number => Math.sqrt(2 * g * high);
