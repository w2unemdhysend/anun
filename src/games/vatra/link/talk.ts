import { isPath, PATH_IDS, type PathId } from '../classes/paths';
import { AILS } from '../combat/ails';
import { isGrown, type Grown } from '../hideout/sanctuaryGrowth';
import { sandbox, type Sandbox } from '../config/sandbox';
import { CARD_IDS } from '../items/cards';
import { ITEM_IDS, SHARDS } from '../items/items';
import { waystone, type Waystone } from '../maps/waystones';
import { GOALS, SIGNS } from '../modes/course';
import { HAZARDS } from '../modes/hazards';
import { isModule, MODULES, WAYS, type ModuleId } from '../modes/modules';
import { ENDINGS, type Ending } from '../modes/haul';
import { readRun, type Run } from '../modes/run';
import { seals, type SealId } from '../modes/seals';
import { cleanLevels, type Levels } from '../progression/forge';
import { cleanName } from '../net/talk';
import { CLASSES, isClass, type ClassId } from '../player/classes';
import type { Slot } from '../player/moves';
import { ELEMENTS, SLOTS, type Element } from '../player/weave';
import { KINDS } from '../realm/kinds';
import type { News } from '../realm/types';
import { EMBERS, RARITIES, SLOTS as PLACES, type Gear, type Loot, type Worn } from '../equipment/types';
import { isWeather, type WeatherId } from '../world/weather';
import { BIOMES, type Spot } from '../world/plan';
import type { Whole } from './mirror';

/**
 * What the host and the guests of a sanctuary say to each other. Everything that comes in goes through readGuest or
 * readHost first: they give back what they know, or null.
 */

/** Raise it whenever messages or rules change. The long night has rooms of its own and is version 1. */
export const VERSION = 6;
export const PLAYERS = 4;
/** The longest text a packet may arrive in. */
const MAX_TEXT = 4000;

/** What lies in the altar. */
export interface Desk {
  stone: Waystone;
  module: ModuleId;
  seals: SealId[];
  config: Sandbox;
  lit: boolean;
  /** The weather the host has chosen, or null: it comes as it likes. */
  weather?: WeatherId | null;
  /** The Deck of Chaos lies there: Table Sparks were put in. */
  sparks?: boolean;
}
export interface Mate {
  seat: number;
  name: string;
  cls: ClassId;
  /** false: the line is down, and the hero waits outside of the world. */
  here: boolean;
  way: 'self' | 'direct' | 'relayed';
  /** What was bought at home. */
  levels: Levels;
  /** How this hero is dressed ('' as the class always was, see equipment/look.ts), and what it wears: the host reckons with that. */
  dress: string;
  worn: Worn;
}
/** Where everybody is. The same words build the same place on both ends. */
export interface Setting {
  round: number;
  stone: Waystone | null;
  config: Sandbox;
  seed: number;
  /** The run as it is when the place begins, null in the sanctuary. */
  run: Run | null;
  /** For how many the place was filled. */
  crew: number;
  /** On the way home: how the run ended. */
  how: Ending | null;
  /** And how much each seat has dealt. A guest only hears of single blows. */
  dealt?: number[];
  /** The weather in which it begins, and whether the Deck of Chaos is in the game. */
  weather: WeatherId;
  sparks: boolean;
  /** What has grown in the sanctuary of the host. Only on the way home. */
  grown?: Grown;
}
/** What the own hero does, for the host to work out what comes of it. */
export type Doing =
  | { k: 'act'; slot: Slot; aim: Spot; yaw: number; weave: Element[]; flow: boolean }
  | { k: 'land'; at: Spot }
  /* Parkour. Where it happens on the way, so that nobody has to guess it from two packets. */
  | { k: 'climb'; at: Spot; to: Spot; long: number }
  | { k: 'kick'; at: Spot; nx: number; nz: number }
  | { k: 'dash' | 'slide'; at: Spot; dx: number; dz: number }
  /** Has come down out of this height: the host works out who is hit. */
  | { k: 'plunge'; at: Spot; high: number }
  | { k: 'launch'; at: Spot; from: number; how: 'shield' | 'field' }
  | { k: 'finish'; id: number }
  /** Other clothes. */
  | { k: 'dress'; look: string; worn: Worn }
  /** What lies on the ground and shines. */
  | { k: 'take'; id: number }
  | { k: 'fell' }
  /** The gift of the class, and a hand laid on what one stands in front of. */
  | { k: 'gift' }
  | { k: 'use' }
  | { k: 'path'; path: PathId }
  /** One of what was offered. -1: nothing. */
  | { k: 'pick'; id: number; n: number }
  | { k: 'flask'; which: 0 | 1 };

