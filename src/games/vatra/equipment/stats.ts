import type { Gain } from '../items/items';
import type { ClassId } from '../player/classes';
import type { Weight } from '../player/weight';
import type { FoeKind, Glow, Look, Zone } from '../realm/types';
import { baseOf, BOTH, fits, isBase } from './bases';
import { isPower, powerOf, type PowerId } from './powers';
import { NATIVE, SLOTS, type EmberId, type Gear, type GearRarity, type GearSlot, type Worn } from './types';

/** What a thing can give. The three attributes come with the thing itself, everything else can also be rolled. */
export const ATTRIBUTES = ['vigor', 'will', 'dexterity'] as const;
export const ROLLED = [
  'might', 'haste', 'crit', 'keen', 'cool', 'wall', 'plunge',
  'life', 'armour', 'fire', 'cold', 'storm', 'void', 'moss', 'leech', 'heal',
  'pace', 'flow', 'charge', 'ash',
] as const;
export const STATS = [...ATTRIBUTES, ...ROLLED] as const;
export type StatId = (typeof STATS)[number];
export type RollId = (typeof ROLLED)[number];
export const isRoll = (v: unknown): v is RollId => ROLLED.includes(v as RollId);

/** The four kinds of harm somebody can be hardened against. Blows of iron and bone are none of them: against those there is armour. */
export const BANES = ['fire', 'cold', 'storm', 'void'] as const;
export type Bane = (typeof BANES)[number];

interface Stat {
  /** The best a rare piece of tier 10 can roll. */
  top: number;
  /** Places after the point. */
  digits: number;
  adds(g: Gain, v: number): void;
}
/** What one point of an attribute does, in hundredths. */
export const POINT = { vigor: 0.25, will: 0.25, dexterity: 0.2 } as const;
const stat = (top: number, digits: number, adds: Stat['adds']): Stat => ({ top, digits, adds });

export const STAT: Record<StatId, Stat> = {
  vigor: stat(10, 0, (g, v) => (g.hp += (v * POINT.vigor) / 100)),
  will: stat(10, 0, (g, v) => (g.cool /= 1 + (v * POINT.will) / 100)),
  dexterity: stat(10, 0, (g, v) => (g.haste += (v * POINT.dexterity) / 100)),
  /* harm */
  might: stat(4.5, 1, (g, v) => (g.dmg += v / 100)),
  haste: stat(4, 1, (g, v) => (g.haste += v / 100)),
  crit: stat(3, 1, (g, v) => (g.crit += v / 100)),
  keen: stat(14, 0, (g, v) => (g.keen += v / 100)),
  cool: stat(5, 1, (g, v) => (g.cool /= 1 + v / 100)),
  wall: stat(20, 0, (g, v) => ((g.wall += v / 100), (g.push += v / 200))),
  plunge: stat(25, 0, (g, v) => (g.plunge += v / 100)),
  /* life */
  life: stat(4, 1, (g, v) => (g.hp += v / 100)),
  // A hundredth of what one can take, for every point.
  armour: stat(3.4, 1, (g, v) => (g.mail += v)),
  fire: stat(10, 0, (g, v) => (g.vsFire += v / 100)),
  cold: stat(10, 0, (g, v) => (g.vsCold += v / 100)),
  storm: stat(10, 0, (g, v) => (g.vsStorm += v / 100)),
  void: stat(10, 0, (g, v) => (g.vsVoid += v / 100)),
  moss: stat(0.5, 2, (g, v) => (g.moss += v / 100)),
  leech: stat(0.6, 2, (g, v) => (g.leech += v / 100)),
  heal: stat(12, 0, (g, v) => (g.heal += v / 100)),
  /* motion, and what one brings home */
  pace: stat(5, 1, (g, v) => (g.speed += v / 100)),
  flow: stat(0.3, 2, (g, v) => (g.flow += v)),
  charge: stat(1, 0, (g, v) => (g.rolls += v)),
  ash: stat(12, 0, (g, v) => (g.ash += v / 100)),
};
const RES = [...BANES];
/** What can be rolled in each place: harm on weapons, hands and rings, life on what covers the body. Two hands of rings are the same. */
const POOLS: Readonly<Record<Exclude<GearSlot, 'ring2'>, readonly RollId[]>> = {
  head: ['cool', 'crit', 'keen', 'life', 'heal', ...RES],
  chest: ['life', 'armour', 'moss', 'leech', 'heal', ...RES],
  shoulders: ['life', 'armour', 'wall', 'plunge', ...RES],
  cloak: ['life', 'pace', 'flow', 'moss', 'ash', ...RES],
  main: ['might', 'haste', 'crit', 'keen', 'cool', 'wall', 'plunge', 'leech'],
  off: ['might', 'haste', 'crit', 'keen', 'cool', 'leech'],
  hands: ['might', 'haste', 'crit', 'keen', 'wall', 'life', 'armour'],
  feet: ['pace', 'charge', 'plunge', 'flow', 'life', 'armour', 'cold'],
  belt: ['life', 'armour', 'heal', 'plunge', 'leech', 'ash', 'fire', 'storm'],
  ring1: ['might', 'haste', 'crit', 'keen', 'cool', 'ash', 'life', ...RES],
};
/** Whoever holds a shield wants to live. */
const SHIELD: readonly RollId[] = ['life', 'armour', 'wall', 'moss', ...RES];
export function poolOf(base: string): readonly RollId[] {
  const b = baseOf(base);
  return b.look === 'buckler' || b.look === 'tower' ? SHIELD : POOLS[b.slot === 'ring2' ? 'ring1' : b.slot];
}

