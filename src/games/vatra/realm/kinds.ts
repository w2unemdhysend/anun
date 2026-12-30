import type { Foe, FoeKind } from './types';

/** How a blow is drawn on the ground before it falls. */
export type Mark = 'arc' | 'ring' | 'lane' | 'none';
/**
 * What a blow does when it falls. swing: hits whoever stands in its mark. dash: a run along its lane. embers: cold or hot
 * embers to all sides. call: the dead come up. rain: things come down where the heroes stand, each with a circle of its own.
 * wave: a ring that runs outwards along the ground and has to be jumped over. pull: drags everybody in, then hits.
 * shoot: something flies. pounce: a leap at the hero.
 * rouse: those around it are faster for a while. burst: it goes up itself, and that is its end. blink: it is somewhere else all at once.
 * anchor: a chain flies along the lane and drags whoever it meets to it. mend: a shield for everybody of its own in the ring.
 * roots: run along the ground to the hero, come up there and hold. lob: a rock in an arc. step: a step aside. dive: under the ground
 * to the hero. How those work is in realm/habits.
 */
export type Deed = 'swing' | 'dash' | 'embers' | 'call' | 'rain' | 'wave' | 'pull' | 'shoot' | 'pounce' | 'rouse' | 'burst' | 'blink' | 'anchor' | 'mend' | 'roots' | 'lob' | 'step' | 'dive';
export interface Blow {
  does: Deed;
  /** Seconds before it, in it and after it. */
  wind: number;
  hit: number;
  rest: number;
  /** Metres at which it begins, and how far it goes. */
  near: number;
  reach: number;
  half: number;
  dmg: number;
  push: number;
  up: number;
  mark: Mark;
  /** What stays on the ground where it fell. */
  leaves?: 'fire' | 'cold' | 'water' | 'spore' | 'oil';
  /** Metres a second of a run, and how many things come down or fly. */
  fast?: number;
  many?: number;
}
export interface FoePlan {
  hp: number;
  speed: number;
  dmg: number;
  r: number;
  h: number;
  mass: number;
  xp: number;
  /** How much of a stagger it takes. 0: it has no gauge, unless it is a champion. */
  poise: number;
  /** Keeps so far away from a hero. */
  shy?: number;
  boss?: boolean;
  blows: readonly Blow[];
}

const none = { half: 0, push: 0, up: 0 } as const;
const blow = (does: Deed, wind: number, hit: number, rest: number, near: number, reach: number, half: number, dmg: number, push: number, up: number, mark: Mark, more: Partial<Blow> = {}): Blow => ({ does, wind, hit, rest, near, reach, half, dmg, push, up, mark, ...more });