export interface Hello {
  t: 'hello';
  v: number;
  token: string;
  name: string;
  cls: ClassId;
  /** This browser has the quick way. */
  quick: boolean;
  levels: Levels;
  dress: string;
  worn: Worn;
}
export type FromGuest =
  | Hello
  /** The place is built and drawn here. */
  | { t: 'ready'; round: number; /** Not any more: the place is built once again. */ not?: boolean }
  | { t: 'swap'; cls: ClassId; levels: Levels; dress: string; worn: Worn }
  /** `b` is a packet as text, where there is no quick way. */
  | { t: 'do'; round: number; d: Doing[]; b: string | null }
  | { t: 'ping' }
  | { t: 'bye' };

/** night: the long night is on behind this code. */
export type Refusal = 'full' | 'version' | 'elsewhere' | 'night';
export type FromHost =
  | { t: 'welcome'; seat: number; quick: boolean }
  | { t: 'refused'; why: Refusal }
  | { t: 'room'; mates: Mate[]; desk: Desk }
  | { t: 'place'; at: Setting }
  /** The place after this one, to be made while everybody still plays. */
  | { t: 'next'; at: Setting }
  | { t: 'whole'; round: number; w: Whole }
  /** Now, in this moment, everybody is in the next place. */
  | { t: 'cross'; round: number; w: Whole }
  | { t: 'news'; round: number; list: News[]; push: Spot[]; put: Spot | null; warp: number; b: string | null }
  | { t: 'ping' }
  | { t: 'bye' };

/* ------------------------------------------------------------ reading */

type Raw = Record<string, unknown>;
type Check = (v: unknown) => boolean;
const isRaw = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const num: Check = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e7;
const int: Check = (v) => Number.isInteger(v) && Math.abs(v as number) < 1e9;
const bool: Check = (v) => typeof v === 'boolean';
const one = (...all: readonly unknown[]): Check => (v) => all.includes(v);
const text = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;
const all = (max: number, check: Check): Check => (v) => Array.isArray(v) && v.length <= max && v.every(check);
type Shape = Record<string, Check>;
/** Exactly the fields of the shape, or null when one of them is wrong. */
function shaped<T>(v: unknown, shape: Shape): T | null {
  if (!isRaw(v)) return null;
  const out: Raw = {};
  for (const [k, check] of Object.entries(shape)) {
    if (!check(v[k])) return null;
    out[k] = v[k];
  }
  return out as T;
}
const like = (shape: Shape): Check => (v) => shaped(v, shape) !== null;

