import { SWARMS, sealGain, type SealId } from './seals';

/** How hard a run is at a moment. Everything about it comes out of here, and it grows for as long as somebody plays. */

export interface Pressure {
  /** Seconds since the run began. */
  time: number;
  /** Places that lie behind the party. */
  step: number;
  loop: number;
  players: number;
  seals: readonly SealId[];
}
export interface Heat {
  /** Times the health, the harm and the speed of the dead. */
  hp: number;
  dmg: number;
  speed: number;
  /** Times as many of them, and the chance of a champion on top of the usual one. */
  many: number;
  elites: number;
  /** Times what is found. */
  gain: number;
  /** No single blow takes more than this share of the health of a hero, however long it goes on. */
  cap: number;
}

/** So many times it is multiplied, and from then on it only goes up in a straight line. */
const LONG = 24;
const grows = (each: number, n: number, long = LONG): number => (n <= long ? each ** n : each ** long * (1 + Math.log(each) * (n - long)));

export function intensity(o: Pressure): Heat {
  const minutes = Math.max(0, o.time) / 60;
  const step = Math.max(0, o.step);
  const loop = Math.max(0, o.loop);
  const friends = Math.max(0, Math.min(3, o.players - 1));
  const swarms = o.seals.includes('swarms');
  const deep = step * 0.08 + loop * 0.3 + minutes * 0.01;
  return {
    hp: (1 + 0.045 * minutes) * grows(1.09, step) * grows(1.45, loop, 8) * (1 + 0.55 * friends) * (swarms ? SWARMS.hp : 1),
    dmg: (1 + 0.02 * minutes) * grows(1.04, step) * grows(1.2, loop, 8),
    speed: Math.min(1.25, 1 + 0.01 * step + 0.03 * loop),
    many: Math.min(2, 1 + 0.04 * step + 0.15 * loop) * (1 + 0.2 * friends) * (swarms ? SWARMS.many : 1),
    elites: Math.min(0.5, 0.015 * step + 0.06 * loop),
    gain: 1 + 0.08 * step + 0.5 * loop + sealGain(o.seals),
    cap: 0.5 + 0.3 * (deep / (1 + deep)),
  };
}
