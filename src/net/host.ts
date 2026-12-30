import emoji from 'virtual:bluemoji';
import { cleanAllRules, SHELF, type Shelf } from '../games/cores';
import type { BotLevel, Driver, GameCore } from '../games/types';
import { TurnInbox, type PlayedTurns, type Roster } from '../network/resilience/hostMigration';
import { LEASE, SeatLedger, type Claim } from '../network/resilience/sessionIdentity';
import { compareStamps, type Stamp } from '../network/resilience/snapshotSync';
import { FRAMES, gateOf, isAward, PORTRAIT_COUNT } from '../profile/cosmetics';
import { CALLS, SHOUTS } from '../profile/design';
import { BACKS, SKINS } from '../scene/palette';
import { CUSTOM_LIMIT, StickerCache, stickerId } from '../stickers/custom';
import { Cooldown, LATE } from '../stickers/cooldown';
import type { HostPort, Link } from './adapter';
import { cut, GAP, type FilePiece } from './files';
import { count, freshNight, reopen, standings, type Night, type NightView } from './night';
import { cleanProfile, PROTOCOL, ROOM_SEATS, wireBack, type LobbySeat, type LobbyState, type Profile, type RefuseReason, type ToGuest, type ToHost } from './protocol';

interface Seat extends LobbySeat {
  /** What its owner proves the seat with. Empty for bots. */
  token: string;
  /** Who that is, unless their tab is too old to say. */
  player?: string;
  /** Image data URL when avatar === "img". */
  image: string | null;
  /** The card back this player has made, as a data URL. Its name is in the style. */
  cover?: string | null;
  /** The last sign of life. 0 for somebody who left on purpose. */
  seen: number;
  /** When the current connection began. */
  since?: number;
  /** Their tab is new enough to take the table over. */
  able?: boolean;
}

/** One connection. A player who comes back gets another one. */
interface Line {
  send(m: ToGuest): void;
  close(): void;
  /** Custom stickers: what this player has uploaded here, and which pictures they already have. */
  own: StickerCache;
  has: Set<string>;
  /** How soon their next sticker may go round. */
  pace: Cooldown;
  /** Pieces of pictures that are still to be sent, and the names of those already asked for. */
  post: FilePiece[];
  asked: Set<string>;
  /** Said goodbye, was removed or was replaced: nothing it says counts any more. */
  over: boolean;
}
const newLine = (send: Line['send'], close: Line['close']): Line => ({ send, close, own: new StickerCache(CUSTOM_LIMIT), has: new Set(), pace: new Cooldown(LATE), post: [], asked: new Set(), over: false });

type Hello = Pick<Extract<ToHost, { t: 'hello' }>, 'token' | 'player' | 'heir' | 'profile'>;

/** Whoever looks after the room as a whole: see src/net/room.ts. */
export interface Watch {
  /** Any sign of life. */
  heard(id: string): void;
  /** The table, the lobby or somebody's presence is not what it was. */
  changed(): void;
  /** Somebody has sat down, or come back on a new line. */
  arrived(id: string, able: boolean): void;
  /** Not for the table. `id` is who the line belongs to. */
  message(id: string, m: Extract<ToHost, { t: 'mig' | 'pong' | 'crowned' }>): void;
}

