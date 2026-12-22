import {
  applyAction,
  canAnswerPenalty,
  chooseAction,
  chooseReaction,
  createMatch,
  DEFAULT_RULES,
  eventsFor,
  MAX_PLAYERS,
  MIN_PLAYERS,
  remembersAnun,
  timeoutAction,
  viewFor,
  type Action,
  type BotLevel,
  type EngineError,
  type GameEvent,
  type GameState,
  type Rules,
} from '../engine';
import emoji from 'virtual:bluemoji';
import { eventsSeconds } from '../app/timing';
import { BACKS } from '../scene/palette';
import type { HostPort, Link } from './adapter';
import { cleanProfile, PROTOCOL, type LobbySeat, type LobbyState, type Profile, type ToGuest, type ToHost } from './protocol';

interface Seat extends LobbySeat {
  token: string;
  /** Image data URL when avatar === "img". */
  image: string | null;
  seen: number;
}

interface Snapshot {
  code: string;
  rules: Rules;
  seats: Seat[];
  state: GameState | null;
  at: number;
}

const SAVE_KEY = 'anun.host';
const STALE = 2 * 60 * 60 * 1000;
const SILENCE = 14000;
const NEXT_ROUND = 16000;

const BOT_NAMES = ['Kyiv-8', 'Bora', 'Mavka', 'Pixel', 'Tesla', 'Iskra', 'Zubr', 'Nova', 'Orel', 'Lumen', 'Dzhura', 'Echo'];

export function savedHost(): Snapshot | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(SAVE_KEY) ?? 'null') as Snapshot | null;
    return s && Date.now() - s.at < STALE ? s : null;
  } catch {
    return null;
  }
}
export const forgetHost = (): void => sessionStorage.removeItem(SAVE_KEY);

/**
 * The single source of truth for a room. Runs in the host's browser, validates every guest
 * message, drives bots and timers, and sends each seat only what that seat may see.
 */
export class HostGame {
  private seats: Seat[] = [];
  private rules: Rules;
  private state: GameState | null = null;
  private readonly links = new Map<string, (m: ToGuest) => void>();
  private readonly closers = new Map<string, () => void>();
  private seq = 0;
  private turnKey = '';
  private deadline: number | null = null;
  private busyUntil = 0;
  private turnTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly reactions = new Set<ReturnType<typeof setTimeout>>();
  private rolled = new Set<string>();
  private readonly pulse: ReturnType<typeof setInterval>;
  private dead = false;

