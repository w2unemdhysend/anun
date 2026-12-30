import { bring } from '../maps/satchel';
import { TOP } from '../maps/waystones';
import { isPath, type PathId } from '../classes/paths';
import { isClass, type ClassId } from '../player/classes';
import type { FoeKind } from '../realm/types';
import { BIOMES, type BiomeId } from '../world/plan';
import { cleanItems, count, dayOf, isName, MASTERS, masteryAt, type Ledger, type Mastery } from './forge';
import { rewardsDue, type RewardId } from './rewards';

/** A land somebody was in during a run. Once in the list, however often they came back to it. */
export interface HaulLand {
  id: BiomeId;
  foes: number;
  masters: FoeKind[];
  /** Seconds spent there. */
  time: number;
  /** Its master fell, or the way out was reached. */
  done: boolean;
}
/** What one player brings home, won or lost. The numbers are the ones to add: what was lost on the way is gone already. */
export interface Haul {
  module: string;
  seals: string[];
  won: boolean;
  time: number;
  loop: number;
  /** The highest tier whose master fell in this run, 0 for none. */
  tier: number;
  /** Lands passed in a drift. */
  segments: number;
  lands: HaulLand[];
  ash: number;
  /** Tiers of the stones. */
  stones: number[];
  items: Partial<Record<string, number>>;
  cls: ClassId;
  path: PathId | null;
}

/** Something to be told on the page at the end. */
export type Fresh =
  | { k: 'reward'; id: RewardId }
  | { k: 'best'; what: 'tier' | 'loop' | 'drift'; n: number }
  | { k: 'land'; id: BiomeId }
  /** The last of the fourteen. */
  | { k: 'atlas' }
  | { k: 'master'; id: FoeKind }
  | { k: 'class'; id: ClassId; n: Mastery }
  /** The quickest way through a land so far, in seconds. */
  | { k: 'time'; id: BiomeId; n: number }
  | { k: 'item'; id: string };

/** Whatever comes over the line becomes a haul one can count. */
export function cleanHaul(raw: unknown): Haul {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  const lands: HaulLand[] = [];
  for (const q of list(r.lands) as (Partial<HaulLand> | null)[]) {
    if (!q || !BIOMES.includes(q.id!) || lands.some((l) => l.id === q.id)) continue;
    lands.push({ id: q.id!, foes: count(q.foes), masters: list(q.masters).filter((m): m is FoeKind => MASTERS.includes(m as FoeKind)).slice(0, 200), time: count(q.time, 1e5), done: q.done === true });
  }
  return {
    module: typeof r.module === 'string' && isName(r.module) ? r.module : 'expedition',
    seals: list(r.seals).filter((s): s is string => typeof s === 'string' && isName(s)).slice(0, 8),
    won: r.won === true,
    time: count(r.time, 1e6),
    loop: count(r.loop, 999),
    tier: count(r.tier, TOP),
    segments: count(r.segments, 9999),
    lands,
    ash: count(r.ash, 1e5),
    stones: list(r.stones).filter((t): t is number => Number.isInteger(t) && (t as number) > 0).slice(0, 200).map((t) => Math.min(TOP, t)),
    items: cleanItems(r.items),
    cls: isClass(r.cls) ? r.cls : 'warrior',
    path: isPath(r.path) ? r.path : null,
  };
}

/** The most telling one first. */
const ORDER: readonly Fresh['k'][] = ['reward', 'atlas', 'best', 'class', 'land', 'master', 'time', 'item'];

/** Puts a run into the record and says what is new in it. */
export function bringHome(l: Ledger, haul: Haul, day = dayOf(), rnd: () => number = Math.random): { ledger: Ledger; news: Fresh[] } {
  const news: Fresh[] = [];
  const next: Ledger = { ...l, bag: bring(l.bag, haul.ash, haul.stones, rnd), lands: { ...l.lands }, classes: { ...l.classes }, masters: { ...l.masters }, items: { ...l.items } };

  for (const q of haul.lands) {
    const was = l.lands[q.id];
    const best = q.done && q.time > 0 ? q.time : 0;
    if (!was) news.push({ k: 'land', id: q.id });
    else if (best && was.best && best < was.best) news.push({ k: 'time', id: q.id, n: best });
    next.lands[q.id] = {
      first: was?.first || day,
      runs: (was?.runs ?? 0) + 1,
      won: (was?.won ?? 0) + (q.done ? 1 : 0),
      foes: (was?.foes ?? 0) + q.foes,
      masters: (was?.masters ?? 0) + q.masters.length,
      best: best && was?.best ? Math.min(best, was.best) : best || (was?.best ?? 0),
      tier: Math.max(was?.tier ?? 0, q.done ? haul.tier : 0),
    };
    for (const m of q.masters) {
      if (!next.masters[m]) news.push({ k: 'master', id: m });
      next.masters[m] = (next.masters[m] ?? 0) + 1;
    }
  }
  if (Object.keys(next.lands).length === BIOMES.length && Object.keys(l.lands).length < BIOMES.length) news.push({ k: 'atlas' });
  for (const [id, n] of Object.entries(haul.items)) {
    if (!n) continue;
    if (!next.items[id]) news.push({ k: 'item', id });
    next.items[id] = (next.items[id] ?? 0) + n;
  }

  const was = l.classes[haul.cls] ?? { runs: 0, won: 0, tier: 0 };
  const fair = !l.open;
  next.classes[haul.cls] = { runs: was.runs + 1, won: was.won + (haul.won && fair ? 1 : 0), tier: Math.max(was.tier, fair ? haul.tier : 0) };
  if (fair) {
    const now = masteryAt(next.classes[haul.cls]!.tier);
    if (now > masteryAt(was.tier)) news.push({ k: 'class', id: haul.cls, n: now });
    for (const [what, n] of [['tier', haul.tier], ['loop', haul.loop], ['drift', haul.segments]] as const) {
      if (n <= l[what]) continue;
      next[what] = n;
      news.push({ k: 'best', what, n });
    }
    next.bag = { ...next.bag, deep: Math.max(next.bag.deep, next.tier) };
  }
  const due = fair ? rewardsDue(next) : [];
  next.won = [...next.won, ...due];
  news.push(...due.map((id): Fresh => ({ k: 'reward', id })));
  return { ledger: next, news: news.sort((a, b) => ORDER.indexOf(a.k) - ORDER.indexOf(b.k)) };
}
