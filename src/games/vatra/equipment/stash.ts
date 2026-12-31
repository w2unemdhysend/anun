import { CLASSES, type ClassId } from '../player/classes';
import { baseOf, BASE_IDS, fits, placesOf } from './bases';
import { cleanGear, cleanWorn, MOST_ID } from './roll';
import { EMBERS, RARITIES, SLOTS, type EmberId, type Gear, type GearRarity, type GearSlot, type Worn } from './types';

/** Everything of gear somebody owns. Nothing in it changes: every step gives back a new one, or the same when nothing came of it. */
export interface Stash {
  /** What each class wears. A thing is in one place only: on somebody or in the bag. */
  worn: Partial<Record<ClassId, Worn>>;
  /** What is carried along, in the order it is shown. */
  bag: readonly Gear[];
  /** Loose stones. They take no place. */
  embers: Partial<Record<EmberId, number>>;
  /** Numbers of the things that must not be broken up. */
  kept: readonly number[];
}
export const PLACES = 60;
/** More stones of a kind than this nobody needs. */
export const MOST_EMBERS = 99;
/** Ash to take a stone out of a thing whole. A new one laid over it costs nothing, and breaks the old one. */
export const FREEING = 15;
export const empty = (): Stash => ({ worn: {}, bag: [], embers: {}, kept: [] });

export const wornBy = (s: Stash, cls: ClassId): Worn => s.worn[cls] ?? {};
export const hasRoom = (s: Stash): boolean => s.bag.length < PLACES;
export const isKept = (s: Stash, id: number): boolean => s.kept.includes(id);
/** Where a thing is, in the bag or on somebody. */
export type Where = { cls: ClassId; slot: GearSlot } | { bag: number };
export function whereIs(s: Stash, id: number): Where | null {
  const bag = s.bag.findIndex((g) => g.id === id);
  if (bag >= 0) return { bag };
  for (const cls of CLASSES) for (const slot of SLOTS) if (s.worn[cls]?.[slot]?.id === id) return { cls, slot };
  return null;
}
export function thingOf(s: Stash, id: number): Gear | null {
  const at = whereIs(s, id);
  return at && ('bag' in at ? s.bag[at.bag]! : s.worn[at.cls]![at.slot]!);
}
function replaced(s: Stash, g: Gear): Stash {
  const at = whereIs(s, g.id);
  if (!at) return s;
  if ('bag' in at) return { ...s, bag: s.bag.map((q) => (q.id === g.id ? g : q)) };
  return { ...s, worn: { ...s.worn, [at.cls]: { ...s.worn[at.cls], [at.slot]: g } } };
}

/* ------------------------------------------------------------ what is found */

/** Into the bag. The same stash when there is no room. Two things never have the same number. */
export function put(s: Stash, g: Gear): Stash {
  if (!hasRoom(s)) return s;
  let { id } = g;
  while (id < 1 || whereIs(s, id)) id = (id % MOST_ID) + 1;
  return { ...s, bag: [...s.bag, id === g.id ? g : { ...g, id }] };
}
export function putEmber(s: Stash, id: EmberId, n = 1): Stash {
  const has = s.embers[id] ?? 0;
  return has >= MOST_EMBERS ? s : { ...s, embers: { ...s.embers, [id]: Math.min(MOST_EMBERS, has + n) } };
}

/* ------------------------------------------------------------ putting on and taking off */

