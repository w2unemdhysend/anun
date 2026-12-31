import { curse } from '../enemies/shrine';
import { leaves } from '../equipment/loot';
import { FOES, isBoss } from '../realm/kinds';
import { shutIn } from '../realm/masonry';
import type { Realm } from '../realm/realm';
import type { Foe, Hero } from '../realm/types';
import type { Spot } from '../world/plan';
import { fits, offer, withCard, type CardId } from './cards';
import type { Fixture } from './fixtures';
import { count, draw, gains, GRADES, isItem, ITEM_IDS, ITEMS, ofGrade, shardOf, type Grade, type ItemId, type ShardId } from './items';

/** Souls, what they buy, and everything one may choose from. Only the host decides here, a guest shows what it was told. */

/** A fixture in a place that somebody plays in. */
export interface Stand extends Fixture {
  used: boolean;
}
/** What one hero may choose from right now: a card, one item out of an opened chest, or what goes onto the scrapper. */
export interface Offer {
  id: number;
  seat: number;
  of: 'card' | 'item' | 'scrap';
  list: (CardId | ItemId)[];
  /** Seconds until the first one is taken by itself. Nothing goes onto the scrapper by itself. */
  left: number;
}
/** With friends nothing stops: so long nothing hurts whoever chooses, and so long there is time. */
export const WARD = 4;
export const CHOICE = 15;
/** Metres from which one can lay a hand on something. */
export const HAND_FAR = 2.3;

/** How likely each grade is in a small, a middle and a large chest. */
export const CHESTS: readonly Record<Grade, number>[] = [
  { iron: 0.76, silver: 0.21, gold: 0.03, ember: 0 },
  { iron: 0.22, silver: 0.59, gold: 0.17, ember: 0.02 },
  { iron: 0, silver: 0.3, gold: 0.54, ember: 0.16 },
];
const gradeOf = (size: number, rnd: () => number): Grade => {
  let at = rnd();
  const c = CHESTS[Math.max(0, Math.min(2, size))]!;
  return GRADES.find((g) => (at -= c[g]) < 0) ?? 'silver';
};

/* ------------------------------------------------------------ how hard it is, and what that costs */

/** Times the health of the dead right now, and times what they leave behind. */
export function heatOf(r: Realm): { hp: number; gain: number } {
  return { hp: r.terms.hp * r.heat.hp, gain: r.heat.gain };
}
/** So many of the dead in one place are the usual number. Where there are more of them, a little more can be spent. */
const USUAL = 30;
/** A champion leaves so much more than others: where many of them walk, everything costs more. */
const CHAMPIONS = 1.5;
/** What everything costs in this place, times the plain price. It is set when the place begins and stays. */
export const dearness = (r: Realm): number => Math.max(1, heatOf(r).hp ** 0.8) * Math.max(1, r.foes.length / USUAL) ** 0.7 * (1 + CHAMPIONS * r.heat.elites);
export const priceOf = (r: Realm, f: Stand): number => (f.kind === 'chest' && r.keys > 0 ? 0 : Math.round(f.cost * r.dear));
/** What one of the dead leaves. A little more than prices grow by, for whoever goes on. */
export function worth(r: Realm, f: Pick<Foe, 'kind' | 'keeper' | 'elite' | 'room'>): number {
  const { hp, gain } = heatOf(r);
  // Whoever was called by a master in the middle of a fight leaves little, or nobody would ever end that fight.
  const share = f.room === -1 && !f.keeper && !isBoss(f.kind) ? 0.25 : f.keeper ? 3 : f.elite ? 2.5 : 1;
  return Math.max(1, Math.round(FOES[f.kind].xp * share * hp ** 0.75 * gain ** 0.5 * r.config.drops * r.boon.souls));
}

/** So many souls fly at once. More of them go into those that are on their way. */
const FLYING = 24;
export function souls(r: Realm, f: Foe): void {
  let left = worth(r, f);
  for (let n = isBoss(f.kind) ? 8 : f.keeper || f.elite ? 4 : 1; n > 0 && left > 0; n--) {
    const some = Math.ceil(left / n);
    left -= some;
    const flying = r.drops.filter((d) => d.kind === 'soul');
    if (flying.length < FLYING) r.drop('soul', some, f);
    else flying[flying.length - 1]!.n += some;
  }
}
function pay(r: Realm, f: Stand): boolean {
  const cost = priceOf(r, f);
  if (r.souls < cost) return false;
  if (f.kind === 'chest' && r.keys > 0) r.keys--;
  r.souls -= cost;
  r.tell({ e: 'souls', n: r.souls, keys: r.keys });
  return true;
}

/* ------------------------------------------------------------ items come and go */

