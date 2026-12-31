import { brushNear, ground, kindle, lies } from '../alchemy/surfaces';
import { dice } from '../audio/dice';
import { give, goesOn, passesOn, shared, slain, feed } from '../classes/deeds';
import { kit } from '../classes/kit';
import { PATH_LEVEL, PATHS, type PathId } from '../classes/paths';
import { drag, frail, hale, prime, primed, wear, type Ail } from '../combat/ails';
import { BROKEN_HARM, burst, jar, jarOf } from '../combat/blows';
import { rays } from '../combat/rays';
import { chip, snare, WALL_HIGH, WALL_THICK, works } from '../combat/works';
import { MOST_FOES, MOST_SHOTS, MOST_ZONES } from '../config/caps';
import { PRESETS, type Sandbox } from '../config/sandbox';
import { affixOf, champion, drinks, lastWord, REPEL } from '../enemies/champions';
import { omens } from '../enemies/omens';
import { cursed, CURSED } from '../enemies/shrine';
import { isHaven } from '../hideout/haven';
import { cleanCards, EMBER, NO_CARDS, WAY } from '../items/cards';
import { choosing, dearness, leveled, offerChoice, opens, owes, owing, paused, souls, use, type Offer, type Stand } from '../items/economy';
import { gains, LIMITS, type Gain, type Satchel } from '../items/items';
import { Chains, type Chain } from '../items/procChain';
import { plainStone, terms, type Terms, type Waystone } from '../maps/waystones';
import { Chaos } from '../modes/chaos';
import { stands, type Course, type Way } from '../modes/course';
import { courseOf } from '../modes/courses';
import { evolve, formOf } from '../modes/evolution';
import { Fate } from '../modes/fate';
import { intensity, type Heat } from '../modes/intensity';
import type { WayKind } from '../modes/modules';
import { groundOf } from '../modes/onward';
import { copyRun, freshRun, visited, type Run } from '../modes/run';
import { GLASS, type SealId } from '../modes/seals';
import { crowdOf } from '../modes/waves';
import { launches } from '../network/coopParkour';
import { HALE, helpers, waits } from '../network/revive';
import { body, bowl, shove, step, WALL_SPLAT, type Bump } from '../physics/body';
import { throwAt, timeOf } from '../physics/flight';
import { act, land, SEEKS } from '../player/arms';
import { dressed, readLook } from '../equipment/look';
import { spoils } from '../equipment/loot';
import { baneOf, baneOfGround, baneOfShot, type Bane } from '../equipment/stats';
import { plainLook, type Loot, type Worn } from '../equipment/types';
import { PLANS, type ClassId, type Skill } from '../player/classes';
import { boonsOf, cleanLevels } from '../progression/forge';
import { MAX_CHARGES, moves, SPRINT, tick, type Act, type Slot } from '../player/moves';
import { awayFromWall, burdenOf, carried, climbing, elapse, footed, letGo, pace, parkour, pressed } from '../player/parkour';
import { ends, finishing, FLOW_PUSH, lands as comesDown, plunges, staggers } from '../player/parkourCombat';
import { brew, SLOTS, SPARK, type Brew } from '../player/weave';
import { BiomeRegistry, keeperAt } from '../world/biomes/registry';
import { floorAt, kindAt, openAt, pitAt, restack, sees } from '../world/ground';
import { gust, steaming, waterAt } from '../world/nature';
import type { Kind as DamageKind, WeatherId } from '../world/weather';
import { CELL, FLOOR, PIT, VOID, type Place, type Post, type Spot } from '../world/plan';
import { Trail } from '../world/ways';
import { HABITS } from './habits';
import { opened } from './habits/dead';
import { feetOf } from './chase';
import { FOES, flies, HEAVY, isBoss, LETTER } from './kinds';
import { battered, haul, jolted, pierced, quarry } from './masonry';
import { think } from './minds';
import type { Barrel, Beam, Drop, Foe, FoeKind, Hero, Input, News, Omen, Phase, Shot, Shrine, Work, Zone } from './types';

/** Metres a second, every second. More than on earth: a jump should not float. */
export const G = 22;
const HALL = 1.5;
/** Slots of a flask, and what one of them does. */
export const FLASKS = [3, 2] as const;
/** More than this many never wait in one place. */
const MOST_ASLEEP = 620;
/** Times as much health as usual for whoever keeps the middle of the way: all of them hold out about as long. */
const KEEPS: Partial<Record<FoeKind, number>> = { knight: 2.4, sentinel: 4, ogre: 3.1, stag: 3.2, serpent: 4.2, ringer: 3.4 };
/** On a run of its own, of those who came with habits. */
const runs = (f: Foe): boolean => f.act === 'dash' && HABITS[f.kind] !== undefined;
/** What is left of a walk in a web, and how much faster somebody is who was roused. */
const WEBBED = 0.45;
const HASTE = 1.3;
/** A push below this, in kilograms times metres a second, does not move anybody in plate. */
const FIRM = 330;
/** So many places are remembered where somebody has fallen. */
const GRAVES = 12;
/** What a guest knows before the host does, because it is about the own hero. Everything else is told by the host. */
export const FORESEEN: ReadonlySet<News['e']> = new Set<News['e']>(['act', 'swing', 'shot', 'gone', 'roll', 'jump', 'land', 'pad', 'spark', 'flask', 'pit', 'splat', 'bounce', 'rail', 'climb', 'kick', 'dash', 'slide', 'plunge', 'flow', 'finish', 'launch']);
/** Numbers of a guest's own shots begin here, so they never meet those of the host. */
export const OWN = 1_000_000;
const XP = (level: number): number => Math.round(46 * 1.32 ** (level - 1));

export interface Seat {
  id: number;
  cls: ClassId;
  name: string;
  local: boolean;
  /** Chosen in an earlier dungeon of the same run. */
  path?: PathId | null;
  /** What it wears, and the short word for how that looks (equipment/look.ts). */
  dress?: string;
  worn?: Worn;
}
export interface Setup {
  place?: Place;
  stone?: Waystone;
  config?: Sandbox;
  /** What goes along from place to place, as it was when this place was made. */
  run?: Run;
  /** For how many players it was filled: whoever comes later finds the same. */
  crew?: number;
  heroes: readonly Seat[];
  seed: number;
  mode: 'haven' | 'depths';
  /** Decides about everything. A guest only shows what the host has decided, and moves its own hero. */
  auth?: boolean;
  /** How many of the dead may be on their feet at once. */
  most?: number;
  /** The weather in which it begins, and whether the Deck of Chaos is in the game. */
  weather?: WeatherId;
  sparks?: boolean;
}
export interface Harm {
  dx?: number;
  dz?: number;
  push?: number;
  up?: number;
  how?: 'hit' | 'crit' | 'splat' | 'burn' | 'bowl';
  heavy?: boolean;
  stun?: number;
  burn?: number;
  /** Seconds of cold, of wet clothes and of oil. */
  chill?: number;
  wet?: number;
  oil?: number;
  /** What it lays on them, and whether it sets off what lies there already. */
  ail?: Ail;
  lasts?: number;
  det?: boolean;
  /** One of many small bites: of a beam, an aura, an anvil. */
  soft?: boolean;
  /** Out of a guard. */
  tool?: boolean;
  /** Everybody but this one. */
  but?: number;
  /** What set it off, and how much it counts for what lies in the satchel. Without a number: by what kind of blow it is. */
  chain?: Chain;
  k?: number;
  /** What kind of damage it is, where burn and chill do not say it: the weather has a word in that. */
  el?: DamageKind;
  /** A sure critical blow with more push: out of a climb, a kick, a slide or a dash. */
  flow?: boolean;
  /** Exactly so much, whatever anybody wears or carries. */
  exact?: boolean;
  /** Adds so much to the stagger of somebody big. */
  jar?: number;
  /** Something else has told of it already. */
  quiet?: boolean;
}

/** One place with everybody in it. The same steps with the same wishes always end the same way. */
export class Realm {
  readonly place: Place;
  readonly mode: Setup['mode'];
  readonly stone: Waystone | null;
  readonly terms: Terms;
  readonly config: Sandbox;
  readonly auth: boolean;
  readonly heroes: Hero[] = [];
  readonly foes: Foe[] = [];
  readonly shots: Shot[] = [];
  readonly zones: Zone[] = [];
  readonly barrels: Barrel[] = [];
  readonly drops: Drop[] = [];
  readonly works: Work[] = [];
  /** Gear on the ground. Everybody sees and takes only their own. */
  readonly loot: Loot[] = [];
  readonly omens: Omen[] = [];
  /** Made anew in every step. */
  readonly beams: Beam[] = [];
  /** Which urns and pods still stand, and how the dry brush is: 0 dry, 1 burning, 2 gone. */
  readonly urns: boolean[];
  readonly pods: boolean[];
  readonly brush: number[];
  readonly shrine: Shrine | null;
  /** The stone with the two ways, once it has come up. */
  altar: Spot | null = null;
  /** What everybody carries out of the chests. */
  readonly items: Satchel = {};
  boon: Gain = gains({});
  /** What the dead have found. */
  readonly foeItems: Satchel = {};
  /** Souls nobody has spent yet, and how many chests open for nothing. */
  souls = 0;
  keys = 0;
  /** What sells something here, and how much dearer everything is than at the beginning of a run. */
  readonly fixtures: Stand[];
  dear = 1;
  /** Who may choose from what, levels that nobody has chosen for yet, and how often a seat sees one card more. */
  readonly offers: Offer[] = [];
  readonly due: { seat: number; level: number }[] = [];
  readonly wide = new Map<number, number>();
  /** Alone, the world waits while one chooses. */
  patient = false;
  readonly chains: Chains = new Chains(this);
  readonly most: number;
  /** Which two beams have crossed for how long. */
  readonly met = new Map<string, number>();
  readonly rnd: () => number;
  /** Dice of their own for the gear that lies around: a fight goes the same way, whether something falls or not. */
  readonly finds: () => number;
  /** The run as it was at the beginning of this place. `carry()` is how it is now. */
  run: Run;
  readonly course: Course;
  /** Weather, cards and what happens on the road. */
  readonly fate: Fate;
  /** The Deck of Chaos is in the game. */
  readonly sparks: boolean;
  /** Portals that stand open. */
  ways: Way[] = [];
  /** What was done in this place. */
  readonly toll = { foes: 0, masters: [] as FoeKind[], done: false, tier: 0 };
  private readonly crew: number;
  private filled = false;
  private readonly chaos: Chaos | null;
  phase: Phase;
  time = 0;
  /** How often somebody may still get up. */
  portals = 4;
  level = 1;
  xp = 0;
  /** What was found: ash, and the tiers of stones. */
  ash = 0;
  stones: number[] = [];
  /** What the dummies took lately: the sum, when it began and when the last blow fell. */
  meter = { sum: 0, from: 0, last: -9, dps: 0 };
  readonly trail: Trail;
  private readonly melting: { disc: { x: number; z: number; r: number }; t: number }[] = [];
  private news: News[] = [];
  private ids = 1;
  /** Gear counts for itself, so that nothing else gets another number because of it. */
  private laid = 0;
  private scent = 0;
  private shutIn = 0;
  private gates: number[] = [];

  constructor(o: Setup) {
    this.stone = o.stone ?? null;
    this.run = o.run ?? freshRun('expedition', o.stone ?? plainStone(1));
    this.sparks = o.sparks ?? false;
    this.fate = new Fate(this, o.weather);
    this.crew = o.crew ?? o.heroes.length;
    this.terms = o.stone ? terms(o.stone) : { hp: 1, dmg: 1, speed: 1, light: 1, heal: 1, gain: 1, order: { biome: 'crypts', tier: 1, seed: 1 } };
    const src = o.place ?? groundOf(this.run, this.terms.order);
    this.place = { ...src, kind: src.kind.slice(), ice: src.ice.map((q) => ({ ...q })), posts: [...src.posts], spikes: [...src.spikes], steams: [...src.steams], low: [...src.low] };
    this.config = o.config ?? PRESETS.standard;
    this.auth = o.auth ?? true;
    this.mode = o.mode;
    this.phase = o.mode === 'haven' ? 'haven' : 'seek';
    this.rnd = dice(o.seed);
    this.finds = dice(o.seed ^ 0x5f1e);
    this.trail = new Trail(this.place);
    this.urns = src.urns.map(() => true);
    this.pods = src.pods.map(() => true);
    this.brush = src.brush.map(() => 0);
    this.shrine = src.shrine ? { ...src.shrine, state: 'idle', left: 0, away: 0 } : null;
    this.most = o.most ?? MOST_FOES.ultra;
    this.chaos = this.auth && o.mode === 'depths' && this.sealed('chaos') ? new Chaos() : null;
    this.resume(this.run);
    this.fixtures = (src.fixtures ?? []).map((q) => ({ ...q, used: false }));
    for (const s of o.heroes) this.enter(s);
    for (const b of src.barrels) this.barrel(b);
    if (isHaven(src)) for (const d of src.dummies) this.spawn('dummy', d.x, d.y, d.z);
    const { heat } = this;
    src.packs.forEach((pack, n) => {
      let turn = 0;
      const crowd = crowdOf(pack, n, heat, src.seed, keeperAt(src, n));
      crowd.kinds.forEach((letter, i) => {
        if (this.foes.length >= MOST_ASLEEP) return;
        const kind = LETTER[letter]!;
        // Around the middle of the pack, farther and farther out, wherever there is floor and nobody yet.
        let [a, x, z] = [0, 0, 0];
        for (const end = turn + 40; ; turn++) {
          if (turn === end) return;
          a = turn * 2.4 + pack.x;
          const d = turn === 0 ? 0 : 0.9 + 0.42 * Math.sqrt(turn);
          [x, z] = [pack.x + Math.cos(a) * d, pack.z + Math.sin(a) * d];
          if (Math.abs(floorAt(src, x, z) - pack.y) > 0.9 || !openAt(src, x, floorAt(src, x, z) + 1, z, 0.4)) continue;
          if (!this.foes.some((o) => Math.hypot(o.x - x, o.z - z) < (o.r + FOES[kind].r) * 0.9 && Math.abs(o.y - pack.y) < 2)) break;
        }
        const f = this.spawn(kind, x, floorAt(src, x, z), z);
        if (!f) return;
        const elite = crowd.elite && i === 0;
        Object.assign(f, { act: 'sleep', room: pack.room, yaw: a, elite, affix: elite ? affixOf(n, src.tier) : null });
      });
    });
    if (src.keeper && o.mode === 'depths') {
      // One of the big ones who live here.
      const kind = keeperAt(src, src.packs.length + 1);
      const f = this.spawn(kind, src.keeper.x, src.keeper.y, src.keeper.z);
      if (f) {
        const hp = f.hp * (KEEPS[kind] ?? 3);
        Object.assign(f, { act: 'sleep', yaw: Math.PI / 2, elite: true, keeper: true, affix: affixOf(src.packs.length + 1, src.tier), hp, max: hp, home: { ...src.keeper } });
      }
    }
    if (src.boss && o.mode === 'depths') {
      const f = this.spawn(BiomeRegistry[src.biome].boss, src.boss.x, src.boss.y, src.boss.z)!;
      Object.assign(f, { act: 'sleep', yaw: Math.PI / 2 });
      if (this.sealed('swarms')) this.double(1);
    }
    this.course = courseOf(this);
    this.course.begin();
    this.filled = true;
    this.dear = dearness(this);
    // Up to here both ends of a line have counted the same things.
    if (!this.auth) this.ids = OWN;
  }

