import { cleanCode, CODE_LENGTH, NetError, newRoomCode, type HostPort, type Link, type NetErrorCode, type NetworkAdapter } from '../../../net/adapter';
import { haven } from '../hideout/haven';
import { BARE as NEW, grow, type Grown } from '../hideout/sanctuaryGrowth';
import { terms, type Waystone } from '../maps/waystones';
import { Drift } from '../modes/drift';
import { haulOf, type Ending } from '../modes/haul';
import { banks, type ModuleId, type WayKind } from '../modes/modules';
import { farther, ground, onward, stoneAt } from '../modes/onward';
import { freshFate } from '../modes/fateRun';
import { copyRun, freshRun, seatOf, setOut, type Run } from '../modes/run';
import type { SealId } from '../modes/seals';
import { crossOver, shiftNews } from '../modes/seam';
import { clock } from '../net/clock';
import { BACK, LAST_WORDS, now, PING_GAP, PLAIN_GAP, QUICK_GAP, RELAY_GAP, SILENCE } from '../net/side';
import { fromText, toText } from '../net/talk';
import { give } from '../classes/deeds';
import { PATHS, type PathId } from '../classes/paths';
import { picks } from '../items/economy';
import type { ClassId } from '../player/classes';
import { does, heard, setDown } from '../network/coopParkour';
import { doomed } from '../player/parkourCombat';
import type { Worn } from '../equipment/types';
import type { Levels } from '../progression/forge';
import type { Haul } from '../progression/haul';
import { FORESEEN, Realm, type Seat } from '../realm/realm';
import { IDLE, type Input, type News } from '../realm/types';
import type { Place, Spot } from '../world/plan';
import { weatherAt } from '../world/weather';
import { adopt, Mirror, Puppet, wholeOf } from './mirror';
import { packMe, packNow, readMe, readNow } from './pack';
import { PLAYERS, readGuest, readHost, VERSION, type Desk, type Doing, type FromGuest, type FromHost, type Mate, type Refusal, type Setting } from './talk';

export type { Desk, Mate } from './talk';
/** Why a room is over. night: the long night is on behind this code. */
export type Fate = Exclude<NetErrorCode, 'taken'> | Refusal | 'hostLeft';
export interface State {
  role: 'solo' | 'host' | 'guest';
  /** A room is being opened or looked for. */
  joining: boolean;
  code: string | null;
  mates: Mate[];
  seat: number;
  /** The line of this guest is down, and the way back is being looked for. */
  away: boolean;
  desk: Desk;
}

/** The rules go in steps of this length, however often somebody draws. */
export const STEP = 1 / 60;
/** The world never makes up for more than this at once. */
const LEAP = 0.25;
/** Without a frame for so long (ms) nobody is looking, and the clock takes over. */
const STILL = 120;
/** What happened so long (ms) without a frame is of no interest any more. */
const FORGET = 1000;
const TRIES = 5;
const AGAIN = 1500;
const HELLO = 10_000;
/** Seconds after which the next land of a drift is made, and how long (ms) guests get for theirs once everybody is in the tunnel. */
const FORESEES = 3;
const LAGS = 7000;
/** It is made in bites of this length (ms), one for each picture. */
const BITE = 3;
const BITES = 12;
/** Whoever comes late may choose so many cards for the levels they have missed. */
const CATCH_UP = 4;
const address = (code: string): string => `VATRA${code}`;
const seedNow = (): number => Math.floor(Math.random() * 1e9);
const later = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** One guest, in the browser of the host. */
interface Guest {
  token: string;
  mate: Mate;
  link: Link | null;
  quick: boolean;
  /** When something was last heard, sent, and is due again. */
  heard: number;
  sent: number;
  due: number;
  /** Since when the line is down. */
  lost: number;
  /** Which place is built there, and which one has been told in full. */
  ready: number;
  live: number;
  /** The place after this one is built there too. */
  next: number;
  warp: number;
  news: News[];
  push: Spot[];
  put: Spot | null;
  n: number;
  puppet: Puppet;
}

export interface Clothes {
  dress: string;
  worn: Worn;
}
const BARE: Clothes = { dress: '', worn: {} };

/** What a run begins with. Whatever is left out lies in the altar. */
export interface Start {
  module?: ModuleId;
  seals?: readonly SealId[];
  stone?: Waystone;
  seed?: number;
}
/** The place after this one. */
interface Next {
  at: Setting;
  realm: Realm | null;
  ready: boolean;
}