/** What the satchel means has to be worked out anew at once: more health is there right away. */
function changed(r: Realm): void {
  r.chains.begin();
  r.boon = gains(r.items);
  r.grow(0);
}
export function found(r: Realm, id: ItemId, at: Spot, by: number, how: 'chest' | 'shop' | 'gift'): void {
  r.items[id] = count(r.items, id) + 1;
  r.tell({ e: 'item', id, n: 1, by, how, x: at.x, y: at.y, z: at.z });
  changed(r);
}
const CHEST_OF = ['chest0', 'chest1', 'chest2'] as const;
/** A chest gives one item. Under the seal of command it shows all of its grade, and one may be taken. */
export function opens(r: Realm, size: number, at: Spot, by: Hero): void {
  const grade = gradeOf(size, r.rnd);
  leaves(r, CHEST_OF[Math.max(0, Math.min(2, size))]!, at);
  if (r.sealed('command')) return void offers(r, by, 'item', ofGrade(grade));
  found(r, draw(grade, r.rnd), at, by.id, 'chest');
}

/** Out of what a printer makes its item: a shard of the same grade if there is one, else any other item of it. */
export function fodder(r: Realm, item: ItemId): ItemId | ShardId | null {
  const { grade } = ITEMS[item];
  const shard = shardOf(grade);
  if (count(r.items, shard) > 0) return shard;
  const all = ofGrade(grade).filter((id) => id !== item && count(r.items, id) > 0);
  let at = r.rnd() * all.reduce((n, id) => n + count(r.items, id), 0);
  return all.find((id) => (at -= count(r.items, id)) < 0) ?? all[0] ?? null;
}
/** The same question for the word beside the key, without a throw of the dice. */
const prints = (r: Realm, item: ItemId): boolean => {
  const { grade } = ITEMS[item];
  return count(r.items, shardOf(grade)) > 0 || ofGrade(grade).some((id) => id !== item && count(r.items, id) > 0);
};
export const owned = (r: Realm): ItemId[] => ITEM_IDS.filter((id) => count(r.items, id) > 0);

/* ------------------------------------------------------------ a hand laid on something */

export interface Reach {
  i: number;
  f: Stand;
  cost: number;
  /** There are souls enough, or something to print from, or something to break up. */
  can: boolean;
}
/** The fixture in front of a hero, for the key and for the word beside it. */
export function canUse(r: Realm, h: Hero): Reach | null {
  let [best, far] = [-1, HAND_FAR];
  r.fixtures.forEach((f, i) => {
    const d = Math.hypot(f.x - h.x, f.z - h.z) - (f.kind === 'chest' ? f.size * 0.15 : 0);
    if (!f.used && d < far && Math.abs(f.y - h.y) < 1.8 && !shutIn(r, f)) [best, far] = [i, d];
  });
  const f = r.fixtures[best];
  if (!f || h.down || h.gone) return null;
  const cost = priceOf(r, f);
  return { i: best, f, cost, can: f.kind === 'printer' ? prints(r, f.item!) : f.kind === 'scrapper' ? owned(r).length > 0 : r.souls >= cost };
}
function closes(r: Realm, i: number, by: number): void {
  const f = r.fixtures[i]!;
  for (const [k, q] of r.fixtures.entries()) if (k === i || (f.set >= 0 && q.set === f.set)) q.used = true;
  r.tell({ e: 'fixture', i, by });
}
/** The key for using things: the stone of a curse first, and then whatever sells something. */
export function use(r: Realm, h: Hero): boolean {
  if (curse(r, h)) return true;
  if (!r.auth) return false;
  const q = canUse(r, h);
  if (!q?.can) return false;
  const { f, i } = q;
  switch (f.kind) {
    case 'chest':
      if (!pay(r, f)) return false;
      closes(r, i, h.id);
      opens(r, f.size, f, h);
      return true;
    case 'stall':
      if (!pay(r, f)) return false;
      closes(r, i, h.id);
      found(r, f.item!, f, h.id, f.cost ? 'shop' : 'gift');
      return true;
    case 'printer': {
      const from = fodder(r, f.item!)!;
      r.items[from]!--;
      r.items[f.item!] = count(r.items, f.item!) + 1;
      r.tell({ e: 'print', i, by: h.id, from, to: f.item! });
      changed(r);
      return true;
    }
    default:
      if (r.offers.some((o) => o.seat === h.id && o.of === 'scrap')) return false;
      offers(r, h, 'scrap', owned(r));
      return true;
  }
}
/** Three things that cost nothing. The first hand takes one, and the others are gone. */
export function offerChoice(r: Realm, at: readonly Spot[], size = 1): void {
  if (!r.auth) return;
  const grade = gradeOf(size, r.rnd);
  const all = ofGrade(grade);
  const set = r.id();
  for (const s of at.slice(0, all.length)) {
    const item = all.splice(Math.floor(r.rnd() * all.length), 1)[0]!;
    const f: Stand = { kind: 'stall', x: s.x, y: s.y, z: s.z, turn: 0, size: 0, item, cost: 0, set, used: false };
    r.fixtures.push(f);
    r.tell({ e: 'stand', f: { ...f } });
  }
}

