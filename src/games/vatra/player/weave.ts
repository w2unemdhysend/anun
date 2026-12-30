import type { Ray } from '../realm/types';

/** Five elements that a spellweaver weaves into the next spell. Two waters and nothing cold or loud among them are oil. */
export const ELEMENTS = ['fire', 'water', 'frost', 'storm', 'force'] as const;
export type Element = (typeof ELEMENTS)[number];
export const SLOTS = 3;
/** Seconds until one more can be woven in. */
export const SPARK = 0.9;

export interface Brew {
  /** Times the harm and the push of the blow itself. */
  dmg: number;
  push: number;
  up: number;
  /** Harm a second, for four seconds. */
  burn: number;
  /** Seconds of slowness, of wet clothes and of oil. */
  chill: number;
  wet: number;
  oil: number;
  /** How large a patch of ice stays, in metres. 0 for none. */
  ice: number;
  /** To how many more the lightning jumps. */
  jumps: number;
  stun: number;
  /** An explosion of its own, in metres. */
  blast: number;
  how: 'fire' | 'cold' | 'light' | 'steam' | 'storm' | 'water' | 'oil' | 'force';
}

const count = (weave: readonly Element[], el: Element): number => weave.filter((e) => e === el).length;
export const isOil = (weave: readonly Element[]): boolean => count(weave, 'water') >= 2 && !weave.includes('frost') && !weave.includes('storm');

/** Of what a beam is: whatever there is most of, and the last one woven in when they are even. */
export function rayOf(weave: readonly Element[]): Ray {
  if (!weave.length) return 'force';
  if (isOil(weave)) return 'oil';
  let best = weave[weave.length - 1]!;
  for (const el of ELEMENTS) if (count(weave, el) > count(weave, best)) best = el;
  return best;
}

const HOW: Record<Ray, Brew['how']> = { fire: 'fire', water: 'water', oil: 'oil', frost: 'cold', storm: 'storm', force: 'force', light: 'light' };

/** What three slots give together. Every element does its own, and two of a different kind do something more. */
export function brew(weave: readonly Element[]): Brew | null {
  if (!weave.length) return null;
  const [fire, water, frost, storm, force] = ELEMENTS.map((el) => count(weave, el)) as [number, number, number, number, number];
  const oil = isOil(weave);
  const b: Brew = {
    dmg: 1 + 0.14 * weave.length + 0.12 * fire,
    push: 1 + 0.45 * force,
    up: 110 * force,
    burn: fire * 7,
    chill: frost ? 1.2 + frost * 1.1 : 0,
    wet: water && !oil ? 4 + water : 0,
    oil: oil ? 6 : 0,
    ice: frost ? 1.3 + frost * 0.9 : 0,
    jumps: storm ? storm + 1 : 0,
    stun: storm * 0.18,
    blast: fire === 3 ? 3.4 : 0,
    how: HOW[rayOf(weave)],
  };
  // Fire on ice or water is steam: it lifts whoever stands in it.
  if (fire && (frost || (water && !oil))) Object.assign(b, { push: b.push + 0.5, up: b.up + 260 * (fire + frost + water), blast: Math.max(b.blast, 2.4), how: 'steam' });
  // Lightning runs through ice and through water.
  if (storm && (frost || water)) {
    b.stun *= 2.4;
    b.jumps += water * 2;
  }
  if (storm && fire) b.blast = Math.max(b.blast, 2.8);
  // Oil and fire in one spell do not wait for each other.
  if (oil && fire) Object.assign(b, { blast: 3.6, push: b.push + 0.6, how: 'oil' });
  return b;
}
