import type { Ail } from '../combat/ails';
import type { Glow, Look } from '../realm/types';
import type { Slot } from './moves';

export const CLASSES = ['warrior', 'warlock', 'ranger', 'cleric', 'gravimancer', 'reaper', 'weaver', 'artificer'] as const;
export type ClassId = (typeof CLASSES)[number];
export const isClass = (v: unknown): v is ClassId => CLASSES.includes(v as ClassId);

/**
 * sweep: everybody in an arc. slam: everybody around a point in front. bolt: flies straight. lob: is thrown to a place.
 * nova: everybody around the hero. chain: lightning from one to the next. strike: comes down on a place. leap: the hero
 * jumps to a place and lands hard. dash: the hero runs through them. pool: ground that stays for a while. whirl: a sweep
 * all around that repeats. fissure: the ground opens in a line. rail: goes through everybody in a straight line at once.
 * hook: chains that drag in whoever is in front. hurl: takes hold of one body and throws it. beam: stands as long as the
 * button is held. mine: a trap at a place.
 */
export type SkillKind = 'sweep' | 'slam' | 'bolt' | 'lob' | 'nova' | 'chain' | 'strike' | 'leap' | 'dash' | 'pool' | 'whirl' | 'fissure' | 'rail' | 'hook' | 'hurl' | 'beam' | 'mine';
export interface Skill {
  kind: SkillKind;
  /** Seconds: all of it, and when the blow falls. */
  long: number;
  at: number;
  cool: number;
  dmg: number;
  /** Kilograms times metres a second, away and up. */
  push: number;
  up: number;
  /** Metres. */
  reach: number;
  /** Half the angle of an arc, radians. */
  half?: number;
  r?: number;
  /** How many fly, and over which angle. */
  count?: number;
  spread?: number;
  speed?: number;
  pierce?: number;
  look?: Look;
  /** Turns towards the nearest one in flight. */
  seek?: boolean;
  /** A step forward with the blow, metres a second. */
  lunge?: number;
  /** Throws the hero back, away from the aim. Off the ground that is a way to fly. Metres a second. */
  recoil?: number;
  heal?: number;
  shield?: number;
  stun?: number;
  how?: Glow;
  /** Lays this on whoever it hits, for so many seconds. */
  ail?: Ail;
  lasts?: number;
  /** Sets off whatever others have laid on them. */
  det?: boolean;
  /** What it costs, as a part of the health. */
  blood?: number;
}
/** What is aimed at a place on the ground and not in a direction: a ring shows where it comes down. */
export const onGround = (s: Skill): boolean => s.kind === 'lob' || s.kind === 'strike' || s.kind === 'leap' || s.kind === 'pool' || s.kind === 'mine';

export interface ClassPlan {
  hp: number;
  speed: number;
  /** What part of a blow gets through. */
  skin: number;
  primary: Skill;
  heavy: Skill;
  special: Skill;
  /** The gift: how long it works (0: once), how long until the next one, and how much of the gauge it takes. */
  gift: { long: number; cool: number; cost: number };
}

