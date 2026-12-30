import type { FoeKind } from '../realm/types';
import type { Figure } from '../stage/poses';
import { BREEDS } from './breeds';
import { DEAD, type Bearing } from './breeds/types';
import type { Style } from './gaits';

export type { Bearing } from './breeds/types';


export const BEARING: Partial<Record<Figure, Bearing>> = {
  // One leg comes late, every one of them has another one.
  bones: { ...DEAD, long: 0.86, high: 0.8, limp: 0.055, drag: 0.55 },
  archer: { ...DEAD, long: 0.95, high: 0.85, limp: 0.03, drag: 0.3, quick: 9 },
  // It drags its belly along.
  husk: { ...DEAD, long: 0.72, high: 0.55, wide: 1.35, limp: 0.05, drag: 0.4, soft: 0.8, looks: 30, quick: 4, ends: 'whole' },
  stalker: { ...DEAD, long: 1.18, high: 1.6, wide: 1.1, odd: 0.6, looks: 60, quick: 12, ends: 'whole' },
  crawler: { ...DEAD, floats: true, looks: 40, ends: 'whole' },
  mara: { ...DEAD, floats: true, looks: 40, quick: 4, soft: 1.3, odd: 0.7, ends: 'whole' },
  sentinel: { ...DEAD, long: 0.8, high: 0.9, wide: 1.25, odd: 0.25, looks: 26, quick: 3, soft: 0.3 },
  knight: { ...DEAD, wide: 1.2, odd: 0.25, looks: 34, quick: 5, soft: 0.4, ends: 'whole' },
  // The masters march.
  morok: { ...DEAD, floats: true, odd: 0, looks: 30, quick: 3, soft: 0.15 },
  warden: { ...DEAD, wide: 1.1, odd: 0, looks: 40, quick: 4, soft: 0.18 },
  colossus: { ...DEAD, long: 0.82, high: 1.1, wide: 1.3, odd: 0, looks: 24, quick: 2.5, soft: 0.1 },
  grove: { ...DEAD, long: 0.95, high: 1.2, wide: 1.25, odd: 0, looks: 34, quick: 3.5, soft: 0.14 },
  herald: { ...DEAD, odd: 0, looks: 36, quick: 4, soft: 0.18, ends: 'whole' },
  regent: { ...DEAD, long: 1.12, high: 0.8, wide: 0.7, odd: 0, looks: 52, quick: 9, soft: 0.2 },
};
export const bearingOf = (kind: Figure): Bearing => BREEDS[kind as FoeKind]?.bearing ?? BEARING[kind] ?? DEAD;

/** The filmed ways to move of each of them, slow, middling and fast: see gaits.ts. Steel is heavy, leather is not, and the dead have not much left of either. */
const [HEAVY, LIGHT, PLAIN]: readonly Style[] = [['heavyWalk', 'heavyJog', 'heavySprint'], ['walk', 'lightJog', 'lightSprint'], ['walk', 'jog', 'sprint']];
const STYLE: Partial<Record<Figure, Style>> = {
  warrior: HEAVY, cleric: HEAVY, artificer: HEAVY, ranger: PLAIN, reaper: LIGHT, warlock: LIGHT, gravimancer: LIGHT, weaver: PLAIN,
  bones: ['limp', 'jog', 'sprint'], archer: ['shamble', 'lightJog', 'lightSprint'], husk: ['lurch', 'heavyJog', 'heavySprint'], stalker: ['prowl', 'jog', 'sprint'],
  sentinel: ['tired', 'heavyJog', 'heavySprint'], knight: HEAVY, warden: HEAVY, colossus: ['tired', 'heavyJog', 'heavySprint'], grove: ['tired', 'heavyJog', 'heavySprint'],
  herald: HEAVY, regent: PLAIN,
};
const DEADLY: Style = ['shamble', 'jog', 'sprint'];
export const styleOf = (kind: Figure): Style => STYLE[kind] ?? DEADLY;
/** How much the arms of a hero go along with the steps: one that holds nothing, and what is held. Whoever has fire in the open hand keeps it in front. */
export const SWINGS: Partial<Record<Figure, readonly [number, number]>> = {
  warrior: [0, 0.25], warlock: [0.45, 0.35], ranger: [0.9, 0.55], cleric: [0.55, 0.3], gravimancer: [0.7, 0.4], reaper: [0, 0.3], weaver: [0.75, 0.45], artificer: [0, 0.2],
};