const AT = { x: num, y: num, z: num };
const WAS = { ox: num, oy: num, oz: num };
const seat = one(-1, 0, 1, 2, 3);
const HOW = one('fire', 'cold', 'light', 'steam', 'slam', 'oil', 'wind', 'storm', 'force', 'blood', 'spore', 'water', 'arcane');
const BREW = { dmg: num, push: num, up: num, burn: num, chill: num, wet: num, oil: num, ice: num, jumps: num, stun: num, blast: num, how: HOW };
const brewed: Check = (v) => v === null || like(BREW)(v);
const SHOT = {
  ...AT, ...WAS, id: int, by: seat, look: one('arrow', 'bolt', 'heavy', 'knife', 'bottle', 'bomb', 'fireball', 'deadarrow', 'orb', 'shard', 'skull', 'slug', 'stone', 'snare', 'spray', 'web', 'venom', 'glass', 'spear', 'rock'),
  vx: num, vy: num, vz: num, r: num, dmg: num, push: num, up: num, pierce: num, blast: num, fall: num, life: num,
  brew: brewed, home: num, met: all(40, int), heavy: bool, ghost: bool, bounce: int, ail: one(null, ...AILS), det: bool, tool: one(undefined, true, false), sure: one(undefined, true, false),
};
const DROP = { ...AT, ...WAS, id: int, kind: one('globe', 'ash', 'stone', 'chest', 'soul'), n: int, vy: num, t: num };
const ZONE = { ...AT, id: int, kind: one('fire', 'light', 'cold', 'oil', 'water', 'steam', 'spore', 'well', 'stasis', 'rift', 'web', 'root'), more: bool, r: num, t: num, long: num, dps: num, heal: num, by: seat, tick: num };
const WORK = { ...AT, id: int, kind: one('guard', 'snare', 'wall'), by: seat, yaw: num, hp: num, t: num, long: num, cool: num, brew: brewed };
const OMEN = { ...AT, id: int, shape: one('disc', 'wave', 'line', 'spot'), hue: one('cold', 'fire', 'spore', 'arcane', 'force', 'water', 'storm'), r: num, t: num, long: num, fast: num, dmg: num, push: num, up: num, yaw: num, half: num, leaves: one(null, 'fire', 'cold', 'water', 'spore', 'oil', 'web', 'root'), by: int, tied: bool, met: all(4, int) };
const CURSE = one('idle', 'on', 'won', 'lost');
const SLOT = one('primary', 'heavy', 'special');
const ITEM = one(...ITEM_IDS);
const SHARD = one(...SHARDS);
/** Numbers of what somebody has: small, whole and under names there are. */
const held = (names: readonly string[]): Check => (v) => isRaw(v) && Object.entries(v).every(([id, n]) => names.includes(id) && int(n) && (n as number) >= 0 && (n as number) < 1e5);
const HELD = held([...ITEM_IDS, ...SHARDS]);
const OFFER = { id: int, seat: one(0, 1, 2, 3), of: one('card', 'item', 'scrap'), list: all(ITEM_IDS.length, one(...CARD_IDS, ...ITEM_IDS)), left: num };
const STAND = { ...AT, kind: one('chest', 'printer', 'scrapper', 'stall'), turn: num, size: one(0, 1, 2), item: one(null, ...ITEM_IDS), cost: num, set: int, used: bool };
const LAND = one(null, ...BIOMES);
const WAY = { ...AT, id: int, kind: one(...WAYS) };
const NOW = {
  ...AT, module: one(...MODULES), goal: one(...GOALS), wave: int, foes: int, left: num, charge: num, inside: int, living: int, r: num,
  hazard: one(null, ...HAZARDS), segment: int, gate: int, next: LAND, masters: int,
};

const HAPPENS = { ...AT, what: one('runner', 'beacon'), id: int, left: num, share: num };
const FATE = { weather: isWeather, card: one(null, 'plus', 'reverse', 'skip', 'wild'), open: num, next: num, event: (v: unknown) => v === null || like(HAPPENS)(v) };

