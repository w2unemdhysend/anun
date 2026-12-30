import { BOONS, CHARMS, CLASSES, CRAFTS, NIGHT, type ClassId, type FoeId, type GiftId } from '../types';

/** All the numbers of the night. Damage is per blow, lengths are metres, times are seconds. */

export interface HeroKind {
  hp: number;
  speed: number;
  /** One blow of the weapon, how often it comes, and how far it reaches. */
  damage: number;
  every: number;
  reach: number;
  /** Seconds until the skill is ready again. */
  wait: number;
  /** The share of the damage that comes through the armour. */
  guard: number;
}
export const HEROES: Record<ClassId, HeroKind> = {
  warrior: { hp: 150, speed: 4.6, damage: 34, every: 0.92, reach: 3, wait: 9, guard: 0.67 },
  warlock: { hp: 85, speed: 4.9, damage: 15, every: 1.05, reach: 11, wait: 12, guard: 1 },
  ranger: { hp: 95, speed: 5.5, damage: 11, every: 0.85, reach: 12.5, wait: 8, guard: 1 },
  cleric: { hp: 110, speed: 4.8, damage: 7.5, every: 0.5, reach: 3, wait: 16, guard: 1 },
};

/** The third blow of a warrior in a row hits the ground in front of him. */
export const QUAKE = { r: 2.1, ahead: 1.5, damage: 1.4 };
export const SWEEP = { wide: 1.9, push: 0.45 };
/** The orbs of a warlock and the lights of the wisps circle on the same ring, one touch in `every` seconds for each of the dead. */
export const ORBS = { count: 2, r: 2.3, turn: 2.6, damage: 9, every: 0.5, body: 0.4 };
export const BOLT = { speed: 13, burst: 1.35, burn: 5, splash: 0.6 };
export const ARROW = { count: 3, speed: 18, apart: 0.15, through: 2 };
/** Friends in the aura get so much health per second. */
export const AURA = { heal: 0.7 };

/** Pushes are metres. */
export const SLAM = { r: 5, damage: 60, stun: 1.2, push: 3 };
/** Fire that runs outwards in `grow` seconds and then stays. */
export const RING = { r: 7, damage: 30, burn: 16, grow: 0.7, life: 3 };
export const RAIN = { count: 24, damage: 1.5 };
export const BLESS = { r: 8, heal: 0.35, shield: 25, life: 1 };

/** What one level of a boon adds. guard and breath take away. */
export const PER = {
  might: 0.14,
  haste: 0.1,
  swift: 0.06,
  crit: 0.07,
  cruelty: 0.3,
  vigor: 0.16,
  mend: 0.5,
  reach: 0.09,
  pull: 0.45,
  guard: 0.08,
  wisdom: 0.1,
  breath: 0.09,
  lantern: 0.18,
} as const;

/** What one level of a craft adds. */
export const CRAFT = {
  sweep: { wide: 1.1, damage: 0.12 },
  quake: { damage: 0.4, r: 0.17, stun: 0.25 },
  molten: { burn: 7, time: 3 },
  /** Less damage, and a push when so many stand around. */
  bulwark: { guard: 0.06, many: 5, near: 2.4, push: 2, every: 6, less: 1 },
  orbs: { damage: 0.12 },
  bolts: {},
  blast: { r: 0.17, damage: 0.18 },
  pyre: { r: 1.5, more: 0.2, damage: 16 },
  volley: {},
  pierce: { damage: 0.06 },
  barbs: { slow: 0.12, time: 1.6, damage: 0.05 },
  /** More damage the farther away, all of it at `full` metres. */
  hawk: { damage: 0.3, full: 8 },
  halo: { r: 0.14, damage: 0.08 },
  smite: { damage: 26, every: 1.5, r: 1.1 },
  mercy: { aura: 0.9, bless: 0.12 },
  vow: { raise: 0.5, shield: 7, every: 9 },
} as const;

