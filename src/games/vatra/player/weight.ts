/** How heavy somebody is dressed. Everything that follows from it is in this one table. */
export const WEIGHTS = ['light', 'medium', 'heavy'] as const;
export type Weight = (typeof WEIGHTS)[number];

export interface Burden {
  /** Times the speed of the feet. */
  speed: number;
  /** Metres of a dash in the air. */
  dash: number;
  /** Kicks off walls before the feet have to touch the ground again. */
  kicks: number;
  /** Times the speed upwards of such a kick: in plate one does not get as high. */
  lift: number;
  /** How high above the feet an edge may be to be held on to, metres, and how long one takes to be on top. */
  hold: number;
  climb: number;
  /** Metres around a plunge, and times its push and its stagger. */
  plunge: number;
  shock: number;
  /** Seconds in which the blow after a climb, a kick, a slide or a dash is a sure critical one. */
  flow: number;
  /** Light blows do not break off what the hero is doing. */
  firm: boolean;
}
export const BURDEN: Readonly<Record<Weight, Burden>> = {
  light: { speed: 1.08, dash: 5.4, kicks: 3, lift: 1, hold: 2.75, climb: 0.24, plunge: 4, shock: 1, flow: 1.2, firm: false },
  medium: { speed: 1, dash: 4.5, kicks: 2, lift: 1, hold: 2.55, climb: 0.3, plunge: 5.2, shock: 1.3, flow: 1.6, firm: false },
  heavy: { speed: 0.92, dash: 3.6, kicks: 1, lift: 0.9, hold: 2.35, climb: 0.38, plunge: 7, shock: 2, flow: 1.2, firm: true },
};
