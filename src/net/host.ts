import emoji from 'virtual:bluemoji';
import { cleanAllRules, SHELF, type Shelf } from '../games/cores';
import type { BotLevel, Driver, GameCore } from '../games/types';
import { FRAMES, PORTRAIT_COUNT } from '../profile/cosmetics';
import { CALLS } from '../profile/design';
import { BACKS } from '../scene/palette';
import { CUSTOM_LIMIT, StickerCache } from '../stickers/custom';
import type { HostPort, Link } from './adapter';
import { cleanProfile, PROTOCOL, ROOM_SEATS, wireBack, type LobbySeat, type LobbyState, type Profile, type ToGuest, type ToHost } from './protocol';

interface Seat extends LobbySeat {
  token: string;
  /** Image data URL when avatar === "img". */
  image: string | null;
  seen: number;
}

/** Custom stickers on one connection: what this player has uploaded here, and which pictures they already have. */
interface Album {
  own: StickerCache;
  has: Set<string>;
}

interface Snapshot {
  v: number;
  code: string;
  game: string;
  /** By game id. */
  rules: Record<string, unknown>;
  seats: Seat[];
  /** The running match in full, or null in the lobby. Never leaves this browser. */
  state: unknown;
  /** What each game remembers of its last match in this room. */
  past?: Record<string, unknown>;
  at: number;
}

const SAVE_KEY = 'anun.host';
const STALE = 2 * 60 * 60 * 1000;
const SILENCE = 14000;

const BOT_NAMES = ['Kyiv-8', 'Bora', 'Mavka', 'Pixel', 'Tesla', 'Iskra', 'Zubr', 'Nova', 'Orel', 'Lumen', 'Dzhura', 'Echo'];

export function savedHost(): Snapshot | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(SAVE_KEY) ?? 'null') as Snapshot | null;
    return s && s.v === PROTOCOL && Date.now() - s.at < STALE ? s : null;
  } catch {
    return null;
  }
}
export const forgetHost = (): void => sessionStorage.removeItem(SAVE_KEY);

/**
 * The single source of truth for a room. Runs in the host's browser, keeps people and bots together
 * while games change, validates every guest message, and sends each seat only what that seat may see.
 * It knows no game's rules: everything specific goes through the GameCore on the table.
 */
export class HostGame {
  private seats: Seat[] = [];
  private game: string;
  private readonly rules: Record<string, unknown>;
  private state: unknown = null;
  private past: Record<string, unknown> = {};
  /** Places of people who dropped out of the lobby, by token: a reload does not cost anybody their team. */
  private readonly kept = new Map<string, string>();
  /** The language the host reads the game in right now. */
  lang: () => string = () => 'en';
  private driver: Driver | null = null;
  private readonly links = new Map<string, (m: ToGuest) => void>();
  private readonly closers = new Map<string, () => void>();
  private readonly albums = new Map<string, Album>();
  private seq = 0;
  private deadline: number | null = null;
  private busyUntil = 0;
  private readonly pulse: ReturnType<typeof setInterval>;
  private dead = false;

  constructor(
    readonly code: string,
    private readonly port: HostPort | null,
    setup: { game: string; rules: Record<string, unknown> },
    restore?: Snapshot | null,
    private readonly shelf: Shelf = SHELF,
  ) {
    const { game, rules } = restore ?? setup;
    this.game = this.playable(game) ? game : Object.keys(shelf.cores)[0]!;
    this.rules = cleanAllRules(rules, shelf.cores);
    if (restore && this.game === restore.game) {
      this.seats = restore.seats.map((s) => ({ ...s, online: s.bot !== null, seen: Date.now() }));
      this.state = restore.state;
      this.past = restore.past ?? {};
      if (this.state) this.driver = this.seatDriver();
    }
    port?.onGuest((link) => this.accept(link));
    this.pulse = setInterval(() => this.checkSilence(), 3000);
  }

  private playable(id: string): boolean {
    return Object.hasOwn(this.shelf.cores, id);
  }

  private get core(): GameCore {
    return this.shelf.cores[this.game]!;
  }

  /* ------------------------------------------------------------ membership */

  /** The host's own player: same protocol, no network. */
  attachLocal(token: string, profile: Profile, receive: (m: ToGuest) => void): (m: ToHost) => void {
    const id = this.enter(token, profile, receive, true);
    return (m) => id && this.handle(id, m);
  }

