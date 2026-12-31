import { joined, stash, type Stash } from '../equipment/stash';
import { satchel, MOST, type Satchel } from '../maps/satchel';
import { TOP, type Waystone } from '../maps/waystones';
import { CLASSES, type ClassId } from '../player/classes';
import { isBoss, KINDS } from '../realm/kinds';
import type { FoeKind } from '../realm/types';
import { BIOMES, type BiomeId } from '../world/plan';
import { REWARD_IDS, type RewardId } from './rewards';

/** What somebody has done in one land. */
export interface LandLog {
  /** The day of the first visit, as 2026-12-30. Empty when nobody knows any more. */
  first: string;
  runs: number;
  won: number;
  foes: number;
  masters: number;
  /** Seconds of the quickest way through it, 0 for none yet. */
  best: number;
  tier: number;
}
export interface ClassLog {
  runs: number;
  won: number;
  /** The highest tier whose master fell to somebody of this class. */
  tier: number;
}
export type Levels = Partial<Record<PassiveId, number>>;

/** Everything VATRA remembers of a player. Nothing in it changes: every step gives back a new one. */
export interface Ledger {
  v: 1;
  /** When it was written, so that the newer of two copies can be told. */
  at: number;
  /** Ash, stones and settings: what the altar works with, as it always did. */
  bag: Satchel;
  tier: number;
  loop: number;
  /** Lands passed in one drift. */
  drift: number;
  lands: Partial<Record<BiomeId, LandLog>>;
  classes: Partial<Record<ClassId, ClassLog>>;
  /** How often each master fell, and how many of each item were found. */
  masters: Partial<Record<FoeKind, number>>;
  items: Partial<Record<string, number>>;
  levels: Levels;
  /** What every class wears, the sixty places and the stones. Records from before there was any gear have none, and stay as they are. */
  gear: Stash;
  /** Rewards that were announced already. */
  won: RewardId[];
  /** Everything is unlocked. While it is on, nothing counts towards a best, a mastery or a reward. */
  open: boolean;
}

/* ------------------------------------------------------------ passives */

export interface Passive {
  /** Ash for each level. */
  cost: readonly number[];
  /** What it does at each level, in the number its words use. */
  gives: readonly number[];
}
const steps = (n: number, by: number): number[] => Array.from({ length: n }, (_, i) => (i + 1) * by);
export const PASSIVES = {
  /** Percent more health. */
  heart: { cost: [40, 90, 160, 250, 360], gives: steps(5, 4) },
  /** One more flask of health, then one of speed, then one of health. */
  flask: { cost: [70, 180, 340], gives: steps(3, 1) },
  /** Percent more out of a flask of health. */
  brew: { cost: [35, 80, 140, 220, 320], gives: steps(5, 6) },
  /** Percent of the gift that is there from the start. */
  spark: { cost: [45, 100, 180, 280], gives: steps(4, 15) },
  /** Souls the party starts with. */
  purse: { cost: [30, 70, 130, 200, 290], gives: steps(5, 8) },
  /** Chests that cost nothing. */
  key: { cost: [60, 170, 330], gives: steps(3, 1) },
  /** Offers that show one card more: the first one, the first three, all of them. */
  lens: { cost: [80, 200, 380], gives: [1, 3, 99] },
  /** Percent farther away from which things come to one's hand. */
  lure: { cost: [30, 70, 130, 200], gives: steps(4, 20) },
  /** Percent less time to raise a friend. */
  hand: { cost: [50, 120, 220], gives: steps(3, 10) },
  /** Percent more ash, for oneself. */
  sieve: { cost: [60, 130, 220, 330, 460], gives: steps(5, 5) },
} as const satisfies Record<string, Passive>;
export type PassiveId = keyof typeof PASSIVES;
export const PASSIVE_IDS = Object.keys(PASSIVES) as PassiveId[];
const topOf = (id: PassiveId): number => PASSIVES[id].cost.length;
/** The number its words need, 0 for no level. */
export const givesOf = (id: PassiveId, level: number): number => (level > 0 ? PASSIVES[id].gives[Math.min(level, topOf(id)) - 1]! : 0);