/** Everybody who plays together, alone or with friends, and the place they are in. The browser of the host decides what happens there. */
export class Party {
  realm: Realm | null = null;
  /** The place is built and drawn, and time runs in it. */
  live = false;
  /** Alone, the world stands still while one chooses a card. Whoever draws the cards switches it on. */
  patient = false;
  code: string | null = null;
  seat = 0;
  desk: Desk;
  private role: State['role'] = 'solo';
  private joining = false;
  private away = false;
  private mates: Mate[] = [];
  /** What everybody was told about this place. Whoever comes later is told the same. */
  private at: Setting | null = null;
  private next: Next | null = null;
  private waits = 0;
  /** Whose run is counted already. */
  private counted: Realm | null = null;
  private round = 0;
  /** Grows whenever somebody leaves, so that late answers are ignored. */
  private epoch = 0;
  private out: News[] = [];
  private rest = 0;
  private wish: Input | null = null;
  private moved = 0;
  private framed = 0;
  private ahead = 0;
  private stopClock: (() => void) | null = null;
  private onLeave: AbortController | null = null;

  private port: HostPort | null = null;
  private readonly guests: Guest[] = [];

  private line: Link | null = null;
  private mirror: Mirror | null = null;
  private quick = false;
  private heard = 0;
  private sent = 0;
  private due = 0;
  private lost = 0;
  private warp = 0;
  private n = 0;
  private doings: Doing[] = [];

  constructor(
    private readonly o: {
      adapter(): Promise<NetworkAdapter>;
      me: { token: string; name: string };
      cls: ClassId;
      desk: Desk;
      /** Brings the picture of a new place. Time begins to run after it. */
      load(realm: Realm): Promise<void>;
      /** Makes the picture of the place after this one, a little at a time. */
      prepare?(realm: Realm): Promise<void>;
      /** Everybody is in the next place now. Whatever stays where it is on the screen moves along by `by`. */
      crossed?(from: Realm, to: Realm, by: Spot): void;
      /** A run is over, and this is what the own hero brings home. */
      home?(haul: Haul, how: Ending): void;
      /** What was bought at home. */
      levels?(): Levels;
      /** What has grown in the own sanctuary. Whoever comes to visit sees the same. */
      grown?(): Grown;
      /** What the own hero wears, and the short word for how it looks. */
      dress?(cls: ClassId): Clothes;
      /** How many of the dead this machine can take on their feet. */
      most?(): number;
      changed(s: State): void;
      over(why: Fate): void;
    },
  ) {
    this.desk = o.desk;
  }

  private get clothes(): Clothes {
    return this.o.dress?.(this.o.cls) ?? BARE;
  }
  get state(): State {
    const { role, joining, code, mates, seat, away, desk } = this;
    return { role, joining, code, mates: mates.map((m) => ({ ...m })), seat, away, desk };
  }
  private tell(): void {
    this.o.changed(this.state);
  }

  /* ------------------------------------------------------------ the ways in */

  /** The own sanctuary, with nobody else in it. */
  solo(): void {
    this.quit();
    this.role = 'solo';
    this.mates = [{ seat: 0, name: this.o.me.name, cls: this.o.cls, here: true, way: 'self', levels: this.o.levels?.() ?? {}, ...this.clothes }];
    this.travel(null);
    this.tell();
  }

  /** Opens the sanctuary, or the dungeon one is in, to friends. Nothing in it stops for that. */
  async open(): Promise<void> {
    if (this.role !== 'solo' || this.joining) return;
    const mine = this.epoch;
    this.joining = true;
    this.tell();
    try {
      const net = await this.o.adapter();
      for (let i = 1; ; i++) {
        const code = newRoomCode();
        try {
          const port = await net.host(address(code));
          if (mine !== this.epoch) return port.close();
          Object.assign(this, { port, code, role: 'host', joining: false });
          port.onGuest((link) => this.answer(link));
          this.attend();
          return this.tell();
        } catch (e) {
          if (i === TRIES || !(e instanceof NetError) || e.code !== 'taken') throw e;
        }
      }
    } catch (e) {
      if (mine !== this.epoch) return;
      this.joining = false;
      this.tell();
      // The own sanctuary stays as it was.
      this.o.over(e instanceof NetError && e.code !== 'taken' ? e.code : 'network');
    }
  }

  async join(raw: string): Promise<void> {
    this.quit();
    this.role = 'guest';
    this.joining = true;
    const code = cleanCode(raw);
    this.code = code;
    this.tell();
    if (code.length !== CODE_LENGTH) return this.end('notFound');
    this.attend();
    await this.knock(this.epoch);
  }

  leave(): void {
    this.quit();
  }

  private attend(): void {
    this.framed = this.moved = now();
    this.stopClock ??= clock(QUICK_GAP, () => this.beat(now()));
    if (typeof window === 'undefined' || this.onLeave) return;
    this.onLeave = new AbortController();
    // The last chance to say goodbye.
    window.addEventListener('pagehide', () => this.quit(), { signal: this.onLeave.signal });
  }