/** What a charm does at each level, 1 first. */
export const CHARM = {
  sparks: { every: 1.4, count: [2, 2, 3, 4, 5], damage: [17, 24, 27, 31, 36], speed: 9, reach: 12 },
  bell: { every: [5.5, 5, 4.5, 4, 3.5], r: [4, 4.4, 4.8, 5.2, 5.6], damage: [28, 36, 45, 56, 70], push: 2, life: 0.55 },
  wisps: { count: [1, 2, 3, 4, 5], damage: [10, 12, 14, 17, 20] },
  trail: { every: 1.2, r: [0.85, 0.95, 1.05, 1.15, 1.3], burn: [8, 12, 16, 21, 28], life: 2.6 },
  rime: { r: [2.8, 3.2, 3.6, 4, 4.5], slow: [0.2, 0.27, 0.34, 0.4, 0.46] },
} as const;

export interface Gift {
  max: number;
  of?: ClassId;
  kind: 'boon' | 'charm' | 'craft';
}
export const GIFTS: Record<GiftId, Gift> = Object.fromEntries([
  ...BOONS.map((id) => [id, { max: 5, kind: 'boon' }]),
  ...CHARMS.map((id) => [id, { max: 5, kind: 'charm' }]),
  ...CLASSES.flatMap((of) => CRAFTS[of].map((id) => [id, { max: 4, of, kind: 'craft' }])),
]) as Record<GiftId, Gift>;

/** How many different gifts one hero can hold. */
export const ROOM = { boons: 6, charms: 4, fighting: 6 };
export const OFFERS = 3;
/** Seconds to choose with friends. */
export const CHOOSE = 10;

/** What a hero is worth with all of the gifts together. Multipliers of the numbers above, if nothing else is said. */
export interface Stats {
  hp: number;
  speed: number;
  might: number;
  haste: number;
  /** A chance from 0 to 1, and how many times harder such a blow is. */
  crit: number;
  cruelty: number;
  /** Health per second. */
  mend: number;
  size: number;
  /** Metres. */
  pull: number;
  light: number;
  /** The share of the damage that comes through. */
  guard: number;
  wisdom: number;
  /** Seconds. */
  wait: number;
}

export function statsOf(cls: ClassId, gifts: Partial<Record<GiftId, number>>): Stats {
  const base = HEROES[cls];
  const of = (id: GiftId): number => gifts[id] ?? 0;
  return {
    hp: Math.round(base.hp * (1 + PER.vigor * of('vigor'))),
    speed: base.speed * (1 + PER.swift * of('swift')),
    might: 1 + PER.might * of('might'),
    haste: 1 + PER.haste * of('haste'),
    crit: 0.05 + PER.crit * of('crit') + 0.02 * of('cruelty'),
    cruelty: 1.7 + PER.cruelty * of('cruelty'),
    mend: PER.mend * of('mend'),
    size: 1 + PER.reach * of('reach'),
    pull: 2 * (1 + PER.pull * of('pull')),
    light: 4.5 * (1 + PER.lantern * of('lantern')),
    guard: base.guard * (1 - PER.guard) ** of('guard') * (1 - CRAFT.bulwark.guard) ** of('bulwark'),
    wisdom: 1 + PER.wisdom * of('wisdom'),
    wait: base.wait * (1 - PER.breath) ** of('breath'),
  };
}

