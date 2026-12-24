import emoji from 'virtual:bluemoji';
import { cleanAllRules, SHELF, type Shelf } from '../games/cores';
import type { BotLevel, Driver, GameCore } from '../games/types';
import { LEASE, SeatLedger, type Claim } from '../network/resilience/sessionIdentity';
import { FRAMES, PORTRAIT_COUNT } from '../profile/cosmetics';
import { CALLS } from '../profile/design';
import { BACKS } from '../scene/palette';
import { CUSTOM_LIMIT, StickerCache } from '../stickers/custom';
import type { HostPort, Link } from './adapter';
import { cleanProfile, PROTOCOL, ROOM_SEATS, wireBack, type LobbySeat, type LobbyState, type Profile, type RefuseReason, type ToGuest, type ToHost } from './protocol';

interface Seat extends LobbySeat {
  /** What its owner proves the seat with. Empty for bots. */
  token: string;
  /** Who that is, unless their tab is too old to say. */
  player?: string;
  /** Image data URL when avatar === "img". */
  image: string | null;
  /** The last sign of life. 0 for somebody who left on purpose. */
  seen: number;
}

/** One connection. A player who comes back gets another one. */
interface Line {
  send(m: ToGuest): void;
  close(): void;
  /** Custom stickers: what this player has uploaded here, and which pictures they already have. */
  own: StickerCache;
  has: Set<string>;
  /** Said goodbye, was removed or was replaced: nothing it says counts any more. */
  over: boolean;
}
const newLine = (send: Line['send'], close: Line['close']): Line => ({ send, close, own: new StickerCache(CUSTOM_LIMIT), has: new Set(), over: false });

