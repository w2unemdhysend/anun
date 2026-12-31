import type { ClassId } from '../player/classes';
import type { Weight } from '../player/weight';
import type { StatId } from './stats';
import type { GearSlot } from './types';

/** What a thing is before it was found by anybody: how it looks, how heavy it is, who may wear it, and what it always gives. */
export interface Base {
  /** A ring fits on either hand: it says `ring1`, and `placesOf` knows the other one. */
  slot: GearSlot;
  look: string;
  /** Only what covers the body has one. */
  weight?: Weight;
  /** Nothing: everybody. Weapons and what goes with them belong to classes. */
  classes?: readonly ClassId[];
  /** Needs both hands. What is in the off hand is put away so long, and gives nothing. */
  two?: boolean;
  /** What it always gives, as a rare piece of tier 10. */
  gives: Partial<Record<StatId, number>>;
}

/** Two hands on one thing are worth as much as two things. */
export const BOTH = 1.7;
const bare = (slot: GearSlot, look: string, weight: Weight, gives: Base['gives']): Base => ({ slot, look, weight, gives });

/** A weapon for one hand, and the harm it always adds. */
const EDGE = 6;
const arm = (cls: ClassId, look: string, two: boolean, more: Base['gives'] = {}): Base => ({ slot: 'main', look, classes: [cls], ...(two && { two }), gives: { might: two ? Math.round(EDGE * BOTH) : EDGE, ...more } });
/** The four every class has: the plain one, the two of its paths, and the best. Each leans to something else. */
const four = <C extends ClassId>(cls: C, two: boolean, leans: readonly [plain: Base['gives'], first: Base['gives'], second: Base['gives'], high: Base['gives']]) =>
  ({
    [`${cls}-plain`]: arm(cls, 'plain', two, leans[0]),
    [`${cls}-first`]: arm(cls, 'first', two, leans[1]),
    [`${cls}-second`]: arm(cls, 'second', two, leans[2]),
    [`${cls}-high`]: arm(cls, 'high', two, leans[3]),
  }) as Record<`${C}-${'plain' | 'first' | 'second' | 'high'}`, Base>;

const CASTERS = ['warlock', 'cleric', 'gravimancer', 'weaver'] as const;