  private quit(how: Ending = 'left'): void {
    this.epoch++;
    this.bank(how);
    const { port, line } = this;
    for (const g of this.guests.splice(0)) g.link?.send({ t: 'bye' } satisfies FromHost);
    line?.send({ t: 'bye' } satisfies FromGuest);
    // The lines stay open for a moment, so that the word gets through.
    if (port || line) setTimeout(() => (port?.close(), line?.close()), LAST_WORDS);
    this.stopClock?.();
    this.onLeave?.abort();
    Object.assign(this, { port: null, line: null, mirror: null, stopClock: null, onLeave: null, code: null, realm: null, live: false, joining: false, away: false, seat: 0, warp: 0, mates: [], out: [], doings: [], at: null, next: null });
  }
  private end(why: Fate): void {
    this.quit('cut');
    this.tell();
    this.o.over(why);
  }

  /* ------------------------------------------------------------ places */

  /** A run begins, or goes on from where it was. */
  launch(o: Start | Run = {}): void {
    if (this.role === 'guest') return;
    const { desk, mates } = this;
    if (mates[0]) Object.assign(mates[0], { levels: this.o.levels?.() ?? mates[0].levels, ...this.clothes });
    if ('seats' in o) return this.go(copyRun(o));
    const run = setOut(freshRun(o.module ?? desk.module, o.stone ?? desk.stone, o.seals ?? desk.seals, o.seed), mates);
    this.go({ ...run, fate: freshFate(desk.weather, desk.sparks) });
  }
  /** Everybody goes where this stone leads, in the way that is chosen at the altar, or home when there is none. */
  travel(stone: Waystone | null): void {
    if (stone) this.launch({ stone });
    else this.homeward(this.realm?.phase === 'lost' ? 'lost' : 'left');
  }
  /** Everybody goes through a portal of this kind. */
  pass(kind: WayKind): void {
    const r = this.realm;
    if (this.role === 'guest' || r?.mode !== 'depths') return;
    if (banks(kind)) this.homeward('won');
    else this.go(onward(r.carry(), kind as 'on' | 'loop'));
  }
  private homeward(how: Ending): void {
    // What the run has brought stands there already when they come in.
    this.bank(how);
    this.depart({ round: this.round + 1, stone: null, config: this.desk.config, seed: seedNow(), run: null, crew: this.mates.length, how: this.realm?.mode === 'depths' ? how : null, weather: 'clear', sparks: false, grown: this.o.grown?.(), dealt: [0, 1, 2, 3].map((seat) => Math.round(this.realm?.hero(seat)?.dealt ?? 0)) });
  }
  private go(run: Run): void {
    this.depart(this.setting(run, this.desk.config));
  }
  /** A dungeon of this run. */
  private setting(run: Run, config: Setting['config']): Setting {
    const seed = seedNow();
    const stone = stoneAt(run);
    return { round: this.round + 1, stone, config, seed, run, crew: this.mates.length, how: null, weather: weatherAt(stone.biome, run.seed, run.time, run.fate.sky), sparks: run.fate.deck };
  }
  private depart(at: Setting): void {
    if (this.role === 'guest') return;
    this.desk = { ...this.desk, lit: false };
    for (const g of this.guests) {
      Object.assign(g, { live: 0, next: 0, news: [], push: [], put: null, puppet: new Puppet() });
      g.link?.send({ t: 'place', at } satisfies FromHost);
    }
    void this.build(at, true).then((there) => there && this.guests.forEach((g) => this.admit(g)));
    this.room();
  }

  /** The run ends here. What the own hero has goes home, or what is left of it. */
  bank(how: Ending): void {
    const { realm: r, seat } = this;
    const h = r?.mode === 'depths' && r.hero(seat);
    if (!r || !h || this.counted === r) return;
    this.counted = r;
    this.o.home?.(haulOf(r.carry(), seat, h.cls, how, h.worn), how);
  }
  /** Everybody has a seat in the run, those who came later too. */
  private seated(run: Run): void {
    for (const m of this.mates) run.seats[m.seat] ??= seatOf(m.levels);
  }
  /** The rules of a place. The same words make the same place on both ends. */
  private make(at: Setting, auth: boolean, place?: Place): Realm {
    if (at.run) this.seated(at.run);
    const heroes: Seat[] = this.mates.map(({ seat, cls, name, dress, worn }) => ({ id: seat, cls, name, local: seat === this.seat, dress, worn }));
    const realm = new Realm({ ...(at.stone && at.run ? { stone: at.stone, run: at.run, place } : { place: grow(haven(), at.grown ?? NEW) }), config: at.config, heroes, crew: at.crew, seed: at.seed, weather: at.weather, sparks: at.sparks, mode: at.stone ? 'depths' : 'haven', auth, most: this.o.most?.() });
    for (const h of realm.heroes) h.gone = !h.local;
    realm.patient = this.patient;
    return realm;
  }
  private async build(at: Setting, auth: boolean): Promise<boolean> {
    const mine = this.epoch;
    if (!auth) at.dealt?.forEach((n, seat) => { const h = this.realm?.hero(seat); if (h) h.dealt = n; });
    if (at.how) this.bank(at.how);
    const realm = this.make(at, auth);
    Object.assign(this, { at, round: at.round, realm, next: null });
    this.live = false;
    this.mirror = auth ? null : new Mirror(realm, this.seat);
    Object.assign(this, { out: [], doings: [], rest: 0, wish: null });
    await this.o.load(realm);
    if (mine !== this.epoch || realm !== this.realm) return false;
    this.framed = this.moved = now();
    this.ahead = 0;
    // A guest waits for the host to tell what has happened there so far.
    if (auth) this.live = true;
    return true;
  }

