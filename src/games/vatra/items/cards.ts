import { dice } from '../audio/dice';
import type { PathId } from '../classes/paths';
import type { ClassId, Skill } from '../player/classes';
import type { Slot } from '../player/moves';
import { wears } from '../equipment/stats';
import type { Worn } from '../equipment/types';
import { gather, GRADES, limit, plain, type Gain, type Grade, type Satchel } from './items';

/** What a hero may choose from with every level: three cards, of which one is taken and kept for the rest of the run. */
const COMMON = [
  'edge', 'stride', 'marrow', 'quick', 'weight', 'steady', 'mend', 'wide', 'brewer', 'spring',
  'cooler', 'keen', 'mason', 'swoop', 'lingering', 'powder', 'hunter', 'hide', 'shelter', 'gifted',
  'charge', 'flask', 'leap', 'grit', 'pact',
] as const;
/** Four for each class: two silver ones, a golden one, and one of ember. */
const CLASSED = [
  'maul', 'ram', 'rift', 'ironskin',
  'grave', 'wrath', 'twinskull', 'harvest',
  'fletch', 'fan', 'longshot', 'focus',
  'rod', 'chains', 'verdict', 'halo',
  'sphere', 'grip', 'deepwell', 'collapse',
  'scythe', 'bloodstep', 'dance', 'debt',
  'thread', 'gust', 'tightweave', 'loom',
  'slugs', 'tightspring', 'secondcoil', 'armoury',
] as const;
/** One for each path. */
const PATHED = [
  'aftershock', 'anvilsong', 'bellows', 'contagion', 'ricochet', 'tailwind', 'vigil', 'bloodtide',
  'twinlight', 'palisade', 'drill', 'freefall', 'anchor', 'stillness', 'maelstrom', 'reaping',
] as const;
export const CARD_IDS = [...COMMON, ...CLASSED, ...PATHED] as const;
export type CardId = (typeof CARD_IDS)[number];
/** What a hero has taken. Never changed, only replaced: what comes out of it is kept beside it. */
export type Cards = Readonly<Partial<Record<CardId, number>>>;
export const NO_CARDS: Cards = Object.freeze({});
export const isCard = (v: unknown): v is CardId => CARD_IDS.includes(v as CardId);

export interface CardPlan {
  grade: Grade;
  /** So often it can be taken. */
  most: number;
  cls?: ClassId;
  path?: PathId;
  /** It would do next to nothing for them. */
  not?: readonly ClassId[];
  adds?(g: Gain, n: number): void;
  /** What it changes about a button. */
  turns?: Partial<Record<Slot, (s: Skill, n: number) => Partial<Skill>>>;
  /** The numbers of its line, for `n` of it. */
  tells(n: number): readonly number[];
}
type More = Omit<CardPlan, 'grade' | 'most'>;
const card = (grade: Grade, most: number, o: More): CardPlan => ({ grade, most, ...o });
/** The one card of ember of a class, and those of the paths: what they do stands where the class does it. */
const own = (cls: ClassId, ...tells: number[]): CardPlan => card('ember', 1, { cls, adds: (g) => (g.own = 1), tells: () => tells });
const way = (path: PathId, tells: (n: number) => readonly number[], o: Partial<More> = {}): CardPlan => card('gold', 2, { path, adds: (g, n) => (g.way = n), tells, ...o });

const wider = (s: Skill, n: number): Partial<Skill> => ({ reach: s.kind === 'dash' ? s.reach : s.reach * (1 + 0.1 * n), ...(s.r ? { r: s.r * (1 + 0.1 * n) } : {}) });

/** Numbers of the cards of ember and of the paths, for the places where they are used. */
export const EMBER = {
  /** Iron skin: so many seconds more, and what every blow in it brings back. */
  ironskin: { long: 4, heals: 0.015 },
  harvest: { dmg: 1.6, fills: 1.6 },
  focus: 3,
  halo: { dmg: 2, heals: 1.5 },
  collapse: { r: 5, dmg: 110 },
  debt: 0.6,
  loom: 2,
  armoury: { more: 1, every: 0.625 },
} as const;
export const WAY = {
  aftershock: 0.6, anvilsong: 0.6, bellows: 0.5, contagion: { r: 1.5, dmg: 1 }, ricochet: 2, tailwind: { top: 0.3, each: 0.035 }, bloodtide: { r: 1, dmg: 0.5 },
  twinlight: 0.25, palisade: { hp: 0.5, dmg: 0.6 }, drill: 0.4, freefall: 0.25, anchor: 0.5, stillness: { long: 0.8, dmg: 0.4 }, reaping: { top: 0.2, each: 0.5 },
} as const;
const pc = (v: number): number => Math.round(v * 1000) / 10;