export interface FoeKind {
  hp: number;
  speed: number;
  damage: number;
  /** Seconds from one blow to the next, and from raising the arm to the wound. */
  every: number;
  lift: number;
  /** How near it has to be, measured from body to body. */
  reach: number;
  r: number;
  worth: number;
}
export const FOE: Record<FoeId, FoeKind> = {
  bones: { hp: 24, speed: 2.1, damage: 9, every: 1.3, lift: 0.35, reach: 0.45, r: 0.42, worth: 1 },
  crawler: { hp: 13, speed: 3.5, damage: 6, every: 1, lift: 0.2, reach: 0.35, r: 0.4, worth: 1 },
  archer: { hp: 18, speed: 2, damage: 10, every: 3, lift: 0.5, reach: 9, r: 0.42, worth: 2 },
  mara: { hp: 30, speed: 2.7, damage: 11, every: 1.4, lift: 0.25, reach: 0.4, r: 0.45, worth: 2 },
  knight: { hp: 130, speed: 1.9, damage: 24, every: 3.2, lift: 0.9, reach: 1.7, r: 0.7, worth: 7 },
  morok: { hp: 26000, speed: 2.2, damage: 32, every: 1.8, lift: 0.4, reach: 1, r: 1.3, worth: 0 },
};
export const ELITE = { hp: 9, damage: 1.5, size: 1.4, speed: 1.12, worth: 14 };
/** By rank. */
const TOUGH: Record<'hp' | 'damage' | 'speed' | 'worth', readonly number[]> = { hp: [1, 2.1, 4.2, 7.5], damage: [1.05, 1.35, 1.65, 1.95], speed: [1, 1.05, 1.1, 1.15], worth: [1, 1.5, 2, 2.5] };
/** By the end of the night all of them are tougher by so much, whatever their rank. */
const LATE = 0.8;
/** An archer walks away from whoever comes closer than this, and a bone flies so fast. */
export const ARCHER = { shy: 5, speed: 7.5 };
/** A knight raises the sword and it comes down where one stood. */
export const KNIGHT = { r: 1.9 };

export interface FoeStats {
  hp: number;
  speed: number;
  damage: number;
  r: number;
  worth: number;
}

/** One of the dead in its armour. More heroes meet tougher dead, and the night itself makes them tougher too. */
export function foeStats(kind: FoeId, rank: number, elite: boolean, time: number, heroes: number): FoeStats {
  const base = FOE[kind];
  const more = elite ? ELITE : { hp: 1, damage: 1, size: 1, speed: 1, worth: 1 };
  const late = kind === 'morok' ? 1 : 1 + (LATE * Math.min(time, NIGHT)) / NIGHT;
  return {
    hp: base.hp * TOUGH.hp[rank] * more.hp * late * crowdOf(heroes).hp,
    speed: base.speed * TOUGH.speed[rank] * more.speed,
    damage: base.damage * TOUGH.damage[rank] * more.damage,
    r: base.r * more.size,
    worth: base.worth * TOUGH.worth[rank] * more.worth,
  };
}

/** What several heroes change. `room`: the share of MOST that may be in the vault at once. */
export function crowdOf(heroes: number): { rate: number; hp: number; room: number } {
  const more = Math.max(0, heroes - 1);
  return { rate: 1 + 0.65 * more, hp: 1 + 0.5 * more, room: 0.61 + 0.13 * more };
}

/** The most dead, souls, shots and things on the ground at once. Some of the shots are kept for the dead. */
export const MOST = { foes: 420, souls: 260, shots: 120, kept: 20, drops: 24, zones: 90 };

/** A device that can take fewer dead gets fewer, and each of them is worth more. 1 when nothing has to be left out. */
export function thinOf(limit: number, heroes: number): number {
  return Math.min(1, Math.max(0.05, limit / (MOST.foes * crowdOf(heroes).room)));
}
/** Where fewer come, each of them is a little stronger, so that a weak phone is not an easier night. */
export const strongOf = (thin: number): { hp: number; damage: number } => ({ hp: thin ** -0.7, damage: thin ** -0.3 });