  /* ------------------------------------------------------------ the place after this one */

  /** The next land of a drift is made while everybody still plays in this one, here and in the browsers of the guests. */
  private async foresee(at: Setting, auth: boolean): Promise<void> {
    const next: Next = { at, realm: null, ready: false };
    Object.assign(this, { next, waits: 0 });
    const steps = ground(at.run!, terms(at.stone!).order);
    let place: Place | null = null;
    while (!place) {
      for (const end = now() + BITE; !place && now() < end; ) {
        const { done, value } = steps.next();
        if (done) place = value;
      }
      await later(BITES);
      if (this.next !== next) return;
    }
    next.realm = this.make(at, auth, place);
    await this.stands(next);
  }
  /** The picture of the next place is made. Only then may anybody go there. */
  private async stands(next: Next): Promise<void> {
    await this.o.prepare?.(next.realm!);
    if (this.next !== next) return;
    next.ready = true;
    if (this.role === 'guest') this.say({ t: 'ready', round: next.at.round });
  }
  /** Its picture is gone, because the player wants all of it to look different. Everybody waits in the tunnel until there is another one. */
  async again(): Promise<void> {
    const { next } = this;
    if (!next?.realm) return;
    next.ready = false;
    if (this.role === 'guest') this.say({ t: 'ready', round: next.at.round, not: true });
    await this.stands(next);
  }
  private plan(r: Realm): void {
    const run = farther(r.carry());
    const at = this.setting(run, r.config);
    for (const g of this.guests) this.send(g, { t: 'next', at });
    void this.foresee(at, true);
  }
  /** Only where it is decided. True when everybody is in another place now. */
  private drifts(): boolean {
    const { realm: r, next } = this;
    if (!r || !(r.course instanceof Drift)) return false;
    if (!next) {
      if (r.time > FORESEES && r.phase !== 'lost') this.plan(r);
      return false;
    }
    if (!r.course.ready || !next.ready) return false;
    this.waits ||= now();
    if (now() - this.waits < LAGS && this.guests.some((g) => g.link && g.live && g.next !== next.at.round)) return false;
    this.crosses(r, next);
    return true;
  }
  private crosses(from: Realm, next: Next): void {
    const to = next.realm!;
    const by = crossOver(from, to);
    if (!by) return this.go(farther(from.carry()));
    this.steps(next, by);
    this.seats();
    const { round } = this;
    for (const g of this.guests) {
      const there = g.live > 0 && g.next === round;
      Object.assign(g, { live: there ? round : 0, ready: there ? round : 0, news: [], push: [], put: null, puppet: new Puppet() });
      this.send(g, there ? { t: 'cross', round, w: wholeOf(to) } : { t: 'place', at: next.at });
    }
    this.o.crossed?.(from, to, by);
  }
  /** From here on the next place is this one. */
  private steps(next: Next, by: Spot): void {
    for (const n of this.out) shiftNews(n, by);
    Object.assign(this, { realm: next.realm, round: next.at.round, at: next.at, next: null, doings: [], waits: 0 });
  }

  /** The heroes in the place are those in the room. */
  private seats(): void {
    const { realm } = this;
    if (!realm) return;
    if (realm.mode === 'depths') this.seated(realm.run);
    for (const h of [...realm.heroes]) if (!this.mates.some((m) => m.seat === h.id)) realm.leave(h.id);
    for (const m of this.mates) {
      const h = realm.hero(m.seat);
      if (!h) realm.enter({ id: m.seat, cls: m.cls, name: m.name, local: m.seat === this.seat, dress: m.dress, worn: m.worn }).gone = m.seat !== this.seat;
      else if (h.cls !== m.cls) {
        realm.swap(m.seat, m.cls);
        realm.wears(h, m.dress, m.worn);
      }
    }
  }

  /* ------------------------------------------------------------ what the player decides */