  /** Steps of gravity a second, with the slider. */
  get g(): number {
    return G * this.config.gravity * this.fate.lift;
  }
  get weather(): WeatherId {
    return this.fate.now.weather;
  }
  get power(): number {
    return (1 + 0.08 * (this.level - 1)) * this.config.glass * (this.sealed('glass') ? GLASS.dmg : 1);
  }
  sealed(s: SealId): boolean {
    return this.mode === 'depths' && this.run.seals.includes(s);
  }
  tell(n: News): void {
    if (this.auth || FORESEEN.has(n.e)) this.news.push(n);
  }
  /** How much more a hero does than the bare numbers say. */
  might(h: Hero): number {
    let k = this.chains.might(h);
    // The wind in the back is worth as much as a bow.
    if (h.path === 'windrunner') k *= 1 + Math.min(0.6 + WAY.tailwind.top * h.boon.way, Math.max(0, Math.hypot(h.vx, h.vy, h.vz) - 2) * (0.07 + WAY.tailwind.each * h.boon.way));
    if (h.cls === 'warrior' && h.gift > 0) k *= 1.25;
    if (h.path === 'infernalist' && h.gift > 0) k *= 1.35;
    return k;
  }
  /** How much longer the blade has grown. */
  reach(h: Hero): number {
    return h.path === 'collector' ? 1 + (0.6 + WAY.reaping.top * h.boon.way) * h.grown : 1;
  }
  awake(): number {
    let n = 0;
    for (const f of this.foes) if (f.act !== 'sleep' && f.hp > 0 && f.kind !== 'dummy') n++;
    return n;
  }
  take(): News[] {
    const n = this.news;
    this.news = [];
    this.chains.looked();
    return n;
  }
  id(): number {
    return this.ids++;
  }
  hero(id: number): Hero | undefined {
    return this.heroes.find((h) => h.id === id);
  }

  /* ------------------------------------------------------------ coming and going */

  enter(s: Seat): Hero {
    const plan = PLANS[s.cls];
    const { start } = this.place;
    const n = this.heroes.length;
    const at = { x: start.x + [0, 1.6, -1.6, 0][n % 4]!, y: start.y, z: start.z + [0, 0.8, 0.8, 1.8][n % 4]! };
    const old = this.run.seats[s.id];
    const bought = boonsOf(cleanLevels(old?.levels));
    const max = Math.round(plan.hp / this.config.glass);
    const h: Hero = {
      ...body({ ...at, r: 0.42, h: 1.8, mass: 80 }),
      ox: at.x, oy: at.y, oz: at.z,
      id: s.id, cls: s.cls, name: s.name, local: s.local, gone: false,
      yaw: -Math.PI / 2, aim: { x: at.x, y: at.y + 1.1, z: at.z - 4 }, m: moves(),
      hp: max, max, shield: 0, cool: { heavy: 0, special: 0 }, path: [s.path, old?.path].find((p) => p && PATHS[p] === s.cls) ?? null, gauge: old?.gauge ?? (s.cls === 'artificer' ? 0.5 : 0), gift: 0, rest: 0, ray: 0, fed: 0, grown: 0, weave: [], sparks: SLOTS, flasks: old ? [...old.flasks] : [...FLASKS], bought, heal: 0, swift: 0,
      hold: 0, down: 0, raise: 0, begs: false, help: bought.raise, sprinting: false, safe: { ...at }, camp: { ...at }, kills: old?.kills ?? 0, dealt: old?.dealt ?? 0, swing: 0, cards: cleanCards(old?.cards), boon: gains(this.items), ward: 0, ...dressed(s.dress ?? '', s.worn ?? {}, s.cls),
    };
    if (old?.wide) this.wide.set(s.id, old.wide);
    this.heroes.push(h);
    h.boon = this.chains.gain(h);
    h.max = this.full(h);
    // Nobody begins on the last thread.
    h.hp = Math.max(1, Math.round(h.max * (old ? Math.max(0.3, old.health) : 1)));
    return h;
  }
  /** Another class, on the spot. */
  swap(id: number, cls: ClassId): void {
    const h = this.hero(id);
    if (!h || h.cls === cls) return;
    const max = Math.round(PLANS[cls].hp / this.config.glass);
    Object.assign(h, { cls, max, hp: max, weave: [], cool: { heavy: 0, special: 0 }, path: null, gauge: 0, gift: 0, rest: 0, ray: 0, grown: 0, cards: NO_CARDS, worn: {}, dress: plainLook(cls) });
    h.boon = this.chains.gain(h);
    h.max = h.hp = this.full(h);
    h.m.act = null;
    for (const w of [...this.works]) if (w.by === id) this.unwork(w, false);
  }
  /** Puts something on, or takes it off. On both ends of a line. */
  wears(h: Hero, look: string, worn: Worn): void {
    const share = h.hp / h.max;
    Object.assign(h, dressed(look, worn, h.cls));
    h.boon = this.chains.gain(h);
    h.max = this.full(h);
    // The same share of the health as before: nobody gets well by changing coats.
    if (!h.down) h.hp = Math.max(1, Math.round(h.max * share));
    this.tell({ e: 'dress', by: h.id, look });
  }
  /** How a friend is dressed now, as the host tells it. */
  looks(h: Hero, look: string): void {
    h.dress = readLook(look, h.cls) ?? plainLook(h.cls);
  }
  /** A piece of gear on the ground, for one seat. */
  lay(what: Loot['what'], at: Spot, seat: number): void {
    if (!this.auth) return;
    const l: Loot = { id: ++this.laid, x: at.x, y: at.y, z: at.z, seat, what };
    this.loot.push(l);
    this.tell({ e: 'loot', l: { ...l } });
  }
  /** Takes it up. What goes into which bag is known in the browser of whoever took it: it hears `taken`. */
  takes(h: Hero, id: number): boolean {
    const i = this.loot.findIndex((l) => l.id === id && l.seat === h.id);
    const l = this.loot[i];
    if (!this.auth || !l || h.down || Math.hypot(l.x - h.x, l.z - h.z) > 4 || Math.abs(l.y - h.y) > 3) return false;
    this.tell({ e: 'taken', id, by: h.id });
    this.loot.splice(i, 1);
    return true;
  }
  leave(id: number): void {
    const i = this.heroes.findIndex((h) => h.id === id);
    if (i >= 0) this.heroes.splice(i, 1);
  }

  spawn(kind: FoeKind, x: number, y: number, z: number, id = this.id()): Foe | null {
    if (!Number.isFinite(floorAt(this.place, x, z))) return null;
    const plan = FOES[kind];
    const real = kind !== 'dummy';
    const { heat } = this;
    const form = formOf(this);
    const max = plan.hp * (real ? this.terms.hp * heat.hp * form.hp : 1);
    const f: Foe = {
      ...body({ x, y, z, r: plan.r, h: plan.h, mass: plan.mass }),
      ox: x, oy: y, oz: z,
      id, kind, yaw: Math.PI / 2, hp: max, max, dmg: plan.dmg * this.terms.dmg * heat.dmg * form.dmg, speed: plan.speed * this.terms.speed * heat.speed * form.speed,
      act: real ? 'walk' : 'rest', t: 0, long: 0, mode: 0, tx: x, ty: y, tz: z, target: -1, elite: false, room: -1,
      hold: 0, burn: 0, burning: 0, ail: hale(), blind: 0, jar: 0, broken: 0, affix: null, pulse: 2.2, keeper: false, rest: 0.4, home: real ? null : { x, y, z }, still: 9, by: -1, gx: x, gz: z, gt: 0, side: 1, lx: x, lz: z, way: 0, hung: 0, met: [],
      guard: kind === 'lancer' ? 1 : 0, veil: 0, veiler: -1, haste: 0, raised: -1, n: 0, q: 0, k: 0, open: false, to: null,
    };
    this.foes.push(f);
    return f;
  }
  barrel(at: Spot, id = this.id()): Barrel {
    const b: Barrel = { ...body({ x: at.x, y: at.y, z: at.z, r: 0.42, h: 0.96, mass: 60 }), ox: at.x, oy: at.y, oz: at.z, id, fuse: -1, by: -1, home: { x: at.x, y: at.y, z: at.z } };
    this.barrels.push(b);
    return b;
  }

  /* ------------------------------------------------------------ one step */

  step(real: number, inputs: Partial<Record<number, Input>>): void {
    if (paused(this)) return;
    const dt = real * this.config.pace;
    this.time += dt;
    this.steps++;
    this.boon = gains(this.items);
    this.chains.begin();
    const before = this.news.length;
    this.wind = gust(this.place, this.time);
    for (const list of [this.heroes, this.foes, this.shots, this.barrels, this.drops]) for (const b of list) [b.ox, b.oy, b.oz] = [b.x, b.y, b.z];
    this.melt(dt);
    for (const h of this.heroes) if (!h.gone) this.drive(h, inputs[h.id], dt);
    if (this.auth) {
      this.counts();
      if ((this.scent -= dt) <= 0) {
        this.scent = 0.25;
        this.trail.spread(this.heroes.filter((h) => !h.down && !h.gone).map((h) => feetOf(this, h)));
      }
      for (const h of this.heroes) goesOn(this, h, dt);
      this.turning = this.foes.filter((f) => f.affix === 'repulsor' && f.act !== 'sleep' && f.hp > 0 && f.pulse > 3.9);
      for (const f of this.foes) if (f.act !== 'sleep' && f.hp > 0) this.live(f, dt);
      this.wake();
      this.meet();
      this.traps(dt);
      this.rules(dt);
    } else for (const f of this.foes) if (f.act !== 'sleep' && f.hp > 0) this.jostle(f);
    // Where barrels roll is told by the host.
    if (this.auth) for (const b of [...this.barrels]) this.roll(b, dt);
    rays(this, dt);
    works(this, dt);
    omens(this, dt);
    cursed(this, dt);
    if (this.mode === 'depths') {
      if (this.auth) evolve(this);
      this.course.step(dt);
    }
    this.fate.step(dt);
    for (const s of [...this.shots]) this.fly(s, dt);
    quarry(this, dt);
    this.lands(dt);
    this.gather(dt);
    this.chaos?.step(this, this.news.slice(before), dt);
    choosing(this, dt);
    for (const h of this.heroes) this.chains.keeps(h, dt);
    this.chains.run();
    if (this.auth) for (let i = this.foes.length - 1; i >= 0; i--) if (this.foes[i]!.hp <= 0) this.foes.splice(i, 1);
  }

  private steps = 0;
  /** How many steps there have been. */
  get beat(): number {
    return this.steps;
  }
  /** Who draws back for a blow from near, by whom it is meant for, and the living who are awake, by their kind. Counted once a step. */
  private readonly presses = new Map<number, number>();
  private readonly kins = new Map<FoeKind, Foe[]>();
  private counts(): void {
    this.presses.clear();
    this.kins.clear();
    for (const f of this.foes) {
      if (f.act === 'sleep' || f.hp <= 0) continue;
      if (f.act === 'wind') this.press(f, f.target);
      // Only those with a habit ask for their own kind.
      if (!HABITS[f.kind]) continue;
      const all = this.kins.get(f.kind);
      if (all) all.push(f);
      else this.kins.set(f.kind, [f]);
    }
  }
  press(f: Foe, seat: number): void {
    if (FOES[f.kind].blows[0]!.near < 5) this.presses.set(seat, this.crowding(seat) + 1);
  }
  crowding(seat: number): number {
    return this.presses.get(seat) ?? 0;
  }
  kin(kind: FoeKind): readonly Foe[] {
    return this.kins.get(kind) ?? [];
  }
  /** Where the common dead have fallen lately: somebody may call them back. */
  readonly graves: Spot[] = [];
  /** How much of a walk is left to somebody there: 1 all of it, less in a web, nothing between roots. */
  mired(b: Spot & { grounded: boolean }): number {
    let k = 1;
    for (const z of this.zones) {
      if ((z.kind !== 'web' && z.kind !== 'root') || (z.x - b.x) ** 2 + (z.z - b.z) ** 2 > z.r * z.r || Math.abs(z.y - b.y) > 0.9) continue;
      k = Math.min(k, z.kind === 'root' ? 0 : WEBBED);
    }
    return k;
  }

  private wind = { x: 0, z: 0, k: 0 };
  /** Those who turn shots away right now. */
  private turning: Foe[] = [];
  /** Whoever is in the air goes along with a gust. */
  private blown(b: Hero | Foe, dt: number): void {
    const { x, z, k } = this.wind;
    if (!k || b.grounded || b.mass > 1000 || b.sure) return;
    b.vx += x * k * 7 * dt;
    b.vz += z * k * 7 * dt;
  }