/** How much of the best a tier gives: a fifth of it at the first. */
export const scaled = (tier: number): number => 0.2 + (0.8 * (Math.min(10, Math.max(1, tier)) - 1)) / 9;
/** How much of what a thing always gives there is in each rarity, and between which parts of the best its rolls lie. */
export const FINE: Readonly<Record<GearRarity, { gives: number; low: number; high: number; rolls: number; sockets: readonly [number, number] }>> = {
  common: { gives: 0.6, low: 0, high: 0, rolls: 0, sockets: [0, 0] },
  magic: { gives: 0.8, low: 0.6, high: 0.85, rolls: 2, sockets: [0, 0] },
  rare: { gives: 1, low: 0.7, high: 1, rolls: 3, sockets: [1, 1] },
  legendary: { gives: 1.15, low: 0.85, high: 1.1, rolls: 3, sockets: [1, 2] },
};
/** From this tier on boots can carry one dodge more. */
export const CHARGED = 4;
const round = (v: number, digits: number): number => Math.round(v * 10 ** digits) / 10 ** digits;

/** Between which numbers a roll of this thing lies. Whatever says more than that is not one of ours. */
export function rangeOf(id: RollId, g: Pick<Gear, 'base' | 'rarity' | 'tier'>): [low: number, high: number] {
  if (id === 'charge') return [1, 1];
  const { low, high } = FINE[g.rarity];
  const { top, digits } = STAT[id];
  const all = top * scaled(g.tier) * (baseOf(g.base).two ? BOTH : 1);
  const least = 10 ** -digits;
  const from = Math.max(least, round(all * low, digits));
  return [from, Math.max(from, round(all * high, digits))];
}
/** What a thing gives by being what it is. */
export function givenBy(g: Pick<Gear, 'base' | 'rarity' | 'tier'>): [StatId, number][] {
  const out: [StatId, number][] = [];
  for (const [id, n] of Object.entries(baseOf(g.base).gives) as [StatId, number][]) {
    const v = round(n * scaled(g.tier) * FINE[g.rarity].gives, STAT[id].digits);
    if (v > 0) out.push([id, v]);
  }
  return out;
}

/* ------------------------------------------------------------ what counts of it */

export const isTwo = (worn: Worn): boolean => !!worn.main && baseOf(worn.main.base).two === true;
/** Everything that gives something right now. What is put away gives nothing, and neither does what another class would have to hold. */
export function active(worn: Worn, cls: ClassId): [GearSlot, Gear][] {
  const out: [GearSlot, Gear][] = [];
  const two = isTwo(worn) && fits(cls, worn.main!.base);
  for (const s of SLOTS) {
    const g = worn[s];
    if (g && isBase(g.base) && fits(cls, g.base) && !(s === 'off' && two)) out.push([s, g]);
  }
  return out;
}

