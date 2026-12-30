/**
 * What the parts of VATRA know about each other: the rules (./sim), the connection (./net), the picture (./view),
 * the screens (./ui) and the sound (./audio). Plain data, no signals and no DOM.
 *
 * Lengths are metres, times are seconds. x grows to the right, z towards the viewer. The fire burns at (0, 0).
 * Angles are radians: 0 looks to the right, a quarter turn looks towards the viewer.
 */

export const CLASSES = ['warrior', 'warlock', 'ranger', 'cleric'] as const;
export type ClassId = (typeof CLASSES)[number];

/** bones: walks and hits. crawler: half of one, low and quick. archer: keeps its distance. mara: a wraith that glides through everything.
 * knight: the champion of a wave. morok: the darkness itself, it comes when the night ends. */
export const FOES = ['bones', 'crawler', 'archer', 'mara', 'knight', 'morok'] as const;
export type FoeId = (typeof FOES)[number];

/** Gifts everybody can get: first what makes a hero better, then what fights along with one. */
export const BOONS = ['might', 'haste', 'swift', 'crit', 'cruelty', 'vigor', 'mend', 'reach', 'pull', 'guard', 'wisdom', 'breath', 'lantern'] as const;
export const CHARMS = ['sparks', 'bell', 'wisps', 'trail', 'rime'] as const;
/** Gifts of one class only. */
export const CRAFTS = {
  warrior: ['sweep', 'quake', 'molten', 'bulwark'],
  warlock: ['orbs', 'bolts', 'blast', 'pyre'],
  ranger: ['volley', 'pierce', 'barbs', 'hawk'],
  cleric: ['halo', 'smite', 'mercy', 'vow'],
} as const;
export type GiftId = (typeof BOONS)[number] | (typeof CHARMS)[number] | (typeof CRAFTS)[ClassId][number];

export const SHOTS = ['arrow', 'bolt', 'spark', 'bone', 'dark'] as const;
/** arrow: ranger. bolt: warlock. spark: charm. bone: archers of the dead. dark: Morok. */
export type ShotId = (typeof SHOTS)[number];

/** sweep: the arc of the maul. slam: a blow on the ground. ring: fire that spreads. rain: arrows all around. bless: the light of the cleric.
 * bell: a wave that pushes back. burn: ground on fire. burst: something blew up. warn: a blow is coming down here. dark: ground that hurts. */
export const ZONES = ['sweep', 'slam', 'ring', 'rain', 'bless', 'bell', 'burn', 'burst', 'warn', 'dark'] as const;
export type ZoneId = (typeof ZONES)[number];

/** ember: feeds the fire. heart: heals. lure: draws all souls near. */
export const DROPS = ['ember', 'heart', 'lure'] as const;
export type DropId = (typeof DROPS)[number];

export interface Hero {
  /** The seat, 0 to 3. */
  id: number;
  cls: ClassId;
  name: string;
  x: number;
  z: number;
  face: number;
  moving: boolean;
  hp: number;
  maxHp: number;
  /** Takes damage before the health does. */
  shield: number;
  /** Lies on the ground as a spark. `revive` grows from 0 to 1 while a friend stands by. */
  down: boolean;
  revive: number;
  /** Seconds until the skill is ready again, and how long that takes in all. */
  wait: number;
  waitMax: number;
  /** Seconds since the weapon was last used, and since the skill was. */
  swing: number;
  cast: number;
  /** Seconds since the last wound. */
  hurt: number;
  /** How far the light of this hero reaches. */
  light: number;
  gifts: Partial<Record<GiftId, number>>;
  /** Fire that circles around the hero: how many, and where the first one is. */
  orbs: number;
  orbit: number;
  orbitR: number;
  /** Radius of the aura of a cleric, 0 for everybody else. */
  aura: number;
  /** The player has lost the connection. The hero waits outside of the vault. */
  gone: boolean;
  kills: number;
  dealt: number;
}

export interface Foe {
  id: number;
  kind: FoeId;
  x: number;
  z: number;
  face: number;
  hp: number;
  maxHp: number;
  /** Larger, tougher, and leaves an ember. */
  elite: boolean;
  /** 0 to 3: later nights send the same dead in better armour. */
  rank: number;
  /** Seconds since the last wound, and since it last struck. */
  hurt: number;
  swing: number;
  /** Cannot move for so long. */
  stun: number;
  burning: boolean;
  slowed: boolean;
}

