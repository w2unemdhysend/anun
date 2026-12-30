import { luck } from '../../world/chance';
import type { Place } from '../../world/plan';
import type { Relief } from '../../world/reliefCraft';
import { CRAFT, type Craft } from './lands';
import type { Masses } from './mass';

/** How fine the stones are cut: 0 and 1 are pictures on plain walls, 2 has real stones, 3 and 4 worn ones. */
export type Fineness = 0 | 1 | 2 | 3 | 4;

/** What everybody who builds needs. */
export interface Yard {
  readonly p: Place;
  readonly r: Relief;
  readonly masses: Masses;
  readonly fine: Fineness;
  craft(zone: 0 | 1): Craft;
}
export const zoneOf = (p: Place, c: number): 0 | 1 => (p.zone[c] ? 1 : 0);
export const craftOf = (p: Place) => (zone: 0 | 1): Craft => CRAFT[zone ? (p.from ?? p.biome) : p.biome];

export const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
export const ease = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Lines in uneven steps, always the same for the same number: courses of a wall, rows of slabs. */
export class Steps {
  private readonly at: number[] = [];
  constructor(
    private readonly from: number,
    to: number,
    least: number,
    most: number,
    seed: number,
  ) {
    for (let y = from, n = 0; y < to; n++) {
      this.at.push(y);
      y += lerp(least, most, luck(n, 7, seed));
    }
    this.at.push(to + most);
  }
  get many(): number {
    return this.at.length - 1;
  }
  /** Where line n is. */
  line(n: number): number {
    return this.at[n]!;
  }
  /** The last line below y. */
  below(y: number): number {
    if (y <= this.from) return 0;
    let [a, b] = [0, this.at.length - 1];
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (this.at[m]! <= y) a = m;
      else b = m;
    }
    return a;
  }
}
