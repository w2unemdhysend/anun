import type { ClassId } from '../player/classes';
import { WEIGHTS } from '../player/weight';
import { baseOf, isBase } from './bases';
import { cleanWorn } from './roll';
import { active, isTwo, weightOf } from './stats';
import { EMBERS, LOOKS, plainLook, RARITIES, SLOTS, type EmberId, type GearLook, type GearRarity, type GearSlot, type Worn } from './types';

/** How somebody looks in what they wear. */
export function lookOf(worn: Worn, cls: ClassId): GearLook {
  const bare = plainLook(cls);
  const look = { ...bare.look };
  const ember: Partial<Record<GearSlot, EmberId>> = {};
  const fine: Partial<Record<GearSlot, GearRarity>> = {};
  const seen = new Set(active(worn, cls).map(([s]) => s));
  const tuck = isTwo(worn) && seen.has('main');
  for (const s of SLOTS) {
    const g = worn[s];
    // What is put away is still seen, but no light comes out of it.
    if (!g || !isBase(g.base) || (!seen.has(s) && !(s === 'off' && tuck))) continue;
    look[s] = baseOf(g.base).look;
    fine[s] = g.rarity;
    const e = g.sockets.find((q) => q);
    if (e && seen.has(s)) ember[s] = e;
  }
  return { look, ember, weight: weightOf(worn, cls), ...(tuck && { tuck }), fine };
}

/* ------------------------------------------------------------ over the line */

/**
 * One letter for each place, three times: how it looks, which stone glows in it, how rare it is. In front stands how these
 * letters are to be read, at the end the weight, and whether the off hand is put away. 35 letters, and nothing else.
 */
const HEAD = 'g1';
const LONG = HEAD.length + SLOTS.length * 3 + 1;
const letter = (n: number): string => n.toString(36);
export function packLook(g: GearLook): string {
  const all = (of: (s: GearSlot) => number): string => SLOTS.map((s) => letter(Math.max(0, of(s)))).join('');
  return `${HEAD}${all((s) => (LOOKS[s] as readonly string[]).indexOf(g.look[s]))}${all((s) => EMBERS.indexOf(g.ember[s]!) + 1)}${all((s) => RARITIES.indexOf(g.fine?.[s]!) + 1)}${letter(WEIGHTS.indexOf(g.weight) + (g.tuck ? WEIGHTS.length : 0))}`;
}
/** What a friend looks like, or null when that is not a look. An empty text is one: as the class has always been. */
export function readLook(v: unknown, cls: ClassId): GearLook | null {
  if (v === '') return plainLook(cls);
  if (typeof v !== 'string' || v.length !== LONG || !v.startsWith(HEAD) || !/^[\da-z]+$/.test(v)) return null;
  const at = (n: number): number => parseInt(v[n]!, 36);
  const look = {} as Record<GearSlot, string>;
  const ember: Partial<Record<GearSlot, EmberId>> = {};
  const fine: Partial<Record<GearSlot, GearRarity>> = {};
  for (const [i, s] of SLOTS.entries()) {
    const [a, b, c] = [LOOKS[s][at(HEAD.length + i)], at(HEAD.length + SLOTS.length + i), at(HEAD.length + SLOTS.length * 2 + i)];
    if (a === undefined || b > EMBERS.length || c > RARITIES.length) return null;
    look[s] = a;
    if (b) ember[s] = EMBERS[b - 1]!;
    if (c) fine[s] = RARITIES[c - 1]!;
  }
  const w = at(LONG - 1);
  if (w >= WEIGHTS.length * 2) return null;
  return { look, ember, weight: WEIGHTS[w % WEIGHTS.length]!, ...(w >= WEIGHTS.length && { tuck: true }), fine };
}

/**
 * What came over the line, as the rules may use it. Whoever decides goes by what is worn, so that nobody is light in plate; and
 * whoever only watches takes the word for the look where there is nothing else.
 */
export function dressed(dress: string, worn: unknown, cls: ClassId): { worn: Worn; dress: GearLook } {
  const clean = cleanWorn(worn);
  return { worn: clean, dress: Object.keys(clean).length ? lookOf(clean, cls) : (readLook(dress, cls) ?? plainLook(cls)) };
}
