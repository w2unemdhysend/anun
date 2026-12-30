/** What primes somebody for a detonator, in the order in which the marks stand over a head. */
export const AILS = ['oiled', 'chilled', 'marked', 'bleeding', 'wet'] as const;
export type Ail = (typeof AILS)[number];

/** Seconds that are left of each. `cut` is how much a bleeding wound costs in a second. */
export interface Ailing {
  oiled: number;
  chilled: number;
  marked: number;
  bleeding: number;
  wet: number;
  cut: number;
}
export const hale = (): Ailing => ({ oiled: 0, chilled: 0, marked: 0, bleeding: 0, wet: 0, cut: 0 });
export const ailsOf = (a: Ailing): Ail[] => AILS.filter((k) => a[k] > 0);
/** Water does not count by itself: whole lands stand in it, and nobody has primed it. A detonator takes it along with the others. */
export const primed = (a: Ailing): boolean => a.oiled > 0 || a.chilled > 0 || a.marked > 0 || a.bleeding > 0;

/** Lays one on. A longer one stays. */
export function prime(a: Ailing, what: Ail, seconds: number, cut = 0): void {
  a[what] = Math.max(a[what], seconds);
  if (what === 'bleeding') a.cut = Math.max(a.cut, cut);
  // Cold sits deeper in wet clothes, and oil does not hold on them.
  if (what === 'chilled' && a.wet > 0) a.chilled = Math.max(a.chilled, seconds * 1.6);
  if (what === 'wet') a.oiled = 0;
}
export function wear(a: Ailing, dt: number): void {
  for (const k of AILS) if (a[k] > 0) a[k] = Math.max(0, a[k] - dt);
  if (a.bleeding <= 0) a.cut = 0;
}
/** What part of the speed is left. */
export const drag = (a: Ailing): number => (a.chilled > 0 ? 0.5 : 1) * (a.oiled > 0 ? 0.72 : 1);
/** Times the harm. */
export const frail = (a: Ailing): number => (a.marked > 0 ? 1.15 : 1);