/* ------------------------------------------------------------ choosing */

function offers(r: Realm, h: Hero, of: Offer['of'], list: Offer['list']): void {
  if (!list.length) return;
  const o: Offer = { id: r.id(), seat: h.id, of, list: [...list], left: CHOICE };
  r.offers.push(o);
  r.tell({ e: 'offer', o: { ...o, list: [...o.list] } });
  if (of === 'card') h.ward = Math.max(h.ward, WARD);
}
/** Everybody has one level more, and a card to choose for it. */
export function leveled(r: Realm, level: number): void {
  if (r.auth && r.mode === 'depths') for (const h of r.heroes) if (!h.gone) r.due.push({ seat: h.id, level });
}
/** Levels for which this seat has chosen nothing yet. They go along into the next place. */
export const owing = (r: Realm, seat: number): number => r.due.filter((d) => d.seat === seat).length + r.offers.filter((o) => o.seat === seat && o.of === 'card').length;
export function owes(r: Realm): void {
  r.due.length = 0;
  if (r.auth) for (const [seat, s] of Object.entries(r.run.seats)) for (let i = s!.owed - 1; i >= 0; i--) r.due.push({ seat: Number(seat), level: Math.max(2, r.level - i) });
}
/** One hero alone may take as long as they like: the world waits. Nobody else has to wait for somebody. */
export function paused(r: Realm): boolean {
  if (!r.patient || !r.auth || !r.offers.length || r.heroes.filter((h) => !h.gone).length !== 1) return false;
  // Nothing trembles between two steps that are the same.
  for (const list of [r.heroes, r.foes, r.shots, r.barrels, r.drops]) for (const b of list) [b.ox, b.oy, b.oz] = [b.x, b.y, b.z];
  return true;
}
/** Every step: the next card for whoever has none before them, and time runs out for whoever does not choose. */
export function choosing(r: Realm, dt: number): void {
  for (const h of r.heroes) if (h.ward > 0) h.ward -= dt;
  for (const o of r.offers) o.left = Math.max(0, o.left - dt);
  if (!r.auth) return;
  for (const o of [...r.offers]) {
    if (!r.hero(o.seat)) r.offers.splice(r.offers.indexOf(o), 1);
    else if (o.left <= 0) picks(r, o.seat, o.id, o.of === 'scrap' ? -1 : 0);
  }
  for (let i = 0; i < r.due.length; i++) {
    const { seat, level } = r.due[i]!;
    const h = r.hero(seat);
    if (h && r.offers.some((o) => o.seat === seat && o.of === 'card')) continue;
    r.due.splice(i--, 1);
    if (h) offers(r, h, 'card', offer(Math.floor(r.rnd() * 2 ** 31), level, h.cls, h.path, { cards: h.cards, loop: r.run.loop, many: 3 + (r.wide.get(seat) ? 1 : 0) }));
    if (h && r.wide.get(seat)) r.wide.set(seat, r.wide.get(seat)! - 1);
  }
}
/** What was chosen. -1 takes nothing, and only the scrapper allows that. False when there is no such offer. */
export function picks(r: Realm, seat: number, id: number, n: number): boolean {
  const o = r.offers.find((q) => q.id === id && q.seat === seat);
  const h = r.hero(seat);
  if (!r.auth || !o || !h || !Number.isInteger(n) || n >= o.list.length || n < (o.of === 'scrap' ? -1 : 0)) return false;
  const what = n < 0 ? null : o.list[n]!;
  // Somebody else has used it up meanwhile.
  if (o.of === 'scrap' && what && !(isItem(what) && count(r.items, what) > 0)) return false;
  r.offers.splice(r.offers.indexOf(o), 1);
  r.tell({ e: 'picked', id });
  if (!what) return true;
  if (o.of === 'card') {
    const c = what as CardId;
    if (fits(c, h.cls, h.path, h.cards)) h.cards = withCard(h.cards, c);
    r.tell({ e: 'card', by: seat, id: c });
    changed(r);
  } else if (o.of === 'item') found(r, what as ItemId, h, seat, 'chest');
  else {
    const from = what as ItemId;
    const to = shardOf(ITEMS[from].grade);
    r.items[from]!--;
    r.items[to] = count(r.items, to) + 1;
    r.tell({ e: 'scrap', by: seat, from, to });
    changed(r);
  }
  return true;
}