const NEWS: Record<News['e'], Shape> = {
  act: { by: seat, slot: SLOT, yaw: num, long: num },
  swing: { ...AT, by: seat, yaw: num, reach: num, half: num, heavy: bool, swing: int },
  shot: { s: like(SHOT) },
  gone: { ...AT, id: int, by: seat },
  hit: { ...AT, n: num, by: seat, how: one('hit', 'crit', 'splat', 'burn', 'bowl'), id: int },
  splat: { ...AT, nx: num, nz: num, speed: num },
  die: { ...AT, id: int, kind: one(...KINDS), yaw: num, vx: num, vy: num, vz: num, elite: bool, by: seat },
  boom: { ...AT, r: num, how: HOW, by: seat },
  chain: { pts: all(12, like(AT)), by: seat },
  nova: { ...AT, r: num, how: HOW, by: seat },
  pad: { ...AT, by: seat },
  roll: { ...AT, by: seat, dx: num, dz: num },
  jump: { ...AT, by: seat },
  land: { ...AT, by: seat, speed: num },
  hurt: { id: seat, n: num, x: num, z: num },
  fall: { id: seat },
  wake: { id: seat, by: seat },
  pit: AT,
  urn: { i: int, by: seat },
  keg: { ...AT, id: int, on: bool },
  spark: { by: seat, el: one(...ELEMENTS) },
  flask: { by: seat, which: one(0, 1) },
  level: { n: int },
  drop: { d: like(DROP) },
  got: { ...AT, id: int, kind: DROP.kind, n: int, by: seat },
  gate: { shut: bool },
  boss: { phase: int },
  end: { won: bool },
  wind: { id: int },
  block: { ...AT, id: int, dx: num, dz: num, down: bool },
  ice: { ...AT, r: num, by: seat },
  zone: { z: like(ZONE) },
  unzone: { id: int },
  burst: { ...AT, r: num, ails: all(AILS.length, one(...AILS)), by: seat },
  break: { ...AT, id: int },
  react: { ...AT, what: one('slick', 'cascade', 'steam', 'blaze'), r: num, by: seat },
  cross: AT,
  omen: { o: like(OMEN) },
  work: { w: like(WORK) },
  unwork: { id: int, broken: bool },
  pod: { i: int },
  brush: { i: int, s: one(1, 2) },
  bounce: { ...AT, id: int, by: seat, vx: num, vy: num, vz: num },
  gift: { by: seat, on: bool },
  rail: { ...AT, by: seat, tx: num, ty: num, tz: num, how: HOW },
  hurl: { ...AT, by: seat, dx: num, dz: num },
  item: { ...AT, id: ITEM, n: one(1, -1), by: seat, how: one('chest', 'shop', 'gift', 'spent') },
  print: { i: int, by: seat, from: one(...ITEM_IDS, ...SHARDS), to: ITEM },
  scrap: { by: seat, from: ITEM, to: SHARD },
  offer: { o: like(OFFER) },
  picked: { id: int },
  card: { by: seat, id: one(...CARD_IDS) },
  souls: { n: num, keys: int },
  fixture: { i: int, by: seat },
  stand: { f: like(STAND) },
  shrine: { s: CURSE },
  altar: AT,
  path: { by: seat, path: one(...PATH_IDS) },
  ways: { list: all(12, like(WAY)) },
  mode: { now: like(NOW) },
  sign: { what: one(...SIGNS), n: int },
  evolve: { id: ITEM },
  climb: { ...AT, by: seat, tx: num, ty: num, tz: num, long: num },
  kick: { ...AT, by: seat, nx: num, nz: num },
  dash: { ...AT, by: seat, dx: num, dz: num },
  slide: { ...AT, by: seat, dx: num, dz: num },
  plunge: { ...AT, by: seat, r: num, high: num },
  flow: { ...AT, by: seat },
  finish: { ...AT, by: seat, id: int, long: num, duo: bool },
  launch: { ...AT, by: seat, from: seat, how: one('shield', 'field', 'chain') },
  secret: { i: int, by: seat },
  hanging: { i: int, by: seat, s: one(1, 2) },
  lift: { i: int, by: seat },
  loot: { l: (v) => isLoot(v) },
  taken: { id: int, by: seat },
  dress: { by: seat, look: (v) => v === '' || text(v, DRESS) },
  weather: { id: isWeather },
  flip: { card: one('plus', 'reverse', 'skip', 'wild'), long: num },
  event: { ...AT, what: one('runner', 'beacon'), s: one('begins', 'won', 'lost') },
  fate: { now: like(FATE) },
};
/** Whether something can be a piece of gear. What it is worth is looked at by equipment/. */
const isGear: Check = (v) =>
  isRaw(v) && int(v.id) && text(v.base, 40) && one(...RARITIES)(v.rarity) && int(v.tier) && isRaw(v.rolls) && Object.keys(v.rolls).length <= 12 && Object.values(v.rolls).every(num) && all(4, one(null, ...EMBERS))(v.sockets);
const isLoot: Check = (v) => like({ ...AT, id: int, seat: one(0, 1, 2, 3), what: (w) => isRaw(w) && ('gear' in w ? isGear(w.gear) : one(...EMBERS)(w.ember)) })(v);
/** What somebody wears. Whatever is wrong with it stays at home. */
export function readWorn(v: unknown): Worn {
  const out: Worn = {};
  if (isRaw(v)) for (const s of PLACES) if (isGear(v[s])) out[s] = v[s] as Gear;
  return out;
}
export const readLoot = (v: unknown): Loot | null => (isLoot(v) ? (v as Loot) : null);
/** The longest word for the clothes of somebody. */
const DRESS = 80;
const dressed = (v: unknown): string => (text(v, DRESS) ? v : '');
export function readNews(v: unknown): News | null {
  if (!isRaw(v) || typeof v.e !== 'string' || !Object.hasOwn(NEWS, v.e)) return null;
  const rest = shaped<Raw>(v, NEWS[v.e as News['e']]);
  return rest && ({ e: v.e, ...rest } as unknown as News);
}