export const FOES: Record<FoeKind, FoePlan> = {
  bones: { hp: 48, speed: 3.7, dmg: 12, r: 0.42, h: 1.85, mass: 48, xp: 3, poise: 0, blows: [{ does: 'swing', wind: 0.55, hit: 0.22, rest: 0.75, near: 1.7, reach: 2.2, half: 0.75, dmg: 1, push: 130, up: 0, mark: 'arc' }] },
  // Slow, swollen, and it bursts when it falls.
  husk: { hp: 96, speed: 2.5, dmg: 17, r: 0.52, h: 1.9, mass: 95, xp: 5, poise: 0, blows: [blow('swing', 0.8, 0.26, 0.95, 1.9, 2.5, 0.9, 1, 240, 40, 'arc')] },
  crawler: { hp: 26, speed: 5, dmg: 8, r: 0.45, h: 0.75, mass: 26, xp: 2, poise: 0, blows: [{ ...none, does: 'pounce', wind: 0.42, hit: 0.45, rest: 0.8, near: 4.2, reach: 0.9, dmg: 1, push: 90, mark: 'none' }] },
  // Out of the water and back: a short run, then away again.
  stalker: { hp: 46, speed: 6, dmg: 14, r: 0.42, h: 1.55, mass: 52, xp: 5, poise: 0, blows: [blow('dash', 0.5, 0.42, 1, 7.5, 7, 0.55, 1, 260, 60, 'lane', { fast: 15 })] },
  archer: { hp: 38, speed: 3.4, dmg: 12, r: 0.42, h: 1.85, mass: 44, xp: 4, poise: 0, shy: 8, blows: [{ ...none, does: 'shoot', wind: 0.95, hit: 0.2, rest: 1.5, near: 19, reach: 30, dmg: 1, push: 120, mark: 'none' }] },
  mara: { hp: 64, speed: 3, dmg: 15, r: 0.45, h: 2.1, mass: 34, xp: 6, poise: 0, shy: 7, blows: [{ ...none, does: 'shoot', wind: 0.85, hit: 0.3, rest: 2.1, near: 16, reach: 30, dmg: 1, push: 160, mark: 'none' }] },
  // Stone or brass, heavier than everybody who throws it.
  sentinel: { hp: 250, speed: 2.5, dmg: 24, r: 0.78, h: 2.6, mass: 340, xp: 14, poise: 0, blows: [blow('swing', 0.75, 0.26, 0.9, 2.6, 3.3, 0.8, 1, 480, 120, 'arc'), blow('swing', 1.05, 0.3, 1.1, 3.4, 4.2, Math.PI, 1.15, 620, 260, 'ring')] },
  knight: {
    hp: 460, speed: 3, dmg: 26, r: 0.72, h: 3.1, mass: 260, xp: 30, poise: 260,
    blows: [
      { does: 'swing', wind: 0.85, hit: 0.26, rest: 0.9, near: 3, reach: 3.9, half: 1, dmg: 1, push: 520, up: 160, mark: 'arc' },
      { does: 'dash', wind: 0.8, hit: 0.85, rest: 1, near: 13, reach: 13, half: 0.9, dmg: 0.85, push: 700, up: 220, mark: 'lane', fast: 13.5 },
    ],
  },
  morok: {
    hp: 3000, speed: 3.4, dmg: 26, r: 1.3, h: 4.5, mass: 2600, xp: 200, poise: 900, boss: true,
    blows: [
      // Both arms come down in front.
      { does: 'swing', wind: 0.95, hit: 0.3, rest: 0.9, near: 5.5, reach: 6.2, half: 0.95, dmg: 1.1, push: 760, up: 260, mark: 'arc' },
      // Everything around it.
      { does: 'swing', wind: 1.25, hit: 0.3, rest: 1, near: 6, reach: 7.6, half: Math.PI, dmg: 1.2, push: 900, up: 320, mark: 'ring' },
      // Cold embers to all sides.
      { ...none, does: 'embers', wind: 0.9, hit: 1.1, rest: 0.8, near: 30, reach: 30, dmg: 0.6, push: 160, mark: 'none' },
      // It calls the dead.
      { ...none, does: 'call', wind: 1.1, hit: 0.3, rest: 1.1, near: 30, reach: 0, dmg: 0, mark: 'none' },
      // Straight through the hall.
      { does: 'dash', wind: 0.9, hit: 0.8, rest: 1.2, near: 22, reach: 17, half: 1.5, dmg: 1, push: 1000, up: 320, mark: 'lane', fast: 20 },
    ],
  },
  // The keeper of bones, for closed halls: a greatsword, a shield of ribs, and bones that fall from above.
  warden: {
    hp: 3100, speed: 3.2, dmg: 27, r: 1.25, h: 4.3, mass: 2600, xp: 200, poise: 950, boss: true,
    blows: [
      blow('swing', 0.9, 0.3, 0.85, 5.4, 6.4, 1.15, 1.1, 780, 240, 'arc'),
      blow('rain', 1, 0.5, 1.1, 30, 2.6, Math.PI, 0.95, 420, 300, 'none', { many: 3 }),
      blow('dash', 0.95, 0.85, 1.3, 20, 16, 1.4, 1, 1000, 320, 'lane', { fast: 19 }),
      { ...none, does: 'call', wind: 1.1, hit: 0.3, rest: 1.1, near: 30, reach: 0, dmg: 0, mark: 'none' },
    ],
  },
  // Slag and fire: every blow leaves some of it behind.
  colossus: {
    hp: 3700, speed: 2.7, dmg: 29, r: 1.45, h: 4.8, mass: 3400, xp: 200, poise: 1100, boss: true,
    blows: [
      blow('swing', 1.05, 0.3, 1, 5.6, 6.6, 0.8, 1.15, 900, 300, 'arc', { leaves: 'fire' }),
      blow('wave', 1.3, 1.5, 1, 14, 17, Math.PI, 1, 620, 380, 'ring'),
      blow('rain', 1.1, 0.5, 1.2, 30, 2.7, Math.PI, 0.9, 460, 280, 'none', { many: 4, leaves: 'fire' }),
    ],
  },
  // Wood, moss and horns, for the forests.
  grove: {
    hp: 3400, speed: 3.6, dmg: 26, r: 1.35, h: 4.4, mass: 3000, xp: 200, poise: 1000, boss: true,
    blows: [
      blow('swing', 0.9, 0.3, 0.9, 5.4, 6.4, 1, 1.05, 820, 280, 'arc'),
      blow('dash', 0.95, 0.95, 1.4, 24, 19, 1.5, 1.05, 1100, 360, 'lane', { fast: 21 }),
      blow('rain', 1, 0.5, 1, 30, 2.4, Math.PI, 0.8, 260, 620, 'none', { many: 5 }),
      blow('swing', 1.2, 0.3, 1, 6, 7.4, Math.PI, 0.9, 700, 300, 'ring', { leaves: 'spore' }),
    ],
  },
  // It speaks for what lies in the deep. Its waves wet everybody.
  herald: {
    hp: 3100, speed: 3.3, dmg: 26, r: 1.3, h: 4.6, mass: 2700, xp: 200, poise: 950, boss: true,
    blows: [
      blow('swing', 0.9, 0.3, 0.9, 6, 7.2, 0.7, 1.1, 820, 220, 'arc', { leaves: 'water' }),
      blow('pull', 1.35, 0.4, 1.1, 14, 8, Math.PI, 1.15, 700, 360, 'ring', { leaves: 'water' }),
      blow('embers', 0.95, 1.1, 0.9, 30, 30, 0, 0.6, 200, 0, 'none'),
      blow('dash', 0.95, 0.85, 1.2, 22, 17, 1.8, 0.95, 1050, 300, 'lane', { fast: 20, leaves: 'water' }),
    ],
  },
  // Brass that counts the seconds. Three runs one after the other, and wheels of sparks.
  regent: {
    hp: 3200, speed: 3.6, dmg: 25, r: 1.25, h: 4.4, mass: 2900, xp: 200, poise: 1000, boss: true,
    blows: [
      blow('swing', 0.75, 0.26, 0.6, 5.2, 6, 1.3, 0.95, 700, 220, 'arc'),
      blow('dash', 0.6, 0.6, 0.5, 20, 12, 1.2, 0.85, 900, 260, 'lane', { fast: 20 }),
      blow('embers', 0.9, 1.4, 0.8, 30, 30, 0, 0.6, 170, 0, 'none'),
      blow('wave', 1.15, 1.3, 1, 14, 16, Math.PI, 0.95, 560, 380, 'ring'),
    ],
  },
  /* From here on everybody has a habit of its own in realm/habits, and a body in animation/breeds. The order of the blows is what the movements go by. */
  // Runs in packs. Two leap, the others wait, and one of them howls.
  hound: { hp: 34, speed: 6.4, dmg: 10, r: 0.45, h: 1.15, mass: 40, xp: 3, poise: 0, blows: [
    { ...none, does: 'pounce', wind: 0.36, hit: 0.42, rest: 0.9, near: 5, reach: 5, half: 0.6, dmg: 1, push: 110, mark: 'none' },
    blow('swing', 0.32, 0.18, 0.6, 1.5, 1.9, 0.6, 0.8, 80, 0, 'arc'),
    { ...none, does: 'rouse', wind: 0.8, hit: 0.5, rest: 0.4, near: 16, reach: 14, dmg: 0, mark: 'none' },
  ] },
  // Above everybody's reach, but for the moment in which it comes down.
  bat: { hp: 22, speed: 5.6, dmg: 9, r: 0.42, h: 0.8, mass: 14, xp: 2, poise: 0, blows: [blow('dash', 0.5, 0.75, 1.8, 9.5, 9.5, 0.5, 1, 90, 30, 'lane', { fast: 13.5 })] },
  // First the thread, then the leap at whoever sticks in it.
  spider: { hp: 46, speed: 4.6, dmg: 12, r: 0.62, h: 1.05, mass: 52, xp: 4, poise: 0, blows: [
    { ...none, does: 'pounce', wind: 0.5, hit: 0.45, rest: 1, near: 7.5, reach: 7.5, half: 0.72, dmg: 1.1, push: 120, mark: 'none' },
    { ...none, does: 'shoot', wind: 0.8, hit: 0.25, rest: 1.8, near: 13, reach: 24, dmg: 0.4, push: 0, mark: 'none' },
  ] },
  puff: { hp: 60, speed: 2.5, dmg: 24, r: 0.52, h: 1.45, mass: 64, xp: 4, poise: 0, blows: [blow('burst', 1.25, 0.3, 0, 2.2, 3.4, Math.PI, 1, 260, 80, 'ring', { leaves: 'spore' })] },
  wisp: { hp: 18, speed: 4.6, dmg: 9, r: 0.35, h: 1.5, mass: 8, xp: 3, poise: 0, shy: 6, blows: [
    { ...none, does: 'shoot', wind: 0.6, hit: 0.2, rest: 1.6, near: 12, reach: 22, dmg: 1, push: 40, mark: 'none' },
    { ...none, does: 'blink', wind: 0.3, hit: 0.3, rest: 0.2, near: 3.4, reach: 7, dmg: 0, mark: 'none' },
  ] },
  // In a row, behind their shields. One goes round them, or breaks the shield.
  lancer: { hp: 60, speed: 3.3, dmg: 15, r: 0.42, h: 1.95, mass: 62, xp: 5, poise: 0, blows: [
    blow('swing', 0.7, 0.22, 0.95, 3.4, 4.3, 0.16, 1, 220, 20, 'arc'),
    blow('dash', 0.75, 0.5, 1.2, 8.5, 7, 0.5, 1.1, 300, 60, 'lane', { fast: 13 }),
  ] },
  drowned: { hp: 130, speed: 2.4, dmg: 18, r: 0.6, h: 2.05, mass: 150, xp: 7, poise: 0, blows: [
    blow('swing', 0.85, 0.28, 1, 2.6, 3.3, 1, 1, 320, 60, 'arc', { leaves: 'water' }),
    blow('anchor', 1.1, 0.45, 0.9, 9, 9.5, 0.45, 0.45, 0, 0, 'lane'),
  ] },
  // Stands behind the others, and as long as it does they do not fall.
  censer: { hp: 72, speed: 2.8, dmg: 12, r: 0.45, h: 2, mass: 58, xp: 8, poise: 0, shy: 8, blows: [
    { ...none, does: 'call', wind: 1.2, hit: 0.3, rest: 1.5, near: 22, reach: 0, dmg: 0, mark: 'none' },
    blow('swing', 0.7, 0.26, 1, 2.2, 3, Math.PI, 0.9, 260, 60, 'ring'),
    blow('mend', 1, 0.4, 1.4, 22, 7, Math.PI, 0, 0, 0, 'ring'),
  ] },
  thorn: { hp: 88, speed: 2.8, dmg: 14, r: 0.5, h: 2.05, mass: 88, xp: 6, poise: 0, blows: [
    blow('swing', 0.65, 0.24, 0.85, 2.2, 2.7, 0.9, 1, 180, 20, 'arc'),
    blow('roots', 0.9, 0.7, 1.3, 15, 1.5, 0.7, 0.8, 0, 0, 'none', { fast: 13 }),
  ] },
  glass: { hp: 54, speed: 3.6, dmg: 12, r: 0.42, h: 2, mass: 50, xp: 6, poise: 0, shy: 6, blows: [
    { ...none, does: 'shoot', wind: 0.6, hit: 0.25, rest: 2.1, near: 15, reach: 24, dmg: 0.38, push: 50, mark: 'none', many: 5 },
    { ...none, does: 'blink', wind: 0.4, hit: 0.3, rest: 0.1, near: 20, reach: 10, dmg: 0, mark: 'none' },
  ] },
  // Armour in front, and all around when it rolls. On its back it is soft.
  scarab: { hp: 88, speed: 3.4, dmg: 16, r: 0.72, h: 1.2, mass: 150, xp: 7, poise: 0, blows: [
    blow('dash', 0.85, 1.5, 1.6, 14, 14, 0.85, 1, 420, 160, 'lane', { fast: 12.5 }),
    blow('swing', 0.5, 0.2, 0.8, 1.9, 2.3, 0.7, 0.8, 200, 40, 'arc'),
  ] },
  // Slash, slash, whirl, and then it has to rest.
  dancer: { hp: 58, speed: 5.2, dmg: 11, r: 0.4, h: 1.85, mass: 48, xp: 6, poise: 0, blows: [
    blow('swing', 0.32, 0.2, 0.35, 1.8, 2.3, 1, 0.8, 80, 0, 'arc'),
    blow('swing', 0.55, 0.55, 1.6, 2.4, 2.8, Math.PI, 1, 160, 40, 'ring'),
    blow('dash', 0.45, 0.4, 0.8, 8, 7, 0.5, 0.9, 160, 30, 'lane', { fast: 17 }),
    { ...none, does: 'step', wind: 0.05, hit: 0.24, rest: 0.1, near: 4, reach: 2.4, dmg: 0, mark: 'none', fast: 10 },
  ] },
  ogre: { hp: 340, speed: 2.7, dmg: 26, r: 0.95, h: 3.35, mass: 520, xp: 18, poise: 180, blows: [
    blow('swing', 0.95, 0.3, 1.1, 3.4, 4.3, 0.75, 1.1, 640, 220, 'arc'),
    blow('lob', 1.3, 0.4, 1.5, 22, 2.2, Math.PI, 1, 480, 240, 'none', { many: 1 }),
    blow('wave', 1.15, 0.4, 1.4, 6, 8, Math.PI, 0.8, 420, 320, 'ring', { fast: 9 }),
  ] },
  stag: { hp: 230, speed: 5.6, dmg: 22, r: 0.9, h: 2.95, mass: 380, xp: 16, poise: 150, blows: [
    blow('dash', 0.8, 1, 1.9, 18, 17, 0.9, 1.1, 720, 260, 'lane', { fast: 17.5 }),
    blow('swing', 0.6, 0.26, 0.8, 3, 4.2, 0.6, 0.9, 380, 80, 'arc'),
    { ...none, does: 'shoot', wind: 0.8, hit: 0.25, rest: 0.3, near: 22, reach: 30, dmg: 0.8, push: 260, mark: 'none' },
  ] },
  serpent: { hp: 210, speed: 4.4, dmg: 18, r: 0.75, h: 2.1, mass: 300, xp: 14, poise: 140, blows: [
    blow('pounce', 0.7, 0.5, 1.1, 7, 7.6, 1, 1.1, 420, 0, 'lane'),
    { ...none, does: 'shoot', wind: 0.8, hit: 0.3, rest: 1.5, near: 17, reach: 26, dmg: 0.6, push: 60, mark: 'none', many: 3 },
    blow('swing', 0.9, 0.4, 1.2, 3.6, 4.6, Math.PI, 0.9, 480, 160, 'ring'),
    blow('dive', 0.7, 0.6, 1.3, 20, 2.3, Math.PI, 1.1, 320, 460, 'none', { fast: 8 }),
  ] },
  // Whoever is near its bell is faster, and its sound has to be jumped over. It turns so slowly that one gets behind it.
  ringer: { hp: 300, speed: 2.3, dmg: 22, r: 0.85, h: 3.05, mass: 420, xp: 18, poise: 170, blows: [
    blow('swing', 0.9, 0.3, 1, 3, 3.9, 0.9, 1, 520, 160, 'arc'),
    blow('wave', 1.3, 2, 1.2, 13, 14, Math.PI, 0.6, 320, 300, 'ring', { many: 3, fast: 8.5 }),
    { ...none, does: 'rouse', wind: 1.4, hit: 0.3, rest: 1.2, near: 26, reach: 12, dmg: 0, mark: 'none' },
  ] },
  dummy: { hp: 1e9, speed: 0, dmg: 0, r: 0.42, h: 1.8, mass: 85, xp: 0, poise: 400, blows: [] },
};
/** The letters by which packs are written in world/biomes/registry.ts. */
export const LETTER: Record<string, FoeKind> = { b: 'bones', h: 'husk', c: 'crawler', t: 'stalker', a: 'archer', m: 'mara', s: 'sentinel', k: 'knight',
  d: 'hound', v: 'bat', i: 'spider', o: 'puff', w: 'wisp', l: 'lancer', n: 'drowned', e: 'censer', r: 'thorn', g: 'glass', z: 'scarab', y: 'dancer', q: 'ogre', j: 'stag', u: 'serpent', f: 'ringer' };
