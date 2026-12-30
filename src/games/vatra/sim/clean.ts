import { BOONS, CHARMS, CLASSES, CRAFTS, DROPS, ZONES, type Choice, type ClassId, type Deed, type DropId, type GiftId, type Offer, type Outcome, type ZoneId } from '../types';
import type { ZoneBits } from './packet';
import type { State } from './sender';

/** What comes over the line is not believed: only what has the right form gets through, the rest is left out. */

type Raw = Record<string, unknown>;
export const isRaw = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNumber = (v: unknown, low: number, high: number): v is number => typeof v === 'number' && v >= low && v <= high;
const isWhole = (v: unknown, low: number, high: number): v is number => isNumber(v, low, high) && Number.isInteger(v);
const isSeat = (v: unknown): v is number => isWhole(v, 0, 3);
/** Nothing is farther away than this. */
const FAR = 60;
const isPlace = (v: unknown): v is number => isNumber(v, -FAR, FAR);
const GIFT_IDS: readonly string[] = [...BOONS, ...CHARMS, ...CLASSES.flatMap((cls) => CRAFTS[cls])];
const isGift = (v: unknown): v is GiftId => GIFT_IDS.includes(v as string);
export const isTime = (v: unknown): v is number => isNumber(v, 0, 36000);

/** A list of numbers in groups of `size`. More than a thousand groups at once are never sent. */
export function numbers(v: unknown, size: number): number[][] {
  if (!Array.isArray(v) || v.length > size * 1000 || !v.every((one) => isNumber(one, -1e9, 1e9))) return [];
  const groups: number[][] = [];
  for (let i = 0; i + size <= v.length; i += size) groups.push(v.slice(i, i + size) as number[]);
  return groups;
}

export const places = (groups: number[][], x: number, z: number): number[][] => groups.filter((one) => isPlace(one[x]) && isPlace(one[z]));
export const dropOf = (i: number): DropId | undefined => DROPS[i];

export function cleanZones(v: unknown): ZoneBits[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 100).flatMap((raw) => {
    if (!isRaw(raw) || !ZONES.includes(raw.kind as ZoneId) || !isPlace(raw.x) || !isPlace(raw.z) || !isWhole(raw.id, 0, 65535)) return [];
    const of = (key: string, high: number): number => (isNumber(raw[key], 0, high) ? raw[key] : 0);
    return [{ id: raw.id, kind: raw.kind as ZoneId, by: isSeat(raw.by) ? raw.by : -1, x: raw.x, z: raw.z, full: of('full', FAR), face: isNumber(raw.face, -10, 10) ? raw.face : 0, wide: of('wide', 7), age: of('age', 60), life: of('life', 60), grow: of('grow', 60) }];
  });
}

export function cleanState(v: unknown): State | null {
  if (!isRaw(v) || !Array.isArray(v.heroes) || !isWhole(v.level, 1, 9999)) return null;
  const heroes = v.heroes.slice(0, 4).flatMap((h: unknown) => {
    if (!isRaw(h) || !isSeat(h.id) || !CLASSES.includes(h.cls as ClassId)) return [];
    return [{ id: h.id, cls: h.cls as ClassId, name: typeof h.name === 'string' ? h.name.slice(0, 60) : '', gifts: cleanGifts(h.gifts) }];
  });
  return { level: v.level, heroes, choice: cleanChoice(v.choice), outcome: cleanOutcome(v.outcome) };
}

function cleanGifts(v: unknown): Partial<Record<GiftId, number>> {
  const gifts: Partial<Record<GiftId, number>> = {};
  if (isRaw(v)) for (const id of Object.keys(v)) if (isGift(id) && isWhole(v[id], 1, 9)) gifts[id] = v[id];
  return gifts;
}

function cleanChoice(v: unknown): Choice | null {
  if (!isRaw(v) || !isRaw(v.offers) || !isRaw(v.taken)) return null;
  const choice: Choice = { why: v.why === 'brazier' ? 'brazier' : 'level', offers: {}, taken: {}, left: isNumber(v.left, -1, 3600) ? v.left : Infinity };
  for (let seat = 0; seat < 4; seat++) {
    const list = v.offers[seat];
    if (Array.isArray(list)) choice.offers[seat] = list.slice(0, 5).flatMap((o: unknown): Offer[] => (isRaw(o) && isGift(o.gift) && isWhole(o.level, 1, 9) && isWhole(o.max, 1, 9) ? [{ gift: o.gift, level: o.level, max: o.max }] : []));
    const taken = v.taken[seat];
    if (isWhole(taken, 0, 9)) choice.taken[seat] = taken;
  }
  return choice;
}

function cleanOutcome(v: unknown): Outcome | null {
  if (!isRaw(v) || !isTime(v.time) || !isWhole(v.level, 1, 9999) || !isWhole(v.kills, 0, 1e7)) return null;
  return { won: v.won === true, time: v.time, level: v.level, kills: v.kills };
}

/** The deeds that come in messages of their own. Those of the quick packets are checked there. */
export function cleanDeeds(v: unknown): Deed[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 200).flatMap((d: unknown): Deed[] => {
    if (!isRaw(d)) return [];
    const { x, z, hero } = d;
    switch (d.type) {
      case 'level':
        return [{ type: 'level' }];
      case 'over':
        return [{ type: 'over', won: d.won === true }];
      case 'take':
        return isSeat(hero) && isGift(d.gift) && isWhole(d.level, 1, 9) ? [{ type: 'take', hero, gift: d.gift, level: d.level }] : [];
    }
    if (!isPlace(x) || !isPlace(z)) return [];
    switch (d.type) {
      case 'down':
      case 'rise':
        return isSeat(hero) ? [{ type: d.type, hero, x, z }] : [];
      case 'elite':
        return [{ type: 'elite', x, z }];
      case 'morok':
        return isWhole(d.stage, 1, 3) ? [{ type: 'morok', stage: d.stage, x, z }] : [];
      case 'brazier':
        return isSeat(d.index) ? [{ type: 'brazier', index: d.index, lit: d.lit === true, x, z }] : [];
    }
    return [];
  });
}