  /** The host lays something into the altar. */
  lay(desk: Desk): void {
    if (this.role === 'guest') return;
    this.desk = desk;
    this.room();
  }
  /** Another class. Only in the sanctuary: below there is no time for that. */
  swap(cls: ClassId): void {
    this.o.cls = cls;
    if (this.realm?.mode === 'depths') return;
    const levels = this.o.levels?.() ?? {};
    const { clothes } = this;
    if (this.role === 'guest') this.line?.send({ t: 'swap', cls, levels, ...clothes } satisfies FromGuest);
    else this.another(0, cls, levels, clothes);
    this.realm?.swap(this.seat, cls);
    this.wear();
  }
  /** The own hero has put something on or taken it off: at once, here and for everybody. */
  wear(): void {
    const { dress, worn } = this.clothes;
    const own = this.mates.find((m) => m.seat === this.seat);
    if (own) Object.assign(own, { dress, worn });
    const h = this.realm?.hero(this.seat);
    if (h) this.realm!.wears(h, dress, worn);
    if (this.role === 'guest' && this.live) this.doings.push({ k: 'dress', look: dress, worn });
  }
  /** Takes up what lies there and shines. True when it is on its way. */
  takes(id: number): boolean {
    const h = this.realm?.hero(this.seat);
    if (!h || !this.live) return false;
    if (this.role !== 'guest') return this.realm!.takes(h, id);
    this.doings.push({ k: 'take', id });
    return true;
  }
  /** Something was bought at home. */
  refit(): void {
    if (this.realm) this.swap(this.o.cls);
  }
  /** One of the two ways of the own class. True when it is on its way. */
  choose(path: PathId): boolean {
    const h = this.realm?.hero(this.seat);
    if (!h || !this.live || PATHS[path] !== h.cls) return false;
    if (this.role !== 'guest') return this.realm!.choosePath(h, path);
    this.doings.push({ k: 'path', path });
    return true;
  }
  /** One of what the own hero was offered, by its place in the list. -1 takes nothing, where that is allowed. */
  pick(id: number, n: number): boolean {
    const r = this.realm;
    if (!r || !this.live || !r.offers.some((o) => o.id === id && o.seat === this.seat)) return false;
    if (this.role !== 'guest') return picks(r, this.seat, id, n);
    this.doings.push({ k: 'pick', id, n });
    return true;
  }
  private another(seat: number, cls: ClassId, levels: Levels, clothes: Clothes): void {
    const m = this.mates.find((q) => q.seat === seat);
    if (!m || this.realm?.mode === 'depths') return;
    m.levels = levels;
    this.dresses(m, clothes.dress, clothes.worn);
    if (m.cls === cls) return;
    m.cls = cls;
    this.seats();
    this.room();
  }

  /* ------------------------------------------------------------ time */

  /** One picture. `rest` of a step is left over: so far between the last two steps everything is drawn. */
  frame(real: number, input: Input): number {
    this.framed = now();
    if (!this.live) return 1;
    // A press that no step has seen yet is not lost.
    const { wish } = this;
    this.wish = wish ? { ...input, roll: input.roll || wish.roll, jump: input.jump || wish.jump, element: input.element ?? wish.element, flask: input.flask ?? wish.flask, gift: input.gift || wish.gift, use: input.use || wish.use } : { ...input };
    const due = Math.min(LEAP, Math.max(0, real - this.ahead));
    this.ahead = 0;
    this.move(due);
    return this.rest / STEP;
  }

  news(): News[] {
    return this.out.splice(0);
  }

  private move(dt: number): void {
    const { realm: r, seat, role } = this;
    if (!r || !this.live) return;
    this.moved = now();
    this.rest += dt;
    const own = r.hero(seat);
    while (this.rest >= STEP) {
      this.rest -= STEP;
      const w = this.wish ?? IDLE(own?.aim ?? r.place.start);
      this.mirror?.step(STEP * r.config.pace);
      for (const g of this.guests) if (g.live) g.puppet.step(r, g.mate.seat, STEP * r.config.pace);
      if (role === 'guest') for (const k of ['gift', 'use'] as const) if (w[k]) this.doings.push({ k });
      r.step(STEP, { [seat]: w });
      this.wish = { ...w, roll: false, jump: false, element: null, flask: null, gift: false, use: false };
    }
    const list = r.take();
    this.out.push(...list);
    if (role === 'guest') this.report(list);
    else {
      this.share(list);
      if (this.drifts()) return;
    }
    this.post(now());
  }