export interface Wave {
  /** How many of the dead come in a second, for one hero. */
  rate: number;
  /** 0 to 1: how much of the room for the dead may be used. */
  crowd: number;
  mix: Partial<Record<FoeId, number>>;
}
const WAVES: readonly (Wave & { at: number })[] = [
  { at: 0, rate: 1.3, crowd: 0.12, mix: { bones: 1 } },
  { at: 60, rate: 3.6, crowd: 0.24, mix: { bones: 0.8, crawler: 0.2 } },
  { at: 180, rate: 5.4, crowd: 0.36, mix: { bones: 0.62, crawler: 0.28, archer: 0.1 } },
  { at: 330, rate: 7.4, crowd: 0.5, mix: { bones: 0.6, crawler: 0.2, archer: 0.12, mara: 0.08 } },
  { at: 480, rate: 9.4, crowd: 0.62, mix: { bones: 0.5, crawler: 0.3, archer: 0.1, mara: 0.1 } },
  { at: 660, rate: 11.6, crowd: 0.76, mix: { bones: 0.55, crawler: 0.2, archer: 0.13, mara: 0.12 } },
  { at: 840, rate: 13.8, crowd: 0.88, mix: { bones: 0.5, crawler: 0.22, archer: 0.12, mara: 0.13, knight: 0.03 } },
  { at: 1020, rate: 16, crowd: 0.96, mix: { bones: 0.46, crawler: 0.22, archer: 0.12, mara: 0.15, knight: 0.05 } },
  { at: NIGHT, rate: 17.5, crowd: 1, mix: { bones: 0.44, crawler: 0.22, archer: 0.12, mara: 0.16, knight: 0.06 } },
];
/** While Morok is there, fewer of the others come. */
export const DAWN = 0.35;

/** The wave at one moment: how many slides from row to row, who comes changes at once. */
export function waveAt(time: number): Wave {
  let i = WAVES.length - 1;
  while (i > 0 && WAVES[i].at > time) i--;
  const [now, next] = [WAVES[i], WAVES[i + 1]];
  if (!next) return now;
  const way = (time - now.at) / (next.at - now.at);
  return { rate: now.rate + (next.rate - now.rate) * way, crowd: now.crowd + (next.crowd - now.crowd) * way, mix: now.mix };
}

/** 0 to 3, in between it is a chance. */
export const rankAt = (time: number): number => Math.min(3, (3.3 * Math.max(0, time - 60)) / (NIGHT - 60));

/** Champions leave an ember. */
export const CHAMPIONS: readonly { at: number; kind: FoeId; count: number }[] = [
  { at: 80, kind: 'bones', count: 1 },
  { at: 180, kind: 'knight', count: 1 },
  { at: 315, kind: 'archer', count: 1 },
  { at: 440, kind: 'knight', count: 1 },
  { at: 570, kind: 'mara', count: 2 },
  { at: 700, kind: 'knight', count: 2 },
  { at: 820, kind: 'bones', count: 3 },
  { at: 940, kind: 'knight', count: 2 },
  { at: 1040, kind: 'mara', count: 3 },
  { at: 1130, kind: 'knight', count: 3 },
];

/** A crowd that comes at once: a pack from one side, or a ring that closes from all sides. */
export const RUSHES: readonly { at: number; kind: FoeId; count: number; ring: boolean }[] = [
  { at: 45, kind: 'bones', count: 8, ring: false },
  { at: 125, kind: 'crawler', count: 12, ring: false },
  { at: 240, kind: 'bones', count: 22, ring: true },
  { at: 375, kind: 'crawler', count: 22, ring: false },
  { at: 510, kind: 'bones', count: 30, ring: true },
  { at: 630, kind: 'mara', count: 14, ring: true },
  { at: 755, kind: 'archer', count: 12, ring: true },
  { at: 870, kind: 'crawler', count: 34, ring: false },
  { at: 985, kind: 'bones', count: 40, ring: true },
  { at: 1085, kind: 'knight', count: 5, ring: false },
  { at: 1165, kind: 'mara', count: 22, ring: true },
];

/** A brazier that begins to burn can be seen from afar: so many come, and more of them with every minute. */
export const SEEN = { count: 10, minute: 1.5 };