/** Where a thing goes when nobody says where: into an empty place, or onto the one that is worth less. */
export function placeFor(s: Stash, cls: ClassId, g: Gear): GearSlot | null {
  if (!fits(cls, g.base)) return null;
  const worn = wornBy(s, cls);
  const all = placesOf(g.base);
  return all.find((p) => !worn[p]) ?? [...all].sort((a, b) => valueOf(worn[a]!) - valueOf(worn[b]!))[0]!;
}
/** Out of the bag onto somebody. What was worn there goes into the place in the bag that has just become free. */
export function wear(s: Stash, cls: ClassId, id: number, slot?: GearSlot): Stash {
  const i = s.bag.findIndex((g) => g.id === id);
  if (i < 0) return s;
  const g = s.bag[i]!;
  const to = slot ?? placeFor(s, cls, g);
  if (!to || !fits(cls, g.base) || !placesOf(g.base).includes(to)) return s;
  const old = wornBy(s, cls)[to];
  const bag = [...s.bag];
  if (old) bag[i] = old;
  else bag.splice(i, 1);
  return { ...s, bag, worn: { ...s.worn, [cls]: { ...s.worn[cls], [to]: g } } };
}
/** Into the bag, when there is room. */
export function strip(s: Stash, cls: ClassId, slot: GearSlot): Stash {
  const g = wornBy(s, cls)[slot];
  if (!g || !hasRoom(s)) return s;
  const { [slot]: _, ...rest } = wornBy(s, cls);
  return { ...s, bag: [...s.bag, g], worn: { ...s.worn, [cls]: rest } };
}
/** The two rings change hands. */
export function swapRings(s: Stash, cls: ClassId): Stash {
  const { ring1, ring2, ...rest } = wornBy(s, cls);
  if (!ring1 && !ring2) return s;
  return { ...s, worn: { ...s.worn, [cls]: { ...rest, ...(ring2 && { ring1: ring2 }), ...(ring1 && { ring2: ring1 }) } } };
}

/* ------------------------------------------------------------ stones */

/** Sets a stone. One that is there already breaks. */
export function socket(s: Stash, id: number, hole: number, ember: EmberId): Stash {
  const g = thingOf(s, id);
  if (!g || !(s.embers[ember]! > 0) || !(hole in g.sockets) || g.sockets[hole] === ember) return s;
  const next = replaced(s, { ...g, sockets: g.sockets.map((q, i) => (i === hole ? ember : q)) });
  return { ...next, embers: { ...s.embers, [ember]: s.embers[ember]! - 1 } };
}
/** Takes a stone out whole. It costs FREEING ash: whoever calls it pays. */
export function unsocket(s: Stash, id: number, hole: number): Stash {
  const g = thingOf(s, id);
  const e = g?.sockets[hole];
  if (!g || !e) return s;
  return putEmber(replaced(s, { ...g, sockets: g.sockets.map((q, i) => (i === hole ? null : q)) }), e);
}

/* ------------------------------------------------------------ breaking up */

const WORTH: Record<GearRarity, number> = { common: 1, magic: 3, rare: 8, legendary: 25 };
/** Ash out of a thing. Its stones come out whole. */
export const ashOf = (g: Gear): number => Math.round(WORTH[g.rarity] * (1 + (g.tier - 1) / 3));
/** Things out of the bag become ash. What is worn or kept stays as it is. */
export function salvage(s: Stash, ids: readonly number[]): { stash: Stash; ash: number; gone: number } {
  const gone = s.bag.filter((g) => ids.includes(g.id) && !isKept(s, g.id));
  if (!gone.length) return { stash: s, ash: 0, gone: 0 };
  let stash: Stash = { ...s, bag: s.bag.filter((g) => !gone.includes(g)) };
  for (const g of gone) for (const e of g.sockets) if (e) stash = putEmber(stash, e);
  return { stash, ash: gone.reduce((n, g) => n + ashOf(g), 0), gone: gone.length };
}
/** Everything of one rarity in the bag. */
export const salvageOf = (s: Stash, rarity: GearRarity): number[] => s.bag.filter((g) => g.rarity === rarity && !isKept(s, g.id)).map((g) => g.id);
export function keep(s: Stash, id: number, on: boolean): Stash {
  if (on === isKept(s, id) || (on && !whereIs(s, id))) return s;
  return { ...s, kept: on ? [...s.kept, id] : s.kept.filter((q) => q !== id) };
}

/* ------------------------------------------------------------ order */

/** A number to compare two things by at a glance: rarity and tier. */
export const valueOf = (g: Gear): number => RARITIES.indexOf(g.rarity) * 4 + g.tier * 2 + g.sockets.length;
export const ORDERS = ['fresh', 'rarity', 'slot'] as const;
export type Order = (typeof ORDERS)[number];
/** By place on the body, or the best first. `fresh` turns the bag around: what was found last comes first. */
export function sorted(s: Stash, by: Order): Stash {
  const place = (g: Gear): number => SLOTS.indexOf(baseOf(g.base).slot);
  const kind = (g: Gear): number => BASE_IDS.indexOf(g.base as (typeof BASE_IDS)[number]);
  const best = (a: Gear, b: Gear): number => RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity) || b.tier - a.tier;
  const bag = by === 'fresh' ? [...s.bag].reverse() : [...s.bag].sort((a, b) => (by === 'slot' ? place(a) - place(b) || best(a, b) : best(a, b) || place(a) - place(b)) || kind(a) - kind(b) || a.id - b.id);
  return bag.every((g, i) => g === s.bag[i]) ? s : { ...s, bag };
}

