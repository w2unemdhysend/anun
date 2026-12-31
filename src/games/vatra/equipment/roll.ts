import { TOP } from '../maps/waystones';
import type { ClassId } from '../player/classes';
import { basesFor, baseOf, isBase } from './bases';
import { isPower, POWERS, powersIn } from './powers';
import { CHARGED, FINE, poolOf, rangeOf, STAT, type RollId } from './stats';
import { EMBERS, RARITIES, SLOTS, type EmberId, type Gear, type GearRarity, type GearSlot, type Worn } from './types';

/** Numbers of things are thrown and not counted: they have to be different in every place and every browser. */
export const MOST_ID = 1e9 - 1;
const pick = <T>(list: readonly T[], rnd: () => number): T => list[Math.floor(rnd() * list.length)]!;

/** A thing with everything about it thrown by the dice. */
export function rolled(rnd: () => number, base: string, rarity: GearRarity, tier: number): Gear {
  const at = Math.min(TOP, Math.max(1, Math.floor(tier)));
  const g: Gear = { id: 1 + Math.floor(rnd() * (MOST_ID - 1)), base, rarity, tier: at, rolls: {}, sockets: [] };
  const fine = FINE[rarity];
  const pool = poolOf(base).filter((id) => id !== 'charge' || (at >= CHARGED && (rarity === 'rare' || rarity === 'legendary')));
  for (let i = 0; i < fine.rolls && pool.length; i++) {
    const [id] = pool.splice(Math.floor(rnd() * pool.length), 1) as [RollId];
    const [low, high] = rangeOf(id, g);
    const k = 10 ** STAT[id].digits;
    g.rolls[id] = Math.round((low + rnd() * (high - low)) * k) / k;
  }
  const [few, many] = fine.sockets;
  g.sockets = Array.from({ length: few + (rnd() < 0.5 ? many - few : 0) }, () => null);
  const powers = powersIn(baseOf(base).slot);
  if (rarity === 'legendary' && powers.length) g.power = pick(powers, rnd);
  return g;
}

/** Weapons and what covers the body come more often than rings and belts. */
const SHARE: Record<GearSlot, number> = { head: 1, chest: 1, shoulders: 1, cloak: 0.9, main: 1.5, off: 1, hands: 1, feet: 1, belt: 0.8, ring1: 1.3, ring2: 0 };
/** Something a class can wear. */
export function found(rnd: () => number, cls: ClassId, rarity: GearRarity, tier: number, slot?: GearSlot): Gear {
  let at = slot;
  if (!at) {
    // Nobody finds what they could never hold.
    const all = SLOTS.filter((s) => SHARE[s] > 0 && basesFor(cls, s).length > 0);
    let n = rnd() * all.reduce((sum, s) => sum + SHARE[s], 0);
    at = all.find((s) => (n -= SHARE[s]) < 0) ?? 'chest';
  }
  return rolled(rnd, pick(basesFor(cls, at), rnd), rarity, tier);
}

/* ------------------------------------------------------------ whatever comes from elsewhere */

const raw = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
export const isEmber = (v: unknown): v is EmberId => EMBERS.includes(v as EmberId);
export const isRarity = (v: unknown): v is GearRarity => RARITIES.includes(v as GearRarity);

/** A piece of gear as it could have been found, or null when it is none. Numbers that are too good are cut to the best there is. */
export function cleanGear(v: unknown): Gear | null {
  const r = raw(v);
  if (!isBase(r.base) || !isRarity(r.rarity) || !Number.isInteger(r.tier) || (r.tier as number) < 1 || (r.tier as number) > TOP) return null;
  const id = Number.isInteger(r.id) && (r.id as number) > 0 && (r.id as number) <= MOST_ID ? (r.id as number) : 1;
  const g: Gear = { id, base: r.base, rarity: r.rarity, tier: r.tier as number, rolls: {}, sockets: [] };
  const fine = FINE[g.rarity];
  const had = raw(r.rolls);
  let n = 0;
  for (const k of poolOf(g.base)) {
    const x = Object.hasOwn(had, k) ? had[k] : undefined;
    if (n >= fine.rolls || typeof x !== 'number' || !Number.isFinite(x) || x <= 0) continue;
    if (k === 'charge' && (g.tier < CHARGED || fine.rolls < 3)) continue;
    const [low, high] = rangeOf(k, g);
    const p = 10 ** STAT[k].digits;
    g.rolls[k] = Math.round(Math.min(high, Math.max(low, x)) * p) / p;
    n++;
  }
  const holes = Array.isArray(r.sockets) ? r.sockets : [];
  const [few, many] = fine.sockets;
  g.sockets = Array.from({ length: Math.min(many, Math.max(few, holes.length)) }, (_, i) => (isEmber(holes[i]) ? holes[i] : null));
  if (g.rarity === 'legendary' && isPower(r.power) && (POWERS[r.power].slots as readonly GearSlot[]).includes(baseOf(g.base).slot)) g.power = r.power;
  return g;
}
/** What somebody wears, each thing in a place where it can be worn. */
export function cleanWorn(v: unknown): Worn {
  const r = raw(v);
  const out: Worn = {};
  for (const s of SLOTS) {
    const g = Object.hasOwn(r, s) ? cleanGear(r[s]) : null;
    if (g && (baseOf(g.base).slot === s || (s === 'ring2' && baseOf(g.base).slot === 'ring1'))) out[s] = g;
  }
  return out;
}