  /* ------------------------------------------------------------ heroes */

  private drive(h: Hero, inp: Input | undefined, dt: number): void {
    const { m } = h;
    for (const k of ['heavy', 'special'] as const) h.cool[k] = Math.max(0, h.cool[k] - dt);
    h.sparks = Math.min(SLOTS, h.sparks + (dt / SPARK) * (h.boon.own && h.cls === 'weaver' ? EMBER.loom : 1));
    h.shield = Math.max(0, h.shield - dt * 6);
    if (h.swift > 0) h.swift -= dt;
    h.rest = Math.max(0, h.rest - dt * h.boon.gift);
    if (h.gift > 0 && h.gift < 1000 && (h.gift = Math.max(0, h.gift - dt)) === 0) this.tell({ e: 'gift', by: h.id, on: false });
    if (h.heal > 0) {
      const n = Math.min(h.heal, h.max * 0.4 * dt);
      h.heal -= n;
      if (!h.down) h.hp = Math.min(h.max, h.hp + n);
    }
    if (h.down) {
      h.gift = 0;
      if (inp?.use && h.down > 1.5) h.begs = true;
      return this.lie(h, dt);
    }
    tick(m, dt, (h.swift > 0 ? 1.6 : 1) * h.boon.spring, MAX_CHARGES + h.boon.rolls);
    elapse(h, dt);
    if (h.local) pressed(m, inp);
    if (m.act) this.swing(h, dt);
    finishing(this, h, dt);
    // Somebody from another browser: where they are is told by it.
    if (!h.local) return;
    if (h.hold > 0) return void (h.hold -= dt);
    if (!m.finish) {
      if (inp) this.wish(h, inp, dt);
      else [h.wx, h.wz] = [0, 0];
    }
    if (climbing(h)) return;
    launches(this, h);

    this.blown(h, dt);
    const hits: Bump[] = [];
    step(this.place, h, dt, this.g, (e) => hits.push(e));
    if (!Number.isFinite(h.x + h.y + h.z)) this.back(h, h.safe);
    m.air = h.grounded ? 0 : m.air + dt;
    if (h.grounded) {
      footed(m);
      if (m.plunge !== null) comesDown(this, h, m.plunge);
    }
    for (const e of hits) {
      if (e.what === 'pit') this.drown(h);
      else if (e.what === 'land') {
        this.tell({ e: 'land', by: h.id, x: e.x, y: e.y, z: e.z, speed: e.speed });
        this.alight(h);
      }
      else if (e.speed > 9) {
        h.stun = 0.25;
        this.tell({ e: 'splat', x: e.x, y: e.y, z: e.z, nx: e.nx, nz: e.nz, speed: e.speed });
      } else h.stun = 0;
    }
    if (h.grounded && this.under(h) === FLOOR) {
      const c = floorAt(this.place, h.x + Math.sign(h.vx) * 0.8, h.z + Math.sign(h.vz) * 0.8);
      if (Math.abs(c - h.y) < 0.5) h.safe = { x: h.x, y: h.y, z: h.z };
    }
    this.vents(h, h.id);
  }

  /** Heroes in a leap, and what happens where they come down. */
  readonly dives = new Map<number, { s: Skill; b: Brew | null }>();
  alight(h: Hero): void {
    this.chains.landed(h);
    const dive = this.dives.get(h.id);
    if (!dive) return;
    this.dives.delete(h.id);
    h.thrown = 0;
    [h.vx, h.vz] = [0, 0];
    land(this, h, dive.s, dive.b);
  }

  private under(b: Spot): number {
    return kindAt(this.place, b.x, b.z);
  }

  private wish(h: Hero, inp: Input, dt: number): void {
    const { m } = h;
    h.aim = inp.aim;
    const len = Math.hypot(inp.x, inp.z);
    const [x, z] = len > 1 ? [inp.x / len, inp.z / len] : [inp.x, inp.z];
    const free = h.stun <= 0;

    if (inp.element && h.cls === 'weaver' && h.sparks >= 1) {
      // A fourth one pushes out the first.
      h.weave = [...h.weave, inp.element].slice(-SLOTS);
      h.sparks -= 1;
      this.tell({ e: 'spark', by: h.id, el: inp.element });
    }
    if (inp.flask !== null && h.flasks[inp.flask] >= 1) this.drink(h, inp.flask);
    // Both are decided by the host. A guest sends the wish along.
    if (inp.gift) give(this, h);
    // Somebody broken goes before whatever else one could lay a hand on.
    if (ends(this, h, inp)) return;
    if (inp.use) this.touch(h);

    parkour(this, h, inp, x, z, len);
    if (!plunges(this, h, inp) && free && !m.act && m.roll <= 0 && !m.climb && m.dash <= 0 && m.plunge === null) {
      const slot: Slot | null = inp.special && h.cool.special <= 0 ? 'special' : inp.heavy && h.cool.heavy <= 0 ? 'heavy' : inp.primary ? 'primary' : null;
      if (slot) this.begin(h, slot);
    }

    const fast = PLANS[h.cls].speed * pace(h) * (h.swift > 0 ? 1.3 : 1) * h.boon.speed * (h.path === 'windrunner' ? 1.08 : h.path === 'infernalist' && h.gift > 0 ? 1.12 : 1);
    h.sprinting = inp.sprint && len > 0.3 && !m.act && m.roll <= 0;
    if (carried(this, h, x, z, len, dt)) {
      if (m.roll > 0 || m.dash > 0 || m.slide > 0) this.turn(h, Math.atan2(m.dz, m.dx), dt, 24);
      return;
    }
    const doing = m.act && kit(h, m.act.slot).kind;
    const slow = (doing ? (doing === 'whirl' ? 0.95 : doing === 'beam' ? 0.72 : 0.42) : h.sprinting ? SPRINT : 1) * this.mired(h);
    [h.wx, h.wz] = [x * fast * slow, z * fast * slow];
    awayFromWall(h);
    if (m.act) this.turn(h, Math.atan2(h.aim.z - h.z, h.aim.x - h.x), dt, 22);
    else if (len > 0.1) this.turn(h, Math.atan2(z, x), dt, 14);
  }

  /** A gust carries a jump. */
  get lift(): number {
    return 1 + 0.09 * this.wind.k;
  }

  private turn(h: { yaw: number }, to: number, dt: number, fast: number): void {
    const d = Math.atan2(Math.sin(to - h.yaw), Math.cos(to - h.yaw));
    h.yaw += d * Math.min(1, dt * fast);
  }

  /** Starts a blow. For a hero from another browser that browser says when. */
  begin(h: Hero, slot: Slot, flow = h.local): void {
    const s = kit(h, slot);
    // For a guest the host has counted along.
    flow &&= h.m.flow > 0;
    h.m.act = { slot, t: 0, long: s.long, done: false, flow };
    h.m.slide = 0;
    if (flow) {
      h.m.flow = 0;
      this.tell({ e: 'flow', by: h.id, x: h.x, y: h.y, z: h.z });
    }
    h.swing++;
    if (slot !== 'primary') h.cool[slot] = s.cool * h.boon.cool + s.long / this.chains.haste(h);
    h.yaw = Math.atan2(h.aim.z - h.z, h.aim.x - h.x);
    if (s.lunge && h.grounded && h.local) {
      h.vx = Math.cos(h.yaw) * s.lunge;
      h.vz = Math.sin(h.yaw) * s.lunge;
      h.thrown = Math.max(h.thrown, 0.12);
    }
    this.tell({ e: 'act', by: h.id, slot, yaw: h.yaw, long: s.long });
  }

  private swing(h: Hero, dt: number): void {
    const a = h.m.act!;
    if (h.hold > 0) return;
    dt *= this.chains.haste(h);
    a.t += dt;
    const s = kit(h, a.slot);
    // A guest sees friends swing, and hears from the host what came of it.
    const mine = this.auth || h.local;
    if (!a.done && a.t >= s.at) {
      a.done = true;
      const b = a.slot === 'primary' ? null : brew(h.weave);
      if (b) h.weave = [];
      h.fed = 0;
      if (mine) this.strikes(h, s, a, b);
    } else if (mine && a.done && s.kind === 'whirl' && a.t < s.long - 0.1 && Math.floor(a.t / 0.18) !== Math.floor((a.t - dt) / 0.18)) this.strikes(h, s, a, null);
    if (a.t >= a.long) h.m.act = null;
  }

  /** Whose blow with the speed of a climb, a kick, a slide or a dash falls in this very moment. */
  private flowing = -1;
  private strikes(h: Hero, s: Skill, a: Act, b: Brew | null): void {
    this.flowing = a.flow ? h.id : -1;
    act(this, h, s, a.slot, b);
    if (a.slot !== 'primary') battered(this, h, s);
    this.flowing = -1;
  }

  drink(h: Hero, which: 0 | 1): void {
    if (which === 0 && h.hp >= h.max) return;
    h.flasks[which] -= 1;
    if (which === 0) h.heal += h.max * 0.45 * this.terms.heal * h.boon.heal * h.bought.heal;
    else {
      h.swift = 5;
      h.m.charges = Math.min(MAX_CHARGES + h.boon.rolls, h.m.charges + 1);
    }
    this.tell({ e: 'flask', by: h.id, which });
  }

  /** Stands there again, as if nothing had been. Inside rock the ground is at infinity, and the picture would go there, too. */
  private back(b: Hero | Foe, { x, y, z }: Spot): void {
    Object.assign(b, { x, y, z, vx: 0, vy: 0, vz: 0, wx: 0, wz: 0, grounded: true, thrown: 0, ox: x, oy: y, oz: z });
  }

  private drown(h: Hero): void {
    this.tell({ e: 'pit', x: h.x, y: h.y, z: h.z });
    this.back(h, h.safe);
    letGo(h);
    h.m.safe = 0;
    if (this.auth) this.wound(h, h.max * 0.16);
    h.m.safe = 1;
  }

  /** A hero from another browser has fallen into the fire. */
  fell(h: Hero): void {
    if (this.auth && !h.down) this.wound(h, h.max * 0.16);
  }

  hurt(h: Hero, n: number, dx: number, dz: number, push: number, up = 0, from?: Foe, el: Bane | undefined = baneOf(from?.kind)): boolean {
    if (h.m.safe > 0 || h.ward > 0 || h.down || h.gone || !this.auth) return false;
    n *= PLANS[h.cls].skin * (h.cls === 'warrior' && h.gift > 0 ? 0.45 : 1);
    n = this.chains.guarded(h, n, from, el);
    n = shared(this, h, n);
    // However long a run goes on: what it adds to a blow never takes more than so much at once.
    n = Math.min(n, Math.max(h.max * this.heat.cap, n / (this.terms.dmg * this.heat.dmg)));
    feed(h, 'taken', n / h.max);
    if (from) drinks(from, n);
    this.wound(h, n);
    if (push && !h.down) {
      const k = Math.min(2, this.config.knock);
      // Whoever wears plate does not feel the small ones.
      if (burdenOf(h).firm && push * k < FIRM && !(from && (from.elite || from.mass > 120))) return true;
      this.shoved(h, dx * push * k, up * k, dz * push * k);
    }
    return true;
  }
  /** Takes health from a hero without a blow. */
  bleed(h: Hero, n: number): void {
    if (this.auth && !h.down && n > 0) this.wound(h, n);
  }
  /** Pushes a hero, here or in the browser they are played in. */
  shoved(h: Hero, jx: number, jy: number, jz: number): void {
    if (h.local) {
      // Off the wall, or out of the air.
      if (staggers(h.m) && Math.hypot(jx, jz) / h.mass > 2.5) letGo(h);
      shove(h, jx, jy, jz);
    } else this.pushes.push({ id: h.id, jx, jy, jz });
  }
  /** Pushes for heroes who are played elsewhere. The line takes them along. */
  pushes: { id: number; jx: number; jy: number; jz: number }[] = [];

  private wound(h: Hero, n: number): void {
    if (this.mode === 'haven') n = Math.min(n, h.hp - 1);
    const soaked = Math.min(h.shield, n);
    h.shield -= soaked;
    h.hp -= n - soaked;
    this.tell({ e: 'hurt', id: h.id, n: Math.round(n), x: h.x, z: h.z });
    this.chains.bled(h);
    if (h.hp > 0 || this.chains.saves(h)) return;
    Object.assign(h, { hp: 0, down: 0.001, raise: 0, begs: false, wx: 0, wz: 0, heal: 0 });
    h.m = moves();
    this.tell({ e: 'fall', id: h.id });
  }

  private lie(h: Hero, dt: number): void {
    // The host counts on; everybody else only sees how far it is.
    if (!this.auth) h.down += dt;
    if (h.local && (Math.hypot(h.vx, h.vz) > 0.1 || !h.grounded)) step(this.place, h, dt, this.g);
    if (!this.auth || this.phase === 'lost') return;
    const hands = helpers(h, this.heroes);
    const what = waits(h, hands, this.heroes.some((o) => !o.down && !o.gone), this.portals, dt);
    if (what === 'over') this.finish(false);
    else if (what === 'raised') this.raised(h);
    else if (what === 'life') {
      this.portals--;
      this.rise(h);
    }
  }
  /** Raised by a friend: up again where they lay. */
  private raised(h: Hero): void {
    const by = this.heroes.find((o) => helpers(h, [o]).length);
    Object.assign(h, { vx: 0, vy: 0, vz: 0, thrown: 0, stun: 0, down: 0, raise: 0, begs: false, hp: Math.round(h.max * HALE), shield: 0 });
    h.m = moves();
    h.m.safe = 2;
    this.tell({ e: 'wake', id: h.id, by: by?.id ?? -1 });
  }
  /** Up again, where it was quiet last. */
  rise(h: Hero): void {
    const at = this.phase === 'boss' && !this.inSanctum(h.camp) ? this.sanctumDoor() : h.camp;
    Object.assign(h, { ...at, ox: at.x, oy: at.y, oz: at.z, vx: 0, vy: 0, vz: 0, grounded: true, thrown: 0, stun: 0, down: 0, raise: 0, begs: false, hp: h.max, shield: 0 });
    h.m = moves();
    h.m.safe = 2;
    if (!h.local) this.brought.push({ id: h.id, x: at.x, y: at.y, z: at.z });
    this.tell({ e: 'wake', id: h.id, by: -1 });
  }