const WHOLE: Shape = {
  time: num, level: int, phase: one('haven', 'seek', 'boss', 'won', 'lost'), portals: int,
  foes: all(2000, int), kegs: all(200, like({ ...AT, id: int })), loot: all(120, isLoot), urns: all(400, int), drops: all(400, like({ ...AT, id: int, kind: DROP.kind, n: int })),
  pods: all(200, int), brush: all(400, one(0, 1, 2)), shrine: (v) => v === null || like({ state: CURSE, left: num })(v), altar: (v) => v === null || like(AT)(v),
  items: HELD, foeItems: HELD, souls: num, keys: int, dear: num, used: all(200, int), stands: all(60, like(STAND)), offers: all(24, like(OFFER)),
  cards: all(4, like({ seat: one(0, 1, 2, 3), cards: held(CARD_IDS) })), works: all(80, like(WORK)), zones: all(80, like(ZONE)),
  xp: num, ash: num, stones: all(400, int), ways: all(12, like(WAY)), now: like(NOW), fate: like(FATE), masonry: like({ secrets: all(60, int), hangings: all(60, int), lifts: all(60, int) }),
  toll: like({ foes: int, masters: all(400, one(...KINDS)), done: bool, tier: int }),
};

function readWhole(v: unknown): Whole | null {
  const w = shaped<Omit<Whole, 'run'>>(v, WHOLE);
  const run = readRun((v as Raw | null)?.run);
  return w && run && { ...w, run };
}

/** The moves of the own hero, as they come from a guest. */
const MOVES = {
  climb: { at: like(AT), to: like(AT), long: num },
  kick: { at: like(AT), nx: num, nz: num },
  dash: { at: like(AT), dx: num, dz: num },
  slide: { at: like(AT), dx: num, dz: num },
  plunge: { at: like(AT), high: num },
  launch: { at: like(AT), from: one(0, 1, 2, 3), how: one('shield', 'field') },
  finish: { id: int },
  take: { id: int },
} as const satisfies Partial<Record<Doing['k'], Shape>>;
function readDoing(v: unknown): Doing | null {
  if (!isRaw(v)) return null;
  switch (v.k) {
    case 'act': {
      const d = shaped<Omit<Extract<Doing, { k: 'act' }>, 'k'>>(v, { slot: SLOT, aim: like(AT), yaw: num, weave: all(SLOTS, one(...ELEMENTS)), flow: bool });
      return d && { k: 'act', ...d };
    }
    case 'climb':
    case 'kick':
    case 'dash':
    case 'slide':
    case 'plunge':
    case 'launch':
    case 'finish':
    case 'take': {
      const d = shaped<Raw>(v, MOVES[v.k]);
      return d && ({ k: v.k, ...d } as unknown as Doing);
    }
    case 'dress':
      return v.look === '' || text(v.look, DRESS) ? { k: 'dress', look: v.look as string, worn: readWorn(v.worn) } : null;
    case 'land':
      return like(AT)(v.at) ? { k: 'land', at: v.at as Spot } : null;
    case 'fell':
    case 'gift':
    case 'use':
      return { k: v.k };
    case 'path':
      return isPath(v.path) ? { k: 'path', path: v.path } : null;
    case 'pick':
      return int(v.id) && one(-1, ...ITEM_IDS.keys())(v.n) ? { k: 'pick', id: v.id as number, n: v.n as number } : null;
    case 'flask':
      return v.which === 0 || v.which === 1 ? { k: 'flask', which: v.which } : null;
    default:
      return null;
  }
}
const packet = (v: unknown): string | null => (text(v, MAX_TEXT) ? v : null);

