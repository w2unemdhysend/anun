/**
 * Raising a friend. Whoever falls lies in a ring. A friend who stands in it for three seconds raises them on the spot, and none
 * of the lives of the party is spent. Pure rules: the realm says who is there, the host decides.
 */

/** Seconds in the ring, for one pair of hands. */
export const RAISE = 3;
/** Metres from the middle of the ring to its rim. */
export const RING = 2.4;
/** Seconds after which somebody who waits for a friend is taken home by a life of the party. */
export const WAIT = 20;
/** Seconds a hero lies there at least. */
export const FALLEN = 2.6;
/** What share of the health a raised hero has. */
export const HALE = 0.45;
/** How much each further pair of hands adds. */
const MORE = 0.5;
/** Seconds in which a full ring runs empty again. */
const SINK = RAISE * 2;

export interface Lying {
  /** Seconds since the fall. */
  down: number;
  /** How far the friends are, 0..1. */
  raise: number;
  /** Does not want to wait for anybody. */
  begs: boolean;
}

export interface Friend {
  id: number;
  x: number;
  y: number;
  z: number;
  down: number;
  gone: boolean;
  /** How long this one takes, 1 as everybody. */
  help: number;
}

/** What those who can raise this hero right now bring with them: for each how long they take. */
export function helpers(h: { id: number; x: number; y: number; z: number }, all: readonly Friend[]): number[] {
  const out: number[] = [];
  for (const o of all) if (o.id !== h.id && !o.down && !o.gone && Math.abs(o.y - h.y) < 1.6 && (o.x - h.x) ** 2 + (o.z - h.z) ** 2 <= RING * RING) out.push(o.help);
  return out;
}

/**
 * One step for somebody who lies there. `hands` comes from `helpers`, `friends`: is anybody of the party on their feet at all.
 * raised: up again on the spot. life: a life of the party takes them back. over: nobody is left who could do anything.
 */
export function waits(l: Lying, hands: readonly number[], friends: boolean, lives: number, dt: number): 'lies' | 'raised' | 'life' | 'over' {
  l.down += dt;
  if (hands.length) {
    const best = Math.min(...hands);
    l.raise = Math.min(1, l.raise + (dt / (RAISE * best)) * (1 + MORE * (hands.length - 1)));
    if (l.raise > 1 - 1e-9) return 'raised';
    return 'lies';
  }
  l.raise = Math.max(0, l.raise - dt / SINK);
  if (l.down < FALLEN) return 'lies';
  if (!friends) return lives > 0 ? 'life' : 'over';
  return lives > 0 && (l.begs || l.down >= WAIT) ? 'life' : 'lies';
}