  /** A guest tells what the own hero does. */
  private report(list: readonly News[]): void {
    const h = this.realm?.hero(this.seat);
    if (!h) return;
    for (const n of list) {
      if (n.e === 'act' && n.by === h.id) this.doings.push({ k: 'act', slot: n.slot, aim: { ...h.aim }, yaw: n.yaw, weave: [...h.weave], flow: list.some((q) => q.e === 'flow' && q.by === h.id) });
      else if (n.e === 'land' && n.by === h.id) this.doings.push({ k: 'land', at: { x: n.x, y: n.y, z: n.z } });
      else if (n.e === 'flask' && n.by === h.id) this.doings.push({ k: 'flask', which: n.which });
      else if (n.e === 'pit') this.doings.push({ k: 'fell' });
      else {
        const d = heard(n, h);
        if (d) this.doings.push(d);
      }
    }
  }
  /** The host tells everybody what has happened, but nobody what they have done themselves. */
  private share(list: readonly News[]): void {
    const r = this.realm!;
    for (const g of this.guests) {
      const { seat } = g.mate;
      if (g.live) for (const p of r.pushes) if (p.id === seat) g.push.push({ x: p.jx, y: p.jy, z: p.jz });
      // Whoever is still on the way in hears of that one thing later: else it would stand at the start, far from all others.
      for (const b of r.brought) if (b.id === seat) {
        setDown(r, r.hero(seat)!, b);
        Object.assign(g, { put: { x: b.x, y: b.y, z: b.z }, warp: g.warp + 1, push: [] });
      }
      if (!g.live) continue;
      for (const n of list) {
        const own = n.e === 'shot' ? n.s.by === seat : 'by' in n && n.by === seat;
        if (!own || !FORESEEN.has(n.e)) g.news.push(n);
      }
    }
    r.pushes.length = r.brought.length = 0;
  }

  /** Sends what is due. */
  private post(at: number): void {
    const { realm: r } = this;
    if (!r) return;
    if (this.role === 'guest') {
      const { line, doings } = this;
      const h = r.hero(this.seat);
      if (!line || !h) return;
      const swift = this.quick ? line.quick : undefined;
      const quick = swift?.open;
      if (quick && doings.length) this.say({ t: 'do', round: this.round, d: doings.splice(0), b: null });
      if (at < this.due) return;
      this.due = at + (quick ? QUICK_GAP : line.relayed ? RELAY_GAP : PLAIN_GAP) - 4;
      const bytes = packMe(h, this.round, this.warp, ++this.n);
      if (quick) swift.send(bytes);
      else this.say({ t: 'do', round: this.round, d: doings.splice(0), b: toText(bytes) });
      return;
    }
    const relayed = this.guests.filter((g) => g.link?.relayed).length;
    for (const g of this.guests) {
      const { link } = g;
      if (!link || !g.live || at < g.due) continue;
      const swift = g.quick ? link.quick : undefined;
      const quick = swift?.open;
      g.due = at + (quick ? QUICK_GAP : link.relayed ? RELAY_GAP * relayed : PLAIN_GAP) - 4;
      const bytes = packNow(r, this.round, ++g.n, r.hero(g.mate.seat) ?? r.place.start);
      if (quick) swift.send(bytes);
      if (quick && !g.news.length && !g.push.length && !g.put) continue;
      this.send(g, { t: 'news', round: this.round, list: g.news, push: g.push, put: g.put, warp: g.warp, b: quick ? null : toText(bytes) });
      Object.assign(g, { news: [], push: [], put: null });
    }
  }

  /** Whatever has to happen without anybody looking as well. */
  private beat(at: number): void {
    if (this.live && at - this.framed > STILL) {
      const gap = Math.min(LEAP, (at - this.moved) / 1000);
      this.ahead += gap;
      const own = this.realm?.hero(this.seat);
      this.wish = own ? IDLE(own.aim) : null;
      this.move(gap);
      if (at - this.framed > FORGET) this.out = [];
    }
    if (this.role === 'guest') {
      if (!this.line) return;
      if (at - this.heard > SILENCE) return this.lose();
      if (at - this.sent > PING_GAP) this.say({ t: 'ping' });
      return;
    }
    for (const g of [...this.guests]) {
      if (g.link && at - g.heard > SILENCE) this.drop(g);
      if (!g.link && at - g.lost > BACK) this.remove(g);
      else if (g.link && at - g.sent > PING_GAP) this.send(g, { t: 'ping' });
    }
  }

  /* ------------------------------------------------------------ the host and its guests */

  private send(g: Guest, m: FromHost): void {
    g.link?.send(m);
    g.sent = now();
  }
  private room(): void {
    const m: FromHost = { t: 'room', mates: this.mates, desk: this.desk };
    for (const g of this.guests) this.send(g, m);
    this.tell();
  }

  private answer(link: Link): void {
    let guest: Guest | null = null;
    // Whoever has not said who they are by then is not a player.
    const late = setTimeout(() => guest || link.close(), HELLO);
    link.onData((raw) => {
      const m = readGuest(raw);
      if (!m) return;
      if (guest) return void (guest.link === link && this.listen(guest, m));
      if (m.t === 'old') this.refuse(link, 'version');
      else if (m.t === 'hello') guest = this.welcome(link, m);
    });
    link.onClose(() => {
      clearTimeout(late);
      if (guest?.link === link) this.drop(guest);
    });
    link.quick?.onData((bytes) => guest?.link === link && this.place(guest, bytes));
  }
  private refuse(link: Link, why: Refusal): null {
    link.send({ t: 'refused', why } satisfies FromHost);
    setTimeout(() => link.close(), LAST_WORDS);
    return null;
  }

