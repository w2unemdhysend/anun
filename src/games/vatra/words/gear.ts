import { EVERY } from '../items/items';
import type { ClassId } from '../player/classes';
import { BURDEN, type Weight } from '../player/weight';
import type { BaseId } from '../equipment/bases';
import type { Change, Group, Row, RowId, Tip } from '../equipment/page';
import { powerOf, type PowerId } from '../equipment/powers';
import { EMBER, type StatId } from '../equipment/stats';
import type { Order } from '../equipment/stash';
import type { EmberId, Gear, GearRarity, GearSlot } from '../equipment/types';
import { gearEn } from './gear.en';
import { gearUk } from './gear.uk';

export { gearEn, gearUk };
type Pair = readonly [name: string, text: string];

/** The words of gear; `gear` in ./now.ts are those in the language that is on. `{0}`, `{1}` and so on are numbers out of the rules. */
export interface GearWords {
  slots: Record<GearSlot, string>;
  rarities: Record<GearRarity, string>;
  /** Speed of the feet, metres of a dash in the air, kicks off walls. */
  weights: Record<Weight, Pair>;
  bases: Record<BaseId, string>;
  /** Its name, and the line under a thing. */
  stats: Record<StatId, Pair>;
  groups: Record<Group, string>;
  /** The column on the left: the name, and what one reads about it. `{0}` is what it comes to, where it comes to something. */
  rows: Record<RowId, Pair>;
  /** In a weapon `{0}` is how likely it is. In armour `{0}` is how likely the answer is, `{1}` the resistance or the health, `{2}` what a kill gives back. */
  embers: Record<EmberId, { name: string; weapon: string; armour: string }>;
  powers: Record<PowerId, Pair>;
  title: string;
  /** All of the loose ones, and one of them. */
  stones: string;
  stone: string;
  tier: (n: number) => string;
  two: string;
  /** The place of the off hand while both hands are needed, and for a class that always needs both. */
  hands: string;
  never: string;
  /** For whom something is. */
  only: (classes: string) => string;
  hole: string;
  set: string;
  breaks: string;
  free: (ash: number) => string;
  wear: string;
  strip: string;
  salvage: (ash: number) => string;
  salvageAll: Record<GearRarity, string>;
  gone: (things: number, ash: number) => string;
  keep: string;
  kept: string;
  unkeep: string;
  sort: string;
  orders: Record<Order, string>;
  room: (n: number, of: number) => string;
  full: string;
  empty: string;
  /** Over the lines that say what would change. */
  against: string;
  same: string;
  away: string;
  back: string;
  heavier: (from: string, to: string) => string;
  found: (name: string) => string;
}

const digits = (w: GearWords, n: number, k = 100): string => String(Math.round(n * k) / k).replace('.', w === gearUk ? ',' : '.');
/** Puts numbers into a line. A number and its unit stay together. */
export const put = (w: GearWords, line: string, n: readonly number[]): string =>
  line.replace(/\{(\d)\}( (?=[смsm](?![\p{L}\d])))?/gu, (_all, i: string, gap?: string) => digits(w, n[Number(i)] ?? 0) + (gap ? '\u00a0' : ''));

/** What a thing is called: a legendary one goes by its power. */
export const nameOf = (w: GearWords, g: Pick<Gear, 'base' | 'power'>): string => (g.power ? w.powers[g.power as PowerId][0] : w.bases[g.base as BaseId]);
export const statText = (w: GearWords, id: StatId, n: number): string => put(w, w.stats[id][1], [n, EVERY.moss]);
export const powerText = (w: GearWords, id: PowerId): string => put(w, w.powers[id][1], powerOf(id).numbers);
export function emberText(w: GearWords, id: EmberId, held: boolean): string {
  const { weapon, armour } = EMBER;
  return held ? put(w, w.embers[id].weapon, [weapon[id] * 100]) : put(w, w.embers[id].armour, [armour.answer * 100, (id === 'blood' ? armour.life : armour.hard) * 100, armour.leech * 100]);
}
export const weightText = (w: GearWords, id: Weight): string => put(w, w.weights[id][1], [Math.abs(Math.round((BURDEN[id].speed - 1) * 100)), BURDEN[id].dash, BURDEN[id].kicks]);

/** Everything under the name of a thing, line by line. */
export interface Line {
  k: 'gives' | 'roll' | 'power' | 'ember' | 'hole' | 'note';
  text: string;
  /** How good a roll is, 0 to 1. */
  at?: number;
  ember?: EmberId;
}
export function tipLines(w: GearWords, t: Tip, classes: (c: ClassId) => string): Line[] {
  const out: Line[] = t.gives.map(([id, n]) => ({ k: 'gives', text: statText(w, id, n) }));
  for (const r of t.rolls) out.push({ k: 'roll', text: statText(w, r.id, r.n), at: r.at });
  if (t.power) out.push({ k: 'power', text: powerText(w, t.power) });
  for (const e of t.sockets) out.push(e ? { k: 'ember', text: `${w.embers[e].name}. ${emberText(w, e, t.held)}`, ember: e } : { k: 'hole', text: w.hole });
  if (t.two) out.push({ k: 'note', text: w.two });
  if (!t.fits && t.classes) out.push({ k: 'note', text: w.only(t.classes.map(classes).join(', ')) });
  return out;
}
/** The second line of a tooltip: rarity, what it is, its weight and its tier. */
export const tipKind = (w: GearWords, t: Tip): string => [w.rarities[t.rarity], t.power ? w.bases[t.base as BaseId] : w.slots[t.slot], t.weight && w.weights[t.weight][0], w.tier(t.tier)].filter(Boolean).join(' · ');

/** more: how much over what everybody has. part: of a hundred. s: seconds. n: a plain number. */
const UNIT: Record<RowId, 'more' | 'part' | 'n' | 's'> = {
  vigor: 'n', will: 'n', dexterity: 'n', might: 'more', haste: 'more', crit: 'part', keen: 'part', cool: 'more', wall: 'more', plunge: 'more',
  health: 'n', armour: 'n', pace: 'more', charge: 'n', flow: 's', moss: 'part', leech: 'part', heal: 'more', fire: 'part', cold: 'part', storm: 'part', void: 'part',
};
function sized(w: GearWords, id: RowId, n: number, sign: boolean): string {
  const unit = UNIT[id];
  const minus = n < 0 ? '−' : sign && n > 0 ? '+' : '';
  return `${minus}${digits(w, Math.abs(n))}${unit === 'n' ? '' : unit === 's' ? `\u00a0${w === gearUk ? 'с' : 's'}` : '%'}`;
}
/** A line of the column on the left: its name, its number, and what it means. */
export const rowText = (w: GearWords, r: Row): { name: string; value: string; help: string } => ({ name: w.rows[r.id][0], value: sized(w, r.id, r.value, UNIT[r.id] === 'more'), help: put(w, w.rows[r.id][1], [r.does ?? r.value]) });
/** What would be better or worse: `+12` and the name. */
export const changeText = (w: GearWords, c: Change): { name: string; value: string; better: boolean } => ({ name: w.rows[c.id][0], value: sized(w, c.id, c.by, true), better: c.by > 0 });