export interface Snapshot {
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
  /** The score of the evening, over all games. */
  night?: Night;
  at: number;
  /** Which host in a row, the version of the room, and when the match last changed. Older saves have none. */
  term?: number;
  seq?: number;
  moved?: Stamp;
  /** The last numbered move of everybody. */
  turns?: PlayedTurns;
  /** Only in this browser's own save: how the room would find its next host. */
  roster?: Roster | null;
  /** Only on the way to a new host: people who were here a moment ago and are about to say hello. */
  here?: string[];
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

/** Somebody else's table, made ready for the player who takes it over. */
export const inherited = (saved: Snapshot, me: string, pictures: Record<string, string>, covers: Record<string, string> = {}): Snapshot => ({
  ...saved,
  at: Date.now(),
  seats: saved.seats.map((s) => ({ ...s, host: s.id === me, image: s.avatar === 'img' ? (pictures[s.id] ?? null) : null, cover: s.style?.cover ? (covers[s.id] ?? null) : null })),
});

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
  private night = freshNight();
  private readonly owners: SeatLedger<Line>;
  /** Places of people who dropped out of the lobby, by token: a long absence does not cost anybody their team. */
  private readonly kept = new Map<string, string>();
  /** The language the host reads the game in right now. */
  lang: () => string = () => 'en';
  /** Finds a picture that belongs to the game on the table, in this browser. */
  files: (id: string) => Promise<string | null> = async () => null;
  private driver: Driver | null = null;
  /** Who is here right now, by seat. */
  private readonly lines = new Map<string, Line>();
  /** The version of the room. It grows with every change and never falls. */
  seq = 0;
  term = 0;
  /** When the match last changed. */
  private moved: Stamp;
  private readonly inbox: TurnInbox;
  watch: Watch | null = null;
  /** Kept with the save, for the time after a reload. */
  roster: Roster | null = null;
  /** The host's player has left. What is in this browser's save may belong to another room by now. */
  private left = false;
  private paused = false;
  /** Moves that came in while the table stood still. */
  private waiting: { id: string; m: Extract<ToHost, { t: 'act' }> }[] = [];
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
      this.seats = restore.seats.map((s) => ({ ...s, online: s.bot !== null || !!restore.here?.includes(s.id), seen: s.seen && Date.now() }));
      this.state = restore.state;
      this.past = restore.past ?? {};
      this.night = restore.night ?? this.night;
    }
    this.seq = restore?.seq ?? 0;
    this.term = restore?.term ?? 0;
    this.moved = restore?.moved ?? { term: this.term, version: this.seq };
    this.inbox = new TurnInbox(restore?.turns);
    this.drive();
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
  attachLocal(token: string, profile: Profile, receive: (m: ToGuest) => void, player?: string): (m: ToHost) => void {
    const id = this.enter({ token, profile, heir: true, ...(player !== undefined && { player }) }, newLine(receive, () => {}), true);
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
    // The host sits right here. Whoever comes over the network with the same secret is a copy of this tab.
    if (!host && this.seats.some((s) => s.host && s.token === token && this.lines.has(s.id))) return refuse('elsewhere');
    let who: Claim & { playerId?: string } = { sessionToken: token, ...(typeof hello.player === 'string' && { playerId: hello.player.slice(0, 64) }) };
    let answer = this.owners.claim(who, line);
    // A wrong secret opens nothing. Whoever that is may still come in as somebody new, known by this secret alone.
    if (answer.kind === 'refused') answer = this.owners.claim((who = { sessionToken: token }), line);
    if (answer.kind === 'refused') return refuse('version');
    // After a reload or a change of hosts there is a seat for this very player, whatever they say about themselves.
    const kept = host ? this.seats.find((s) => s.host)?.id : undefined;
    if (kept && !(answer.kind === 'returned' && answer.seat === kept)) {
      this.owners.assign(kept, who, line);
      answer = { kind: 'returned', seat: kept, replaced: null };
    }
    const own = answer.kind === 'returned' ? answer.seat : null;
    if (answer.kind === 'returned' && answer.replaced) this.hangUp(answer.replaced, 'elsewhere');

    let seat = this.seats.find((s) => s.id === own);
    let grown = false;
    if (!seat && this.state) {
      seat = this.freeSeat(p.name);
      if (!seat && !(this.core.seating && this.seats.length < ROOM_SEATS)) {
        const wider = this.core.grow && this.seats.length < Math.min(ROOM_SEATS, this.core.maxPlayers) ? this.core.grow(this.state) : null;
        // Everybody has gone from a seat for good: a newcomer may have it after all.
        if (!wider) seat = this.core.grow && this.seats.find((s) => this.isLongGone(s));
        if (!wider && !seat) return refuse('playing');
        if (wider) {
          this.state = wider;
          grown = true;
        }
      }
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
    // Whoever has just come in says so again.
    delete seat.isLoading;
    seat.token = token;
    seat.player = who.playerId;
    this.applyProfile(seat, p);
    seat.host = host;
    seat.online = true;
    seat.seen = seat.since = Date.now();
    seat.able = hello.heir === true;
    this.lines.set(seat.id, line);
    line.send({ t: 'welcome', id: seat.id });
    for (const s of this.seats) {
      if (s.image) line.send({ t: 'avatar', id: s.id, data: s.image });
      if (s.cover) line.send({ t: 'cover', id: s.id, data: s.cover });
    }
    this.syncLobby();
    if (this.state) {
      if (grown) this.moved = { term: this.term, version: ++this.seq };
      this.driver?.update();
      this.sendGame(seat.id, [], true);
      // The others see one player more.
      if (grown) for (const id of this.lines.keys()) if (id !== seat.id) this.sendGame(id, [], false);
    }
    this.watch?.arrived(seat.id, seat.able);
    return seat.id;
  }

  /** A seat for somebody who joins while a match is on. */
  private freeSeat(name: string): Seat | undefined {
    const idle = this.seats.filter((s) => s.bot === null && !s.online);
    const { seating } = this.core;
    // Whoever has just dropped out is on the way back. A name proves nothing, except for tabs too old to do better.
    const given = (s: Seat): boolean => this.isLongGone(s);
    const own = (s: Seat): boolean => s.name === name && (!s.player || given(s));
    if (this.core.grow) return idle.find((s) => s.name === name && !s.player);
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
    const { name, avatar: _, cover = null, ...flair } = p;
    // The host gives the picture its name, so nobody can point at one they have not sent.
    if (cover) flair.style = { ...flair.style, cover: stickerId(cover) };
    // Older tabs send no style: whatever the seat wore before must not stay on it.
    Object.assign(seat, { style: undefined }, flair, { name: this.uniqueName(name, seat.id) });
    const image = p.avatar.startsWith('data:') ? p.avatar : null;
    seat.avatar = image ? 'img' : p.avatar;
    if (image !== seat.image) {
      seat.image = image;
      if (image) this.broadcast({ t: 'avatar', id: seat.id, data: image });
    }
    if (cover !== (seat.cover ?? null)) {
      seat.cover = cover;
      if (cover) this.broadcast({ t: 'cover', id: seat.id, data: cover });
    }
  }

  private uniqueName(name: string, id: string): string {
    const taken = new Set(this.seats.filter((s) => s.id !== id).map((s) => s.name));
    if (!taken.has(name)) return name;
    for (let i = 2; ; i++) if (!taken.has(`${name.slice(0, 11)} ${i}`)) return `${name.slice(0, 11)} ${i}`;
  }

  /** A line is gone, or never came. The seat waits for its owner, unless they left on purpose. */
  private drop(id: string, line: Line | undefined, forGood = false): void {
    const now = this.lines.get(id);
    // Already back on another line.
    if (now && now !== line) return;
    this.lines.delete(id);
    if (line) this.owners.drop(id, line);
    const seat = this.seats.find((s) => s.id === id);
    if (!seat || seat.bot) return;
    seat.online = false;
    delete seat.isLazyAuto;
    delete seat.isLoading;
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
      if (s.online && now - s.seen > SILENCE) this.drop(s.id, this.lines.get(s.id));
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
      const plays = this.plays(seat) && this.core.bots !== false;
      seat.bot = plays ? 'smart' : null;
      seat.medal = null;
      seat.token = '';
      seat.player = undefined;
      seat.able = false;
      seat.online = plays;
      seat.vote = null;
      this.driver?.update();
    } else this.clear((s) => s === seat);
    this.syncLobby();
  }

  /* ------------------------------------------------------------ lobby (host only) */

  /** `role` puts it straight on a team, in games that have them. */
  addBot(level: BotLevel, role: string | null = null): void {
    if (this.state || this.core.bots === false || this.seats.length >= ROOM_SEATS) return;
    const names = new Set(this.seats.map((s) => s.name));
    const free = BOT_NAMES.filter((n) => !names.has(n));
    const name = free[Math.floor(Math.random() * free.length)] ?? `Bot ${this.seats.length}`;
    const worn = new Set(this.seats.map((s) => s.avatar));
    const faces = Array.from({ length: PORTRAIT_COUNT }, (_, i) => `p${i}`).filter((p) => !worn.has(p));
    const any = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
    const back = any(BACKS.filter((id) => !isAward(gateOf('back', id))));
    this.seats.push({
      id: crypto.randomUUID().slice(0, 8),
      token: '',
      name,
      avatar: faces[Math.floor(Math.random() * faces.length)] ?? 'p0',
      image: null,
      back: wireBack(back),
      style: { back, skin: any(SKINS), call: any(CALLS), shout: any(SHOUTS) },
      frame: any(FRAMES.filter((f) => !isAward(f))).id,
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
    this.insert(id);
    this.syncLobby();
  }

  private insert(id: string): void {
    this.game = id;
    this.heard();
    if (this.core.bots === false) this.clear((s) => s.bot !== null);
    this.checkRoles();
    this.fillIdle();
  }

  /** The game that was asked for is on the table. */
  private heard(): void {
    for (const s of this.seats) if (s.vote === this.game) s.vote = null;
  }

  /** Somebody has won, or everybody has had enough. The results are on the table until the host goes on. */
  private get over(): boolean {
    return !!this.state && !!this.core.result?.(this.state);
  }

  /** After a match straight on to the next one, in any game. If it cannot start like this, the room stops in the lobby with its cartridge in. */
  next(id: string): void {
    if (!this.over || !this.playable(id)) return;
    if (id !== this.game) {
      this.endMatch();
      this.clear((s) => this.isLongGone(s));
      this.insert(id);
    }
    this.start();
    if (!this.state) this.backToLobby();
  }

  /** Ends the evening, so that everybody sees who has won it, or goes on with it after all. */
  closeNight(done: boolean): void {
    if (!this.night.matches || this.night.done === done) return;
    this.night = { ...this.night, done };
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
    this.waiting = [];
    this.night = reopen(this.night);
    this.heard();
    const seed = crypto.getRandomValues(new Uint32Array(1))[0]!;
    const { state, events } = core.create({ players, rules, seed, lang: this.lang(), past: this.past[this.game], ...(core.seating && { roles: roles() }) });
    this.state = state;
    this.drive();
    this.syncLobby();
    this.publish(events);
  }

  backToLobby(): void {
    this.endMatch();
    for (const s of this.seats) delete s.isLazyAuto;
    this.heard();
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
    if (!this.left) forgetHost();
    // Give the goodbye a moment to leave the socket.
    setTimeout(() => this.port?.close(), 250);
  }

  /** Stops driving the room without telling anyone: used when the page itself is going away. */
  suspend(): void {
    this.save();
  }

  /* ------------------------------------------------------------ changing hosts */

  /** The whole room as the next host needs it. Uploaded pictures stay out: they are heavy, and every guest has them already. */
  copy(): Snapshot {
    const { code, game, rules, state, past, night, term, seq, moved } = this;
    return { v: PROTOCOL, code, game, rules, seats: this.seats.map((s) => ({ ...s, image: null, cover: null })), state, past, night, term, seq, moved, turns: this.inbox.save(), at: Date.now() };
  }

  /** Nobody plays, bots neither, and the clock stops. Moves that arrive are kept. */
  pause(): void {
    if (this.paused) return;
    this.paused = true;
    this.driver?.stop();
    this.driver = null;
    this.refresh();
  }

  resume(): void {
    if (!this.paused || this.dead) return;
    this.paused = false;
    this.drive();
    this.driver?.update();
    this.refresh();
    for (const { id, m } of this.waiting.splice(0)) this.handle(id, m);
  }

  /** The host's player gets up for good. The table itself stays. */
  vacate(): void {
    const seat = this.seats.find((s) => s.host);
    if (!seat) return;
    this.left = true;
    forgetHost();
    this.lines.delete(seat.id);
    Object.assign(seat, { host: false, online: false, seen: 0, vote: null });
    delete seat.isLazyAuto;
    if (!this.state) this.clear((s) => s === seat);
  }

  /** The table goes on in another browser. Nobody hears a goodbye, and nothing that is still said here counts. */
  retire(): void {
    if (this.dead) return;
    this.dead = true;
    this.driver?.stop();
    clearInterval(this.pulse);
    if (!this.left) forgetHost();
    for (const line of this.lines.values()) line.over = true;
    this.lines.clear();
    // The last messages have to leave first.
    setTimeout(() => this.port?.close(), 600);
  }

  /** People with a place in this room, for the choice of the next host. `able`: their tab knows how. `here`: there is a line to them. `gone`: left on purpose. */
  people(): { id: string; able: boolean; here: boolean; gone: boolean; online: boolean; since: number }[] {
    return this.seats.filter((s) => !s.bot).map((s) => ({ id: s.id, able: s.able === true, here: this.lines.has(s.id), gone: !s.online && !s.seen, online: s.online, since: s.since ?? 0 }));
  }

  /** Returns whether there is a line to that person. */
  post(id: string, m: ToGuest): boolean {
    const line = this.lines.get(id);
    line?.send(m);
    return !!line;
  }

  /** Shows everybody the same table again, with the clock as it is now. */
  private refresh(): void {
    if (this.state) for (const id of this.lines.keys()) this.sendGame(id, [], false);
  }

  /* ------------------------------------------------------------ messages */

  private handle(id: string, m: ToHost): void {
    const index = this.seats.findIndex((s) => s.id === id);
    const seat = this.seats[index];
    if (!seat) return;
    seat.seen = Date.now();
    this.watch?.heard(id);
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
      case 'want':
        if (typeof m.id === 'string') void this.fetch(id, m.id);
        break;
      case 'vote': {
        const wish = m.game;
        // "The same again" only makes sense once there is something to repeat.
        const known = typeof wish === 'string' && (wish !== this.game || this.over) && (this.playable(wish) || this.shelf.planned.some((g) => g.id === wish));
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
      case 'loading':
        if (typeof m.on !== 'boolean' || m.on === !!seat.isLoading) break;
        if (m.on) seat.isLoading = true;
        else delete seat.isLoading;
        this.syncLobby();
        break;
      case 'act': {
        if (!this.state || !m.action || typeof m.action !== 'object') break;
        if (this.paused) {
          this.waiting.push({ id, m });
          break;
        }
        const { turn } = m;
        if (turn && !this.isNew(id, turn, m.again === true)) break;
        const action = this.core.claim(m.action, index, seat.host);
        if (action === null) break;
        const error = this.apply(action);
        if (error) this.lines.get(id)?.send({ t: 'reject', error, ...(turn && { n: turn.n }) });
        break;
      }
      case 'mig':
      case 'pong':
      case 'crowned':
        this.watch?.message(id, m);
        break;
    }
  }

  /** A move that comes a second time counts only if the player saw the table as it is: they may have meant another one. */
  private isNew(id: string, turn: { run: string; n: number; base: Stamp }, again: boolean): boolean {
    const { run, n, base } = turn;
    if (typeof run !== 'string' || !Number.isSafeInteger(n) || !this.inbox.accept(id, { run: run.slice(0, 64), n })) return false;
    return !again || compareStamps({ term: Number(base?.term), version: Number(base?.version) }, this.moved) >= 0;
  }

  /** Moves that players still remember and the last host may not have heard of, in the order in which they were made. */
  replay(turns: readonly { player: string; run: string; n: number; base: Stamp; action: unknown }[]): void {
    // Measured against the table as it was handed over: these moves build on each other.
    const from = this.moved;
    for (const { player, action, ...turn } of turns) {
      const index = this.seats.findIndex((s) => s.id === player && !s.bot);
      if (index < 0 || !this.state || !action || typeof action !== 'object' || !this.isNew(player, turn, false)) continue;
      if (compareStamps(turn.base, from) < 0) continue;
      const move = this.core.claim(action, index, false);
      if (move !== null) this.apply(move);
    }
  }

  /**
   * A custom picture goes along only with its first throw; everybody who already has it gets just the id.
   * Throws that come faster than the game itself allows go nowhere, so no tab can flood the table.
   */
  private relaySticker(from: string, seat: number, s: unknown): void {
    const custom = typeof s === 'string';
    const data = custom ? this.lines.get(from)?.own.get(s) : undefined;
    if (custom ? !data : !(Number.isInteger(s) && (s as number) >= 0 && (s as number) < emoji.length)) return;
    if (!this.lines.get(from)?.pace.take(Date.now())) return;
    for (const [id, line] of this.lines) {
      if (id === from) continue;
      if (custom && data && !line.has.has(s)) {
        line.has.add(s);
        line.send({ t: 'art', id: s, data });
      }
      line.send({ t: 'sticker', seat, s: s as number | string });
    }
  }

  /** Somebody needs a picture of this game. It goes out piece by piece, so that moves are not held up by it. */
  private async fetch(to: string, name: string): Promise<void> {
    const line = this.lines.get(to);
    if (!line || line.asked.has(name) || !this.core.files?.(this.rules[this.game]).includes(name)) return;
    line.asked.add(name);
    const data = await this.files(name).catch(() => null);
    // Asked for again after a while, it goes out again: the first time may have been lost.
    setTimeout(() => line.asked.delete(name), 6000);
    const idle = !line.post.length;
    line.post.push(...(data ? cut(name, data) : [{ id: name, i: 0, n: 0, data: '' }]));
    if (idle) this.mail(line);
  }

  private mail(line: Line): void {
    const [next] = line.post;
    if (!next || line.over || this.dead) return void (line.post = []);
    line.send({ t: 'file', ...next });
    setTimeout(() => {
      line.post.shift();
      this.mail(line);
    }, GAP);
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
      ...(this.night.matches && { night: this.tonight() }),
      // Secrets, uploaded pictures and timings stay here.
      seats: this.seats.map(({ token: _t, player: _p, image: _i, cover: _o, seen: _s, since: _c, able: _a, ...seat }) => seat),
    };
    this.broadcast({ t: 'lobby', lobby });
    this.touch();
  }

  /** The evening as everybody may see it. Whoever is here goes by their present name. */
  private tonight(): NightView {
    const { matches, counted, done } = this.night;
    const rows = standings(this.night).map((row) => {
      const seat = this.seats.find((s) => s.id === row.id && !s.bot);
      return seat ? { ...row, name: seat.name, avatar: seat.avatar } : row;
    });
    return { matches, fresh: counted, done, rows };
  }

  /** Puts the end of a match into the score of the evening. Returns whether there was one. */
  private tally(): boolean {
    const places = this.state && !this.night.counted ? this.core.result?.(this.state)?.places : null;
    if (!places) return false;
    this.night = count(
      this.night,
      this.seats.map((s) => (s.bot || !s.token ? null : { who: s.player ?? s.token, id: s.id, name: s.name, avatar: s.avatar })),
      places,
    );
    return true;
  }

  /** After every change: a new version, saved here and in pieces with the guests. */
  private touch(): void {
    this.seq++;
    this.save();
    this.watch?.changed();
  }

  save(): void {
    if (this.dead || this.left) return;
    const snap: Snapshot = { ...this.copy(), seats: this.seats, roster: this.roster };
    try {
      sessionStorage.setItem(SAVE_KEY, JSON.stringify(snap));
    } catch {
      // Storage full or blocked: resuming after a reload is a convenience, not a requirement.
    }
  }

  /* ------------------------------------------------------------ running the match */

  /** Starts what moves the match by itself, unless the table has to stand still. */
  private drive(): void {
    this.driver = this.state && !this.paused ? this.seatDriver() : null;
  }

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
    const counted = this.tally();
    if (moved.length || counted) this.syncLobby();
    this.publish(r.events);
    return null;
  }

  private publish(events: unknown[]): void {
    this.moved = { term: this.term, version: ++this.seq };
    this.busyUntil = Math.max(this.busyUntil, Date.now()) + this.core.seconds(events, this.state) * 1000;
    this.driver?.update();
    for (const id of this.lines.keys()) this.sendGame(id, events, false);
    this.save();
    this.watch?.changed();
  }

  private sendGame(id: string, events: unknown[], resync: boolean): void {
    const seat = this.seats.findIndex((s) => s.id === id);
    if (!this.state || seat < 0) return;
    this.lines.get(id)?.send({
      t: 'game',
      game: this.game,
      seq: this.seq,
      ...(this.term && { term: this.term }),
      ...(this.paused && { still: true as const }),
      view: this.core.viewFor(this.state, seat),
      events: this.core.eventsFor(events, seat),
      left: this.deadline === null ? null : Math.max(0, this.deadline - Date.now()),
      resync,
    });
  }
}
