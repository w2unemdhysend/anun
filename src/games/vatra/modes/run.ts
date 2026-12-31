import { isPath, type PathId } from '../classes/paths';
import { cleanCards } from '../items/cards';
import { cleanSatchel, type Satchel } from '../items/items';
import { boonsOf, cleanLevels, together } from '../progression/forge';
import { KINDS, isBoss } from '../realm/kinds';
import type { FoeKind } from '../realm/types';
import { BIOMES, type BiomeId } from '../world/plan';
import type { HaulLand } from '../progression/haul';
import { plainStone, waystone, type Waystone } from '../maps/waystones';
import { freshFate, readFate, type FateRun } from './fateRun';
import { isModule, type ModuleId } from './modules';
import { seals, type SealId } from './seals';

/** What one hero takes along from place to place. */
export interface SeatRun {
  path: PathId | null;
  /** How much of the health is left, 0 to 1. */
  health: number;
  flasks: [number, number];
  gauge: number;
  kills: number;
  dealt: number;
  /** Cards that were picked, and what was bought at home. Whoever owns them says what they mean. */
  cards: Partial<Record<string, number>>;
  levels: Partial<Record<string, number>>;
  /** How many offers still show one card more, and for how many levels no card is chosen yet. */
  wide: number;
  owed: number;
}
/** Everything that goes along with a party, from place to place and over the line. A realm takes it and gives it back. */
export interface Run {
  module: ModuleId;
  seals: SealId[];
  seed: number;
  /** The one that was burnt for it: where it began, and how hard. */
  stone: Waystone;
  /** Places that lie behind the party, and how often it chose to go on instead of home. */
  step: number;
  loop: number;
  /** Seconds since it began. */
  time: number;
  level: number;
  xp: number;
  souls: number;
  /** Chests that open for nothing. */
  keys: number;
  /** How often somebody who has fallen may still get up. */
  lives: number;
  ash: number;
  /** Tiers. */
  stones: number[];
  items: Satchel;
  foeItems: Satchel;
  /** The highest tier whose master has fallen, and segments of a drift that lie behind. */
  tier: number;
  segments: number;
  /** Lands in the order of the first visit, each of them once. */
  lands: HaulLand[];
  /** The weather that was chosen, the last card that was turned, and what has happened on the road. */
  fate: FateRun;
  seats: Partial<Record<number, SeatRun>>;
}

export const LIVES = 4;
export const freshSeat = (): SeatRun => ({ path: null, health: 1, flasks: [3, 2], gauge: 0, kills: 0, dealt: 0, cards: {}, levels: {}, wide: 0, owed: 0 });
export const freshRun = (module: ModuleId = 'expedition', stone: Waystone = plainStone(1), laid: readonly SealId[] = [], seed = stone.seed): Run => ({
  module, seals: seals(laid), seed, stone, step: 0, loop: 0, time: 0, level: 1, xp: 0, souls: 0, keys: 0, lives: LIVES, ash: 0, stones: [], items: {}, foeItems: {}, tier: 0, segments: 0, lands: [], fate: freshFate(), seats: {},
});
/** A copy in which nothing belongs to the old one. */
export const copyRun = (r: Run): Run => ({
  ...r, seals: [...r.seals], stones: [...r.stones], items: { ...r.items }, foeItems: { ...r.foeItems }, lands: r.lands.map((l) => ({ ...l, masters: [...l.masters] })), fate: { ...r.fate },
  seats: Object.fromEntries(Object.entries(r.seats).map(([k, s]) => [k, { ...s!, flasks: [...s!.flasks], cards: { ...s!.cards }, levels: { ...s!.levels } }])),
});

/** What somebody takes along who comes with these passives. */
export function seatOf(levels: SeatRun['levels']): SeatRun {
  const b = boonsOf(cleanLevels(levels));
  return { ...freshSeat(), levels: { ...levels }, flasks: [3 + b.flasks[0], 2 + b.flasks[1]], gauge: b.gauge, wide: b.cards };
}
/** The run as it begins for these seats. */
export function setOut(run: Run, seats: readonly { seat: number; levels: SeatRun['levels'] }[]): Run {
  const all = together(seats.map((s) => boonsOf(cleanLevels(s.levels))));
  return { ...run, souls: run.souls + all.souls, keys: run.keys + all.chests, seats: Object.fromEntries(seats.map((s) => [s.seat, seatOf(s.levels)])) };
}