/* ------------------------------------------------------------ out of storage and out of files */

const raw = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
/** Whatever lay in storage becomes a stash. What is broken is left out, the rest stays. */
export function stash(v: unknown): Stash {
  const r = raw(v);
  let s = empty();
  const seen = new Set<number>();
  // Two things with one number would be one thing that is in two places.
  const own = (g: Gear): Gear => {
    let { id } = g;
    while (seen.has(id)) id = (id % MOST_ID) + 1;
    seen.add(id);
    return id === g.id ? g : { ...g, id };
  };
  for (const cls of CLASSES) {
    const worn = cleanWorn(Object.hasOwn(raw(r.worn), cls) ? raw(r.worn)[cls] : null);
    const mine = Object.fromEntries((Object.entries(worn) as [GearSlot, Gear][]).filter(([, g]) => fits(cls, g.base)).map(([p, g]) => [p, own(g)])) as Worn;
    if (Object.keys(mine).length) s = { ...s, worn: { ...s.worn, [cls]: mine } };
  }
  const bag: Gear[] = [];
  for (const q of Array.isArray(r.bag) ? r.bag : []) {
    const g = bag.length < PLACES ? cleanGear(q) : null;
    if (g) bag.push(own(g));
  }
  const embers: Stash['embers'] = {};
  for (const e of EMBERS) {
    const n = Object.hasOwn(raw(r.embers), e) ? raw(r.embers)[e] : 0;
    if (typeof n === 'number' && Number.isFinite(n) && n >= 1) embers[e] = Math.min(MOST_EMBERS, Math.floor(n));
  }
  return { ...s, bag, embers, kept: [...new Set((Array.isArray(r.kept) ? r.kept : []).filter((id): id is number => seen.has(id as number)))] };
}

const all = (s: Stash): Gear[] => [...CLASSES.flatMap((cls) => Object.values(s.worn[cls] ?? {})), ...s.bag];
/**
 * Two pages had the same record open, and `old` is how both of them began. Mine, with whatever the other one has found since.
 * What is missing here on purpose, because it was broken up, does not come back.
 */
export function caught(mine: Stash, old: Stash, other: Stash): Stash {
  if (mine === old) return other;
  let s = mine;
  for (const g of all(other)) if (!whereIs(old, g.id) && !whereIs(s, g.id)) s = put(s, g);
  for (const e of EMBERS) {
    const n = (other.embers[e] ?? 0) - (old.embers[e] ?? 0);
    if (n > 0) s = putEmber(s, e, n);
  }
  return s;
}
const same = (a: Gear, b: Gear): boolean => a.id === b.id && a.base === b.base && a.rarity === b.rarity && a.tier === b.tier;
/** Mine, and out of the other one whatever I do not have. The same file twice gives nothing more. */
export function joined(mine: Stash, other: Stash): Stash {
  const has = (s: Stash, g: Gear): boolean => {
    const own = thingOf(s, g.id);
    return !!own && same(own, g);
  };
  let s = mine;
  const spare: Gear[] = [];
  for (const cls of CLASSES)
    for (const [slot, g] of Object.entries(other.worn[cls] ?? {}) as [GearSlot, Gear][]) {
      if (has(s, g)) continue;
      // A class that wears nothing there takes it over, everything else goes into the bag.
      if (!wornBy(s, cls)[slot] && !whereIs(s, g.id)) s = { ...s, worn: { ...s.worn, [cls]: { ...s.worn[cls], [slot]: g } } };
      else spare.push(g);
    }
  for (const g of [...spare, ...other.bag].sort((a, b) => valueOf(b) - valueOf(a))) if (!has(s, g)) s = put(s, g);
  const embers = { ...s.embers };
  for (const e of EMBERS) if ((other.embers[e] ?? 0) > (embers[e] ?? 0)) embers[e] = other.embers[e]!;
  return { ...s, embers, kept: [...new Set([...s.kept, ...other.kept.filter((id) => whereIs(s, id))])] };
}
