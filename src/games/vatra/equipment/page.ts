import type { PathId } from '../classes/paths';
import { gainOf, NO_CARDS, type Cards } from '../items/cards';
import type { Gain, Satchel } from '../items/items';
import { PLANS, type ClassId } from '../player/classes';
import { MAX_CHARGES } from '../player/moves';
import { BURDEN, type Weight } from '../player/weight';
import { baseOf, basesFor, fits, placesOf } from './bases';
import { isPower, type PowerId } from './powers';
import { against, ATTRIBUTES, active, BANES, givenBy, isRoll, isTwo, POINT, powersOf, rangeOf, weightOf, type RollId, type StatId } from './stats';
import { ashOf, isKept, placeFor, wornBy, type Stash } from './stash';
import { SLOTS, type EmberId, type Gear, type GearRarity, type GearSlot, type Worn } from './types';

/** Everything the page of the bag shows, as plain data. The words for it stand in words/gear.ts, what the buttons do in progression/live.ts. */

export interface PlaceView {
  slot: GearSlot;
  gear: Gear | null;
  /** hands: a weapon for two hands is held, and what lies here gives nothing. never: this class has nothing for this place. */
  shut: 'hands' | 'never' | null;
}
/** The eleven places of a class, in the order of SLOTS. */
export function places(worn: Worn, cls: ClassId): PlaceView[] {
  const two = isTwo(worn) && fits(cls, worn.main!.base);
  return SLOTS.map((slot) => ({ slot, gear: worn[slot] ?? null, shut: !basesFor(cls, slot).length ? 'never' : slot === 'off' && two ? 'hands' : null }));
}

/** Whose numbers are asked for. Without satchel and cards it is what somebody has at home. */
export interface Who {
  cls: ClassId;
  worn: Worn;
  path?: PathId | null;
  items?: Satchel;
  cards?: Cards;
  level?: number;
  /** Times the health, from what was bought at home (`boons(ledger).hp`). */
  tough?: number;
}
export const GROUPS = ['attributes', 'offence', 'defence', 'resistances'] as const;
export type Group = (typeof GROUPS)[number];
export const ROWS = {
  attributes: ATTRIBUTES,
  offence: ['might', 'haste', 'crit', 'keen', 'cool', 'wall', 'plunge'],
  defence: ['health', 'armour', 'pace', 'charge', 'flow', 'moss', 'leech', 'heal'],
  resistances: BANES,
} as const satisfies Record<Group, readonly (StatId | 'health')[]>;
export type RowId = (typeof ROWS)[Group][number];
export interface Row {
  id: RowId;
  group: Group;
  /** More is always better. Which unit it has says its line in words/gear.ts. */
  value: number;
  /** What it comes to, in hundredths: of an attribute, and how much weaker blows are because of armour. */
  does?: number;
}
const tenth = (n: number, k = 10): number => Math.round(n * k) / k;

/** Chance and strength of a critical blow without anything. */
const LUCK = 9;
const KEEN = 175;
export const gainFor = (o: Who): Gain => gainOf(o.items ?? {}, o.cards ?? NO_CARDS, o.cls, o.path ?? null, o.worn);
/** The column on the left: everything a hero is, with all they have. */
export function sheet(o: Who): Row[] {
  const g = gainFor(o);
  const points = { vigor: 0, will: 0, dexterity: 0 };
  for (const [, it] of active(o.worn, o.cls)) for (const [id, v] of givenBy(it)) if (id in points) points[id as keyof typeof points] += v;
  const v: Record<RowId, number> = {
    ...points,
    might: tenth((g.dmg - 1) * 100), haste: tenth((g.haste - 1) * 100), crit: tenth(LUCK + g.crit * 100), keen: tenth(KEEN * g.keen, 1), cool: tenth((1 / g.cool - 1) * 100), wall: tenth((g.wall - 1) * 100, 1), plunge: tenth((g.plunge - 1) * 100, 1),
    health: Math.max(1, Math.round(PLANS[o.cls].hp * (o.tough ?? 1) * (1 + 0.07 * ((o.level ?? 1) - 1)) * g.hp)),
    armour: tenth(g.mail), pace: tenth((g.speed * BURDEN[weightOf(o.worn, o.cls)].speed - 1) * 100), charge: MAX_CHARGES + g.rolls,
    flow: tenth(BURDEN[weightOf(o.worn, o.cls)].flow + g.flow, 100), moss: tenth(g.moss * 100, 100), leech: tenth(g.leech * 100, 100), heal: tenth((g.heal - 1) * 100, 1),
    fire: tenth(against(g, 'fire') * 100, 1), cold: tenth(against(g, 'cold') * 100, 1), storm: tenth(against(g, 'storm') * 100, 1), void: tenth(against(g, 'void') * 100, 1),
  };
  return GROUPS.flatMap((group) =>
    (ROWS[group] as readonly RowId[]).map((id): Row => {
      const does = id in POINT ? tenth(v[id] * POINT[id as keyof typeof POINT]) : id === 'armour' ? tenth(100 - 10_000 / (100 + g.mail)) : undefined;
      return { id, group, value: v[id], ...(does !== undefined && { does }) };
    }),
  );
}