export const CARDS: Record<CardId, CardPlan> = {
  /* for everybody */
  edge: card('iron', 12, { adds: (g, n) => (g.dmg *= 1 + 0.1 * n), tells: (n) => [10 * n] }),
  stride: card('iron', 5, { adds: (g, n) => (g.speed += 0.06 * n), tells: (n) => [6 * n] }),
  marrow: card('iron', 12, { adds: (g, n) => (g.hp *= 1 + 0.12 * n), tells: (n) => [12 * n] }),
  quick: card('iron', 8, { adds: (g, n) => (g.haste += 0.07 * n), tells: (n) => [7 * n] }),
  weight: card('iron', 5, { adds: (g, n) => ((g.push += 0.2 * n), (g.jar += 0.2 * n)), tells: (n) => [20 * n] }),
  steady: card('iron', 6, { adds: (g, n) => (g.crit += 0.06 * n), tells: (n) => [6 * n] }),
  mend: card('iron', 4, { adds: (g, n) => (g.heal += 0.25 * n), tells: (n) => [25 * n] }),
  wide: card('iron', 5, { not: ['ranger'], turns: { primary: wider, heavy: wider, special: wider }, tells: (n) => [10 * n] }),
  brewer: card('iron', 4, { adds: (g, n) => (g.brew += 0.35 * n), tells: (n) => [35 * n] }),
  spring: card('iron', 4, { adds: (g, n) => (g.spring += 0.25 * n), tells: (n) => [25 * n] }),
  cooler: card('silver', 5, { adds: (g, n) => (g.cool *= 0.9 ** n), tells: (n) => [pc(1 - 0.9 ** n)] }),
  keen: card('silver', 5, { adds: (g, n) => (g.keen += 0.3 * n), tells: (n) => [30 * n] }),
  mason: card('silver', 5, { adds: (g, n) => (g.wall += 0.4 * n), tells: (n) => [40 * n] }),
  swoop: card('silver', 5, { adds: (g, n) => (g.air += 0.2 * n), tells: (n) => [20 * n] }),
  lingering: card('silver', 4, { adds: (g, n) => (g.last += 0.3 * n), tells: (n) => [30 * n] }),
  powder: card('silver', 5, { adds: (g, n) => (g.burst += 0.3 * n), tells: (n) => [30 * n] }),
  hunter: card('silver', 5, { adds: (g, n) => (g.big += 0.2 * n), tells: (n) => [20 * n] }),
  hide: card('silver', 6, { adds: (g, n) => (g.hide *= 0.93 ** n), tells: (n) => [pc(1 - 0.93 ** n)] }),
  shelter: card('silver', 4, { adds: (g, n) => (g.shelter += 0.06 * n), tells: (n) => [6 * n] }),
  gifted: card('silver', 4, { adds: (g, n) => (g.gift += 0.25 * n), tells: (n) => [25 * n] }),
  charge: card('gold', 2, { adds: (g, n) => (g.rolls += n), tells: (n) => [n] }),
  flask: card('gold', 3, { adds: (g, n) => (g.flasks += n), tells: (n) => [n] }),
  leap: card('gold', 3, { adds: (g, n) => (g.hops += n), tells: (n) => [n] }),
  grit: card('gold', 1, { adds: (g) => (g.grit = 1), tells: () => [] }),
  pact: card('ember', 3, { adds: (g, n) => ((g.dmg *= 1.35 ** n), (g.hp *= 0.85 ** n)), tells: (n) => [pc(1.35 ** n - 1), pc(1 - 0.85 ** n)] }),

  /* warrior */
  maul: card('silver', 3, { cls: 'warrior', turns: { primary: (s, n) => ({ half: s.half! * (1 + 0.2 * n), reach: s.reach + 0.4 * n }) }, tells: (n) => [20 * n, 0.4 * n] }),
  ram: card('silver', 3, { cls: 'warrior', turns: { heavy: (s, n) => ({ dmg: s.dmg * (1 + 0.25 * n), push: s.push * (1 + 0.3 * n) }) }, tells: (n) => [25 * n, 30 * n] }),
  rift: card('gold', 2, { cls: 'warrior', turns: { special: (s, n) => ({ reach: s.reach + 3.8 * n, dmg: s.dmg * (1 + 0.3 * n) }) }, tells: (n) => [3.8 * n, 30 * n] }),
  ironskin: own('warrior', EMBER.ironskin.long, EMBER.ironskin.heals * 100),
  /* warlock */
  grave: card('silver', 3, { cls: 'warlock', turns: { heavy: (s, n) => ({ r: s.r! * (1 + 0.2 * n), dmg: s.dmg * (1 + 0.6 * n) }) }, tells: (n) => [20 * n, 60 * n] }),
  wrath: card('silver', 3, { cls: 'warlock', turns: { special: (s, n) => ({ r: s.r! + n, dmg: s.dmg * (1 + 0.2 * n) }) }, tells: (n) => [n, 20 * n] }),
  twinskull: card('gold', 2, { cls: 'warlock', turns: { primary: (_, n) => ({ count: 1 + n, spread: 0.24 * n }) }, tells: (n) => [1 + n] }),
  harvest: own('warlock', pc(EMBER.harvest.fills - 1), pc(EMBER.harvest.dmg - 1)),
  /* ranger */
  fletch: card('silver', 3, { cls: 'ranger', turns: { primary: (s, n) => ({ pierce: s.pierce! + n, dmg: s.dmg * (1 + 0.15 * n) }) }, tells: (n) => [n, 15 * n] }),
  fan: card('silver', 3, { cls: 'ranger', turns: { heavy: (s, n) => ({ count: s.count! + 2 * n, spread: s.spread! + 0.16 * n }) }, tells: (n) => [2 * n] }),
  longshot: card('gold', 2, { cls: 'ranger', turns: { special: (s, n) => ({ dmg: s.dmg * (1 + 0.35 * n), r: s.r! + 0.3 * n }) }, tells: (n) => [35 * n, 0.6 * n] }),
  focus: own('ranger', EMBER.focus),
  /* cleric */
  rod: card('silver', 3, { cls: 'cleric', turns: { primary: (s, n) => ({ count: s.count! + n }) }, tells: (n) => [n] }),
  chains: card('silver', 3, { cls: 'cleric', turns: { heavy: (s, n) => ({ count: s.count! + 3 * n, reach: s.reach + 1.5 * n }) }, tells: (n) => [3 * n, 1.5 * n] }),
  verdict: card('gold', 2, { cls: 'cleric', turns: { special: (s, n) => ({ r: s.r! + 0.8 * n, dmg: s.dmg * (1 + 0.25 * n), shield: s.shield! + 20 * n }) }, tells: (n) => [25 * n, 0.8 * n, 20 * n] }),
  halo: own('cleric', EMBER.halo.dmg, pc(EMBER.halo.heals - 1)),
  /* gravimancer */
  sphere: card('silver', 3, { cls: 'gravimancer', turns: { primary: (s, n) => ({ pierce: s.pierce! + n, dmg: s.dmg * (1 + 0.12 * n) }) }, tells: (n) => [n, 12 * n] }),
  grip: card('silver', 3, { cls: 'gravimancer', turns: { heavy: (s, n) => ({ dmg: s.dmg * (1 + 0.3 * n), cool: s.cool * 0.88 ** n }) }, tells: (n) => [30 * n, pc(1 - 0.88 ** n)] }),
  deepwell: card('gold', 2, { cls: 'gravimancer', turns: { special: (s, n) => ({ r: s.r! + 0.9 * n, dmg: s.dmg * (1 + 0.5 * n) }) }, tells: (n) => [0.9 * n, 50 * n] }),
  collapse: own('gravimancer', EMBER.collapse.dmg, EMBER.collapse.r),
  /* reaper */
  scythe: card('silver', 3, { cls: 'reaper', turns: { primary: (s, n) => ({ reach: s.reach + 0.35 * n, dmg: s.dmg * (1 + 0.12 * n) }) }, tells: (n) => [0.35 * n, 12 * n] }),
  bloodstep: card('silver', 3, { cls: 'reaper', turns: { heavy: (s, n) => ({ dmg: s.dmg * (1 + 0.2 * n), cool: s.cool * 0.88 ** n }) }, tells: (n) => [20 * n, pc(1 - 0.88 ** n)] }),
  dance: card('gold', 2, { cls: 'reaper', turns: { special: (s, n) => ({ long: s.long + 0.36 * n, dmg: s.dmg * (1 + 0.15 * n) }) }, tells: (n) => [0.36 * n, 15 * n] }),
  debt: own('reaper', pc(EMBER.debt)),
  /* weaver */
  thread: card('silver', 3, { cls: 'weaver', turns: { primary: (s, n) => ({ reach: s.reach + 2 * n, dmg: s.dmg * (1 + 0.15 * n) }) }, tells: (n) => [2 * n, 15 * n] }),
  gust: card('silver', 3, { cls: 'weaver', turns: { heavy: (s, n) => ({ dmg: s.dmg * (1 + 0.25 * n), push: s.push * (1 + 0.25 * n) }) }, tells: (n) => [25 * n] }),
  tightweave: card('gold', 2, { cls: 'weaver', turns: { special: (s, n) => ({ r: s.r! + 0.6 * n, dmg: s.dmg * (1 + 0.3 * n), cool: s.cool * 0.8 ** n }) }, tells: (n) => [0.6 * n, 30 * n, pc(1 - 0.8 ** n)] }),
  loom: own('weaver', EMBER.loom),
  /* artificer */
  slugs: card('silver', 3, { cls: 'artificer', turns: { primary: (s, n) => ({ dmg: s.dmg * (1 + 0.15 * n), pierce: (s.pierce ?? 0) + n }) }, tells: (n) => [15 * n, n] }),
  tightspring: card('silver', 3, { cls: 'artificer', turns: { heavy: (s, n) => ({ dmg: s.dmg * (1 + 0.3 * n), r: s.r! + 0.4 * n }) }, tells: (n) => [30 * n, 0.4 * n] }),
  secondcoil: card('gold', 2, { cls: 'artificer', turns: { special: (s, n) => ({ dmg: s.dmg * (1 + 0.3 * n), cool: s.cool * 0.85 ** n }) }, tells: (n) => [30 * n, pc(1 - 0.85 ** n)] }),
  armoury: own('artificer', EMBER.armoury.more, pc(1 / EMBER.armoury.every - 1)),

  /* the sixteen paths */
  aftershock: way('titan', (n) => [pc(WAY.aftershock * n)]),
  anvilsong: way('forgemaster', (n) => [pc(WAY.anvilsong * n)]),
  bellows: way('infernalist', (n) => [pc(WAY.bellows * n), pc(1 - 1 / (1 + WAY.bellows * n))]),
  contagion: way('plagueweaver', (n) => [WAY.contagion.r * n, pc(WAY.contagion.dmg * n)]),
  ricochet: way('deadeye', (n) => [WAY.ricochet * n]),
  tailwind: way('windrunner', (n) => [pc(0.6 + WAY.tailwind.top * n)]),
  vigil: way('inquisitor', (n) => [25 * n, 2 * n], { adds: undefined, turns: { primary: (s, n) => ({ dmg: s.dmg * (1 + 0.25 * n), reach: s.reach + 2 * n }) } }),
  bloodtide: way('zealot', (n) => [pc(WAY.bloodtide.dmg * n), WAY.bloodtide.r * n]),
  twinlight: way('archon', (n) => [pc(0.6 + WAY.twinlight * n)]),
  palisade: way('cryoarchitect', (n) => [pc(WAY.palisade.hp * n), pc(WAY.palisade.dmg * n)]),
  drill: way('swarm', (n) => [pc(WAY.drill * n)]),
  freefall: way('striker', (n) => [pc(WAY.freefall * n)], { adds: (g, n) => (g.air += WAY.freefall * n) }),
  anchor: way('singularity', (n) => [pc(WAY.anchor * n), 0.8 * n], { turns: { special: (s, n) => ({ r: s.r! + 0.8 * n }) } }),
  stillness: way('chronoblade', (n) => [WAY.stillness.long * n, pc(WAY.stillness.dmg * n)]),
  maelstrom: way('whirl', (n) => [20 * n, pc(1 - 0.7 ** n)], { adds: undefined, turns: { special: (s, n) => ({ dmg: s.dmg * (1 + 0.2 * n), blood: (s.blood ?? 0) * 0.7 ** n }) } }),
  reaping: way('collector', (n) => [pc(0.6 + WAY.reaping.top * n), pc(WAY.reaping.each * n)]),
};