type Hello = Pick<Extract<ToHost, { t: 'hello' }>, 'token' | 'player' | 'profile'>;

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
/** How long a seat waits for its owner before somebody else may have it. */
const HOLD = 60_000;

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
  private readonly owners: SeatLedger<Line>;
  /** Places of people who dropped out of the lobby, by token: a long absence does not cost anybody their team. */
  private readonly kept = new Map<string, string>();
  /** The language the host reads the game in right now. */
  lang: () => string = () => 'en';
  private driver: Driver | null = null;
  /** Who is here right now, by seat. */
  private readonly lines = new Map<string, Line>();
  private seq = 0;
  private deadline: number | null = null;
  private busyUntil = 0;
  private readonly pulse: ReturnType<typeof setInterval>;
  private checked = Date.now();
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
    this.owners = new SeatLedger(this.seats.filter((s) => s.token).map((s) => ({ seat: s.id, playerId: s.player ?? null, token: s.token })));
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
    const id = this.enter({ token, profile }, newLine(receive, () => {}), true);
    return (m) => id && this.handle(id, m);
  }

  private accept(link: Link): void {
    const line = newLine((m) => link.send(m), () => link.close());
    let hello: Hello | null = null;
    let id: string | null = null;
    link.onData((raw) => {
      const m = raw as ToHost;
      if (!m || typeof m !== 'object' || line.over) return;
      if (m.t === 'hello' && !hello) {
        if (m.v !== PROTOCOL) return line.send({ t: 'refused', reason: 'version' });
        hello = m;
        id = this.enter(hello, line, false);
        return;
      }
      if (!hello || !id) return;
      if (m.t === 'bye') {
        line.over = true;
        return this.drop(id, line, true);
      }
      if (m.t === 'profile') hello = { ...hello, profile: m.profile };
      // Silent for so long that it counted as gone, and now it speaks again.
      if (this.lines.get(id) !== line) id = this.enter(hello, line, false);
      if (id) this.handle(id, m);
    });
    link.onClose(() => {
      line.over = true;
      if (id) this.drop(id, line);
    });
  }

  private enter(hello: Hello, line: Line, host: boolean): string | null {
    const refuse = (reason: RefuseReason): null => {
      line.send({ t: 'refused', reason });
      return null;
    };
    const p = cleanProfile(hello.profile);
    const token = String(hello.token).slice(0, 64);
    let who: Claim & { playerId?: string } = { sessionToken: token, ...(typeof hello.player === 'string' && { playerId: hello.player.slice(0, 64) }) };
    let answer = this.owners.claim(who, line);
    // A wrong secret opens nothing. Whoever that is may still come in as somebody new, known by this secret alone.
    if (answer.kind === 'refused') answer = this.owners.claim((who = { sessionToken: token }), line);
    if (answer.kind === 'refused') return refuse('version');
    const own = answer.kind === 'returned' ? answer.seat : null;
    if (answer.kind === 'returned' && answer.replaced) this.hangUp(answer.replaced, 'elsewhere');

    let seat = this.seats.find((s) => s.id === own);
    if (!seat && this.state) {
      seat = this.freeSeat(p.name);
      if (!seat && !(this.core.seating && this.seats.length < ROOM_SEATS)) return refuse('playing');
      if (seat) seat.bot = null;
    }
    if (!seat) {
      if (this.seats.length >= ROOM_SEATS) return refuse('full');
      seat = { id: crypto.randomUUID().slice(0, 8), token, name: '', avatar: 'p0', image: null, back: 'ember', frame: 'none', title: 'rookie', level: 1, medal: null, bot: null, host, online: true, vote: null, seen: 0, ...(this.core.seating && { role: null }) };
      this.seats.push(seat);
      const place = this.kept.get(token);
      if (place && !this.state && this.isFree(place)) seat.role = place;
    }
    if (seat.id !== own) {
      this.owners.assign(seat.id, who, line);
      delete seat.isLazyAuto;
    }
    seat.token = token;
    seat.player = who.playerId;
    this.applyProfile(seat, p);
    seat.host = host;
    seat.online = true;
    seat.seen = Date.now();
    this.lines.set(seat.id, line);
    line.send({ t: 'welcome', id: seat.id });
    for (const s of this.seats) if (s.image) line.send({ t: 'avatar', id: s.id, data: s.image });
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
    // Whoever has just dropped out is on the way back. A name proves nothing, except for tabs too old to do better.
    const given = (s: Seat): boolean => this.isLongGone(s);
    const own = (s: Seat): boolean => s.name === name && (!s.player || given(s));
    if (!seating) return idle.find(own) ?? this.seats.find((s) => s.bot !== null) ?? idle.find(given);
    // With teams and secrets a newcomer only watches. A seat that knows something waits for its owner.
    const open = idle.filter((s) => !seating.secret(this.state, this.seats.indexOf(s)));
    const late = seating.roles(this.state).length;
    return open.find(own) ?? open.find((s) => given(s) && this.seats.indexOf(s) >= late);
  }

  private isLongGone(s: Seat): boolean {
    return !s.bot && !s.online && Date.now() - s.seen > HOLD;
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

  /** A line is gone. The seat waits for its owner, unless they left on purpose. */
  private drop(id: string, line: Line, forGood = false): void {
    const now = this.lines.get(id);
    // Already back on another line.
    if (now && now !== line) return;
    this.lines.delete(id);
    this.owners.drop(id, line);
    const seat = this.seats.find((s) => s.id === id);
    if (!seat || seat.bot) return;
    seat.online = false;
    delete seat.isLazyAuto;
    if (forGood) seat.seen = 0;
    if (!this.state) this.clear((s) => this.isLongGone(s));
    this.syncLobby();
    // A bot minds the seat until its owner comes back.
    this.driver?.update();
  }

  /** Takes seats away from the table. Returns whether there were any. */
  private clear(gone: (s: Seat) => boolean): boolean {
    const out = this.seats.filter(gone);
    for (const s of out) {
      this.owners.forget(s.id);
      if (s.role && s.token) this.kept.set(s.token, s.role);
    }
    this.seats = this.seats.filter((s) => !out.includes(s));
    return out.length > 0;
  }

  private checkSilence(): void {
    const now = Date.now();
    // Even a hidden tab checks once a minute. After a longer break this device was asleep, and that is nobody else's fault.
    const slept = now - this.checked > LEASE;
    this.checked = now;
    for (const s of [...this.seats]) {
      if (s.bot || s.host) continue;
      if (slept && s.seen) s.seen = now;
      const line = this.lines.get(s.id);
      if (line && now - s.seen > SILENCE) this.drop(s.id, line);
    }
    if (!this.state && this.clear((s) => this.isLongGone(s))) this.syncLobby();
  }

  private hangUp(line: Line, reason: RefuseReason): void {
    line.over = true;
    line.send({ t: 'refused', reason });
    // The message has to leave first.
    setTimeout(() => line.close(), 300);
  }

  kick(id: string): void {
    const seat = this.seats.find((s) => s.id === id);
    if (!seat || seat.host) return;
    const line = this.lines.get(id);
    if (line) this.hangUp(line, 'kicked');
    this.lines.delete(id);
    if (this.state) {
      // Mid-game the seat has to stay: hand it to a bot.
      this.owners.forget(id);
      const plays = this.plays(seat);
      seat.bot = plays ? 'smart' : null;
      seat.medal = null;
      seat.token = '';
      seat.player = undefined;
      seat.online = plays;
      seat.vote = null;
      this.driver?.update();
    } else this.clear((s) => s === seat);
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
      this.clear((s) => !this.plays(s) && (!!s.bot || !s.online));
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
    for (const s of this.seats) delete s.isLazyAuto;
    this.clear((s) => this.isLongGone(s));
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
        this.lines.get(id)?.send({ t: 'pong' });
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
        this.lines.get(id)?.own.add(m.id, m.data);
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
        if ((typeof m.role === 'string' || m.role === null) && !this.sit(seat, m.role)) this.lines.get(id)?.send({ t: 'reject', error: 'placeTaken' });
        break;
      case 'auto':
        if (!this.state || typeof m.on !== 'boolean' || m.on === !!seat.isLazyAuto) break;
        if (m.on) seat.isLazyAuto = true;
        else delete seat.isLazyAuto;
        this.syncLobby();
        break;
      case 'act': {
        if (!this.state || !m.action || typeof m.action !== 'object') break;
        const action = this.core.claim(m.action, index, seat.host);
        if (action === null) break;
        const error = this.apply(action);
        if (error) this.lines.get(id)?.send({ t: 'reject', error });
        break;
      }
    }
  }

  /** A custom picture goes along only with its first throw; everybody who already has it gets just the id. */
  private relaySticker(from: string, seat: number, s: unknown): void {
    const custom = typeof s === 'string';
    const data = custom ? this.lines.get(from)?.own.get(s) : undefined;
    if (custom ? !data : !(Number.isInteger(s) && (s as number) >= 0 && (s as number) < emoji.length)) return;
    for (const [id, line] of this.lines) {
      if (id === from) continue;
      if (custom && data && !line.has.has(s)) {
        line.has.add(s);
        line.send({ t: 'art', id: s, data });
      }
      line.send({ t: 'sticker', seat, s: s as number | string });
    }
  }

  private broadcast(m: ToGuest, except?: string): void {
    for (const [id, line] of this.lines) if (id !== except) line.send(m);
  }

  private syncLobby(): void {
    if (this.dead) return;
    const lobby: LobbyState = {
      code: this.code,
      game: this.game,
      rules: this.rules[this.game],
      playing: this.state !== null,
      open: this.port !== null,
      // Secrets, uploaded pictures and timings stay here.
      seats: this.seats.map(({ token: _t, player: _p, image: _i, seen: _s, ...seat }) => seat),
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
    for (const id of this.lines.keys()) this.sendGame(id, events, false);
    this.save();
  }

  private sendGame(id: string, events: unknown[], resync: boolean): void {
    const seat = this.seats.findIndex((s) => s.id === id);
    if (!this.state || seat < 0) return;
    this.lines.get(id)?.send({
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