/** How hard somebody strikes and how much they can take, as two numbers to be compared: 1 and 1 without anything. */
export function rating(o: Who): { harm: number; life: number } {
  const g = gainFor(o);
  const crit = 1 + (LUCK / 100 + g.crit) * ((KEEN / 100) * g.keen - 1);
  return { harm: g.dmg * g.haste * (crit / (1 + (LUCK / 100) * (KEEN / 100 - 1))), life: (g.hp * (100 + g.mail)) / 100 };
}
/** Whether a thing is worth a look for this hero: with it on, harm and life together are worth more than now. */
export function better(g: Gear, o: Who): boolean {
  const all = (w: Who): number => {
    const { harm, life } = rating(w);
    return harm * life + 0.02 * powersOf(w.worn, w.cls).size;
  };
  const now = all(o);
  return fits(o.cls, g.base) && placesOf(g.base).some((slot) => all({ ...o, worn: { ...o.worn, [slot]: g } }) > now + 0.001);
}

export interface Change {
  id: RowId;
  now: number;
  then: number;
  /** Above 0: better. */
  by: number;
}
export interface Compared {
  slot: GearSlot;
  /** What it would take the place of. */
  old: Gear | null;
  /** The most telling ones first. */
  lines: Change[];
  weight: { now: Weight; then: Weight } | null;
  powers: { won: PowerId[]; lost: PowerId[] };
  /** The off hand would be put away, or come back. */
  off: 'away' | 'back' | null;
}
/** What would be better and what worse with this thing on. null: this class cannot wear it. */
export function compare(o: Who, g: Gear, slot?: GearSlot): Compared | null {
  const to = slot ?? placeFor({ worn: { [o.cls]: o.worn }, bag: [], embers: {}, kept: [] }, o.cls, g);
  if (!to || !fits(o.cls, g.base) || !placesOf(g.base).includes(to)) return null;
  return between(o, { ...o.worn, [to]: g }, to);
}
/** The same for taking something off. */
export function without(o: Who, slot: GearSlot): Compared {
  const { [slot]: _, ...rest } = o.worn;
  return between(o, rest, slot);
}
function between(o: Who, worn: Worn, slot: GearSlot): Compared {
  const [a, b] = [sheet(o), sheet({ ...o, worn })];
  const lines = a.map((q, i): Change => ({ id: q.id, now: q.value, then: b[i]!.value, by: tenth(b[i]!.value - q.value, 100) })).filter((q) => q.by !== 0);
  // Attributes say again what stands in the other lines, so they come last. A point of health is less than a point of anything else.
  const weighs = (q: Change): number => (q.id in POINT ? 0 : 1000) + Math.abs(q.id === 'health' ? (q.by / q.now) * 100 : q.id === 'charge' || q.id === 'flow' || q.id === 'moss' || q.id === 'leech' ? q.by * 10 : q.by);
  const [was, will] = [weightOf(o.worn, o.cls), weightOf(worn, o.cls)];
  const [had, has] = [powersOf(o.worn, o.cls), powersOf(worn, o.cls)];
  const [two, then] = [isTwo(o.worn), isTwo(worn)];
  return {
    slot, old: o.worn[slot] ?? null, lines: lines.sort((p, q) => weighs(q) - weighs(p)), weight: was === will ? null : { now: was, then: will },
    powers: { won: [...has].filter((p) => !had.has(p)), lost: [...had].filter((p) => !has.has(p)) },
    off: two === then ? null : then ? 'away' : 'back',
  };
}

export interface Tip {
  id: number;
  base: string;
  rarity: GearRarity;
  tier: number;
  slot: GearSlot;
  weight: Weight | null;
  two: boolean;
  /** Whether this class can wear it, and which classes can when not all of them can. */
  fits: boolean;
  classes: readonly ClassId[] | null;
  gives: [StatId, number][];
  /** `at` is 0 for the least that it could have been and 1 for the best. */
  rolls: { id: RollId; n: number; low: number; high: number; at: number }[];
  power: PowerId | null;
  sockets: readonly (EmberId | null)[];
  /** What a stone does in it: something else in a weapon than in armour. */
  held: boolean;
  /** Ash for breaking it up, and whether it is marked as kept. */
  ash: number;
  kept: boolean;
}
/** Everything about one thing. */
export function tip(g: Gear, cls: ClassId, s?: Stash): Tip {
  const b = baseOf(g.base);
  return {
    id: g.id, base: g.base, rarity: g.rarity, tier: g.tier, slot: b.slot, weight: b.weight ?? null, two: b.two === true, fits: fits(cls, g.base), classes: b.classes ?? null, gives: givenBy(g),
    rolls: Object.entries(g.rolls).flatMap(([id, n]) => {
      if (!isRoll(id) || n === undefined) return [];
      const [low, high] = rangeOf(id, g);
      return [{ id, n, low, high, at: high > low ? (n - low) / (high - low) : 1 }];
    }),
    power: isPower(g.power) ? g.power : null, sockets: g.sockets, held: b.slot === 'main' || b.slot === 'off', ash: ashOf(g), kept: !!s && isKept(s, g.id),
  };
}
/** The hero of a class as the page asks for it. */
export const whoOf = (s: Stash, cls: ClassId, more: Partial<Who> = {}): Who => ({ cls, worn: wornBy(s, cls), ...more });