/* ------------------------------------------------------------ what comes of them */

/** Whether a card does something for this hero, and there is still one of it. */
export function fits(id: CardId, cls: ClassId, path: PathId | null, cards: Cards = NO_CARDS): boolean {
  const c = CARDS[id];
  return (!c.cls || c.cls === cls) && (!c.path || c.path === path) && !c.not?.includes(cls) && (cards[id] ?? 0) < c.most;
}
/** Everything one hero has: what lies in the satchel of the party, the own cards, and what is worn. */
export function gainOf(s: Satchel, cards: Cards, cls: ClassId, path: PathId | null, worn?: Worn): Gain {
  const g = gather(plain(), s);
  for (const id in cards) {
    const n = cards[id as CardId]!;
    const c = CARDS[id as CardId];
    // Another class, or another path in the sanctuary: what does not fit rests.
    if (n && (!c.cls || c.cls === cls) && (!c.path || c.path === path)) c.adds?.(g, n);
  }
  return limit(worn ? wears(g, worn, cls) : g);
}
/** A button with the cards that change it. Worked out once for every set of cards. */
const dealt = new WeakMap<Cards, Map<string, Skill>>();
export function turned(cards: Cards, cls: ClassId, path: PathId | null, slot: Slot, base: Skill): Skill {
  let all = dealt.get(cards);
  if (!all) dealt.set(cards, (all = new Map()));
  const key = `${cls} ${path} ${slot}`;
  let s = all.get(key);
  if (s) return s;
  s = base;
  for (const id in cards) {
    const n = cards[id as CardId]!;
    const c = CARDS[id as CardId];
    const turn = c.turns?.[slot];
    if (turn && n && (!c.cls || c.cls === cls) && (!c.path || c.path === path)) s = { ...s, ...turn(s, n) };
  }
  all.set(key, s);
  return s;
}