  private accept(link: Link): void {
    let id: string | null = null;
    const send = (m: ToGuest) => link.send(m);
    link.onData((raw) => {
      const m = raw as ToHost;
      if (!m || typeof m !== 'object') return;
      if (m.t === 'hello' && !id) {
        if (m.v !== PROTOCOL) {
          send({ t: 'refused', reason: 'version' });
          return;
        }
        id = this.enter(String(m.token).slice(0, 64), m.profile, send, false);
        if (id) this.closers.set(id, () => link.close());
        return;
      }
      if (id && this.links.get(id) === send) this.handle(id, m);
    });
    link.onClose(() => id && this.links.get(id) === send && this.drop(id));
  }

  private enter(token: string, rawProfile: unknown, send: (m: ToGuest) => void, host: boolean): string | null {
    const p = cleanProfile(rawProfile);
    let seat = this.seats.find((s) => s.token === token && s.bot === null);
    if (!seat && this.state) {
      const free = this.freeSeat(p.name);
      if (!free && !(this.core.seating && this.seats.length < ROOM_SEATS)) {
        send({ t: 'refused', reason: 'playing' });
        return null;
      }
      if (free) {
        free.bot = null;
        free.token = token;
        seat = free;
      }
    }
    if (!seat) {
      if (this.seats.length >= ROOM_SEATS) {
        send({ t: 'refused', reason: 'full' });
        return null;
      }
      seat = { id: crypto.randomUUID().slice(0, 8), token, name: '', avatar: 'p0', image: null, back: 'ember', frame: 'none', title: 'rookie', level: 1, medal: null, bot: null, host, online: true, vote: null, seen: 0, ...(this.core.seating && { role: null }) };
      this.seats.push(seat);
      const place = this.kept.get(token);
      if (place && !this.state && this.isFree(place)) seat.role = place;
    }
    this.applyProfile(seat, p);
    seat.host = host;
    seat.online = true;
    seat.seen = Date.now();
    this.links.set(seat.id, send);
    this.albums.set(seat.id, { own: new StickerCache(CUSTOM_LIMIT), has: new Set() });
    send({ t: 'welcome', id: seat.id });
    for (const s of this.seats) if (s.image) send({ t: 'avatar', id: s.id, data: s.image });
    this.syncLobby();
    if (this.state) {
      this.sendGame(seat.id, [], true);
      this.driver?.update();
    }
    return seat.id;
  }

  /** A seat for somebody who joins while a match is on. */
  private freeSeat(name: string): Seat | undefined {
    const idle = this.seats.filter((s) => s.bot === null && !s.online);
    const { seating } = this.core;
    // Back to an own abandoned seat (new tab, new token), else a bot's, else any empty one.
    if (!seating) return idle.find((s) => s.name === name) ?? this.seats.find((s) => s.bot !== null) ?? idle[0];
    // With teams and secrets a newcomer only watches. A seat that knows something waits for its own tab.
    const open = idle.filter((s) => !seating.secret(this.state, this.seats.indexOf(s)));
    const late = seating.roles(this.state).length;
    return open.find((s) => s.name === name) ?? open.find((s) => this.seats.indexOf(s) >= late);
  }

  private applyProfile(seat: Seat, p: Profile): void {
    const { name, avatar: _, ...flair } = p;
    // Older tabs send no style: whatever the seat wore before must not stay on it.
    Object.assign(seat, { style: undefined }, flair, { name: this.uniqueName(name, seat.id) });
    const image = p.avatar.startsWith('data:') ? p.avatar : null;
    seat.avatar = image ? 'img' : p.avatar;
    if (image !== seat.image) {
      seat.image = image;
      if (image) this.broadcast({ t: 'avatar', id: seat.id, data: image });
    }
  }

  private uniqueName(name: string, id: string): string {
    const taken = new Set(this.seats.filter((s) => s.id !== id).map((s) => s.name));
    if (!taken.has(name)) return name;
    for (let i = 2; ; i++) if (!taken.has(`${name.slice(0, 11)} ${i}`)) return `${name.slice(0, 11)} ${i}`;
  }

  private drop(id: string): void {
    this.links.delete(id);
    this.albums.delete(id);
    this.closers.delete(id);
    const seat = this.seats.find((s) => s.id === id);
    if (!seat || seat.bot) return;
    seat.online = false;
    if (!this.state) {
      this.seats = this.seats.filter((s) => s !== seat);
      if (seat.role) this.kept.set(seat.token, seat.role);
    }
    this.syncLobby();
    // A bot minds the seat until its owner comes back with the same token.
    this.driver?.update();
  }