  /* ------------------------------------------------------------ what hits and what is hit */

  /** Everybody whose body reaches into a circle on the ground. */
  near(x: number, z: number, r: number): Foe[] {
    const out: Foe[] = [];
    for (const f of this.foes) {
      const reach = r + f.r;
      const dx = f.x - x;
      const dz = f.z - z;
      if (dx < reach && dx > -reach && dx * dx + dz * dz < reach * reach && f.hp > 0 && f.act !== 'dive') out.push(f);
    }
    return out;
  }

  harm(f: Foe, n: number, by: Hero | null, o: Harm): void {
    if (f.hp <= 0 || !this.auth || o.but === f.id || (f.act === 'dive' && n < 1e9)) return;
    const base = n;
    const shell = HABITS[f.kind]?.shell && o.how !== 'burn' && o.how !== 'splat' && o.how !== 'bowl' && n < 1e9 ? this.shell(f, by, o) : 1;
    if (shell < 1) o = { ...o, push: (o.push ?? 0) * 0.3, up: (o.up ?? 0) * 0.3, stun: 0, det: false };
    const boon = by?.boon ?? this.boon;
    // A guard has what lies in the satchel only in the hands of somebody who has learned it.
    const bare = !by || (o.tool && by.path !== 'swarm');
    const flow = !!by && !o.tool && (!!o.flow || this.flowing === by.id || (!!o.soft && !o.chain && by.ray > 0 && !!by.m.act?.flow));
    let how = o.how ?? 'hit';
    if (how === 'hit' && by) {
      n *= this.power * (0.92 + this.rnd() * 0.16) * (o.tool ? (bare ? 1 : boon.dmg) : this.might(by));
      const luck = this.rnd() < 0.09 + (bare ? 0 : boon.crit);
      if (luck || flow || (by.path === 'striker' && !by.grounded && !o.tool)) {
        n *= 1.75 * (bare ? 1 : boon.keen);
        how = 'crit';
      }
    } else if (how !== 'burn') n *= this.power * (how === 'splat' && by ? boon.wall : 1);
    n *= shell;
    // A blow into the back, or into the belly.
    if (shell > 1 && how === 'hit') how = 'crit';
    n *= frail(f.ail) * (f.broken > 0 ? BROKEN_HARM : 1) * this.chains.against(f, by) * this.fate.against(f, by, o);
    n = this.fate.spares(f, n);
    if (o.exact) n = base;
    if (f.act === 'sleep') this.rouse(f);
    f.still = 0;
    if (by) {
      f.by = by.id;
      by.dealt += Math.min(n, f.hp);
    }
    const was = f.hp / f.max;
    const soaked = Math.min(f.veil, n);
    f.veil -= soaked;
    f.hp -= n - soaked;
    if (f.kind === 'dummy') this.count(n);
    if (o.chain) this.chains.counts(f, n, by, how);
    else this.tell({ e: 'hit', x: f.x, y: f.y + f.h * 0.75, z: f.z, n: base >= 1e9 ? LIMITS.told + 1 : Math.min(LIMITS.told, Math.max(1, Math.round(n))), by: by?.id ?? -1, how, id: f.id });
    const goes = !!o.det && primed(f.ail);
    const cold = f.ail.chilled > 0;
    this.lays(f, base, o, bare ? undefined : boon);
    if (by && how !== 'burn') {
      if (!o.soft && !o.tool && !o.chain) feed(by, o.heavy ? 'heavy' : 'hit');
      this.jar(f, (o.jar ?? (o.soft ? 1.5 : jarOf(!!o.heavy))) * (bare ? 1 : boon.jar) * (o.chain ? 0.4 : 1));
      if (!bare && how !== 'splat' && how !== 'bowl') this.chains.struck(f, by, base, o, cold, how === 'crit');
    }
    if (o.stun) {
      f.stun = Math.max(f.stun, o.stun * (isBoss(f.kind) ? 0.25 : 1));
      this.stagger(f);
    }
    if (o.push || o.up) {
      const k = this.config.knock * (bare ? 1 : boon.push) * (flow ? FLOW_PUSH : 1);
      shove(f, (o.dx ?? 0) * (o.push ?? 0) * k, (o.up ?? 0) * k, (o.dz ?? 0) * (o.push ?? 0) * k);
      // A push that moves somebody breaks off their blow.
      if (((o.push ?? 0) * k) / f.mass > 4) this.stagger(f);
    }
    if (o.heavy) {
      f.hold = 0.045;
      if (by?.local && !o.chain) by.hold = Math.max(by.hold, 0.035);
    }
    if (f.hp <= 0) this.die(f, by, o);
    else if (isBoss(f.kind)) for (const [i, at] of [0.67, 0.34].entries()) if (was >= at && f.hp / f.max < at) this.tell({ e: 'boss', phase: i + 2 });
    if (goes) burst(this, f, by, base);
  }
  /** What is left of a blow that has to pass a shield or a shell. It depends on where it comes from. */
  private shell(f: Foe, by: Hero | null, o: Harm): number {
    const [x, z] = o.dx || o.dz ? [-(o.dx ?? 0), -(o.dz ?? 0)] : by ? [by.x - f.x, by.z - f.z] : [0, 0];
    if (!x && !z) return 1;
    const off = Math.atan2(z, x) - f.yaw;
    const before = f.guard;
    const k = HABITS[f.kind]!.shell!(f, Math.abs(Math.atan2(Math.sin(off), Math.cos(off))), o);
    const down = before > 0 && f.guard <= 0;
    if (k < 1 && (!o.soft || down)) {
      const l = Math.hypot(x, z);
      this.tell({ e: 'block', id: f.id, x: f.x + (x / l) * (f.r + 0.15), y: f.y + f.h * 0.6, z: f.z + (z / l) * (f.r + 0.15), dx: x / l, dz: z / l, down });
    }
    if (down) {
      this.stagger(f);
      opened(f);
    }
    return k;
  }
  /** What stays on somebody after a blow. */
  lays(f: Foe, n: number, o: Harm, g?: Gain): void {
    const long = g?.last ?? 1;
    // In the rain it takes as well, but not for long.
    const hiss = o.burn ? this.fate.hisses(f) : 0;
    if (o.burn && (f.ail.wet <= 0 || hiss)) {
      f.burn = Math.max(f.burn, o.burn * (g?.fire ?? 1));
      f.burning = 4 * (hiss || 1);
    }
    if (o.wet) {
      prime(f.ail, 'wet', o.wet);
      f.burning = 0;
    }
    if (o.oil) prime(f.ail, 'oiled', o.oil * long);
    if (o.chill) prime(f.ail, 'chilled', o.chill * long);
    if (o.ail) prime(f.ail, o.ail, (o.lasts ?? 4) * long, o.ail === 'bleeding' ? n * 0.22 * this.power : 0);
  }
  /** Lightning from one to the next. */
  leaps(from: Foe, jumps: number, dmg: number, by: Hero, o: Harm = { how: 'burn', stun: 0.1 }): void {
    if (!this.auth) return;
    const met = new Set([from.id]);
    const pts: Spot[] = [{ x: from.x, y: from.y + from.h * 0.6, z: from.z }];
    let at: Spot = from;
    for (let i = 0; i < jumps; i++) {
      const next = this.nearest(at, 6, (f) => !met.has(f.id));
      if (!next) break;
      met.add(next.id);
      pts.push({ x: next.x, y: next.y + next.h * 0.6, z: next.z });
      this.harm(next, dmg, by, { ...o, el: 'storm' });
      at = next;
    }
    if (pts.length > 1) this.tell({ e: 'chain', pts, by: by.id });
  }
  nearest(at: Spot, r: number, ok: (f: Foe) => boolean): Foe | null {
    let [best, far] = [null as Foe | null, Infinity];
    for (const f of this.near(at.x, at.z, r)) {
      const d = (f.x - at.x) ** 2 + (f.z - at.z) ** 2;
      if (d < far && Math.abs(f.y - at.y) < 4 && ok(f)) [best, far] = [f, d];
    }
    return best;
  }
  /** Fills the stagger of somebody big. */
  jar(f: Foe, n: number): void {
    if (this.auth) jar(this, f, n);
  }
  gain(h: Hero, n: number): void {
    h.gauge = Math.min(1, h.gauge + n);
  }
  /** Drags everybody around towards a point. */
  pull(at: Spot, r: number, v: number, seconds: number, k = 1): void {
    if (!this.auth) return;
    for (const f of this.near(at.x, at.z, r)) {
      if (isBoss(f.kind) || Math.abs(f.y - at.y) > 3) continue;
      const [dx, dz] = [at.x - f.x, at.z - f.z];
      const d = Math.hypot(dx, dz);
      if (d < 0.35) continue;
      const fast = Math.min(v, d * 6);
      if (f.mass > 200) {
        this.nudge(f, (dx / d) * fast * 0.004, (dz / d) * fast * 0.004);
        continue;
      }
      if (f.act === 'sleep') this.rouse(f);
      f.vx += ((dx / d) * fast - f.vx) * k;
      f.vz += ((dz / d) * fast - f.vz) * k;
      f.thrown = Math.max(f.thrown, seconds);
    }
  }

  private stagger(f: Foe): void {
    if (f.act === 'dash' && HABITS[f.kind]?.steady) return;
    if (f.broken <= 0 && (f.act === 'wind' || f.act === 'dash' || f.act === 'hit')) Object.assign(f, { act: 'walk', t: 0, rest: 0.6 });
  }

  count(n: number): void {
    const { meter, time } = this;
    if (time - meter.last > 3) Object.assign(meter, { sum: 0, from: time });
    meter.sum += n;
    meter.last = time;
    meter.dps = meter.sum / Math.max(1, time - meter.from);
  }

  private die(f: Foe, by: Hero | null, o: Harm): void {
    const { chain } = o;
    // Somebody who was called back leaves nothing behind a second time.
    const twice = f.raised >= 0;
    f.hp = 0;
    this.chains.tells(f);
    this.tell({ e: 'die', id: f.id, kind: f.kind, x: f.x, y: f.y, z: f.z, yaw: f.yaw, vx: f.vx, vy: f.vy, vz: f.vz, elite: f.elite, by: by?.id ?? f.by });
    const killer = by ?? this.hero(f.by);
    if (killer) {
      this.credit(killer, f.kind, twice);
      passesOn(this, f, killer);
      this.chains.fallen(f, killer, chain);
    }
    lastWord(this, f);
    HABITS[f.kind]?.dies?.(this, f, killer ?? null, o);
    if (!twice && !isBoss(f.kind) && f.grounded && f.mass < 120) this.graves.push({ x: f.x, y: f.y, z: f.z });
    if (this.graves.length > GRAVES) this.graves.shift();
    this.mourn(f.kind);
    this.course.fell(f);
    if (twice) return;
    this.learn(FOES[f.kind].xp * (f.keeper ? 3 : 1));
    souls(this, f);
    spoils(this, f);
    const rich = this.config.drops * (f.elite || isBoss(f.kind) ? 6 : 1);
    if (this.rnd() < 0.07 * rich) this.drop('globe', 1, f);
    if (this.rnd() < 0.16 * rich) this.drop('ash', Math.ceil((1 + this.rnd() * 2) * this.rich * (f.elite ? 3 : 1)), f);
    if (f.elite && this.rnd() < 0.35 * this.config.drops * this.rich) this.drop('stone', Math.min(10, this.terms.order.tier + (this.rnd() < 0.3 ? 1 : 0)), f);
    if (f.keeper) {
      this.drop('chest', 2, f.home ?? f);
      this.raise(f.home ?? f);
    }
    // While another one of them stands it is not over.
    if (!isBoss(f.kind) || this.foes.some((o) => o !== f && o.hp > 0 && isBoss(o.kind))) return;
    for (const o of this.foes) if (o !== f && o.act !== 'sleep' && o.hp > 0) this.harm(o, 1e9, null, { how: 'burn' });
    this.drop('stone', Math.min(10, this.terms.order.tier + 1), f);
    this.drop('ash', Math.round(14 * this.rich * this.config.drops), f);
    this.drop('chest', 3, f);
    this.course.mastered(f);
  }

  /** Flasks fill up from the dead and from what is smashed, and from nothing else. */
  credit(h: Hero, kind: FoeKind, twice = false): void {
    h.kills++;
    if (!twice) this.fill(h, isBoss(kind) || kind === 'knight' ? 1 : HEAVY.has(kind) ? 0.4 : 0.09);
    if (h.boon.leech && !h.down) h.hp = Math.min(h.max, h.hp + h.max * h.boon.leech);
    this.chains.drums(h);
    slain(h);
  }
  fill(h: Hero, n: number): void {
    for (const i of [0, 1] as const) h.flasks[i] = Math.min(FLASKS[i] + h.bought.flasks[i] + (i ? 0 : h.boon.flasks), h.flasks[i] + n * (i ? 0.7 : 1) * h.boon.brew);
  }

  /** The stone with the two ways comes up. Once, and only when somebody has not chosen yet. */
  private raise(at: Spot): void {
    if (this.altar || this.heroes.every((h) => h.path)) return;
    this.altar = { x: at.x, y: at.y, z: at.z };
    this.tell({ e: 'altar', ...this.altar });
  }
  /** One of the two ways of the own class, for the rest of the run. In the sanctuary one can try them. */
  choosePath(h: Hero, path: PathId): boolean {
    if (PATHS[path] !== h.cls || h.down) return false;
    const free = this.mode === 'haven';
    if (!free && (h.path || !this.altar || Math.hypot(this.altar.x - h.x, this.altar.z - h.z) > 4 || Math.abs(this.altar.y - h.y) > 2)) return false;
    Object.assign(h, { path, gift: 0, ray: 0 });
    this.tell({ e: 'path', by: h.id, path });
    return true;
  }