  private welcome(link: Link, m: Extract<FromGuest, { t: 'hello' }>): Guest | null {
    const at = now();
    let g = this.guests.find((q) => q.token === m.token);
    const way = link.relayed ? 'relayed' : 'direct';
    if (g) {
      // The same player from another tab, or back after the line was down.
      if (g.link) this.refuse(g.link, 'elsewhere');
      Object.assign(g.mate, { name: m.name, here: true, way });
    } else {
      const seat = [1, 2, 3].find((n) => !this.mates.some((q) => q.seat === n));
      if (this.mates.length >= PLAYERS || seat === undefined) return this.refuse(link, 'full');
      const mate: Mate = { seat, name: m.name, cls: m.cls, here: true, way, levels: m.levels, dress: m.dress, worn: m.worn };
      g = { token: m.token, mate, link, quick: false, heard: at, sent: at, due: 0, lost: 0, ready: 0, live: 0, next: 0, warp: 0, news: [], push: [], put: null, n: 0, puppet: new Puppet() };
      this.guests.push(g);
      this.mates.push(mate);
      this.mates.sort((a, b) => a.seat - b.seat);
      const { realm } = this;
      if (realm?.mode === 'depths') for (let n = Math.min(CATCH_UP, realm.level - 1); n > 0; n--) realm.due.push({ seat, level: realm.level });
    }
    const back = g.live === this.round;
    Object.assign(g, { link, quick: m.quick && !!link.quick, heard: at, live: 0, ready: 0, next: 0, news: [], push: [] });
    this.seats();
    const h = this.realm?.hero(g.mate.seat);
    // Whoever comes back finds the hero where it was.
    if (h && back) {
      setDown(this.realm!, h, h);
      Object.assign(g, { put: { x: h.x, y: h.y, z: h.z }, warp: g.warp + 1 });
    }
    this.send(g, { t: 'welcome', seat: g.mate.seat, quick: g.quick });
    this.room();
    if (this.at) this.send(g, { t: 'place', at: { ...this.at, how: null } });
    if (this.next) this.send(g, { t: 'next', at: this.next.at });
    return g;
  }

  /** The place is ready on both ends: the guest hears what has happened in it, and is in. */
  private admit(g: Guest): void {
    const { realm: r, round } = this;
    if (!r || !this.live || g.ready !== round || g.live === round) return;
    g.live = round;
    g.puppet = new Puppet();
    this.send(g, { t: 'whole', round, w: wholeOf(r) });
  }

  private listen(g: Guest, m: FromGuest | { t: 'old' }): void {
    g.heard = now();
    const r = this.realm;
    switch (m.t) {
      case 'ready':
        if (m.not) return void (g.next === m.round && (g.next = 0));
        if (m.round === this.next?.at.round) return void (g.next = m.round);
        g.ready = m.round;
        return this.admit(g);
      case 'swap':
        return this.another(g.mate.seat, m.cls, m.levels, m);
      case 'do': {
        if (m.round !== this.round || !g.live || !r) return;
        for (const d of m.d) this.does(r, g.mate.seat, d);
        const bytes = m.b && fromText(m.b);
        if (bytes) this.place(g, bytes);
        return;
      }
      case 'bye':
        return this.remove(g);
      default:
        return;
    }
  }
  /** A friend has put something on. Whoever comes later hears of it with the room. */
  private dresses(m: Mate, dress: string, worn: Worn): void {
    Object.assign(m, { dress, worn });
    const h = this.realm?.hero(m.seat);
    if (h) this.realm!.wears(h, dress, worn);
  }
  private does(r: Realm, seat: number, d: Doing): void {
    const h = r.hero(seat);
    if (!h || h.gone) return;
    if (h.down) {
      if (d.k === 'use' && h.down > 1.5) h.begs = true;
      return;
    }
    switch (d.k) {
      case 'act':
        // A little early is fine: the way here is never equally long.
        if (d.slot !== 'primary' && h.cool[d.slot] > 0.5) return;
        Object.assign(h, { aim: d.aim, yaw: d.yaw, weave: d.weave });
        return r.begin(h, d.slot, d.flow);
      case 'land':
        Object.assign(h, d.at);
        return r.alight(h);
      case 'fell':
        return r.fell(h);
      case 'take':
        return void r.takes(h, d.id);
      case 'dress': {
        const m = this.mates.find((q) => q.seat === seat);
        return m && this.dresses(m, d.look, d.worn);
      }
      case 'flask':
        if (h.flasks[d.which] > 0.5) r.drink(h, d.which);
        return;
      case 'gift':
        return void give(r, h);
      case 'use':
        // Beside somebody broken the same key was meant for them, and that comes with a word of its own.
        return void (!h.m.finish && !doomed(r, h) && r.touch(h));
      case 'pick':
        return void picks(r, seat, d.id, d.n);
      case 'path':
        return void r.choosePath(h, d.path);
      default:
        return does(r, h, d);
    }
  }
  private place(g: Guest, bytes: ArrayBuffer): void {
    g.heard = now();
    const m = readMe(bytes);
    if (m && this.realm && g.live && m.round === (this.round & 255) && m.warp === (g.warp & 255)) g.puppet.hear(this.realm, g.mate.seat, m);
  }