  private checkSilence(): void {
    const now = Date.now();
    for (const s of [...this.seats]) if (!s.bot && !s.host && s.online && now - s.seen > SILENCE) this.drop(s.id);
  }

  kick(id: string): void {
    const seat = this.seats.find((s) => s.id === id);
    if (!seat || seat.host) return;
    if (this.state) {
      // Mid-game the seat has to stay: hand it to a bot.
      this.links.get(id)?.({ t: 'refused', reason: 'kicked' });
      this.links.delete(id);
      this.albums.delete(id);
      const plays = this.plays(seat);
      seat.bot = plays ? 'smart' : null;
      seat.medal = null;
      seat.token = '';
      seat.online = plays;
      seat.vote = null;
      this.driver?.update();
    } else {
      this.links.get(id)?.({ t: 'refused', reason: 'kicked' });
      this.links.delete(id);
      this.albums.delete(id);
      this.seats = this.seats.filter((s) => s !== seat);
    }
    const close = this.closers.get(id);
    this.closers.delete(id);
    if (close) setTimeout(close, 300);
    this.syncLobby();
  }

  /* ------------------------------------------------------------ lobby (host only) */

  /** `role` puts it straight on a team, in games that have them. */
  addBot(level: BotLevel, role: string | null = null): void {
    if (this.state || this.seats.length >= ROOM_SEATS) return;
    const names = new Set(this.seats.map((s) => s.name));
    const free = BOT_NAMES.filter((n) => !names.has(n));
    const name = free[Math.floor(Math.random() * free.length)] ?? `Bot ${this.seats.length}`;
    const worn = new Set(this.seats.map((s) => s.avatar));
    const faces = Array.from({ length: PORTRAIT_COUNT }, (_, i) => `p${i}`).filter((p) => !worn.has(p));
    const any = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
    const back = any(BACKS);
    this.seats.push({
      id: crypto.randomUUID().slice(0, 8),
      token: '',
      name,
      avatar: faces[Math.floor(Math.random() * faces.length)] ?? 'p0',
      image: null,
      back: wireBack(back),
      style: { back, call: any(CALLS) },
      frame: any(FRAMES).id,
      title: 'rookie',
      level: 1,
      medal: null,
      bot: level,
      host: false,
      online: true,
      vote: null,
      seen: 0,
      ...(this.core.seating && { role: this.isFree(role) ? role : null }),
    });
    this.syncLobby();
  }

  setBot(id: string, level: BotLevel): void {
    const s = this.seats.find((x) => x.id === id);
    if (s?.bot) {
      s.bot = level;
      this.syncLobby();
    }
  }

  /* ------------------------------------------------------------ free seating */

  /** Has a part in the match, rather than watching it. */
  private plays(s: Seat): boolean {
    const { seating } = this.core;
    return !seating || seating.places(this.rules[this.game]).some((p) => p.role === s.role && !p.idle);
  }

  private isFree(role: string | null): boolean {
    const place = this.core.seating?.places(this.rules[this.game]).find((p) => p.role === role);
    return !!place && !place.idle && !(place.single && this.seats.some((s) => s.role === role));
  }

  /** Somebody picks a place. A person holding it keeps it; a bot makes way. Returns false when it is taken. */
  private sit(seat: Seat, role: string | null): boolean {
    const { seating } = this.core;
    if (this.state || !seating) return true;
    if (role !== null) {
      const place = seating.places(this.rules[this.game]).find((p) => p.role === role);
      if (!place) return true;
      const holder = place.single ? this.seats.find((s) => s !== seat && s.role === role) : undefined;
      if (holder && !holder.bot) return false;
      if (holder) holder.role = place.spare ?? null;
    }
    seat.role = role;
    this.syncLobby();
    return true;
  }

  /** Places that do not exist under the current rules are given up; without teams nobody has one. */
  private checkRoles(): void {
    const { seating } = this.core;
    const places = seating?.places(this.rules[this.game]);
    for (const s of this.seats) {
      if (!places) delete s.role;
      else if (!s.role || !places.some((p) => p.role === s.role)) s.role = null;
    }
  }

  /** Mixes the teams, or evens them out. Whoever chose to watch keeps watching. */
  arrange(how: 'shuffle' | 'balance'): void {
    if (this.state || !this.core.seating) return;
    const roles = this.core.seating.arrange(this.rules[this.game], how, this.seats.map((s) => s.role ?? null), Math.random);
    this.seats.forEach((s, i) => (s.role = roles[i] ?? null));
    this.syncLobby();
  }

