import type { ClassId } from '../player/classes';
import type { Weight } from '../player/weight';

/** What a hero wears. Ten kinds of places, and a ring on either hand. */
export const SLOTS = ['head', 'chest', 'shoulders', 'cloak', 'main', 'off', 'hands', 'feet', 'belt', 'ring1', 'ring2'] as const;
export type GearSlot = (typeof SLOTS)[number];

/** How a thing looks. `own`: as the class has always looked, and there is no model of its own for it. */
export const LOOKS = {
  head: ['own', 'hood', 'bonemask', 'circlet', 'sallet', 'greathelm'],
  chest: ['own', 'robe', 'vestment', 'brigandine', 'plate'],
  shoulders: ['own', 'mantle', 'spaulders', 'pauldrons'],
  cloak: ['own', 'torn', 'fur', 'war'],
  /** `plain`, `high`, `first` and `second` are the four weapons every class has (stage/looks of arms); `blade` is a greatsword for the warrior. */
  main: ['own', 'plain', 'high', 'first', 'second', 'blade'],
  off: ['own', 'dagger', 'grimoire', 'censer', 'buckler', 'tower'],
  hands: ['own', 'wraps', 'gloves', 'gauntlets'],
  feet: ['own', 'soft', 'tall', 'sabatons'],
  belt: ['own', 'sash', 'studded', 'plates'],
  ring1: ['own', 'band'],
  ring2: ['own', 'band'],
} as const satisfies Record<GearSlot, readonly string[]>;
export type LookOf<S extends GearSlot = GearSlot> = (typeof LOOKS)[S][number];

export const RARITIES = ['common', 'magic', 'rare', 'legendary'] as const;
export type GearRarity = (typeof RARITIES)[number];

/** Stones out of the fire that are set into gear. */
export const EMBERS = ['pyre', 'glacial', 'storm', 'gravi', 'blood'] as const;
export type EmberId = (typeof EMBERS)[number];

export interface Gear {
  /** Its own number, the same for everybody who sees it. */
  id: number;
  /** One of equipment/bases.ts. */
  base: string;
  rarity: GearRarity;
  tier: number;
  /** What it was rolled with, by the names in equipment/stats.ts. */
  rolls: Partial<Record<string, number>>;
  sockets: (EmberId | null)[];
  /** A legendary piece has a power of its own: one of equipment/powers.ts. */
  power?: string;
}
export type Worn = Partial<Record<GearSlot, Gear>>;
/** What lies on the ground and shines, until somebody takes it. Everybody has loot of their own: `seat` says whose it is. */
export interface Loot {
  id: number;
  x: number;
  y: number;
  z: number;
  seat: number;
  what: { gear: Gear } | { ember: EmberId };
}

/** All a friend has to know to draw somebody: how each place looks, and which stone glows in it. */
export interface GearLook {
  look: Readonly<Record<GearSlot, string>>;
  ember: Partial<Record<GearSlot, EmberId>>;
  weight: Weight;
  /** A weapon for two hands is held: whatever belongs into the off hand, the own shield too, is put away. */
  tuck?: boolean;
  /** How rare it is, for every place that has something in it. */
  fine?: Partial<Record<GearSlot, GearRarity>>;
}
const own = Object.fromEntries(SLOTS.map((s) => [s, 'own'])) as Record<GearSlot, string>;
/** How a class is dressed before anything was found. */
export const NATIVE: Readonly<Record<ClassId, Weight>> = { warrior: 'heavy', warlock: 'light', ranger: 'light', cleric: 'medium', gravimancer: 'medium', reaper: 'medium', weaver: 'light', artificer: 'medium' };
export const plainLook = (cls: ClassId): GearLook => ({ look: own, ember: {}, weight: NATIVE[cls] });