/** What the passives of one seat mean for a run. */
export interface Boons {
  /** Times the health. */
  hp: number;
  /** Flasks of health and of speed on top. */
  flasks: [number, number];
  /** Times what a flask of health heals. */
  heal: number;
  /** How full the gift is at the start, 0..1. */
  gauge: number;
  /** For the whole party at the start. */
  souls: number;
  /** How many chests of a run are free. */
  chests: number;
  /** How many offers show one card more. */
  cards: number;
  /** Times how far things come flying. */
  reach: number;
  /** Times the seconds it takes to raise a friend. */
  raise: number;
  /** Times the ash of this player alone. */
  ash: number;
}
export function boonsOf(levels: Levels): Boons {
  const by = (id: PassiveId): number => givesOf(id, levels[id] ?? 0);
  const n = by('flask');
  return {
    hp: 1 + by('heart') / 100,
    flasks: [n - (n > 1 ? 1 : 0), n > 1 ? 1 : 0],
    heal: 1 + by('brew') / 100,
    gauge: by('spark') / 100,
    souls: by('purse'),
    chests: by('key'),
    cards: by('lens'),
    reach: 1 + by('lure') / 100,
    raise: 1 - by('hand') / 100,
    ash: 1 + by('sieve') / 100,
  };
}
export const PLAIN_BOONS: Readonly<Boons> = boonsOf({});
export const fullLevels = (): Levels => Object.fromEntries(PASSIVE_IDS.map((id) => [id, topOf(id)]));
/** What a player goes into a run with. This is what travels: numbers of levels, never what they do. */
export const levelsOf = (l: Ledger): Levels => (l.open ? fullLevels() : l.levels);
export const boons = (l: Ledger): Boons => boonsOf(levelsOf(l));
/** What belongs to all of them. Souls add up, but four keys still open the chests of one. */
export const together = (all: readonly Boons[]): { souls: number; chests: number } => ({ souls: all.reduce((n, b) => n + b.souls, 0), chests: Math.max(0, ...all.map((b) => b.chests)) });

/** Ash for the next level, or null at the top. */
export const costOf = (l: Ledger, id: PassiveId): number | null => (l.open ? null : (PASSIVES[id].cost[l.levels[id] ?? 0] ?? null));
export function buy(l: Ledger, id: PassiveId): Ledger {
  const cost = costOf(l, id);
  if (cost === null || l.bag.ash < cost) return l;
  return { ...l, bag: { ...l.bag, ash: l.bag.ash - cost }, levels: { ...l.levels, [id]: (l.levels[id] ?? 0) + 1 } };
}

/** Everything open, for those who only want to play. What was won before stays, what is won in it does not count. */
export const setOpen = (l: Ledger, open: boolean): Ledger => (l.open === open ? l : { ...l, open, bag: { ...l.bag, deep: l.tier } });

/** 0 nobody yet, 1 a master fell, 2 one of tier 5, 3 one of tier 10. */
export type Mastery = 0 | 1 | 2 | 3;
export const masteryAt = (tier: number): Mastery => (tier >= TOP ? 3 : tier >= 5 ? 2 : tier > 0 ? 1 : 0);
export const mastery = (l: Ledger, cls: ClassId): Mastery => (l.open ? 3 : masteryAt(l.classes[cls]?.tier ?? 0));

/* ------------------------------------------------------------ out of storage */

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
/** A whole number from 0 to most. */
export const count = (v: unknown, most = 1e6): number => (typeof v === 'number' && Number.isFinite(v) ? Math.floor(Math.min(most, Math.max(0, v))) : 0);
/** A name of an item. The list of items may grow, so only its shape is checked. */
export const isName = (v: string): boolean => /^[a-z][a-z\d-]{0,31}$/i.test(v);
const picked = <K extends string, V>(raw: unknown, keys: readonly K[], clean: (v: unknown) => V | null): Partial<Record<K, V>> => {
  const r = obj(raw);
  const out: Partial<Record<K, V>> = {};
  for (const k of keys) {
    const v = Object.hasOwn(r, k) ? clean(r[k]) : null;
    if (v !== null) out[k] = v;
  }
  return out;
};
const some = (v: unknown): number | null => count(v) || null;
export const MASTERS: readonly FoeKind[] = KINDS.filter(isBoss);
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v);
export const dayOf = (d = new Date()): string => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

export const cleanLevels = (raw: unknown): Levels => {
  const r = picked(raw, PASSIVE_IDS, some);
  for (const id of PASSIVE_IDS) if (r[id]) r[id] = Math.min(r[id], topOf(id));
  return r;
};
export function cleanItems(raw: unknown): Partial<Record<string, number>> {
  const keys = Object.keys(obj(raw)).filter(isName).slice(0, 200);
  return picked(raw, keys, some);
}
export const cleanMasters = (raw: unknown): Partial<Record<FoeKind, number>> => picked(raw, MASTERS, some);