/* ------------------------------------------------------------ over the line */

/** Nothing is ever larger than this, so that no number runs away. */
const MOST = { step: 9999, loop: 999, time: 1e6, level: 999, xp: 1e7, souls: 1e7, keys: 99, lives: 9, ash: 1e6, kills: 1e6, dealt: 1e12 };
const STONES = 200;
type Raw = Record<string, unknown>;
const raw = (v: unknown): Raw => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Raw) : {});
const real = (v: unknown, most: number, least = 0): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(most, Math.max(least, v)) : least);
const whole = (v: unknown, most: number, least = 0): number => Math.floor(real(v, most, least));

function seatRun(v: unknown): SeatRun {
  const r = raw(v);
  const f = Array.isArray(r.flasks) ? r.flasks : [3, 2];
  return {
    path: isPath(r.path) ? r.path : null, health: real(r.health, 1), flasks: [real(f[0], 9), real(f[1], 9)], gauge: real(r.gauge, 1),
    kills: whole(r.kills, MOST.kills), dealt: real(r.dealt, MOST.dealt), cards: cleanCards(r.cards), levels: cleanLevels(r.levels), wide: whole(r.wide, 999), owed: whole(r.owed, 99),
  };
}
function visit(v: unknown): HaulLand | null {
  const r = raw(v);
  if (!BIOMES.includes(r.id as BiomeId)) return null;
  const masters = (Array.isArray(r.masters) ? r.masters : []).filter((m): m is FoeKind => KINDS.includes(m as FoeKind) && isBoss(m as FoeKind)).slice(-60);
  return { id: r.id as BiomeId, foes: whole(r.foes, 1e6), masters, time: real(r.time, MOST.time), done: r.done === true };
}
/** Whatever comes in becomes a run one can play, or null when it is none at all. */
export function readRun(v: unknown): Run | null {
  const r = raw(v);
  const stone = waystone(r.stone);
  if (!stone || !isModule(r.module) || !Number.isInteger(r.seed) || Math.abs(r.seed as number) > 1e10) return null;
  const lands = (Array.isArray(r.lands) ? r.lands : []).slice(0, 40).map(visit).filter((l) => l !== null);
  const seats: Run['seats'] = {};
  for (const n of [0, 1, 2, 3]) if (raw(r.seats)[n] !== undefined) seats[n] = seatRun(raw(r.seats)[n]);
  return {
    module: r.module, seals: seals(r.seals), seed: r.seed as number, stone, step: whole(r.step, MOST.step), loop: whole(r.loop, MOST.loop), time: real(r.time, MOST.time),
    level: whole(r.level, MOST.level, 1), xp: real(r.xp, MOST.xp), souls: whole(r.souls, MOST.souls), keys: whole(r.keys, MOST.keys), lives: whole(r.lives, MOST.lives), ash: whole(r.ash, MOST.ash),
    stones: (Array.isArray(r.stones) ? r.stones : []).filter((t): t is number => Number.isInteger(t) && (t as number) > 0 && (t as number) <= 10).slice(0, STONES),
    items: cleanSatchel(r.items), foeItems: cleanSatchel(r.foeItems), tier: whole(r.tier, 10), segments: whole(r.segments, MOST.step),
    lands: lands.filter((l, i) => lands.findIndex((q) => q.id === l.id) === i), fate: readFate(r.fate), seats,
  };
}
/** What was seen and done in one land, put to what was done there before. */
export function visited(list: readonly HaulLand[], add: HaulLand): HaulLand[] {
  const old = list.find((l) => l.id === add.id);
  if (!old) return [...list, { ...add, masters: [...add.masters] }];
  return list.map((l) => (l === old ? { id: l.id, foes: l.foes + add.foes, masters: [...l.masters, ...add.masters].slice(-60), time: l.time + add.time, done: l.done || add.done } : l));
}
