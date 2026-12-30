import { HEAVY, isBoss } from '../realm/kinds';
import type { Foe, News } from '../realm/types';
import type { Call } from '../words/hall.uk';

/** Whose health stands at the top of the screen: the master of the place, whoever keeps the way, or the champion one aims at. */
export function foremost(foes: readonly Foe[], aim: number): Foe | null {
  const up = foes.filter((f) => f.act !== 'sleep' && f.hp > 0 && f.kind !== 'dummy');
  return up.find((f) => isBoss(f.kind)) ?? up.find((f) => f.keeper) ?? up.find((f) => f.id === aim && (f.elite || HEAVY.has(f.kind))) ?? null;
}

/** The later in this list, the more it matters. */
const ORDER: readonly Call[] = ['burst', 'blaze', 'slick', 'steam', 'cascade', 'cross', 'broken'];
/** Metres. What happens farther away is somebody else's. */
const NEAR = 15;
/** Seconds between two words, and between two times the same one. */
const EVERY = 0.7;
const AGAIN = 3;

/** One word for what has just happened, now and then. */
export class Calls {
  private last = -9;
  private readonly said = new Map<Call, number>();

  hear(news: readonly News[], me: { x: number; z: number }, seat: number, now: number): Call | null {
    let best: Call | null = null;
    for (const n of news) {
      const call: Call | null = n.e === 'react' ? n.what : n.e === 'burst' ? 'burst' : n.e === 'break' ? 'broken' : n.e === 'cross' ? 'cross' : null;
      if (!call || !('x' in n) || (Math.hypot(n.x - me.x, n.z - me.z) > NEAR && !('by' in n && n.by === seat))) continue;
      if (now - (this.said.get(call) ?? -9) < AGAIN || (best && ORDER.indexOf(best) >= ORDER.indexOf(call))) continue;
      best = call;
    }
    if (!best || now - this.last < EVERY) return null;
    this.last = now;
    this.said.set(best, now);
    return best;
  }
}