  /** Bots take every place a match cannot start without. */
  fillRoles(level: BotLevel): void {
    if (this.state || !this.core.seating) return;
    this.fillIdle();
    for (const role of this.missing()) this.addBot(level, role);
    this.syncLobby();
  }

  private missing(): string[] {
    return this.core.seating?.missing(this.rules[this.game], this.seats.map((s) => s.role ?? null)) ?? [];
  }

  /** Bots never stand about: they take what is missing, and whoever is left over joins a team as well. */
  private fillIdle(): void {
    const places = this.core.seating?.places(this.rules[this.game]).filter((p) => !p.single && !p.idle);
    if (!places) return;
    const crowd = (role: string): number => this.seats.filter((s) => s.role === role).length;
    for (const s of this.seats) if (s.bot && !s.role) s.role = this.missing()[0] ?? places.reduce((a, b) => (crowd(b.role) < crowd(a.role) ? b : a)).role;
  }

  /** Puts another game on the table. Everybody stays in their seat. */
  selectGame(id: string): void {
    if (this.state || id === this.game || !this.playable(id)) return;
    this.game = id;
    for (const s of this.seats) if (s.vote === id) s.vote = null;
    this.checkRoles();
    this.fillIdle();
    this.syncLobby();
  }

  /** Returns the rules now in force. */
  setRules(patch: object): unknown {
    if (!this.state) {
      this.rules[this.game] = this.core.cleanRules({ ...(this.rules[this.game] as object), ...patch });
      this.checkRoles();
      // A smaller mode has no use for the bots of the team that is gone.
      if (this.core.seating) this.seats = this.seats.filter((s) => !s.bot || s.role);
      this.syncLobby();
    }
    return this.rules[this.game];
  }

  /** Starts a match, or the next one with the same people. */
  start(): void {
    const { core } = this;
    const rules = this.rules[this.game];
    const roles = (): (string | null)[] => this.seats.map((s) => s.role ?? null);
    if (core.seating) {
      if (core.seating.missing(rules, roles()).length) return;
      // Bots without a place, and people who left while they were only watching, have no part in this match.
      this.seats = this.seats.filter((s) => this.plays(s) || (!s.bot && s.online));
    }
    const players = this.seats.length;
    if (players < core.minPlayers || players > core.maxPlayers) return;
    this.endMatch();
    const seed = crypto.getRandomValues(new Uint32Array(1))[0]!;
    const { state, events } = core.create({ players, rules, seed, lang: this.lang(), past: this.past[this.game], ...(core.seating && { roles: roles() }) });
    this.state = state;
    this.driver = this.seatDriver();
    this.syncLobby();
    this.publish(events);
  }

  backToLobby(): void {
    this.endMatch();
    this.seats = this.seats.filter((s) => s.online || s.bot);
    this.syncLobby();
  }

  close(): void {
    if (this.dead) return;
    this.dead = true;
    // The host's own client is the one leaving: only guests need the goodbye.
    this.broadcast({ t: 'bye' }, this.seats.find((s) => s.host)?.id);
    this.driver?.stop();
    clearInterval(this.pulse);
    forgetHost();
    // Give the goodbye a moment to leave the socket.
    setTimeout(() => this.port?.close(), 250);
  }

  /** Stops driving the room without telling anyone: used when the page itself is going away. */
  suspend(): void {
    this.save();
  }

  /* ------------------------------------------------------------ messages */

  private handle(id: string, m: ToHost): void {
    const index = this.seats.findIndex((s) => s.id === id);
    const seat = this.seats[index];
    if (!seat) return;
    seat.seen = Date.now();
    switch (m.t) {
      case 'ping':
        this.links.get(id)?.({ t: 'pong' });
        break;
      case 'profile':
        this.applyProfile(seat, cleanProfile(m.profile));
        this.syncLobby();
        break;
      case 'sticker': {
        if (this.state) this.relaySticker(id, index, m.s);
        break;
      }
      case 'art':
        this.albums.get(id)?.own.add(m.id, m.data);
        break;
      case 'vote': {
        const wish = m.game;
        const known = typeof wish === 'string' && wish !== this.game && (this.playable(wish) || this.shelf.planned.some((g) => g.id === wish));
        if (seat.host || !(known || wish === null)) break;
        seat.vote = wish;
        this.syncLobby();
        break;
      }
      case 'role':
        if ((typeof m.role === 'string' || m.role === null) && !this.sit(seat, m.role)) this.links.get(id)?.({ t: 'reject', error: 'placeTaken' });
        break;
      case 'act': {
        if (!this.state || !m.action || typeof m.action !== 'object') break;
        const action = this.core.claim(m.action, index, seat.host);
        if (action === null) break;
        const error = this.apply(action);
        if (error) this.links.get(id)?.({ t: 'reject', error });
        break;
      }
      case 'bye':
        this.drop(id);
        break;
    }
  }

