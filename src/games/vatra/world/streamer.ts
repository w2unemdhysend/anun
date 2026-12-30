import { dice } from '../audio/dice';
import { luck } from './chance';
import { BIOMES, type BiomeId } from './plan';

/** The endless way: one land after the other, out of one seed. Nothing here knows what is built from it. */

interface Trait {
  /** 0 dark, 1 dusk, 2 day. And 0 cold, 1 mild, 2 hot. */
  light: 0 | 1 | 2;
  heat: 0 | 1 | 2;
  open: boolean;
  /** The colour one remembers it by. */
  hue: 'slate' | 'basalt' | 'gold' | 'steel' | 'green' | 'amber' | 'violet' | 'sand' | 'teal' | 'grey' | 'ice';
}
export const TRAITS: Readonly<Record<BiomeId, Trait>> = {
  crypts: { light: 0, heat: 0, open: false, hue: 'slate' },
  catacombs: { light: 0, heat: 2, open: false, hue: 'basalt' },
  nave: { light: 1, heat: 1, open: false, hue: 'gold' },
  foundry: { light: 1, heat: 2, open: false, hue: 'steel' },
  pinewood: { light: 0, heat: 0, open: true, hue: 'green' },
  jungle: { light: 2, heat: 1, open: true, hue: 'green' },
  ashwood: { light: 1, heat: 2, open: true, hue: 'amber' },
  fungal: { light: 1, heat: 0, open: false, hue: 'violet' },
  citadel: { light: 2, heat: 2, open: true, hue: 'sand' },
  canals: { light: 1, heat: 1, open: true, hue: 'teal' },
  astral: { light: 0, heat: 0, open: true, hue: 'violet' },
  coast: { light: 1, heat: 0, open: true, hue: 'grey' },
  dunes: { light: 2, heat: 2, open: true, hue: 'sand' },
  glacier: { light: 2, heat: 0, open: true, hue: 'ice' },
};
/** In how many ways two lands differ. The colour has to be another one, or they never meet. */
export function contrast(a: BiomeId, b: BiomeId): number {
  const [p, q] = [TRAITS[a], TRAITS[b]];
  return p.hue === q.hue ? 0 : 1 + (p.light !== q.light ? 1 : 0) + (p.heat !== q.heat ? 1 : 0) + (p.open !== q.open ? 1 : 0);
}
/** Neighbours differ in at least so many of the four. */
export const CONTRAST = 3;
/** A land does not come back before so many others were there. */
export const APART = 5;
/** Every so many lands one of them has a master, and behind the master stands a beacon. */
export const GATES = 3;

/** One end of a piece of the way: the tunnel that it shares with its neighbour. */
export interface End {
  seed: number;
  dir: number;
}
/** One land of the way. */
export interface Leg {
  n: number;
  biome: BiomeId;
  /** The land before it, null at the very beginning. */
  from: BiomeId | null;
  seed: number;
  /** A master waits at its end. */
  gate: boolean;
  in: End | null;
  out: End;
}

export class WorldChunkStreamer {
  /** Lands in rounds of all of them, and the way each tunnel goes. */
  private readonly lands: BiomeId[] = [];
  private readonly dirs: number[] = [];

  constructor(
    readonly seed: number,
    private readonly first: BiomeId | null = null,
  ) {}

  leg(n: number): Leg {
    return { n, biome: this.land(n), from: n > 0 ? this.land(n - 1) : null, seed: this.dice(n, 1), gate: n % GATES === GATES - 1, in: n > 0 ? this.end(n - 1) : null, out: this.end(n) };
  }
  /** Which of them have to be there while somebody is in number n: that one and the next. */
  kept(n: number): readonly [number, number] {
    return [n, n + 1];
  }
  /** Changes of land until the next master, 0 for this one. */
  toGate(n: number): number {
    return GATES - 1 - (n % GATES);
  }

  private dice(n: number, what: number): number {
    return Math.floor(luck(n + 1, what, this.seed | 0) * 0x7fffffff);
  }
  /** The tunnel between number n and the next one. It never leads straight back. */
  private end(n: number): End {
    const { dirs } = this;
    while (dirs.length <= n) {
      const i = dirs.length;
      const t = luck(i, 7, this.seed | 0);
      dirs.push(i ? (dirs[i - 1]! + (t < 0.35 ? 1 : t < 0.7 ? 3 : 0)) % 4 : Math.floor(t * 4));
    }
    return { seed: this.dice(n, 2), dir: dirs[n]! };
  }
  private land(n: number): BiomeId {
    while (this.lands.length <= n) this.lands.push(...this.round(Math.floor(this.lands.length / BIOMES.length)));
    return this.lands[n]!;
  }
  /** All of them once, each beside something else than itself. */
  private round(m: number): BiomeId[] {
    const rnd = dice((this.seed ^ Math.imul(m + 1, 0x9e3779b1)) >>> 0);
    const old = this.lands.slice(-APART);
    const done: BiomeId[] = [];
    const left = new Set<BiomeId>(BIOMES);
    const fits = (b: BiomeId): boolean => {
      const last = done.at(-1) ?? old.at(-1);
      if (last && contrast(last, b) < CONTRAST) return false;
      // The last few of the round before stay away for a while.
      return !old.slice(done.length).includes(b);
    };
    const go = (): boolean => {
      if (!left.size) return true;
      let next = [...left].filter(fits);
      if (!m && !done.length && this.first) next = [this.first];
      // The greater the difference, the earlier it is tried, but not always the greatest one.
      const last = done.at(-1) ?? old.at(-1);
      const rank = new Map(next.map((b) => [b, rnd() * 2.2 + (last ? contrast(last, b) : 0) + 0.9 * lonely(b, left)]));
      next.sort((a, b) => rank.get(b)! - rank.get(a)!);
      for (const b of next) {
        done.push(b);
        left.delete(b);
        if (go()) return true;
        done.pop();
        left.add(b);
      }
      return false;
    };
    go();
    return done;
  }
}
/** Those who fit to few of the rest have to be placed early. 0 to 1. */
function lonely(b: BiomeId, left: ReadonlySet<BiomeId>): number {
  let n = 0;
  for (const o of left) if (o !== b && contrast(o, b) >= CONTRAST) n++;
  return 1 - n / Math.max(1, left.size);
}