export interface Soul {
  id: number;
  x: number;
  z: number;
  worth: number;
}
export interface Drop {
  id: number;
  kind: DropId;
  x: number;
  z: number;
}
export interface Shot {
  id: number;
  kind: ShotId;
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** Seconds left. */
  life: number;
}
export interface Zone {
  id: number;
  kind: ZoneId;
  x: number;
  z: number;
  r: number;
  /** Only for a sweep: where its middle points, and how wide it is. */
  face: number;
  wide: number;
  /** Seconds since it began, and how long it stays. */
  age: number;
  life: number;
}
export interface Brazier {
  x: number;
  z: number;
  /** 0 to 1: how far it has been kindled. It burns at 1. */
  lit: number;
}

export interface Offer {
  gift: GiftId;
  /** The level it will have after it has been taken, 1 for a new one. */
  level: number;
  max: number;
}
/** Everybody chooses at the same time, and the dead wait. */
export interface Choice {
  /** level: enough souls. brazier: a brazier was kindled. */
  why: 'level' | 'brazier';
  /** By seat. */
  offers: Partial<Record<number, Offer[]>>;
  taken: Partial<Record<number, number>>;
  /** Seconds left, Infinity when one plays alone. */
  left: number;
}

export interface Outcome {
  won: boolean;
  time: number;
  level: number;
  kills: number;
}

/** Everything that can be seen: the host has it from the rules, a guest puts it together from what the host sends. */
export interface Sight {
  phase: 'play' | 'choose' | 'over';
  time: number;
  /** 0 to 1, and how far the light of the great fire reaches right now. */
  fire: number;
  fireR: number;
  level: number;
  /** Souls since the last level, and how many the next one takes. */
  xp: number;
  need: number;
  heroes: Hero[];
  foes: Foe[];
  souls: Soul[];
  drops: Drop[];
  shots: Shot[];
  zones: Zone[];
  braziers: Brazier[];
  choice: Choice | null;
  outcome: Outcome | null;
}

/** What happened since the last look, for sounds, numbers and sparks. Nothing depends on them. */
export type Deed =
  | { type: 'hit'; x: number; z: number; amount: number; crit: boolean; kind: FoeId }
  | { type: 'kill'; x: number; z: number; kind: FoeId; elite: boolean; face: number }
  | { type: 'swing' | 'cast' | 'down' | 'rise' | 'heal'; hero: number; x: number; z: number }
  | { type: 'hurt'; hero: number; amount: number; x: number; z: number }
  | { type: 'soul'; hero: number; worth: number; x: number; z: number }
  | { type: 'drop'; hero: number; kind: DropId; x: number; z: number }
  | { type: 'burst'; x: number; z: number; r: number }
  | { type: 'brazier'; index: number; lit: boolean; x: number; z: number }
  | { type: 'level' }
  | { type: 'take'; hero: number; gift: GiftId; level: number }
  /** A champion or Morok has come, or Morok goes over to his next stage. */
  | { type: 'elite'; x: number; z: number }
  | { type: 'morok'; stage: number; x: number; z: number }
  | { type: 'over'; won: boolean };

export interface Input {
  /** Where the hero walks, a vector no longer than 1. */
  x: number;
  z: number;
  /** An angle when the player aims, null when the hero looks for a target. */
  aim: number | null;
  /** The key of the skill is down. */
  act: boolean;
}

/** What a device can take. The host plays by the smallest of all. */
export interface Limits {
  foes: number;
  souls: number;
}

/** The vault. Everything that stands in the way is a circle. */
export const HALL = 34;
export const NIGHT = 20 * 60;
export const BRAZIERS: readonly (readonly [number, number])[] = [
  [-17, -13],
  [17, -13],
  [17, 14],
  [-17, 14],
];
/** x, z, radius. The view puts a column, a tomb or a heap of stones where these are. */
export const PILLARS: readonly (readonly [number, number, number])[] = [
  [-9, -9, 1.15],
  [9, -9, 1.15],
  [9.5, 9, 1.15],
  [-9.5, 9, 1.15],
  [-24, 0, 1.3],
  [24, 0, 1.3],
  [0, -21, 1.3],
  [0, 23, 1.3],
  [-22, -20, 1.6],
  [22, -20, 1.6],
  [23, 20, 1.6],
  [-23, 20, 1.6],
];
/** The logs of the great fire. */
export const HEARTH = 1.2;