function land(raw: unknown): LandLog | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = obj(raw);
  return { first: isDay(r.first) ? r.first : '', runs: Math.max(1, count(r.runs)), won: count(r.won), foes: count(r.foes), masters: count(r.masters), best: count(r.best, 1e5), tier: count(r.tier, TOP) };
}
function trade(raw: unknown): ClassLog | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = obj(raw);
  return { runs: Math.max(1, count(r.runs)), won: count(r.won), tier: count(r.tier, TOP) };
}

/** Whatever lay in storage becomes a record one can play with. What is broken is left out, the rest stays. */
export function forge(raw: unknown): Ledger {
  const r = obj(raw);
  const bag = satchel(r.bag);
  const open = r.open === true;
  return {
    v: 1,
    at: count(r.at, 1e14),
    bag,
    // Older pages wrote the highest tier into the satchel, and nowhere else.
    tier: Math.max(count(r.tier, TOP), open ? 0 : bag.deep),
    loop: count(r.loop, 999),
    drift: count(r.drift, 9999),
    lands: picked(r.lands, BIOMES, land),
    classes: picked(r.classes, CLASSES, trade),
    masters: cleanMasters(r.masters),
    items: cleanItems(r.items),
    levels: cleanLevels(r.levels),
    gear: stash(r.gear),
    won: REWARD_IDS.filter((id) => Array.isArray(r.won) && r.won.includes(id)),
    open,
  };
}
/** The record together with the satchel, which is written at once and so is always the newer of the two. */
export const ledgerOf = (raw: unknown, bag: unknown): Ledger => forge(bag ? { ...obj(raw), bag } : raw);

/* ------------------------------------------------------------ two into one */

const each = <K extends string, V>(a: Partial<Record<K, V>>, b: Partial<Record<K, V>>, join: (x: V, y: V) => V): Partial<Record<K, V>> => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b) as [K, V][]) out[k] = out[k] === undefined ? v : join(out[k], v);
  return out;
};
const more = (a: number, b: number): number => Math.max(a, b);
const early = (a: string, b: string): string => (a && b ? (a < b ? a : b) : a || b);
const quick = (a: number, b: number): number => (a && b ? Math.min(a, b) : a || b);

/** Mine, with everything that was once reached in the other one. Ash, stones, gear and settings stay as they are. */
export function raise(mine: Ledger, other: Ledger): Ledger {
  return {
    ...mine,
    tier: more(mine.tier, other.tier),
    loop: more(mine.loop, other.loop),
    drift: more(mine.drift, other.drift),
    lands: each(mine.lands, other.lands, (a, b) => ({ first: early(a.first, b.first), runs: more(a.runs, b.runs), won: more(a.won, b.won), foes: more(a.foes, b.foes), masters: more(a.masters, b.masters), best: quick(a.best, b.best), tier: more(a.tier, b.tier) })),
    classes: each(mine.classes, other.classes, (a, b) => ({ runs: more(a.runs, b.runs), won: more(a.won, b.won), tier: more(a.tier, b.tier) })),
    masters: each(mine.masters, other.masters, more),
    items: each(mine.items, other.items, more),
    levels: each(mine.levels, other.levels, more),
    won: REWARD_IDS.filter((id) => mine.won.includes(id) || other.won.includes(id)),
  };
}
/** The better of both. Nothing is added up, so the same file twice gives nothing more. */
export function merge(mine: Ledger, other: Ledger): Ledger {
  const both = raise(mine, other);
  const stones: Waystone[] = [...mine.bag.stones];
  for (const s of other.bag.stones) if (!stones.some((q) => q.id === s.id && q.tier === s.tier)) stones.push(s);
  stones.sort((a, b) => b.tier - a.tier || b.affixes.length - a.affixes.length || a.id - b.id);
  const kept = stones.slice(0, MOST);
  const chosen = kept.some((s) => s.id === mine.bag.chosen) ? mine.bag.chosen : kept[0]!.id;
  return { ...both, gear: joined(mine.gear, other.gear), bag: { ...mine.bag, ash: more(mine.bag.ash, other.bag.ash), stones: kept, chosen, deep: mine.open ? mine.bag.deep : both.tier } };
}
