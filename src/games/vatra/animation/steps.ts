import type { Figure } from '../stage/poses';

/** A foot has come down. Whoever moves the bodies writes it down here, and whoever makes the sound (or the dust) takes it. */
export interface Step {
  who: Figure;
  /** The number of the foe or of the hero. */
  id: number;
  hero: boolean;
  x: number;
  y: number;
  z: number;
  left: boolean;
  /** 0 walks, 1 runs. */
  fast: number;
  /** 0 a cat, 0.4 a man, 1 whoever makes the ground shake. */
  heavy: number;
  /** A foot that turns or slides on the spot. */
  scuff: boolean;
}
const MOST = 48;
let list: Step[] = [];
export function stepped(s: Step): void {
  if (list.length < MOST) list.push(s);
}
/** Everything since the last time, and the page is empty again. */
export function takeSteps(): Step[] {
  if (!list.length) return NONE;
  const out = list;
  list = [];
  return out;
}
const NONE: Step[] = [];