  /** The health somebody has at this level, with everything that was found. */
  private full(h: Hero): number {
    return Math.min(LIMITS.health, Math.max(1, Math.round((PLANS[h.cls].hp / this.config.glass) * (this.sealed('glass') ? GLASS.hp : 1) * h.bought.hp * (1 + 0.07 * (this.level - 1)) * h.boon.hp)));
  }
  grow(share: number): void {
    for (const h of this.heroes) {
      const max = this.full(h);
      if (!h.down) h.hp = Math.min(max, h.hp + (max - h.max) + max * share);
      h.max = max;
    }
  }
  learn(n: number): void {
    this.xp += n;
    while (this.xp >= XP(this.level)) {
      this.xp -= XP(this.level);
      this.level++;
      this.grow(0.25);
      this.tell({ e: 'level', n: this.level });
      leveled(this, this.level);
    }
    if (this.level < PATH_LEVEL || this.altar || this.mode === 'haven') return;
    // Beside whoever is still on their feet.
    const h = this.heroes.find((o) => !o.down && !o.gone);
    if (!h) return;
    for (let i = 0; i < 12; i++) {
      const [x, z] = [h.x + Math.cos(i * 0.52) * 3.2, h.z + Math.sin(i * 0.52) * 3.2];
      const y = floorAt(this.place, x, z);
      if (Math.abs(y - h.y) < 0.8 && this.under({ x, y, z }) === FLOOR && openAt(this.place, x, y + 0.8, z, 0.6)) return this.raise({ x, y, z });
    }
    this.raise(h.safe);
  }
  /** What a guest was told about it. */
  shareSeen = 0;
  get share(): number {
    return this.auth ? this.xp / XP(this.level) : this.shareSeen;
  }

  drop(kind: Drop['kind'], n: number, at: Spot): void {
    const a = this.rnd() * 6.28;
    const far = kind === 'chest' ? 0.01 : 0.9;
    let [x, z] = [at.x + Math.cos(a) * far, at.z + Math.sin(a) * far];
    if (this.under({ x, y: 0, z }) !== FLOOR || !openAt(this.place, x, at.y + 1, z, 0.3)) [x, z] = [at.x, at.z];
    const d: Drop = { id: this.id(), kind, n, x, y: at.y + 0.8, z, ox: x, oy: at.y + 0.8, oz: z, vy: 5, t: 0 };
    this.drops.push(d);
    this.tell({ e: 'drop', d: { ...d } });
  }

  /** Something goes up: everybody around is hurt and thrown away from it. */
  blast(at: Spot, r: number, dmg: number, push: number, up: number, how: Extract<News, { e: 'boom' }>['how'], by: Hero | null, more: Harm = {}): void {
    if (!this.auth) return;
    if (!more.quiet) this.tell({ e: 'boom', x: at.x, y: at.y, z: at.z, r, how, by: by?.id ?? -1 });
    for (const f of this.near(at.x, at.z, r)) {
      if (f.y > at.y + r * 0.8 || f.y + f.h < at.y - r * 0.8) continue;
      const d = Math.hypot(f.x - at.x, f.z - at.z) || 0.01;
      const k = 1 - 0.45 * Math.min(1, d / r);
      this.harm(f, dmg * k, by, { ...more, dx: (f.x - at.x) / d, dz: (f.z - at.z) / d, push: push * k, up: up * k, heavy: true, el: more.el ?? (how === 'storm' ? 'storm' : how === 'cold' ? 'frost' : how === 'fire' || how === 'oil' ? 'fire' : undefined) });
    }
    for (const b of this.barrels) {
      const d = Math.hypot(b.x - at.x, b.z - at.z);
      if (d > r + b.r || Math.abs(b.y - at.y) > r) continue;
      if (how === 'fire' || how === 'oil' || how === 'storm') this.light(b, 0.12, by?.id ?? -1);
      else if (push) this.kick(b, (b.x - at.x) / (d || 1), (b.z - at.z) / (d || 1), push * 0.7, by?.id ?? -1);
    }
    this.smash(at.x, at.y, at.z, r, by);
    this.chip(at, r, dmg, by);
    // What only pushes, or tickles, brings no wall down.
    if (dmg >= 20) jolted(this, at, r * 0.8, by?.id ?? -1);
  }
  chip(at: Spot, r: number, n: number, by: Hero | null): void {
    if (this.auth && this.works.length) chip(this, at, r, n, by);
  }
  /** A ring out of a wall that somebody was thrown into. */
  private quake(at: Spot, by: Hero, but: number): void {
    this.blast(at, 4.4, 32 * (1 + WAY.aftershock * by.boon.way), 560, 280, 'slam', by, { but });
  }
  /** Urns, crates and pods break from anything. */
  smash(x: number, y: number, z: number, r: number, by: Hero | null = null): void {
    if (!this.auth) return;
    this.place.pods.forEach((q, i) => {
      if (!this.pods[i] || Math.hypot(q.x - x, q.z - z) > r + 0.6 || Math.abs(q.y - y) > 2.4) return;
      this.pods[i] = false;
      this.tell({ e: 'pod', i });
      this.zone(q, 'spore', 3, 6, 8, 0, by?.id ?? -1);
    });
    this.place.urns.forEach((u, i) => {
      if (!this.urns[i] || Math.hypot(u.x - x, u.z - z) > r + 0.3 || Math.abs(u.y - y) > 2.4) return;
      this.urns[i] = false;
      this.tell({ e: 'urn', i, by: by?.id ?? -1 });
      if (by && !by.down) this.fill(by, 0.06);
      if (u.look === 'amphora') ground(this, 'oil', u, 1.9, by);
      if (this.rnd() < 0.14 * this.config.drops) this.drop('ash', Math.ceil(this.rich), u);
      else if (this.rnd() < 0.06 * this.config.drops) this.drop('globe', 1, u);
    });
  }

  /* ------------------------------------------------------------ barrels */

  kick(b: Barrel, dx: number, dz: number, push: number, by: number): void {
    shove(b, dx * push * this.config.knock, 0.25 * push * this.config.knock, dz * push * this.config.knock);
    this.light(b, 1.1, by);
  }
  light(b: Barrel, fuse: number, by: number): void {
    if (b.fuse < 0 || fuse < b.fuse) b.fuse = fuse;
    b.by = by;
  }
  private roll(b: Barrel, dt: number): void {
    let hit = false;
    if (Math.abs(b.vx) + Math.abs(b.vz) + Math.abs(b.vy) > 0.05 || !b.grounded) step(this.place, b, dt, this.g, (e) => (hit ||= e.what !== 'land'));
    if (b.fuse < 0 && !hit) return;
    b.fuse -= dt;
    if (!this.auth || (b.fuse > 0 && !hit)) return;
    this.barrels.splice(this.barrels.indexOf(b), 1);
    this.tell({ e: 'keg', id: b.id, x: b.x, y: b.y, z: b.z, on: false });
    const by = this.hero(b.by) ?? null;
    this.blast({ x: b.x, y: b.y + 0.5, z: b.z }, 4.2, 70 * this.terms.dmg, 640, 330, 'oil', by, { burn: 6 });
    for (const h of this.heroes) {
      const d = Math.hypot(h.x - b.x, h.z - b.z);
      if (d < 4 && Math.abs(h.y - b.y) < 3) this.hurt(h, 26 * (1 - d / 6), (h.x - b.x) / (d || 1), (h.z - b.z) / (d || 1), 420, 240, undefined, 'fire');
    }
    this.zone({ x: b.x, y: b.y, z: b.z }, 'fire', 2.2, 3.5, 14, 0, b.by);
    ground(this, 'fire', b, 2.4, by);
    // In the sanctuary there is always another one.
    if (this.mode === 'haven') this.later.push({ t: 4, run: () => this.tell({ e: 'keg', id: this.barrel(b.home).id, ...b.home, on: true }) });
  }
  private readonly later: { t: number; run: () => void }[] = [];
  /** Does something a little later. */
  after(t: number, run: () => void): void {
    this.later.push({ t, run });
  }

  /* ------------------------------------------------------------ what flies */