export const BASES = {
  /* head */
  hood: bare('head', 'hood', 'light', { armour: 0.8, dexterity: 6 }),
  circlet: bare('head', 'circlet', 'light', { armour: 0.8, will: 6 }),
  bonemask: bare('head', 'bonemask', 'medium', { armour: 1.8, will: 5 }),
  sallet: bare('head', 'sallet', 'medium', { armour: 2, dexterity: 5 }),
  greathelm: bare('head', 'greathelm', 'heavy', { armour: 3, vigor: 5 }),
  /* chest */
  robe: bare('chest', 'robe', 'light', { armour: 2, will: 10 }),
  vestment: bare('chest', 'vestment', 'medium', { armour: 4, will: 8 }),
  brigandine: bare('chest', 'brigandine', 'medium', { armour: 4.4, dexterity: 8 }),
  plate: bare('chest', 'plate', 'heavy', { armour: 6, vigor: 9 }),
  /* shoulders */
  mantle: bare('shoulders', 'mantle', 'light', { armour: 0.8, will: 5 }),
  spaulders: bare('shoulders', 'spaulders', 'medium', { armour: 2, dexterity: 4 }),
  pauldrons: bare('shoulders', 'pauldrons', 'heavy', { armour: 3, vigor: 4 }),
  /* cloak */
  torncloak: bare('cloak', 'torn', 'light', { armour: 0.4, dexterity: 4 }),
  furcloak: bare('cloak', 'fur', 'medium', { armour: 1, vigor: 4 }),
  warcloak: bare('cloak', 'war', 'heavy', { armour: 1.4, vigor: 3 }),
  /* hands */
  wraps: bare('hands', 'wraps', 'light', { armour: 0.5, dexterity: 4 }),
  gloves: bare('hands', 'gloves', 'medium', { armour: 1, dexterity: 3 }),
  gauntlets: bare('hands', 'gauntlets', 'heavy', { armour: 1.6, vigor: 3 }),
  /* feet */
  softboots: bare('feet', 'soft', 'light', { armour: 0.5, dexterity: 4 }),
  tallboots: bare('feet', 'tall', 'medium', { armour: 1, dexterity: 3 }),
  sabatons: bare('feet', 'sabatons', 'heavy', { armour: 1.6, vigor: 3 }),
  /* belt */
  sash: bare('belt', 'sash', 'light', { armour: 0.4, will: 4 }),
  studdedbelt: bare('belt', 'studded', 'medium', { armour: 1, vigor: 3 }),
  platedbelt: bare('belt', 'plates', 'heavy', { armour: 1.4, vigor: 3 }),
  /* rings, for either hand */
  ironring: { slot: 'ring1', look: 'band', gives: { vigor: 4 } },
  bonering: { slot: 'ring1', look: 'band', gives: { will: 4 } },
  goldring: { slot: 'ring1', look: 'band', gives: { dexterity: 4 } },
  /* off hand */
  dagger: { slot: 'off', look: 'dagger', classes: ['warlock', 'gravimancer', 'weaver'], gives: { might: 2, crit: 1.5 } },
  grimoire: { slot: 'off', look: 'grimoire', classes: CASTERS, gives: { might: 3, will: 4 } },
  censer: { slot: 'off', look: 'censer', classes: ['cleric', 'warlock'], gives: { might: 2, heal: 8, vigor: 2 } },
  buckler: { slot: 'off', look: 'buckler', classes: ['warrior', 'cleric', 'gravimancer', 'weaver'], gives: { armour: 3, dexterity: 4 } },
  tower: { slot: 'off', look: 'tower', classes: ['warrior'], gives: { armour: 6, vigor: 3 } },
  /* weapons. The bow, the scythe and the launcher take both hands. */
  ...four('warrior', false, [{ vigor: 3 }, { wall: 12 }, { cool: 3 }, { keen: 10 }]),
  'warrior-blade': arm('warrior', 'blade', true, { haste: 4 }),
  ...four('warlock', false, [{ will: 4 }, { might: 7.5 }, { cool: 3 }, { keen: 10 }]),
  ...four('ranger', true, [{ dexterity: 5 }, { crit: 3 }, { pace: 3 }, { keen: 17 }]),
  ...four('cleric', false, [{ will: 4 }, { might: 7.5 }, { leech: 0.4 }, { keen: 10 }]),
  ...four('gravimancer', false, [{ will: 4 }, { wall: 12 }, { haste: 2.5 }, { keen: 10 }]),
  ...four('reaper', true, [{ dexterity: 5 }, { haste: 4 }, { leech: 0.7 }, { keen: 17 }]),
  ...four('weaver', false, [{ will: 4 }, { might: 7.5 }, { cool: 3 }, { keen: 10 }]),
  ...four('artificer', true, [{ will: 5 }, { haste: 4 }, { wall: 20 }, { keen: 17 }]),
} as const satisfies Record<string, Base>;
export type BaseId = keyof typeof BASES;
export const BASE_IDS = Object.keys(BASES) as BaseId[];
export const isBase = (v: unknown): v is BaseId => typeof v === 'string' && Object.hasOwn(BASES, v);
/** Seen as what it is made of, and not as the one word it stands for. */
export const baseOf = (id: string): Base => BASES[id as BaseId];

export const fits = (cls: ClassId, id: string): boolean => baseOf(id).classes?.includes(cls) ?? true;
/** Where it can be worn. */
export const placesOf = (id: string): readonly GearSlot[] => (baseOf(id).slot === 'ring1' ? ['ring1', 'ring2'] : [baseOf(id).slot]);
/** Everything a class can wear in one place. */
const lists = new Map<string, readonly BaseId[]>();
export function basesFor(cls: ClassId, slot: GearSlot): readonly BaseId[] {
  const key = `${cls} ${slot}`;
  let all = lists.get(key);
  if (!all) lists.set(key, (all = BASE_IDS.filter((id) => fits(cls, id) && placesOf(id).includes(slot))));
  return all;
}