/** Stones: in the hands they do something to whoever is struck, everywhere else to whoever strikes. */
export const EMBER = {
  /** How likely a full blow lays it on. */
  weapon: { pyre: 0.12, glacial: 0.12, storm: 0.1, gravi: 0.1, blood: 0.1 },
  /** How likely whoever strikes gets it back, how much harder one is against that kind, and what the red one gives. */
  armour: { answer: 0.15, hard: 0.05, life: 0.015, leech: 0.002 },
  /** Seconds. */
  lasts: 4,
} as const;
export const HANDS: readonly GearSlot[] = ['main', 'off'];
const set = (g: Gain, ember: EmberId, held: boolean): void => {
  const both = (was: number, p: number): number => 1 - (1 - was) * (1 - p);
  if (held) {
    const p = EMBER.weapon[ember];
    if (ember === 'pyre') g.burn = both(g.burn, p);
    else if (ember === 'glacial') g.chill = both(g.chill, p);
    else if (ember === 'storm') g.arc = both(g.arc, p);
    else if (ember === 'gravi') g.brand = both(g.brand, p);
    else g.slash = both(g.slash, p);
    return;
  }
  const { answer, hard, life, leech } = EMBER.armour;
  if (ember === 'pyre') [g.vsFire, g.scorch] = [g.vsFire + hard, both(g.scorch, answer)];
  else if (ember === 'glacial') [g.vsCold, g.frost] = [g.vsCold + hard, both(g.frost, answer)];
  else if (ember === 'storm') [g.vsStorm, g.jolt] = [g.vsStorm + hard, both(g.jolt, answer)];
  else if (ember === 'gravi') [g.vsVoid, g.repel] = [g.vsVoid + hard, both(g.repel, answer)];
  else [g.hp, g.leech] = [g.hp + life, g.leech + leech];
};

/** Puts everything somebody wears to what they have already. */
export function wears(g: Gain, worn: Worn, cls: ClassId): Gain {
  let any = false;
  for (const [slot, it] of active(worn, cls)) {
    any = true;
    for (const [id, v] of givenBy(it)) STAT[id].adds(g, v);
    for (const id in it.rolls) if (isRoll(id)) STAT[id].adds(g, it.rolls[id]!);
    for (const e of it.sockets) if (e) set(g, e, HANDS.includes(slot));
  }
  if (!any) return g;
  for (const id of powersOf(worn, cls)) powerOf(id).gain?.(g);
  return g;
}
/** The powers somebody has. The same one twice is only one. */
export function powersOf(worn: Worn, cls: ClassId): ReadonlySet<PowerId> {
  const out = new Set<PowerId>();
  for (const [, g] of active(worn, cls)) if (isPower(g.power)) out.add(g.power);
  return out;
}

/* ------------------------------------------------------------ weight */

/** How much each part counts. */
const HEAVY: Partial<Record<GearSlot, number>> = { chest: 4, head: 2, shoulders: 2, feet: 1.5, hands: 1, belt: 1, cloak: 0.5 };
const LOAD: Record<Weight, number> = { light: 0, medium: 1, heavy: 2 };
/** What one wears makes one light or heavy. Where nothing is worn, the clothes of the class count. */
export function weightOf(worn: Worn, cls: ClassId): Weight {
  let [sum, all] = [0, 0];
  for (const [slot, n] of Object.entries(HEAVY) as [GearSlot, number][]) {
    const g = worn[slot];
    sum += n * LOAD[(g && isBase(g.base) && baseOf(g.base).weight) || NATIVE[cls]];
    all += n;
  }
  const at = sum / all;
  return at < 2 / 3 ? 'light' : at <= 4 / 3 ? 'medium' : 'heavy';
}

/* ------------------------------------------------------------ what a blow is made of */

/** Whose own blows are of a kind. All the others strike with iron, bone, horn and stone. */
const KIN: Partial<Record<FoeKind, Bane>> = {
  morok: 'cold', colossus: 'fire', herald: 'cold', regent: 'storm', mara: 'cold', drowned: 'cold', censer: 'fire',
  wisp: 'cold', glass: 'void', puff: 'void', serpent: 'void', husk: 'void', thorn: 'void',
};
export const baneOf = (kind: FoeKind | undefined): Bane | undefined => kind && KIN[kind];
/** The colour of a warning on the ground says what comes. Spores and strange light are both the void: one hardens against them alike. */
const HUES: Partial<Record<Glow, Bane>> = { fire: 'fire', oil: 'fire', cold: 'cold', water: 'cold', steam: 'fire', storm: 'storm', light: 'storm', arcane: 'void', spore: 'void' };
export const baneOfHue = (hue: Glow): Bane | undefined => HUES[hue];
const SHOTS: Partial<Record<Look, Bane>> = { fireball: 'fire', orb: 'cold', shard: 'cold', bolt: 'storm', venom: 'void', glass: 'void', web: 'void' };
export const baneOfShot = (look: Look): Bane | undefined => SHOTS[look];
const GROUND: Partial<Record<Zone['kind'], Bane>> = { fire: 'fire', steam: 'fire', cold: 'cold', water: 'cold', spore: 'void', web: 'void', root: 'void' };
export const baneOfGround = (kind: Zone['kind']): Bane | undefined => GROUND[kind];
/** How hard somebody is against a kind of harm, 0 to `LIMITS.hard`. */
export const against = (g: Gain, b: Bane): number => (b === 'fire' ? g.vsFire : b === 'cold' ? g.vsCold : b === 'storm' ? g.vsStorm : g.vsVoid);