export const letterOf = (kind: FoeKind): string => Object.keys(LETTER).find((l) => LETTER[l] === kind)!;
export const KINDS: readonly FoeKind[] = ['bones', 'crawler', 'archer', 'mara', 'knight', 'morok', 'dummy', 'husk', 'stalker', 'sentinel', 'warden', 'colossus', 'grove', 'herald', 'regent',
  'hound', 'bat', 'spider', 'puff', 'wisp', 'lancer', 'drowned', 'censer', 'thorn', 'glass', 'scarab', 'dancer', 'ogre', 'stag', 'serpent', 'ringer'];
export const isBoss = (kind: FoeKind): boolean => FOES[kind].boss === true;
/** Too large to come up out of the ground in a crowd: they lead packs and keep the middle of the way. */
export const HEAVY: ReadonlySet<FoeKind> = new Set<FoeKind>(['sentinel', 'knight', 'ogre', 'stag', 'serpent', 'ringer']);
/** Carried by its wings: `y` is where it really is, and neither pits nor stairs mean anything to it. */
export const flies = (kind: FoeKind): boolean => kind === 'bat';

const soft = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** How far it is gone: 0 it stands there, 1 there is nothing of it to be seen. For whoever goes under the ground, and whoever is suddenly elsewhere. */
export function deepOf(f: Pick<Foe, 'kind' | 'act' | 'mode' | 't' | 'long'>): number {
  if (f.act === 'dive') return 1;
  if (f.act !== 'wind' && f.act !== 'hit') return 0;
  const does = FOES[f.kind].blows[f.mode]?.does;
  if (does !== 'dive' && does !== 'blink') return 0;
  const t = f.t / Math.max(0.01, f.long);
  return f.act === 'wind' ? soft((t - 0.45) / 0.55) : 1 - soft(t / 0.6);
}
/** Some of a champion's stagger, for kinds that have none of their own. */
export const CHAMPION_POISE = 200;