  constructor(
    readonly code: string,
    private readonly port: HostPort | null,
    rules: Rules = DEFAULT_RULES,
    restore?: Snapshot | null,
  ) {
    this.rules = { ...DEFAULT_RULES, ...rules };
    if (restore) {
      this.rules = restore.rules;
      this.seats = restore.seats.map((s) => ({ ...s, online: s.bot !== null, seen: Date.now() }));
      this.state = restore.state;
    }
    port?.onGuest((link) => this.accept(link));
    this.pulse = setInterval(() => this.checkSilence(), 3000);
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
      // Joining mid-game: back to an own abandoned seat (new tab, new token), else a bot's, else any empty one.
      const idle = this.seats.filter((s) => s.bot === null && !s.online);
      const free = idle.find((s) => s.name === p.name) ?? this.seats.find((s) => s.bot !== null) ?? idle[0];
      if (!free) {
        send({ t: 'refused', reason: 'playing' });
        return null;
      }
      free.bot = null;
      free.token = token;
      seat = free;
    }
    if (!seat) {
      if (this.seats.length >= MAX_PLAYERS) {
        send({ t: 'refused', reason: 'full' });
        return null;
      }
      seat = { id: crypto.randomUUID().slice(0, 8), token, name: '', avatar: 'e0', image: null, back: 'ember', bot: null, host, online: true, seen: 0 };
      this.seats.push(seat);
    }
    this.applyProfile(seat, p);
    seat.host = host;
    seat.online = true;
    seat.seen = Date.now();
    this.links.set(seat.id, send);
    send({ t: 'welcome', id: seat.id });
    for (const s of this.seats) if (s.image) send({ t: 'avatar', id: s.id, data: s.image });
    this.syncLobby();
    if (this.state) {
      this.sendGame(seat.id, [], true);
      this.schedule();
    }
    return seat.id;
  }

  private applyProfile(seat: Seat, p: Profile): void {
    seat.name = this.uniqueName(p.name, seat.id);
    seat.back = p.back;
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
    this.closers.delete(id);
    const seat = this.seats.find((s) => s.id === id);
    if (!seat || seat.bot) return;
    seat.online = false;
    if (!this.state) this.seats = this.seats.filter((s) => s !== seat);
    this.syncLobby();
    // A bot minds the seat until its owner comes back with the same token.
    if (this.state) this.schedule();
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
      seat.bot = 'smart';
      seat.token = '';
      seat.online = true;
      this.schedule();
    } else {
      this.links.get(id)?.({ t: 'refused', reason: 'kicked' });
      this.links.delete(id);
      this.seats = this.seats.filter((s) => s !== seat);
    }
    const close = this.closers.get(id);
    this.closers.delete(id);
    if (close) setTimeout(close, 300);
    this.syncLobby();
  }

  /* ------------------------------------------------------------ lobby (host only) */

  addBot(level: BotLevel): void {
    if (this.state || this.seats.length >= MAX_PLAYERS) return;
    const names = new Set(this.seats.map((s) => s.name));
    const free = BOT_NAMES.filter((n) => !names.has(n));
    const name = free[Math.floor(Math.random() * free.length)] ?? `Bot ${this.seats.length}`;
    this.seats.push({
      id: crypto.randomUUID().slice(0, 8),
      token: '',
      name,
      avatar: `e${Math.floor(Math.random() * 12)}`,
      image: null,
      back: BACKS[Math.floor(Math.random() * BACKS.length)]!,
      bot: level,
      host: false,
      online: true,
      seen: 0,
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

  setRules(patch: Partial<Rules>): void {
    if (this.state) return;
    this.rules = { ...this.rules, ...patch };
    this.syncLobby();
  }

  start(): void {
    if (this.seats.length < MIN_PLAYERS) return;
    this.stopTimers();
    const seed = crypto.getRandomValues(new Uint32Array(1))[0]!;
    const { state, events } = createMatch({ players: this.seats.length, rules: this.rules, seed });
    this.state = state;
    this.syncLobby();
    this.publish(events);
  }

  backToLobby(): void {
    this.stopTimers();
    this.state = null;
    this.seats = this.seats.filter((s) => s.online || s.bot);
    this.syncLobby();
  }

  close(): void {
    if (this.dead) return;
    this.dead = true;
    // The host's own client is the one leaving: only guests need the goodbye.
    this.broadcast({ t: 'bye' }, this.seats.find((s) => s.host)?.id);
    this.stopTimers();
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
        const slot = Number(m.slot);
        if (this.state && Number.isInteger(slot) && slot >= 0 && slot < emoji.length) this.broadcast({ t: 'sticker', seat: index, slot }, id);
        break;
      }
      case 'act': {
        if (!this.state || !m.action || typeof m.action !== 'object') break;
        if (m.action.type === 'nextRound') {
          if (seat.host) this.apply({ type: 'nextRound' });
          break;
        }
        // The sender never gets to say which seat it is.
        const error = this.apply({ ...m.action, seat: index } as Action);
        if (error) this.links.get(id)?.({ t: 'reject', error });
        break;
      }
      case 'bye':
        this.drop(id);
        break;
    }
  }

  private broadcast(m: ToGuest, except?: string): void {
    for (const [id, send] of this.links) if (id !== except) send(m);
  }

  private syncLobby(): void {
    if (this.dead) return;
    const lobby: LobbyState = {
      code: this.code,
      rules: this.rules,
      playing: this.state !== null,
      open: this.port !== null,
      seats: this.seats.map(({ id, name, avatar, back, bot, host, online }) => ({ id, name, avatar, back, bot, host, online })),
    };
    this.broadcast({ t: 'lobby', lobby });
    this.save();
  }

  private save(): void {
    if (this.dead) return;
    const snap: Snapshot = { code: this.code, rules: this.rules, seats: this.seats, state: this.state, at: Date.now() };
    try {
      sessionStorage.setItem(SAVE_KEY, JSON.stringify(snap));
    } catch {
      // Storage full or blocked: resuming after a reload is a convenience, not a requirement.
    }
  }

  /* ------------------------------------------------------------ running the match */

  private apply(action: Action): EngineError | null {
    if (!this.state) return 'wrongPhase';
    const r = applyAction(this.state, action);
    if (!r.ok) return r.error;
    this.state = r.state;
    this.publish(r.events);
    return null;
  }

  private publish(events: GameEvent[]): void {
    this.seq++;
    const now = Date.now();
    this.busyUntil = Math.max(this.busyUntil, now) + eventsSeconds(events) * 1000;
    this.schedule();
    for (const id of this.links.keys()) this.sendGame(id, events, false);
    this.save();
  }

  private sendGame(id: string, events: GameEvent[], resync: boolean): void {
    const seat = this.seats.findIndex((s) => s.id === id);
    if (!this.state || seat < 0) return;
    this.links.get(id)?.({
      t: 'game',
      seq: this.seq,
      view: viewFor(this.state, seat),
      events: eventsFor(events, seat),
      left: this.deadline === null ? null : Math.max(0, this.deadline - Date.now()),
      resync,
    });
  }

  private stopTimers(): void {
    clearTimeout(this.turnTimer);
    this.reactions.forEach(clearTimeout);
    this.reactions.clear();
    this.rolled.clear();
    this.turnKey = '';
    this.deadline = null;
    this.busyUntil = 0;
  }

  /** Decides what happens if nobody does anything. */
  private schedule(): void {
    const s = this.state;
    if (!s || this.dead) return;
    const wait = Math.max(0, this.busyUntil - Date.now());

    if (s.phase === 'matchEnd' || s.phase === 'roundEnd') {
      const key = `${s.phase}:${s.round}`;
      if (key === this.turnKey) return;
      this.stopTimers();
      this.turnKey = key;
      if (s.phase === 'roundEnd') {
        this.deadline = Date.now() + wait + NEXT_ROUND;
        this.turnTimer = setTimeout(() => this.apply({ type: 'nextRound' }), wait + NEXT_ROUND);
      }
      return;
    }

    const seat = this.seats[s.turn]!;
    const auto = seat.bot !== null || !seat.online;
    const view = viewFor(s, s.turn);
    // Calls and catches do not restart the clock of whoever is on turn.
    const key = [s.round, s.turn, s.phase, s.stack, s.discard.length, s.discard[s.discard.length - 1], auto].join(':');
    if (key !== this.turnKey) {
      this.turnKey = key;
      clearTimeout(this.turnTimer);
      this.deadline = null;
      if (auto) {
        const think = seat.bot === 'ruthless' ? 500 : seat.bot === 'chill' ? 1100 : 800;
        this.turnTimer = setTimeout(() => this.botTurn(), wait + think + Math.random() * 700);
      } else if (s.stack > 0 && !canAnswerPenalty(view)) {
        // No possible answer: a short dread, then the cards fly.
        this.turnTimer = setTimeout(() => this.apply({ type: 'draw', seat: s.turn }), wait + 1500);
      } else if (s.rules.timer > 0) {
        this.deadline = Date.now() + wait + s.rules.timer * 1000;
        this.turnTimer = setTimeout(() => {
          const now = this.state;
          if (now) this.apply(timeoutAction(viewFor(now, now.turn), Math.random));
        }, wait + s.rules.timer * 1000 + 500);
      }
    }
    this.rollReactions(s, wait);
  }

  private later(ms: number, fn: () => void): void {
    const id = setTimeout(() => {
      this.reactions.delete(id);
      fn();
    }, ms);
    this.reactions.add(id);
  }

  private botTurn(): void {
    const s = this.state;
    if (!s) return;
    const seat = this.seats[s.turn]!;
    const level: BotLevel = seat.bot ?? 'smart';
    const move = chooseAction(viewFor(s, s.turn), level, Math.random);
    if (move.type === 'play' && s.seats[s.turn]!.hand.length === 2 && remembersAnun(level, Math.random)) this.apply({ type: 'anun', seat: s.turn });
    if (this.apply(move)) this.apply(timeoutAction(viewFor(this.state!, this.state!.turn), Math.random));
  }

  /** Every bot gets exactly one chance per opportunity to cut in, catch, or remember its own call. */
  private rollReactions(s: GameState, wait: number): void {
    const top = s.discard[s.discard.length - 1];
    const exposed = s.seats.findIndex((x) => x.exposed);
    this.seats.forEach((seat, i) => {
      if (seat.bot === null) return;
      const speed = seat.bot === 'ruthless' ? 0.6 : seat.bot === 'chill' ? 1.4 : 1;
      if (exposed === i) {
        const key = `call:${i}:${s.round}:${s.discard.length}`;
        if (!this.rolled.has(key)) {
          this.rolled.add(key);
          if (Math.random() < 0.7) this.later(wait + 2200 + Math.random() * 2600, () => this.apply({ type: 'anun', seat: i }));
        }
        return;
      }
      const key = `react:${i}:${s.round}:${top}:${exposed}`;
      if (this.rolled.has(key)) return;
      this.rolled.add(key);
      const move = chooseReaction(viewFor(s, i), seat.bot, Math.random);
      if (!move) return;
      const delay = move.type === 'catch' ? 1500 + Math.random() * 1700 : 350 + Math.random() * 500;
      this.later(wait + delay * speed, () => {
        if (move.type === 'play') {
          // Only while the same card is still on top.
          const now = this.state;
          if (!now || now.discard[now.discard.length - 1] !== top) return;
          if (now.seats[i]!.hand.length === 2 && Math.random() < 0.8) this.apply({ type: 'anun', seat: i });
        }
        this.apply(move);
      });
    });
  }
}