/** `old`: a hello from another version, or from the long night. Whatever else it says may mean something different there. */
export function readGuest(m: unknown): FromGuest | { t: 'old' } | null {
  if (!isRaw(m)) return null;
  switch (m.t) {
    case 'hello':
      if (!('v' in m)) return null;
      if (m.v !== VERSION) return { t: 'old' };
      return text(m.token, 100) && isClass(m.cls) ? { t: 'hello', v: VERSION, token: m.token, name: cleanName(m.name), cls: m.cls, quick: m.quick === true, levels: cleanLevels(m.levels), dress: dressed(m.dress), worn: readWorn(m.worn) } : null;
    case 'ready':
      return int(m.round) ? { t: 'ready', round: m.round as number, ...(m.not === true ? { not: true } : {}) } : null;
    case 'swap':
      return isClass(m.cls) ? { t: 'swap', cls: m.cls, levels: cleanLevels(m.levels), dress: dressed(m.dress), worn: readWorn(m.worn) } : null;
    case 'do':
      if (!int(m.round) || !Array.isArray(m.d) || m.d.length > 60) return null;
      return { t: 'do', round: m.round as number, d: m.d.map(readDoing).filter((d) => d !== null), b: packet(m.b) };
    case 'ping':
    case 'bye':
      return { t: m.t };
    default:
      return null;
  }
}

function readMate(m: unknown): Mate | null {
  if (!isRaw(m) || !one(0, 1, 2, 3)(m.seat) || !isClass(m.cls)) return null;
  return { seat: m.seat as number, name: cleanName(m.name), cls: CLASSES.find((c) => c === m.cls)!, here: m.here === true, way: m.way === 'self' || m.way === 'relayed' ? m.way : 'direct', levels: cleanLevels(m.levels), dress: dressed(m.dress), worn: readWorn(m.worn) };
}
function readDesk(m: unknown): Desk | null {
  if (!isRaw(m) || !isModule(m.module)) return null;
  const stone = waystone(m.stone);
  return stone && { stone, module: m.module, seals: seals(m.seals), config: sandbox(m.config), lit: m.lit === true, weather: isWeather(m.weather) ? m.weather : null, sparks: m.sparks === true };
}
function readSetting(m: unknown): Setting | null {
  if (!isRaw(m) || !int(m.round) || !int(m.seed)) return null;
  const stone = m.stone === null ? null : waystone(m.stone);
  const run = stone && readRun(m.run);
  // A dungeon belongs to a run, and the sanctuary to none.
  if (m.stone !== null && !run) return null;
  return { round: m.round as number, stone, config: sandbox(m.config), seed: m.seed as number, run, crew: one(1, 2, 3, 4)(m.crew) ? (m.crew as number) : 1, how: ENDINGS.find((e) => e === m.how) ?? null, weather: isWeather(m.weather) ? m.weather : 'clear', sparks: m.sparks === true, ...(isGrown(m.grown) ? { grown: m.grown } : {}), ...(Array.isArray(m.dealt) && m.dealt.length <= 4 && m.dealt.every((n) => Number.isFinite(n) && n >= 0) ? { dealt: m.dealt as number[] } : {}) };
}

export function readHost(m: unknown): FromHost | null {
  if (!isRaw(m)) return null;
  switch (m.t) {
    case 'welcome':
      return one(1, 2, 3)(m.seat) ? { t: 'welcome', seat: m.seat as number, quick: m.quick === true } : null;
    case 'refused':
      return one('full', 'version', 'elsewhere', 'night')(m.why) ? { t: 'refused', why: m.why as Refusal } : null;
    case 'room': {
      if (!Array.isArray(m.mates) || m.mates.length > PLAYERS) return null;
      const mates = m.mates.map(readMate);
      const desk = readDesk(m.desk);
      return desk && mates.every((q) => q !== null) ? { t: 'room', mates, desk } : null;
    }
    case 'place':
    case 'next': {
      const at = readSetting(m.at);
      return at && { t: m.t, at };
    }
    case 'whole':
    case 'cross': {
      const w = readWhole(m.w);
      return w && int(m.round) ? { t: m.t, round: m.round as number, w } : null;
    }
    case 'news':
      if (!int(m.round) || !int(m.warp) || !Array.isArray(m.list) || m.list.length > 4000) return null;
      return {
        t: 'news', round: m.round as number, warp: m.warp as number, b: packet(m.b),
        list: m.list.map(readNews).filter((n) => n !== null),
        push: Array.isArray(m.push) ? m.push.filter(like(AT)).slice(0, 40) as Spot[] : [],
        put: like(AT)(m.put) ? (m.put as Spot) : null,
      };
    case 'ping':
    case 'bye':
      return { t: m.t };
    default:
      return null;
  }
}
