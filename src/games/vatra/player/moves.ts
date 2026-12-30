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
/** After a leap over the edge there is a moment in which one can still jump. */
export const LATE = 0.1;
/** How high a jump takes one, in metres, under normal gravity. */
export const JUMP = 1.75;
export const SPRINT = 1.45;

export type Slot = 'primary' | 'heavy' | 'special';
export interface Act {
  slot: Slot;
  /** Seconds since it began, and how many there are. */
  t: number;
  long: number;
  /** The blow itself has happened. */
  done: boolean;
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
}

export const moves = (): Moves => ({ charges: MAX_CHARGES, roll: 0, safe: 0, dx: 0, dz: 0, act: null, air: 0, leapt: false, hops: 0 });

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