export const PLANS: Record<ClassId, ClassPlan> = {
  // Shield and maul. The gift: iron skin, bought with rage.
  warrior: {
    hp: 190, speed: 5.5, skin: 0.82,
    primary: { kind: 'sweep', long: 0.56, at: 0.24, cool: 0, dmg: 28, push: 330, up: 60, reach: 2.9, half: 1.15, lunge: 5 },
    heavy: { kind: 'sweep', long: 0.6, at: 0.2, cool: 1.4, dmg: 40, push: 1050, up: 150, reach: 2.9, half: 0.8, lunge: 12, recoil: 4, ail: 'bleeding', lasts: 5 },
    special: { kind: 'fissure', long: 0.84, at: 0.44, cool: 5, dmg: 84, push: 620, up: 480, reach: 10.5, r: 1.5, recoil: 7, how: 'fire', det: true },
    gift: { long: 6, cool: 1, cost: 1 },
  },
  // The gift: every soul that was taken comes back as a skull.
  warlock: {
    hp: 125, speed: 5.5, skin: 1,
    primary: { kind: 'bolt', long: 0.42, at: 0.16, cool: 0, dmg: 21, push: 120, up: 20, reach: 26, r: 0.26, speed: 19, look: 'skull', seek: true },
    heavy: { kind: 'pool', long: 0.6, at: 0.26, cool: 3.4, dmg: 5, push: 0, up: 0, reach: 16, r: 3.6, how: 'oil', ail: 'oiled', lasts: 5 },
    special: { kind: 'nova', long: 0.6, at: 0.22, cool: 6, dmg: 56, push: 780, up: 260, reach: 0, r: 7.5, how: 'fire', det: true },
    gift: { long: 0, cool: 1, cost: 1 },
  },
  // The gift: for a while every arrow is three.
  ranger: {
    hp: 135, speed: 6, skin: 0.95,
    primary: { kind: 'bolt', long: 0.42, at: 0.18, cool: 0, dmg: 22, push: 150, up: 0, reach: 34, r: 0.16, speed: 40, pierce: 2, look: 'arrow' },
    heavy: { kind: 'bolt', long: 0.5, at: 0.14, cool: 3.6, dmg: 24, push: 260, up: 0, reach: 24, r: 0.18, speed: 36, count: 7, spread: 0.85, look: 'arrow', recoil: 11, how: 'cold', ail: 'chilled', lasts: 4 },
    special: { kind: 'rail', long: 0.95, at: 0.62, cool: 5, dmg: 120, push: 760, up: 90, reach: 42, r: 0.5, recoil: 9, how: 'light', det: true },
    gift: { long: 5, cool: 1, cost: 1 },
  },
  // Holy ground goes along with the hero. The gift: all of it at once.
  cleric: {
    hp: 150, speed: 5.3, skin: 0.9,
    primary: { kind: 'chain', long: 0.46, at: 0.18, cool: 0, dmg: 18, push: 80, up: 0, reach: 15, count: 2, how: 'light' },
    heavy: { kind: 'hook', long: 0.6, at: 0.24, cool: 3.2, dmg: 26, push: 420, up: 60, reach: 12, half: 0.5, count: 6, how: 'light', ail: 'marked', lasts: 6 },
    special: { kind: 'strike', long: 0.7, at: 0.36, cool: 5.5, dmg: 82, push: 220, up: 640, reach: 17, r: 3.2, recoil: 5, shield: 45, how: 'light', det: true },
    gift: { long: 0, cool: 1, cost: 1 },
  },
  // The gift: a field in which everything that flies hangs still.
  gravimancer: {
    hp: 165, speed: 5.4, skin: 0.85,
    primary: { kind: 'bolt', long: 0.46, at: 0.2, cool: 0, dmg: 24, push: 330, up: 60, reach: 22, r: 0.36, speed: 25, pierce: 1, look: 'stone' },
    heavy: { kind: 'hurl', long: 0.56, at: 0.24, cool: 2.4, dmg: 52, push: 1500, up: 190, reach: 14, half: 0.6, how: 'force', det: true },
    special: { kind: 'pool', long: 0.6, at: 0.26, cool: 7.5, dmg: 16, push: 0, up: 0, reach: 17, r: 5.2, how: 'force', ail: 'marked', lasts: 5 },
    gift: { long: 2.6, cool: 6, cost: 0 },
  },
  // Fast, and it pays with blood. The gift: a burst of it, which comes back with everybody it hits.
  reaper: {
    hp: 125, speed: 6.3, skin: 1,
    primary: { kind: 'sweep', long: 0.36, at: 0.13, cool: 0, dmg: 19, push: 130, up: 0, reach: 3, half: 1.3, lunge: 5 },
    heavy: { kind: 'dash', long: 0.26, at: 0, cool: 2.6, dmg: 38, push: 200, up: 120, reach: 8, r: 1.3, ail: 'bleeding', lasts: 5, how: 'blood' },
    special: { kind: 'whirl', long: 0.95, at: 0.14, cool: 5.5, dmg: 24, push: 300, up: 90, reach: 4.2, r: 4.2, how: 'blood', det: true },
    gift: { long: 0, cool: 4, cost: 0 },
  },
  // Beam, blast and mine take whatever is woven. The gift: all of it to all sides.
  weaver: {
    hp: 135, speed: 5.8, skin: 0.95,
    primary: { kind: 'beam', long: 0.3, at: 0.04, cool: 0, dmg: 62, push: 60, up: 0, reach: 17, r: 0.4 },
    heavy: { kind: 'sweep', long: 0.56, at: 0.22, cool: 1.1, dmg: 40, push: 820, up: 200, reach: 5.4, half: 0.62, recoil: 10, how: 'force', det: true },
    special: { kind: 'mine', long: 0.5, at: 0.2, cool: 1.6, dmg: 62, push: 620, up: 330, reach: 15, r: 3.2, look: 'spray', how: 'force' },
    gift: { long: 0, cool: 1.5, cost: 0 },
  },
  // The gift: a guard of brass, put together from what the dead leave behind.
  artificer: {
    hp: 135, speed: 5.6, skin: 0.95,
    primary: { kind: 'bolt', long: 0.38, at: 0.12, cool: 0, dmg: 20, push: 210, up: 20, reach: 26, r: 0.2, speed: 34, look: 'slug', recoil: 2 },
    heavy: { kind: 'mine', long: 0.5, at: 0.2, cool: 1.8, dmg: 54, push: 900, up: 520, reach: 13, r: 3.1, look: 'snare', how: 'oil', ail: 'oiled', lasts: 5 },
    special: { kind: 'rail', long: 0.8, at: 0.4, cool: 4.5, dmg: 104, push: 1100, up: 160, reach: 34, r: 0.7, recoil: 15, how: 'storm', det: true },
    gift: { long: 0, cool: 0.6, cost: 0.34 },
  },
};
export const skillOf = (cls: ClassId, slot: Slot): Skill => PLANS[cls][slot];