  /** A custom picture goes along only with its first throw; everybody who already has it gets just the id. */
  private relaySticker(from: string, seat: number, s: unknown): void {
    const custom = typeof s === 'string';
    const data = custom ? this.albums.get(from)?.own.get(s) : undefined;
    if (custom ? !data : !(Number.isInteger(s) && (s as number) >= 0 && (s as number) < emoji.length)) return;
    for (const [id, send] of this.links) {
      if (id === from) continue;
      const has = this.albums.get(id)?.has;
      if (custom && data && !has?.has(s)) {
        has?.add(s);
        send({ t: 'art', id: s, data });
      }
      send({ t: 'sticker', seat, s: s as number | string });
    }
  }

  private broadcast(m: ToGuest, except?: string): void {
    for (const [id, send] of this.links) if (id !== except) send(m);
  }

  private syncLobby(): void {
    if (this.dead) return;
    const lobby: LobbyState = {
      code: this.code,
      game: this.game,
      rules: this.rules[this.game],
      playing: this.state !== null,
      open: this.port !== null,
      // Tokens, uploaded pictures and timings stay here.
      seats: this.seats.map(({ token: _t, image: _i, seen: _s, ...seat }) => seat),
    };
    this.broadcast({ t: 'lobby', lobby });
    this.save();
  }

  private save(): void {
    if (this.dead) return;
    const snap: Snapshot = { v: PROTOCOL, code: this.code, game: this.game, rules: this.rules, seats: this.seats, state: this.state, past: this.past, at: Date.now() };
    try {
      sessionStorage.setItem(SAVE_KEY, JSON.stringify(snap));
    } catch {
      // Storage full or blocked: resuming after a reload is a convenience, not a requirement.
    }
  }

  /* ------------------------------------------------------------ running the match */

  /** Bots and clocks belong to the game, so it gets a small window onto the match and nothing else. */
  private seatDriver(): Driver {
    const host = this;
    return this.core.driver({
      get state() {
        return host.state;
      },
      get seats() {
        return host.seats;
      },
      get wait() {
        return Math.max(0, host.busyUntil - Date.now());
      },
      setDeadline: (at) => void (host.deadline = at),
      act: (action) => host.apply(action),
    });
  }

  private endMatch(): void {
    if (this.state && this.core.memory) this.past[this.game] = this.core.memory(this.state);
    this.driver?.stop();
    this.driver = null;
    this.state = null;
    this.deadline = null;
    this.busyUntil = 0;
  }

  private apply(action: unknown): string | null {
    if (!this.state || this.dead) return 'wrongPhase';
    const r = this.core.reduce(this.state, action);
    if ('error' in r) return r.error;
    this.state = r.state;
    // Somebody who joined a team during the match keeps that place for the next one.
    const roles = this.core.seating?.roles(r.state);
    const moved = roles ? this.seats.filter((s, i) => roles[i] !== undefined && roles[i] !== s.role) : [];
    for (const s of moved) s.role = roles![this.seats.indexOf(s)]!;
    if (moved.length) this.syncLobby();
    this.publish(r.events);
    return null;
  }

  private publish(events: unknown[]): void {
    this.seq++;
    this.busyUntil = Math.max(this.busyUntil, Date.now()) + this.core.seconds(events) * 1000;
    this.driver?.update();
    for (const id of this.links.keys()) this.sendGame(id, events, false);
    this.save();
  }

  private sendGame(id: string, events: unknown[], resync: boolean): void {
    const seat = this.seats.findIndex((s) => s.id === id);
    if (!this.state || seat < 0) return;
    this.links.get(id)?.({
      t: 'game',
      game: this.game,
      seq: this.seq,
      view: this.core.viewFor(this.state, seat),
      events: this.core.eventsFor(events, seat),
      left: this.deadline === null ? null : Math.max(0, this.deadline - Date.now()),
      resync,
    });
  }
}
