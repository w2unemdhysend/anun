import type { Foe, GiftId, Hero, Shot, Soul, Zone } from '../types';
import type { Stats } from './data';

/** What the rules know about everybody and everything beyond what can be seen. */

export interface Fighter extends Hero {
  stats: Stats;
  /** Seconds until each of these comes again. */
  next: Record<'arm' | 'sparks' | 'bell' | 'smite' | 'vow' | 'push' | 'rime', number>;
  blows: number;
  /** Metres since the last burning footstep. */
  walked: number;
  /** Nothing can hurt the hero for so long. */
  safe: number;
  /** Seconds in which only a harder blow than the last one counts, and how hard that was. */
  grace: number;
  graceOf: number;
  /** The fire has already raised this hero once. */
  raised: boolean;
  /** A guest walks by himself: metres he may have covered since he was last heard, and how long ago that was. */
  guest: boolean;
  allow: number;
  silent: number;
  /** How often he had to be set back, and seconds since then. A guest sees the number change and gives in. */
  back: number;
  settled: number;
}

export interface Body extends Foe {
  alive: boolean;
  r: number;
  speed: number;
  damage: number;
  worth: number;
  /** The hero it goes for, -1 for nobody, and seconds until it looks around again. */
  goal: number;
  think: number;
  /** Seconds until the next blow, and until the raised arm comes down. */
  next: number;
  lift: number;
  /** It stands outside of all light. */
  dark: boolean;
  /** Metres per second it is being thrown. */
  px: number;
  pz: number;
  slow: number;
  slowLeft: number;
  burn: number;
  burnLeft: number;
  burnBy: number;
  /** Damage of the fire that has not been counted yet, and seconds since it was. */
  scorch: number;
  ticks: number;
  /** By seat: seconds until orbs can touch it again. */
  touch: [number, number, number, number];
  boss: Boss | null;
}

/** What Morok is about to do, in seconds. */
export interface Boss {
  stage: number;
  fan: number;
  slam: number;
  call: number;
  blow: number;
}

export interface Spark extends Soul {
  /** Flies to this hero, -1 while it lies on the ground. */
  to: number;
  v: number;
}

export interface Missile extends Shot {
  /** Seat, or -1 for the dead. */
  by: number;
  damage: number;
  /** How many more it can go through. */
  through: number;
  hit: number[];
  /** Where it began. */
  sx: number;
  sz: number;
  r: number;
  /** Radius of the blast at the end, 0 for none. */
  burst: number;
  goal: Body | null;
}

export interface Ground extends Zone {
  by: number;
  /** The radius it grows to, and in how many seconds. */
  full: number;
  grow: number;
  /** Fire: damage per second. Dark: the same for heroes. */
  burn: number;
  /** A warning: the damage when the blow comes down, how long the ground stays dark, and which brazier goes out. */
  blow: number;
  stays: number;
  brazier: number;
  next: number;
  /** Who has already felt the first wave of a ring of fire. */
  felt: Set<number> | null;
  damage: number;
}

export type Gifts = Partial<Record<GiftId, number>>;