  /** The line is down. The seat is kept for a while. */
  private drop(g: Guest): void {
    g.link?.close();
    Object.assign(g, { link: null, lost: now() });
    g.mate.here = false;
    const h = this.realm?.hero(g.mate.seat);
    if (h) h.gone = true;
    this.room();
  }
  private remove(g: Guest): void {
    const { link } = g;
    g.link = null;
    if (link) setTimeout(() => link.close(), LAST_WORDS);
    this.guests.splice(this.guests.indexOf(g), 1);
    this.mates = this.mates.filter((m) => m !== g.mate);
    this.seats();
    this.room();
  }

  /* ------------------------------------------------------------ a guest */

  private say(m: FromGuest): void {
    this.line?.send(m);
    this.sent = now();
  }

  private async knock(mine: number): Promise<void> {
    while (mine === this.epoch) {
      try {
        const link = await (await this.o.adapter()).join(address(this.code!));
        if (mine !== this.epoch) return link.close();
        return this.greet(link, mine);
      } catch (e) {
        if (mine !== this.epoch) return;
        const why = e instanceof NetError && e.code !== 'taken' ? e.code : 'network';
        if (!this.away) return this.end(why);
        if (now() - this.lost > BACK) return this.end(why === 'notFound' ? 'hostLeft' : 'network');
        await later(AGAIN);
      }
    }
  }
  private greet(link: Link, mine: number): void {
    this.line = link;
    this.heard = now();
    const on = (): boolean => mine === this.epoch && this.line === link;
    link.onData((raw) => {
      const m = on() ? readHost(raw) : null;
      if (m) this.hear(m);
    });
    link.quick?.onData((bytes) => {
      if (!on()) return;
      this.heard = now();
      this.look(bytes);
    });
    link.onClose(() => on() && this.lose());
    const { token, name } = this.o.me;
    this.say({ t: 'hello', v: VERSION, token, name, cls: this.o.cls, quick: !!link.quick, levels: this.o.levels?.() ?? {}, ...this.clothes });
  }
  private look(bytes: ArrayBuffer): void {
    const m = readNow(bytes);
    if (m && this.live && m.round === (this.round & 255)) this.mirror?.now(m);
  }

  private hear(m: FromHost): void {
    this.heard = now();
    switch (m.t) {
      case 'welcome':
        Object.assign(this, { seat: m.seat, quick: m.quick, warp: 0 });
        return;
      case 'refused':
        return this.end(m.why);
      case 'room':
        this.mates = m.mates.map((q) => ({ ...q, way: q.seat === this.seat ? 'self' : q.way }));
        this.desk = m.desk;
        this.seats();
        return this.tell();
      case 'place':
        return void this.build(m.at, false).then((there) => there && this.say({ t: 'ready', round: m.at.round }));
      case 'next':
        if (this.realm && m.at.run && m.at.round === this.round + 1) void this.foresee(m.at, false);
        return;
      case 'cross': {
        const { realm: from, next } = this;
        const to = next?.realm;
        if (!from || !to || m.round !== next!.at.round) return;
        const by = crossOver(from, to);
        if (!by) return;
        this.steps(next!, by);
        this.mirror = new Mirror(to, this.seat);
        adopt(to, m.w);
        this.seats();
        this.o.crossed?.(from, to, by);
        return;
      }
      case 'whole': {
        const { realm } = this;
        if (!realm || m.round !== this.round || this.live) return;
        adopt(realm, m.w);
        this.framed = this.moved = now();
        Object.assign(this, { live: true, joining: false, away: false });
        return this.tell();
      }
      case 'news': {
        const { mirror } = this;
        if (!mirror || !this.live || m.round !== this.round) return;
        if (m.put) mirror.put(m.put);
        this.warp = m.warp;
        for (const j of m.push) mirror.push(j);
        this.out.push(...mirror.news(m.list));
        const bytes = m.b && fromText(m.b);
        if (bytes) this.look(bytes);
        return;
      }
      case 'bye':
        return this.end('hostLeft');
      default:
        return;
    }
  }
  /** Looks for the way back. Nothing moves meanwhile. */
  private lose(): void {
    const { line } = this;
    this.line = null;
    line?.close();
    if (this.joining && !this.away) return this.end('network');
    if (!this.away) this.lost = now();
    Object.assign(this, { away: true, live: false });
    this.tell();
    void this.knock(this.epoch);
  }
}