/** How likely each grade is. The higher the level and the more often one has gone around, the better. */
export function odds(level: number, loop = 0): Record<Grade, number> {
  const t = 1 - Math.exp(-(Math.max(0, level - 1) + 7 * Math.max(0, loop)) / 16);
  return { iron: 62 - 42 * t, silver: 30 + 8 * t, gold: 7 + 23 * t, ember: 1 + 11 * t };
}
export interface OfferMore {
  cards?: Cards;
  loop?: number;
  /** How many cards, 3 if nothing is said. */
  many?: number;
}
/** Cards of the own class and path come so many times as often as the common ones of their grade. */
const CLOSER = 3;
/** The cards of one level. The same words always give the same ones, and never two alike. */
export function offer(seed: number, level: number, cls: ClassId, path: PathId | null, o: OfferMore = {}): CardId[] {
  const rnd = dice((seed ^ Math.imul(level + 1, 0x9e3779b1)) >>> 0);
  const left = CARD_IDS.filter((id) => fits(id, cls, path, o.cards));
  const chance = odds(level, o.loop);
  const out: CardId[] = [];
  while (out.length < (o.many ?? 3) && left.length) {
    let at = rnd() * GRADES.reduce((n, g) => n + chance[g], 0);
    let i = GRADES.findIndex((g) => (at -= chance[g]) < 0);
    if (i < 0) i = 0;
    // Nothing is left of this grade: the next one below, and then above.
    const g = [...GRADES.slice(0, i + 1).reverse(), ...GRADES.slice(i + 1)].find((q) => left.some((id) => CARDS[id].grade === q))!;
    const pool = left.filter((id) => CARDS[id].grade === g);
    const weigh = (id: CardId): number => (CARDS[id].cls || CARDS[id].path ? CLOSER : 1);
    let pick = rnd() * pool.reduce((n, id) => n + weigh(id), 0);
    const id = pool.find((q) => (pick -= weigh(q)) < 0) ?? pool[pool.length - 1]!;
    out.push(id);
    left.splice(left.indexOf(id), 1);
  }
  return out;
}

export function cleanCards(raw: unknown): Cards {
  if (typeof raw !== 'object' || !raw) return NO_CARDS;
  const out: Partial<Record<CardId, number>> = {};
  for (const id of CARD_IDS) {
    const n = (raw as Record<string, unknown>)[id];
    if (Number.isInteger(n) && (n as number) > 0) out[id] = Math.min(CARDS[id].most, n as number);
  }
  return out;
}
/** So many of it, with one more. */
export const withCard = (cards: Cards, id: CardId): Cards => ({ ...cards, [id]: Math.min(CARDS[id].most, (cards[id] ?? 0) + 1) });