/** The part of all souls a good run picks up, with what the dark adds. */
const GOOD = 1.05;

/** Souls a second in a run that goes well, for one hero. */
export function income(time: number): number {
  const { rate, mix } = waveAt(time);
  const rank = rankAt(time);
  const low = Math.floor(rank);
  const armour = TOUGH.worth[low] * (1 - (rank - low)) + TOUGH.worth[Math.min(3, low + 1)] * (rank - low);
  let each = 0;
  for (const kind in mix) each += (mix[kind as FoeId] ?? 0) * FOE[kind as FoeId].worth;
  return rate * each * armour * GOOD;
}

/** Seconds a good run stays on one level: quick at first, then level 42 at 16:42 and 50 at dawn. */
const stay = (level: number): number => (level <= 10 ? 6 + 2 * level : level < 42 ? 26.85 : 24.75);

/** A level takes what a good run earns in that time, so the waves can be changed without touching this. */
const NEEDS: readonly number[] = (() => {
  const needs: number[] = [0];
  let time = 0;
  for (let level = 1; level <= 99; level++) {
    let sum = 0;
    const end = time + stay(level);
    for (; time < end; time += 0.25) sum += income(Math.min(time, NIGHT)) * 0.25;
    needs.push(Math.max(1, Math.round(sum)));
  }
  return needs;
})();
export const needOf = (level: number): number => NEEDS[Math.min(NEEDS.length - 1, Math.max(1, level))];

/**
 * The great fire: what a whole level of souls and one ember give, and its light from low to high. A big fire eats more than a small
 * one: it loses (hunger + fire) / lasts in a second.
 */
export const FIRE = { lasts: 150, hunger: 0.35, level: 0.11, ember: 0.22, low: 2.5, high: 12, heal: 1.1, weak: 1.2, start: 0.75 };
/** How far the light reaches. The last glow never dies. */
export const lightOf = (fire: number): number => FIRE.low + (FIRE.high - FIRE.low) * Math.min(1, Math.max(0, fire)) ** 0.8;
/** One level of a lantern: the fire burns so much longer, and the dead in the hero's light are so much weaker. */
export const LANTERN = { saves: 0.12, weak: 0.05 };
/** Outside of all light. */
export const DARK = { speed: 1.15, damage: 1.25, worth: 1.5 };
/** Seconds to kindle one, how near, how far its light reaches, and how fast it cools down before it burns. */
export const KINDLE = { time: 6, near: 2.4, light: 6.5, cools: 0.05, heal: 0.2 };

/** Falling and getting up. */
export const RAISE = { time: 3, near: 1.9, hp: 0.4, safe: 2, solo: 2.2, throws: 3.5, r: 6 };
/** For so long after a wound only a harder blow counts, and only by what it is harder. */
export const GRACE = 0.4;

export const LUCK = { heart: 0.007, lure: 0.0016, heal: 0.25 };
/** Dead who are farther away than this come back in from another side. */
export const LOST = 25;
export const SPAWN = { near: 13, far: 16.5 };

/** Morok. He goes over to the next stage at these shares of his health. The lists are by stage. */
export const MOROK = {
  stages: [0.66, 0.33],
  cold: 0.4,
  warm: 0.15,
  heroes: 0.8,
  fan: { every: [3, 2.6, 2.1], bolts: [5, 7, 9], apart: 0.2, speed: 6.5, damage: 20, life: 4.5 },
  slam: { every: [6.5, 5.5, 4.5], count: [1, 2, 3], r: 3.2, warn: 1.15, damage: 45, ground: 4, hurts: 12 },
  call: { every: [15, 13, 11], count: [4, 6, 8] },
  blow: { every: [26, 20, 15], warn: 2.2 },
  speed: [1, 1.1, 1.3],
} as const;
export const morokHealth = (heroes: number): number => FOE.morok.hp * (1 + MOROK.heroes * Math.max(0, heroes - 1));
