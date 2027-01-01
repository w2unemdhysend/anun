import { feelOf, type Feel } from './feel';
import { textStore } from '../../../app/storage';
import { PRESETS, sandbox, type Sandbox } from '../config/sandbox';
import { isClass, type ClassId } from '../player/classes';
import { moduleOf, type ModuleId } from '../modes/modules';
import { seals, type SealId } from '../modes/seals';
import { isWeather, type WeatherId } from '../world/weather';
import { plainStone, reroll, rerollCost, stone, waystone, type Waystone } from './waystones';

/** What a player owns and how they like it, kept in this browser. Nothing here changes: every step gives back a new one. */
export interface Satchel {
  ash: number;
  stones: Waystone[];
  /** The stone that lies in the altar. */
  chosen: number;
  config: Sandbox;
  module: ModuleId;
  /** The seals that lie beside the stone. */
  seals: SealId[];
  /** The weather that is asked for, null: it comes as it likes. And whether sparks lie in the altar for the Deck of Chaos. */
  weather: WeatherId | null;
  sparks: boolean;
  cls: ClassId;
  tps: boolean;
  side: 1 | -1;
  shake: boolean;
  numbers: boolean;
  /** The arm strikes by itself as soon as somebody is in reach. */
  auto: boolean;
  feel: Feel;
  /** The highest tier whose master has fallen. */
  deep: number;
}
/** More than anybody looks through. The lowest ones go first. */
export const MOST = 24;

const seedNow = (): number => Math.floor(Math.random() * 1e9);
/** The altar always has something to burn: a plain stone of the first tier costs nothing. */
const never = (stones: Waystone[], seed = seedNow()): Waystone[] => (stones.length ? stones : [plainStone(seed)]);

export function satchel(raw: unknown): Satchel {
  const r = (typeof raw === 'object' && raw ? raw : {}) as Partial<Record<keyof Satchel, unknown>>;
  const stones = never((Array.isArray(r.stones) ? r.stones : []).map(waystone).filter((s) => s !== null).slice(0, MOST));
  const count = (v: unknown, most: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.floor(Math.min(most, Math.max(0, v))) : 0);
  return {
    ash: count(r.ash, 1e6),
    stones,
    chosen: stones.some((s) => s.id === r.chosen) ? (r.chosen as number) : stones[0]!.id,
    config: r.config ? sandbox(r.config) : { ...PRESETS.standard },
    module: moduleOf(r.module),
    seals: seals(r.seals),
    weather: isWeather(r.weather) ? r.weather : null,
    sparks: r.sparks === true,
    cls: isClass(r.cls) ? r.cls : 'warrior',
    tps: r.tps === true,
    side: r.side === -1 ? -1 : 1,
    shake: r.shake !== false,
    numbers: r.numbers !== false,
    auto: r.auto === true,
    feel: feelOf(r.feel),
    deep: count(r.deep, 10),
  };
}
export const chosen = (s: Satchel): Waystone => s.stones.find((q) => q.id === s.chosen) ?? s.stones[0]!;

/** The stone burns down when somebody goes in. */
export function take(s: Satchel, id: number): Satchel {
  const stones = never(s.stones.filter((q) => q.id !== id));
  return { ...s, stones, chosen: stones.some((q) => q.id === s.chosen) ? s.chosen : stones[0]!.id };
}
const sorted = (stones: Waystone[]): Waystone[] => stones.sort((a, b) => b.tier - a.tier || b.affixes.length - a.affixes.length).slice(0, MOST);

export function carve(s: Satchel, seed = seedNow()): Satchel {
  const fresh = plainStone(seed);
  // One plain stone is enough: the new one takes its place.
  return { ...s, stones: sorted([...s.stones.filter((q) => q.tier > 1 || q.affixes.length > 0), fresh]), chosen: fresh.id };
}
export function reforge(s: Satchel, id: number, seed = seedNow()): Satchel {
  const old = s.stones.find((q) => q.id === id);
  if (!old || s.ash < rerollCost(old)) return s;
  const fresh = reroll(old, seed);
  return { ...s, ash: s.ash - rerollCost(old), stones: s.stones.map((q) => (q === old ? fresh : q)), chosen: fresh.id };
}
export function bring(s: Satchel, ash: number, tiers: readonly number[], rnd: () => number = Math.random): Satchel {
  const fresh = tiers.map((tier, i) => stone(Math.floor(rnd() * 1e9) + i, tier, 0.08));
  return { ...s, ash: s.ash + ash, stones: sorted([...s.stones, ...fresh]) };
}

const KEY = 'adun.vatra.satchel';
export function load(): Satchel {
  try {
    return satchel(JSON.parse(textStore('localStorage')?.getItem(KEY) ?? 'null'));
  } catch {
    return satchel(null);
  }
}
export function save(s: Satchel): void {
  try {
    textStore('localStorage')?.setItem(KEY, JSON.stringify(s));
  } catch {
    // A full or blocked store only means that it is forgotten.
  }
}