  shoot(s: Omit<Shot, 'id' | 'ox' | 'oy' | 'oz' | 'met' | 'ghost'>): Shot {
    const shot: Shot = { ...s, id: this.id(), ox: s.x, oy: s.y, oz: s.z, met: [], ghost: !this.auth };
    if (s.by >= 0 && this.flowing === s.by) shot.sure = true;
    if (this.shots.length >= MOST_SHOTS) this.shots.shift();
    this.shots.push(shot);
    this.tell({ e: 'shot', s: { ...shot, met: [] } });
    return shot;
  }
  private fly(s: Shot, real: number): void {
    const dt = real * this.thick(s);
    s.life -= dt;
    if (this.wind.k && s.r < 0.3 && s.fall === 0) {
      s.vx += this.wind.x * this.wind.k * 6 * dt;
      s.vz += this.wind.z * this.wind.k * 6 * dt;
    }
    if (s.by >= 0 && this.turning.length) this.turned(s);
    const n = Math.max(1, Math.ceil((Math.hypot(s.vx, s.vy, s.vz) * dt) / 0.35));
    for (let i = 0; i < n; i++) {
      const d = dt / n;
      if (s.home !== -1) this.steer(s, d);
      const [x, y, z] = [s.x, s.y, s.z];
      s.x += s.vx * d;
      s.y += s.vy * d - 0.5 * this.g * s.fall * d * d;
      s.z += s.vz * d;
      s.vy -= this.g * s.fall * d;
      pierced(this, x, y, z, s.x, s.y, s.z, s.by);
      if (this.strike(s)) return;
      if (s.life > 0 && openAt(this.place, s.x, s.y, s.z)) continue;
      if (s.life <= 0 || s.bounce <= 0) return this.spend(s, s.life > 0);
      const hit = { x: s.x, y: s.y, z: s.z };
      [s.x, s.y, s.z] = [x, y, z];
      this.bounces(s, hit);
    }
  }
  /** Off a wall, a trunk or the front of a house, and on towards whoever stands on that side. */
  private bounces(s: Shot, hit: Spot): void {
    const { place } = this;
    s.bounce--;
    s.life = Math.max(s.life, 0.55);
    s.met = [];
    const post = place.posts.find((q) => hit.y < q.y && (hit.x - q.x) ** 2 + (hit.z - q.z) ** 2 < q.r * q.r);
    if (post) {
      const [nx, nz] = [s.x - post.x, s.z - post.z];
      const n = Math.hypot(nx, nz) || 1;
      const k = (2 * (s.vx * nx + s.vz * nz)) / (n * n);
      s.vx -= k * nx;
      s.vz -= k * nz;
    } else {
      const [ax, ay, az] = [openAt(place, hit.x, s.y, s.z), openAt(place, s.x, hit.y, s.z), openAt(place, s.x, s.y, hit.z)];
      if (!ax) s.vx = -s.vx;
      if (!ay) s.vy = -s.vy;
      if (!az) s.vz = -s.vz;
      if (ax && ay && az) [s.vx, s.vz] = [-s.vx, -s.vz];
    }
    const v = Math.hypot(s.vx, s.vy, s.vz) || 1;
    let [best, off] = [null as Foe | null, 0.62];
    for (const f of this.near(s.x, s.z, 17)) {
      const [dx, dy, dz] = [f.x - s.x, f.y + f.h * 0.6 - s.y, f.z - s.z];
      const d = Math.hypot(dx, dy, dz) || 1;
      const a = Math.acos(Math.max(-1, Math.min(1, (dx * s.vx + dy * s.vy + dz * s.vz) / (d * v))));
      if (a < off && sees(place, s.x, s.y, s.z, f.x, f.y + f.h * 0.6, f.z)) [best, off] = [f, a];
    }
    if (best) {
      const [dx, dy, dz] = [best.x - s.x, best.y + best.h * 0.6 - s.y, best.z - s.z];
      const d = Math.hypot(dx, dy, dz) || 1;
      [s.vx, s.vy, s.vz] = [(dx / d) * v, (dy / d) * v, (dz / d) * v];
    }
    // Those of others are told of by the host.
    if (this.auth || s.id >= OWN) this.tell({ e: 'bounce', id: s.id, by: s.by, x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz });
  }
  /** How fast time goes for a shot: in a field of a gravimancer those of the dead hang almost still. */
  private thick(s: Shot): number {
    if (s.by >= 0) return 1;
    for (const z of this.zones) if (z.kind === 'stasis' && (z.x - s.x) ** 2 + (z.y + 1 - s.y) ** 2 + (z.z - s.z) ** 2 < z.r * z.r) return z.more ? 0.002 : 0.07;
    return 1;
  }
  /** Around a repulsor shots go aside. */
  private turned(s: Shot): void {
    for (const f of this.turning) {
      const [dx, dy, dz] = [s.x - f.x, s.y - f.y - f.h * 0.5, s.z - f.z];
      const d = Math.hypot(dx, dy, dz) || 0.01;
      if (d > REPEL || s.vx * dx + s.vz * dz > 0) continue;
      const v = Math.hypot(s.vx, s.vy, s.vz);
      [s.vx, s.vy, s.vz] = [(dx / d) * v, Math.max(0.1, dy / d) * v, (dz / d) * v];
      s.home = -1;
      this.tell({ e: 'bounce', id: s.id, by: s.by, x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz });
      return;
    }
  }
  private steer(s: Shot, dt: number): void {
    const v = Math.hypot(s.vx, s.vy, s.vz) || 1;
    let to: { x: number; y: number; z: number; h: number } | null | undefined;
    if (s.by < 0) {
      const h = this.hero(s.home);
      to = h && !h.down ? h : null;
    } else {
      const old = s.home >= 0 ? this.foes.find((f) => f.id === s.home && f.hp > 0) : undefined;
      // It looks ahead for the nearest one, and keeps to them.
      to = old ?? this.nearest(s, 11, (f) => f.act !== 'sleep' && !s.met.includes(f.id) && (f.x - s.x) * s.vx + (f.z - s.z) * s.vz > -0.2 * v);
      s.home = to && 'id' in to ? (to as Foe).id : SEEKS;
    }
    if (!to) return;
    const [dx, dy, dz] = [to.x - s.x, to.y + to.h * 0.55 - s.y, to.z - s.z];
    const len = Math.hypot(dx, dy, dz) || 1;
    const k = Math.min(1, dt * (s.by < 0 ? 1.7 : 7));
    s.vx += ((dx / len) * v - s.vx) * k;
    s.vy += ((dy / len) * v - s.vy) * k;
    s.vz += ((dz / len) * v - s.vz) * k;
  }
  /** Whoever it meets. True when that is the end of it. */
  private strike(s: Shot): boolean {
    if (s.by < 0) {
      // What a rock does stands on the ground already: it only comes down there.
      if (s.look === 'rock') return false;
      for (const h of this.heroes) {
        if (h.down || h.gone || s.met.includes(h.id) || (h.x - s.x) ** 2 + (h.z - s.z) ** 2 > (h.r + s.r) ** 2 || s.y < h.y - 0.1 || s.y > h.y + h.h + 0.1) continue;
        if (h.m.safe > 0) {
          // It has passed over them, and does not turn around.
          s.met.push(h.id);
          continue;
        }
        const v = Math.hypot(s.vx, s.vz) || 1;
        if (!s.ghost) this.hurt(h, s.dmg, s.vx / v, s.vz / v, s.push, s.up, undefined, baneOfShot(s.look));
        this.spend(s, true);
        return true;
      }
      return false;
    }
    const by = this.hero(s.by) ?? null;
    // A trap on its way to the ground passes over heads.
    if (s.look === 'snare' || s.look === 'spray') return false;
    for (const f of this.foes) {
      if (f.hp <= 0 || f.act === 'dive' || s.met.includes(f.id) || (f.x - s.x) ** 2 + (f.z - s.z) ** 2 > (f.r + s.r + 0.1) ** 2 || s.y < f.y - 0.15 || s.y > f.y + f.h + 0.2) continue;
      if (s.blast) {
        this.spend(s, true);
        return true;
      }
      s.met.push(f.id);
      if (!s.ghost) {
        const v = Math.hypot(s.vx, s.vz) || 1;
        const b = s.brew;
        this.harm(f, s.dmg * (b?.dmg ?? 1), by, { dx: s.vx / v, dz: s.vz / v, push: s.push * (b?.push ?? 1), up: s.up + (b?.up ?? 0), heavy: s.heavy, burn: b?.burn ?? 0, chill: b?.chill ?? 0, wet: b?.wet ?? 0, oil: b?.oil ?? 0, stun: b?.stun ?? 0, ail: s.ail ?? undefined, lasts: 4, det: s.det, tool: s.tool, flow: s.sure, chain: this.chains.behind(s) });
        if (b && s.met.length === 1) this.flare(f, b, by, s.dmg);
      }
      if (s.met.length > s.pierce) {
        this.spend(s, false);
        return true;
      }
    }
    for (const b of this.barrels) {
      if ((b.x - s.x) ** 2 + (b.z - s.z) ** 2 > (b.r + s.r) ** 2 || s.y > b.y + b.h + 0.1 || s.y < b.y - 0.2) continue;
      if (this.auth) this.light(b, s.look === 'knife' || s.look === 'arrow' || s.look === 'slug' ? 0.5 : 0.05, s.by);
      this.spend(s, true);
      return true;
    }
    this.smash(s.x, s.y - 0.4, s.z, s.r, by);
    return false;
  }
  private spend(s: Shot, boom: boolean): void {
    const i = this.shots.indexOf(s);
    if (i >= 0) this.shots.splice(i, 1);
    // The end of a shot from elsewhere is told by the host.
    if (!this.auth && s.id < OWN) return;
    this.tell({ e: 'gone', id: s.id, by: s.by, x: s.x, y: s.y, z: s.z });
    if (this.auth && s.by < 0) lands(this, s, boom);
    if (this.auth && boom) {
      const h = this.hero(s.by) ?? null;
      const f = floorAt(this.place, s.ox, s.oz);
      if (h && (s.look === 'snare' || s.look === 'spray') && Number.isFinite(f)) snare(this, h, { x: s.ox, y: f, z: s.oz }, s.brew);
      // Cold arrows that end in water.
      else if (s.ail === 'chilled' && waterAt(this.place, s.ox, f, s.oz)) ground(this, 'frost', { x: s.ox, y: f, z: s.oz }, 1.1, h, 0.5);
      else this.chip(s, 0.4, s.dmg, h);
    }
    if (!boom || !s.blast) return;
    // On the ground, and not a step inside of it.
    const f = floorAt(this.place, s.x, s.z);
    const at = { x: Number.isFinite(f) ? s.x : s.ox, y: Number.isFinite(f) ? Math.max(s.y, f + 0.1) : s.y, z: Number.isFinite(f) ? s.z : s.oz };
    const by = this.hero(s.by) ?? null;
    if (!this.auth) return void (by?.local && this.ride(by, at, s.blast, s.push));
    const b = s.brew;
    const more: Harm = { burn: b?.burn ?? 0, chill: b?.chill ?? 0, wet: b?.wet ?? 0, oil: b?.oil ?? 0, stun: b?.stun ?? 0, ail: s.ail ?? undefined, det: s.det, flow: s.sure };
    this.blast(at, s.blast, s.dmg * (b?.dmg ?? 1), s.push * (b?.push ?? 1), s.up + (b?.up ?? 0), s.look === 'orb' || s.look === 'shard' ? 'cold' : 'fire', by, more);
    if (b) this.flare({ ...at, id: -1 }, b, by, s.dmg);
    // Whoever throws it at their own feet flies. It does not hurt them.
    if (by?.local) this.ride(by, at, s.blast, s.push);
  }
  /** The push of an own explosion under the feet. */
  ride(h: Hero, at: Spot, r: number, push: number): void {
    const [dx, dy, dz] = [h.x - at.x, h.y + 0.9 - at.y, h.z - at.z];
    const d = Math.hypot(dx, dy, dz) || 0.01;
    if (d > r * 0.9 || h.m.roll > 0) return;
    const k = (Math.min(900, push) * (1 - (0.4 * d) / r)) / h.mass;
    h.vx += (dx / d) * k * 0.55;
    h.vz += (dz / d) * k * 0.55;
    h.vy = Math.max(h.vy, 0) + Math.max(0.55, dy / d) * k;
    h.grounded = false;
  }

  /** What woven elements do beside the blow itself. */
  flare(at: Spot & { id: number }, b: NonNullable<Shot['brew']>, by: Hero | null, dmg: number): void {
    if (!this.auth) return;
    const floor = floorAt(this.place, at.x, at.z);
    const low = { x: at.x, y: Number.isFinite(floor) ? Math.max(floor, at.y - 3) : at.y, z: at.z };
    if (b.blast) this.blast({ ...low, y: low.y + 0.6 }, b.blast, dmg * 0.55, 420, 240 + b.up, b.how, by, { burn: b.burn, chill: b.chill, wet: b.wet, oil: b.oil });
    // The ground gets its part: first what is wet, then what sets it off.
    if (b.oil) ground(this, 'oil', low, 2.4, by);
    if (b.wet && !b.burn) ground(this, 'water', low, 2.4, by);
    if (b.ice) ground(this, 'frost', low, b.ice, by);
    if (b.burn) ground(this, 'fire', low, 1.8, by);
    if (b.how === 'steam') this.zone(low, 'steam', 2.8, 4, 12, 0, by?.id ?? -1);
    if (b.jumps) ground(this, 'storm', low, 1.6, by, 0.8);
    if (!b.jumps) return;
    const pts: Spot[] = [{ x: at.x, y: at.y + 1, z: at.z }];
    const met = new Set([at.id]);
    let from: Spot = at;
    for (let i = 0; i < b.jumps; i++) {
      const next = this.near(from.x, from.z, 7).filter((f) => !met.has(f.id) && Math.abs(f.y - from.y) < 4).sort((p, q) => (p.x - from.x) ** 2 + (p.z - from.z) ** 2 - (q.x - from.x) ** 2 - (q.z - from.z) ** 2)[0];
      if (!next) break;
      met.add(next.id);
      pts.push({ x: next.x, y: next.y + next.h * 0.6, z: next.z });
      this.harm(next, 15 + dmg * 0.25, by, { stun: b.stun });
      from = next;
    }
    if (pts.length > 1) this.tell({ e: 'chain', pts, by: by?.id ?? -1 });
  }

  freeze(at: Spot, r: number, by: number): void {
    // More of it on the same spot only makes it last.
    const same = this.melting.find((m) => m.disc.r >= r * 0.8 && Math.hypot(m.disc.x - at.x, m.disc.z - at.z) < r * 0.5);
    if (same && same.t > 1.5) return void (same.t = 7);
    const disc = { x: at.x, z: at.z, r };
    this.place.ice.push(disc);
    this.melting.push({ disc, t: 7 });
    this.tell({ e: 'ice', x: at.x, y: at.y, z: at.z, r, by });
  }
  /** How much of the ice at `i` is left, 1 for what never melts. */
  iceLeft(i: number): number {
    const m = this.melting.find((q) => q.disc === this.place.ice[i]);
    return m ? Math.min(1, m.t / 1.5) : 1;
  }
  private melt(dt: number): void {
    for (let i = this.melting.length - 1; i >= 0; i--) {
      const m = this.melting[i]!;
      if ((m.t -= dt) > 0) continue;
      this.melting.splice(i, 1);
      this.place.ice.splice(this.place.ice.indexOf(m.disc), 1);
    }
    for (let i = this.later.length - 1; i >= 0; i--) {
      const l = this.later[i]!;
      if ((l.t -= dt) > 0) continue;
      this.later.splice(i, 1);
      l.run();
    }
  }

  zone(at: Spot, kind: Zone['kind'], r: number, long: number, dps: number, heal: number, by: number, more = false): void {
    if (!this.auth) return;
    if (this.zones.length >= MOST_ZONES) this.unzone(this.zones.find((q) => q.kind === 'fire') ?? this.zones[0]!);
    if (kind === 'fire') dps *= this.hero(by)?.boon.fire ?? 1;
    const z: Zone = { id: this.id(), kind, more, x: at.x, y: at.y, z: at.z, r, t: 0, long, dps, heal, by, tick: 0 };
    this.zones.push(z);
    this.tell({ e: 'zone', z: { ...z } });
  }
  /** It is over before its time. */
  unzone(z: Zone): void {
    const i = this.zones.indexOf(z);
    if (i < 0) return;
    this.zones.splice(i, 1);
    this.tell({ e: 'unzone', id: z.id });
  }
  /** A patch of dry brush burns for so long, and then it is gone. */
  burn(i: number, seconds: number): void {
    this.brush[i] = 1;
    this.tell({ e: 'brush', i, s: 1 });
    this.after(seconds, () => this.brush[i] === 1 && this.quench(i));
  }
  quench(i: number): void {
    if (this.brush[i] === 2) return;
    this.brush[i] = 2;
    this.tell({ e: 'brush', i, s: 2 });
  }
  private lands(dt: number): void {
    for (const z of [...this.zones]) {
      if (!this.zones.includes(z)) continue;
      z.t += dt;
      if (z.kind === 'well' || z.kind === 'rift') this.pull(z, z.r, z.kind === 'rift' ? 10 : z.more ? 8.5 : 4.6, 0.08, Math.min(1, dt * 20));
      if (z.t >= z.long) {
        this.zones.splice(this.zones.indexOf(z), 1);
        if (this.auth) this.ends(z);
        continue;
      }
      if (!this.auth || (z.tick += dt) < 0.4) continue;
      z.tick -= 0.4;
      const by = this.hero(z.by) ?? null;
      for (const f of this.near(z.x, z.z, z.r)) {
        if (Math.abs(f.y - z.y) > 1.6 || (z.kind === 'stasis' && f.kind !== 'dummy')) continue;
        lies(z, f);
        if (z.dps) this.harm(f, z.dps * 0.4, by, { how: 'burn' });
      }
      if (z.heal) for (const h of this.heroes) if (!h.down && Math.hypot(h.x - z.x, h.z - z.z) < z.r && Math.abs(h.y - z.y) < 2) h.hp = Math.min(h.max, h.hp + z.heal * 0.4);
      // What the dead leave behind hurts only heroes.
      if (z.by < 0 && z.dps) for (const h of this.heroes) if (Math.hypot(h.x - z.x, h.z - z.z) < z.r && Math.abs(h.y - z.y) < 1.2) this.hurt(h, z.dps * 0.4, 0, 0, 0, 0, undefined, baneOfGround(z.kind));
      if (z.kind !== 'fire') continue;
      // Fire looks for more.
      for (const i of this.brush.length ? brushNear(this, z, z.r * 0.5) : []) kindle(this, i, z.by);
      if (this.zones.some((o) => (o.kind === 'oil' || o.kind === 'spore' || o.kind === 'web') && o.t > 0.25 && Math.hypot(o.x - z.x, o.z - z.z) < o.r + z.r * 0.4 && Math.abs(o.y - z.y) < 1.6)) ground(this, 'fire', z, z.r * 0.6, by);
    }
  }
  /** What some kinds of ground do when their time is up. */
  private ends(z: Zone): void {
    const h = this.hero(z.by) ?? null;
    // A well that was dug by hand, and not one out of a lens.
    if (z.kind === 'well' && z.long > 2 && h?.cls === 'gravimancer' && h.boon.own) this.blast(z, EMBER.collapse.r, EMBER.collapse.dmg, 900, 420, 'arcane', h);
    if (z.kind === 'rift') this.blast(z, 5.4, 150, 1050, 480, 'arcane', h);
    else if (z.kind === 'well' && z.more && h) {
      // The whole ball goes where one looks.
      const [dx, dz] = [h.aim.x - z.x, h.aim.z - z.z];
      const n = Math.hypot(dx, dz);
      const [x, y] = n > 2 ? [dx / n, dz / n] : [Math.cos(h.yaw), Math.sin(h.yaw)];
      this.tell({ e: 'hurl', by: h.id, x: z.x, y: z.y + 1, z: z.z, dx: x, dz: y });
      for (const f of this.near(z.x, z.z, 2.6)) if (Math.abs(f.y - z.y) < 3) this.harm(f, 58 * (1 + WAY.anchor * h.boon.way), h, { dx: x, dz: y, push: Math.min(3600, f.mass * 21), up: Math.min(900, f.mass * 5), heavy: true });
    } else if (z.kind === 'stasis' && z.more)
      for (const s of this.shots) {
        if (s.by >= 0 || (z.x - s.x) ** 2 + (z.y + 1 - s.y) ** 2 + (z.z - s.z) ** 2 > z.r * z.r) continue;
        const v = Math.hypot(s.vx, s.vy, s.vz) || 1;
        const to = this.nearest(s, 24, (f) => f.act !== 'sleep' && sees(this.place, s.x, s.y, s.z, f.x, f.y + f.h * 0.6, f.z));
        const [dx, dy, dz] = to ? [to.x - s.x, to.y + to.h * 0.6 - s.y, to.z - s.z] : [-s.vx, 0, -s.vz];
        const k = (Math.max(18, v) * 1.25) / (Math.hypot(dx, dy, dz) || 1);
        Object.assign(s, { by: z.by, vx: dx * k, vy: dy * k, vz: dz * k, home: -1, met: [], life: 1.8, dmg: s.dmg * 2.2 * (1 + WAY.stillness.dmg * (h?.boon.way ?? 0)), push: 420, heavy: true });
        // It was a shot of the dead: nobody has foreseen this, not even whose field it is.
        this.tell({ e: 'bounce', id: s.id, by: -1, x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz });
      }
  }

  /* ------------------------------------------------------------ what heroes set up */

  private readonly icy = new Map<number, Post>();
  /** Sets it down. A wall of ice stands in everybody's way. */
  stand(w: Work): void {
    this.works.push(w);
    if (w.kind !== 'wall') return;
    const post = { x: w.x, z: w.z, r: WALL_THICK, y: w.y + WALL_HIGH };
    this.icy.set(w.id, post);
    this.place.posts.push(post);
    restack(this.place);
  }
  unwork(w: Work, broken: boolean): void {
    const i = this.works.indexOf(w);
    if (i < 0) return;
    this.works.splice(i, 1);
    const post = this.icy.get(w.id);
    if (post) {
      this.place.posts.splice(this.place.posts.indexOf(post), 1);
      this.icy.delete(w.id);
      restack(this.place);
    }
    this.tell({ e: 'unwork', id: w.id, broken });
  }

  private gather(dt: number): void {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i]!;
      d.t += dt;
      const floor = floorAt(this.place, d.x, d.z) + 0.25;
      d.vy -= this.g * dt;
      d.y = Math.max(floor, d.y + d.vy * dt);
      if (d.y === floor) d.vy = 0;
      if (d.t < 0.45) continue;
      let [best, far] = [null as Hero | null, d.kind === 'soul' ? 90 : 3.6];
      for (const h of this.heroes) {
        const n = Math.hypot(h.x - d.x, h.y + 0.8 - d.y, h.z - d.z) / (d.kind === 'soul' ? 1 : h.bought.reach);
        if (h.down || h.gone || n > (d.kind === 'chest' ? Math.min(far, 1.7) : far) || (d.kind === 'globe' && h.hp >= h.max)) continue;
        [best, far] = [h, n];
      }
      if (!best) continue;
      if (d.kind === 'chest') {
        if (this.auth) this.open(d, best);
        continue;
      }
      const k = Math.min(1, (dt * (d.kind === 'soul' ? 9 + d.t * 9 : 11)) / Math.max(far, 0.1));
      d.x += (best.x - d.x) * k;
      d.y += (best.y + 0.8 - d.y) * k;
      d.z += (best.z - d.z) * k;
      if (!this.auth || far > 0.8) continue;
      this.drops.splice(i, 1);
      if (d.kind === 'globe') best.hp = Math.min(best.max, best.hp + best.max * 0.2 * this.terms.heal);
      else if (d.kind === 'ash') this.ash += d.n;
      else if (d.kind === 'soul') this.souls += d.n;
      else this.stones.push(d.n);
      this.tell({ e: 'got', id: d.id, kind: d.kind, n: d.n, x: d.x, y: d.y, z: d.z, by: best.id });
    }
  }

  /** One more small thing for everybody. */
  private open(d: Drop, by: Hero): void {
    this.drops.splice(this.drops.indexOf(d), 1);
    this.tell({ e: 'got', id: d.id, kind: d.kind, n: d.n, x: d.x, y: d.y, z: d.z, by: by.id });
    opens(this, d.n - 1, d, by);
  }

  /* ------------------------------------------------------------ the dead */

  rouse(f: Foe): void {
    let n = this.awake();
    for (const o of this.foes) {
      if (o.act !== 'sleep' || (o !== f && (o.room !== f.room || Math.hypot(o.x - f.x, o.z - f.z) > 9 || n >= this.most))) continue;
      n++;
      Object.assign(o, { act: isBoss(o.kind) ? 'rise' : 'walk', t: 0, long: 1.6, rest: 0.3 + this.rnd() * 0.7 });
    }
  }
  private wake(): void {
    let full = this.awake() >= this.most;
    if (full) this.rests();
    for (const h of this.heroes) {
      if (h.down || h.gone) continue;
      let quiet = true;
      for (const f of this.foes) {
        const d = (f.x - h.x) ** 2 + (f.z - h.z) ** 2;
        if (f.act !== 'sleep') {
          if (d < 22 * 22 && f.kind !== 'dummy') quiet = false;
        } else if (!full && !isBoss(f.kind) && d < (14 * this.fate.sight) ** 2) {
          this.rouse(f);
          full = this.awake() >= this.most;
        }
      }
      if (quiet && h.grounded && h.m.safe <= 0 && this.under(h) === FLOOR) h.camp = { ...h.safe };
    }
  }

  /** Too many are on their feet: those who are far from everybody lie down again. */
  private rests(): void {
    if (this.steps % 30) return;
    for (const f of this.foes) {
      if (f.act !== 'walk' || f.kind === 'dummy' || f.room <= CURSED || isBoss(f.kind) || f.keeper || (!f.grounded && !flies(f.kind))) continue;
      if (this.heroes.every((h) => h.gone || Math.hypot(h.x - f.x, h.z - f.z) > 34)) {
        if (flies(f.kind)) {
          // Down to where it can hang.
          if (this.under(f) === PIT) continue;
          Object.assign(f, { y: floorAt(this.place, f.x, f.z), vy: 0, grounded: true, wy: undefined });
        }
        Object.assign(f, { act: 'sleep', vx: 0, vz: 0, wx: 0, wz: 0, t: 0 });
      }
    }
  }

  private live(f: Foe, dt: number): void {
    f.still += dt;
    if (this.fate.leads(f)) return wear(f.ail, dt);
    this.chains.mends(f, dt);
    if (f.hold > 0) return void (f.hold -= dt);
    const cut = f.ail.cut;
    const bled = f.ail.bleeding;
    wear(f.ail, dt);
    if (bled > 0 && Math.floor(bled / 0.5) !== Math.floor(f.ail.bleeding / 0.5)) this.harm(f, cut * 0.5, this.hero(f.by) ?? null, { how: 'burn' });
    if (f.hp <= 0) return;
    if (f.blind > 0) f.blind -= dt;
    if ((this.steps + f.id) % 9 === 0 && this.place.water.length && waterAt(this.place, f.x, f.y, f.z)) {
      prime(f.ail, 'wet', 2);
      f.burning = 0;
    }
    if (f.burning > 0) {
      const n = Math.floor(f.burning / 0.5);
      f.burning -= dt;
      if (Math.floor(f.burning / 0.5) !== n) this.harm(f, f.burn * 0.5, this.hero(f.by) ?? null, { how: 'burn' });
      if (f.burning <= 0) f.burn = 0;
      if (f.hp <= 0) return;
    }
    f.wx = f.wz = 0;
    if (f.wy !== undefined) f.wy = undefined;
    if (f.haste > 0) f.haste -= dt;
    if (f.broken > 0) {
      if ((f.broken -= dt) <= 0) Object.assign(f, { broken: 0, jar: 0, act: 'walk', t: 0, rest: 0.5 });
    } else {
      if (f.jar > 0 && f.still > 4) f.jar = Math.max(0, f.jar - dt * 0.07);
      champion(this, f, dt);
      if (f.stun <= 0 && (f.thrown <= 0 || f.act === 'dash')) {
        f.t += dt * (f.ail.chilled > 0 ? 0.6 : 1) * this.chains.foe.haste * (f.haste > 0 ? 1.15 : 1);
        think(this, f, dt);
        if (f.hp <= 0) return;
      }
    }
    const k = drag(f.ail) * (f.haste > 0 ? HASTE : 1);
    f.wx *= k;
    f.wz *= k;
    if (f.grounded && f.thrown <= 0 && f.act !== 'dash') this.rim(f);
    // What a vent throws comes down where it should.
    if (f.sure) f.wx = f.wz = 0;
    this.blown(f, dt);
    step(this.place, f, dt, this.g, (e) => this.bump(f, e));
    if (!Number.isFinite(f.x + f.y + f.z)) {
      const was = { x: f.ox, y: f.oy, z: f.oz };
      this.back(f, Number.isFinite(floorAt(this.place, was.x, was.z)) ? was : (this.heroes[0]?.safe ?? this.place.start));
    }
    this.vents(f, -1);
  }

  /** Of their own accord nobody goes over a rim, only along it. Who is thrown still falls. */
  private rim(f: Foe): void {
    const p = this.place;
    const near = pitAt(p, f.x, f.z);
    if (near > 0.45) return;
    let [x, z] = [pitAt(p, f.x + 0.3, f.z) - pitAt(p, f.x - 0.3, f.z), pitAt(p, f.x, f.z + 0.3) - pitAt(p, f.x, f.z - 0.3)];
    const l = Math.hypot(x, z);
    if (l < 1e-3) return;
    [x, z] = [x / l, z / l];
    const wish = Math.min(0, f.wx * x + f.wz * z);
    // On the very rim a step back.
    const back = near < 0.15 ? 1 : 0;
    [f.wx, f.wz] = [f.wx + (back - wish) * x, f.wz + (back - wish) * z];
    // Faster than its own legs, and struck a moment ago: somebody pushed it.
    if (f.still < 0.8 && Math.hypot(f.vx, f.vz) > f.speed * 1.6) return;
    const go = Math.min(0, f.vx * x + f.vz * z);
    [f.vx, f.vz] = [f.vx - go * x, f.vz - go * z];
  }

  private bump(f: Foe, e: Bump): void {
    if (e.what === 'pit') {
      // Wings that have only brushed a wall there carry it out again. Whoever was struck down stays there.
      if (flies(f.kind) && f.still > 1.2 && f.hp > 0) return void Object.assign(f, { vy: 13, stun: 0, thrown: 0, grounded: false, act: 'walk', t: 0, rest: 0.8 });
      this.tell({ e: 'pit', x: e.x, y: e.y, z: e.z });
      if (f.home && f.kind === 'dummy') Object.assign(f, { ...f.home, vx: 0, vz: 0, vy: 0 });
      else if (!isBoss(f.kind)) this.harm(f, 1e9, this.hero(f.by) ?? null, { how: 'burn' });
      return;
    }
    if (e.what !== 'wall') return;
    // Wings brush along a wall.
    if (flies(f.kind) && f.thrown <= 0) return;
    // The faster, the harder, whatever threw it.
    this.tell({ e: 'splat', x: e.x, y: e.y, z: e.z, nx: e.nx, nz: e.nz, speed: e.speed });
    const by = this.hero(f.by) ?? null;
    const titan = by?.path === 'titan';
    const own = f.act === 'dash';
    if (e.speed > WALL_SPLAT) jolted(this, e, 1, f.by);
    if (own && HABITS[f.kind]?.bumps?.(this, f, e)) return;
    this.jar(f, own ? 90 : e.speed * 9);
    this.harm(f, own ? 0 : (14 + e.speed * 2.6) * (titan ? 2 : 1), by, { how: 'splat', heavy: true });
    if (titan && !own) this.quake(e, by, f.id);
    if (by && !own) this.chains.walled(f, by);
    if (f.broken > 0) return;
    f.stun = Math.max(f.stun, f.act === 'dash' ? 2.2 : 0.9);
    if (f.act === 'dash') Object.assign(f, { act: 'walk', t: 0, rest: 0.8 });
  }

  private xs = new Float64Array(0);
  private zs = new Float64Array(0);
  /** Bodies do not stand in each other, and who flies takes others along. */
  private meet(): void {
    const all = this.foes.filter((f) => f.act !== 'sleep' && f.act !== 'dive' && f.hp > 0);
    // Where they are, side by side: nearly every pair is far apart, and that can be seen without looking at the two of them.
    const n = all.length;
    if (this.xs.length < n) [this.xs, this.zs] = [new Float64Array(n * 2), new Float64Array(n * 2)];
    const { xs, zs } = this;
    let wide = 0;
    for (let i = 0; i < n; i++) {
      const f = all[i]!;
      xs[i] = f.x;
      zs[i] = f.z;
      if (f.r > wide) wide = f.r;
    }
    for (let i = 0; i < n; i++) {
      const a = all[i]!;
      const far = a.r + wide;
      let ax = xs[i]!;
      let az = zs[i]!;
      for (let j = i + 1; j < n; j++) {
        const ex = xs[j]! - ax;
        if (ex > far || ex < -far) continue;
        const ez = zs[j]! - az;
        if (ez > far || ez < -far) continue;
        const b = all[j]!;
        const want = a.r + b.r;
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        // Two in one spot part to a side that everybody reckons alike.
        if (!dx && !dz) {
          dx = Math.cos(a.id + b.id) * 0.01;
          dz = Math.sin(a.id + b.id) * 0.01;
        }
        if (Math.abs(dx) > want || Math.abs(dz) > want || dx * dx + dz * dz > want * want || Math.abs(a.y - b.y) > 1.6) continue;
        // Those who run by themselves only push their own kind aside.
        const hit = runs(a) || runs(b) ? 0 : bowl(a, b) || bowl(b, a);
        if (hit) {
          const by = this.hero(a.thrown > 0 && a.by >= 0 ? a.by : b.by) ?? null;
          this.harm(a, 3 + hit * 1.3, by, { how: 'bowl' });
          this.harm(b, 3 + hit * 1.3, by, { how: 'bowl', stun: 0.35 });
          continue;
        }
        const d = Math.hypot(dx, dz) || 0.01;
        const k = ((want - d) / d) * 0.32;
        const w = b.mass / (a.mass + b.mass);
        this.nudge(a, -dx * k * w, -dz * k * w);
        this.nudge(b, dx * k * (1 - w), dz * k * (1 - w));
        ax = a.x;
        az = a.z;
        xs[j] = b.x;
        zs[j] = b.z;
      }
      this.jostle(a);
    }
  }
  /** Heroes do not stand in the dead, except in a roll. */
  private jostle(a: Foe): void {
    // Those with a run of their own pass through, and do not push anybody in front of them.
    if (a.act === 'dive' || runs(a)) return;
    for (const h of this.heroes) {
      if (h.down || h.gone || h.m.roll > 0 || h.m.dash > 0 || h.m.slide > 0 || h.m.climb || h.m.finish || Math.abs(a.y - h.y) > 1.6) continue;
      let [dx, dz] = [a.x - h.x, a.z - h.z];
      if (!dx && !dz) [dx, dz] = [Math.cos(a.id) * 0.01, Math.sin(a.id) * 0.01];
      const [d, want] = [Math.hypot(dx, dz), a.r + h.r];
      if (d >= want) continue;
      const k = (want - d) / d;
      const light = a.mass < 500;
      if (light && this.auth) this.nudge(a, dx * k * 0.6, dz * k * 0.6);
      if (h.local) this.nudge(h, -dx * k * (light ? 0.15 : 0.9), -dz * k * (light ? 0.15 : 0.9));
    }
  }
  private nudge(b: Spot, x: number, z: number): void {
    const f = floorAt(this.place, b.x + x, b.z + z);
    if (Math.abs(f - b.y) > 0.4 && f > b.y) return;
    // A crowd pushes nobody into a pit.
    if (f < b.y - 0.4 && pitAt(this.place, b.x + x, b.z + z) < 0) return;
    b.x += x;
    b.z += z;
  }

  /* ------------------------------------------------------------ the ground itself */

  private vents(b: Hero | Foe, by: number): void {
    if (!b.grounded || b.mass > 1000) return;
    for (const p of this.place.pads) {
      if ((p.x - b.x) ** 2 + (p.z - b.z) ** 2 > 0.8 || Math.abs(p.y - b.y) > 0.5) continue;
      const v = throwAt(b, p.to, this.g, p.over);
      Object.assign(b, v, { grounded: false, thrown: (v.vy / this.g) * 1.7, sure: timeOf(b, p.to, this.g, p.over) });
      if ('m' in b) {
        letGo(b);
        footed(b.m);
        Object.assign(b.m, { roll: 0, air: 1, sprung: true });
      }
      this.tell({ e: 'pad', x: p.x, y: p.y, z: p.z, by });
      return;
    }
  }

  /** Where in its round a line of points is: 0 down, up to 1 out. */
  static points(at: number, time: number): { out: number; warn: boolean } {
    const t = (time + at) % 3;
    return { out: t < 0.1 ? t / 0.1 : t < 0.8 ? 1 : t < 1.1 ? 1 - (t - 0.8) / 0.3 : 0, warn: t > 2.45 };
  }
  private traps(dt: number): void {
    for (const q of this.place.steams) {
      // Once a round, and only where somebody can see it.
      if (!steaming(q.at, this.time).on || steaming(q.at, this.time - dt).on) continue;
      if (this.heroes.some((h) => Math.hypot(h.x - q.x, h.z - q.z) < 32)) this.zone(q, 'steam', 2.1, 1.3, 16, 0, -1);
    }
    for (const s of this.place.spikes) {
      const t = (this.time + s.at) % 3;
      // Once a round, as they come out.
      if (t > 0.1 || t - dt >= 0) continue;
      const on = (b: Spot) => Math.abs(b.x - s.x) < 1.1 && Math.abs(b.z - s.z) < 1.1 && b.y - s.y < 0.5;
      for (const h of this.heroes) if (on(h)) this.hurt(h, h.max * 0.14, 0, 0, 1, 300);
      for (const f of this.foes) if (f.act !== 'sleep' && on(f)) this.harm(f, 34 * this.terms.hp, this.hero(f.by) ?? null, { how: 'splat', up: 240 });
    }
  }

  /* ------------------------------------------------------------ the run */

  private get sanctum() {
    return this.place.rooms.find((r) => r.kind === 'boss');
  }
  private inSanctum(q: Spot, inset = 0): boolean {
    const r = this.sanctum;
    return !!r && q.x > (r.x + inset) * CELL && q.x < (r.x + r.w - inset) * CELL && q.z > (r.z + inset) * CELL && q.z < (r.z + r.d - inset) * CELL;
  }
  private sanctumDoor(): Spot {
    const g = this.place.gates[0];
    const b = this.place.boss!;
    if (!g) return b;
    const [x, z] = [(g.i + 0.5) * CELL, (g.k + 0.5) * CELL];
    const d = Math.hypot(b.x - x, b.z - z);
    return { x: x + ((b.x - x) / d) * 6.5, y: b.y, z: z + ((b.z - z) / d) * 6.5 };
  }

  private rules(dt: number): void {
    if (this.phase !== 'seek' || !this.place.boss) return;
    const inside = this.heroes.filter((h) => !h.down && this.inSanctum(h, 1));
    if (!inside.length) return void (this.shutIn = 0);
    this.shutIn += dt;
    if (this.shutIn < HALL && inside.length < this.heroes.filter((h) => !h.down && !h.gone).length) return;
    this.shut(true);
    this.phase = 'boss';
    for (const h of this.heroes) if (!h.down && !this.inSanctum(h)) this.bring(h, this.sanctumDoor());
    const boss = this.foes.find((f) => isBoss(f.kind));
    if (boss) this.rouse(boss);
    this.tell({ e: 'boss', phase: 1 });
  }
  /** Sets a hero down somewhere, wherever they are played. */
  bring(h: Hero, to: Spot): void {
    // Plans know the level of a place, the ground there is a little higher or lower.
    const y = floorAt(this.place, to.x, to.z);
    const at = { x: to.x, y: Math.abs(y - to.y) < 1 ? y : to.y, z: to.z };
    Object.assign(h, { ...at, ox: at.x, oy: at.y, oz: at.z, vx: 0, vy: 0, vz: 0, grounded: true, thrown: 0, camp: { ...at }, safe: { ...at } });
    if (!h.local) this.brought.push({ id: h.id, ...at });
  }
  brought: ({ id: number } & Spot)[] = [];

  shut(on: boolean): void {
    const { place } = this;
    if (on) {
      this.gates = place.gates.map((g) => place.kind[g.k * place.w + g.i]!);
      for (const g of place.gates) place.kind[g.k * place.w + g.i] = VOID;
    } else {
      place.gates.forEach((g, i) => (place.kind[g.k * place.w + g.i] = this.gates[i] ?? FLOOR));
    }
    this.tell({ e: 'gate', shut: on });
  }

  finish(won: boolean): void {
    if (this.phase === 'won' || this.phase === 'lost') return;
    if (this.phase === 'boss' && won) this.shut(false);
    this.phase = won ? 'won' : 'lost';
    if (won) this.toll.done = true;
    this.tell({ e: 'end', won });
  }

  /* ------------------------------------------------------------ what goes along */

  /** The run as it is now. Everything in it is a copy. */
  carry(): Run {
    const { run, toll } = this;
    const seats: Run['seats'] = { ...run.seats };
    for (const h of this.heroes) {
      const old = run.seats[h.id];
      seats[h.id] = { path: h.path, health: h.down ? 0 : Math.max(0, h.hp / h.max), flasks: [...h.flasks], gauge: h.gauge, kills: h.kills, dealt: h.dealt, cards: { ...h.cards }, levels: old?.levels ?? {}, wide: this.wide.get(h.id) ?? 0, owed: owing(this, h.id) };
    }
    // Nobody has to pick up the last ash before the portal shuts.
    const lying = (kind: Drop['kind']): number => this.drops.reduce((n, d) => n + (d.kind === kind ? d.n : 0), 0);
    return copyRun({
      ...run, seats, fate: this.fate.carry(), time: run.time + this.time, level: this.level, xp: this.xp, souls: this.souls + lying('soul'), keys: this.keys, lives: this.portals, ash: this.ash + lying('ash'), stones: [...this.stones, ...this.drops.flatMap((d) => (d.kind === 'stone' ? [d.n] : []))], items: this.items, foeItems: this.foeItems,
      tier: Math.max(run.tier, toll.tier), lands: visited(run.lands, { id: this.place.biome, foes: toll.foes, masters: toll.masters, time: this.time, done: toll.done }),
    });
  }
  /** Goes on with what somebody has brought along. */
  resume(run: Run): void {
    this.run = copyRun(run);
    const { level, xp, souls, keys, lives, ash } = run;
    Object.assign(this, { level, xp, souls, keys, portals: lives, ash, stones: [...run.stones] });
    for (const [mine, theirs] of [[this.items, run.items], [this.foeItems, run.foeItems]] as const) {
      for (const k of Object.keys(mine) as (keyof Satchel)[]) delete mine[k];
      Object.assign(mine, theirs);
    }
    this.boon = gains(this.items);
    this.chains.begin();
    owes(this);
  }
  /** Somebody of the dead goes onto the list. On both ends of a line. */
  mourn(kind: FoeKind): void {
    if (kind === 'dummy') return;
    this.toll.foes++;
    if (!isBoss(kind)) return;
    this.toll.masters.push(kind);
    this.toll.tier = this.terms.order.tier;
  }

  private pressed = { at: -9, crew: 0, depth: 0, heat: null as Heat | null };
  /** How hard it is now. Worked out once a second. */
  get heat(): Heat {
    const { pressed: q, time } = this;
    const crew = this.filled ? Math.max(1, this.heroes.length) : this.crew;
    const depth = this.course?.depth ?? 0;
    if (q.heat && Math.abs(time - q.at) < 1 && q.crew === crew && q.depth === depth) return q.heat;
    const { run } = this;
    Object.assign(q, { at: time, crew, depth, heat: intensity(this.mode === 'haven' ? { time: 0, step: 0, loop: 0, players: 1, seals: [] } : { time: run.time + time, step: run.step + depth, loop: run.loop, players: crew, seals: run.seals }) });
    return q.heat!;
  }
  /** Times what is found. */
  private get rich(): number {
    return this.terms.gain * this.heat.gain;
  }

  /** A hand on whatever somebody stands in front of. */
  touch(h: Hero): boolean {
    return this.auth && !h.down && (this.course.use(h) || haul(this, h) || use(this, h));
  }
  /** Portals open beside each other. They stay until somebody goes, or until they are shut. */
  wayOut(kinds: readonly WayKind[], at: Spot): void {
    const spots = stands(this, at, kinds.length);
    this.ways.push(...kinds.map((kind, i) => ({ ...spots[i]!, id: this.id(), kind })));
    this.tell({ e: 'ways', list: this.ways.map((w) => ({ ...w })) });
    if (this.phase === 'won') this.tell({ e: 'sign', what: 'ways', n: kinds.length });
  }
  shutWays(): void {
    if (!this.ways.length) return;
    this.ways = [];
    this.tell({ e: 'ways', list: [] });
  }
  /** Something for everybody who has come this far. */
  choice(at: Spot): void {
    offerChoice(this, stands(this, at, 3), 1);
  }
  /** Another master of the same kind beside the one that sleeps here, both with so much of its health. */
  double(share: number): void {
    const all = this.foes.filter((f) => isBoss(f.kind));
    const f = all[0];
    if (!f || all.length > 1) return;
    for (let n = 0; n < 16; n++) {
      const [x, z] = [f.x + Math.cos(n * 0.785) * (5 + (n >> 3) * 2), f.z + Math.sin(n * 0.785) * (5 + (n >> 3) * 2)];
      const y = floorAt(this.place, x, z);
      if (Math.abs(y - f.y) > 1 || !openAt(this.place, x, y + 1.8, z, 1.2)) continue;
      const o = this.spawn(f.kind, x, y, z)!;
      Object.assign(o, { act: 'sleep', yaw: f.yaw });
      for (const q of [f, o]) Object.assign(q, { hp: q.hp * share, max: q.max * share });
      return;
    }
  }
}
/** What stays where something of the dead has come down. */
function lands(r: Realm, s: Shot, boom: boolean): void {
  if (s.look !== 'web' && !(s.look === 'venom' && boom)) return;
  const y = floorAt(r.place, s.ox, s.oz);
  if (!Number.isFinite(y) || kindAt(r.place, s.ox, s.oz) === PIT || s.oy - y > 3) return;
  if (s.look === 'web') r.zone({ x: s.ox, y, z: s.oz }, 'web', 1.9, 7, 0, 0, -1);
  else r.zone({ x: s.ox, y, z: s.oz }, 'spore', 0.85, 2.6, 6, 0, -1);
}
export const isPit = (p: Place, x: number, z: number): boolean => kindAt(p, x, z) === PIT;
