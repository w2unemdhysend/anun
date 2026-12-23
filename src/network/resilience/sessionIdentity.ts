/** The parts of sessionStorage and localStorage that are needed. Same shape as TextStore in src/profile/storage.ts. */
export interface TextStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface Identity {
  /** Public: other players may see it. */
  playerId: string;
  /** Proves that the id is really theirs. Only ever sent to the host of the room it was made for. */
  sessionToken: string;
}

/** A tab that has not been heard of for this long is gone. Browsers let hidden tabs run only once a minute. */
export const LEASE = 90_000;
/** Longer than any evening of games. */
const FORGET = 12 * 60 * 60 * 1000;
const MAX_PLAYERS = 20;
const BROWSER_KEY = 'anun.players';
const TAB_KEY = 'anun.player';

interface Player {
  id: string;
  /** By room code. A new secret for every room: its host could otherwise pose as this player in another one. */
  tokens: Map<string, { token: string; at: number }>;
}

/** What all tabs of the browser know about one player. */
interface Entry extends Player {
  /** The page that plays as this player right now, or null when it said goodbye. */
  holder: string | null;
  seen: number;
}

const parse = (text: string | null): unknown => {
  try {
    return JSON.parse(text ?? 'null');
  } catch {
    return null;
  }
};

function readPlayer(raw: unknown): Player | null {
  const { id, tokens } = (raw ?? {}) as { id?: unknown; tokens?: unknown };
  if (typeof id !== 'string' || !id || !Array.isArray(tokens)) return null;
  const good = tokens.filter((t): t is [string, string, number] => Array.isArray(t) && typeof t[0] === 'string' && typeof t[1] === 'string' && typeof t[2] === 'number');
  return { id, tokens: new Map(good.map(([room, token, at]) => [room, { token, at }])) };
}
const writePlayer = (p: Player) => ({ id: p.id, tokens: [...p.tokens].map(([room, { token, at }]) => [room, token, at]) });

/**
 * Who this tab is, across reloads and lost connections.
 *
 * sessionStorage belongs to one tab and survives its reload. localStorage is shared by all tabs, so a player who
 * closed the tab finds their seat again from a new one. A tab that is still open keeps its player to itself:
 * a second tab next to it becomes somebody else. When both hold the same player ("Duplicate tab"), the newest wins.
 */
export class SessionIdentity {
  private me: Player | null = null;
  /** The room this tab was last in. Its secret stays fresh for as long as the tab lives. */
  private room = '';
  /** This very page load. A reload gets another one. */
  readonly page: string;

  constructor(
    private readonly deps: {
      /** null, or a store that throws, where the browser blocks it. The player then lasts as long as the page. */
      tab: TextStore | null;
      browser: TextStore | null;
      now: () => number;
      /** crypto.randomUUID in the browser. */
      newId: () => string;
    },
  ) {
    this.page = deps.newId();
  }

  /** The player and secret to say hello with in this room. */
  in(room: string): Identity {
    const me = (this.me ??= this.find(room));
    const token = me.tokens.get(room)?.token ?? this.deps.newId();
    me.tokens.set(room, { token, at: this.deps.now() });
    this.room = room;
    this.save(me);
    return { playerId: me.id, sessionToken: token };
  }

  /** Call every few seconds. false: a newer tab plays as this player now, so this one has to stop reconnecting. */
  beat(): boolean {
    const me = this.me;
    if (!me) return true;
    const entry = this.book().find((e) => e.id === me.id);
    if (entry && entry.holder !== this.page && !this.isFree(entry)) return false;
    this.save(me);
    return true;
  }

  /** "Play here": takes the player back from the other tab. */
  take(): void {
    if (this.me) this.save(this.me);
  }

  /** Tabs can be killed without a goodbye. Whoever can tell which pages are really there (Web Locks) saves the wait for LEASE. */
  sweep(alive: ReadonlySet<string>): void {
    this.put(this.book().map((e) => (e.holder && !alive.has(e.holder) ? { ...e, holder: null } : e)));
  }

  /** The page is going away (pagehide): the next tab may be this player at once. */
  release(): void {
    const me = this.me;
    if (me) this.put(this.book().map((e) => (e.id === me.id && e.holder === this.page ? { ...e, holder: null } : e)));
  }

  private find(room: string): Player {
    const book = this.book();
    const own = readPlayer(parse(this.read(this.deps.tab, TAB_KEY)));
    if (own) {
      const shared = book.find((e) => e.id === own.id);
      return { id: own.id, tokens: new Map([...(shared?.tokens ?? []), ...own.tokens]) };
    }
    // Whoever has already been in this room comes first, then whoever played last.
    const free = book.filter((e) => this.isFree(e)).sort((a, b) => Number(b.tokens.has(room)) - Number(a.tokens.has(room)) || b.seen - a.seen)[0];
    return free ? { id: free.id, tokens: free.tokens } : { id: this.deps.newId(), tokens: new Map() };
  }

  private isFree(e: Entry): boolean {
    return e.holder === null || Math.abs(this.deps.now() - e.seen) > LEASE;
  }

  private book(): Entry[] {
    const raw = parse(this.read(this.deps.browser, BROWSER_KEY));
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((r: unknown) => {
      const p = readPlayer(r);
      const { holder, seen } = (r ?? {}) as { holder?: unknown; seen?: unknown };
      return p ? [{ ...p, holder: typeof holder === 'string' ? holder : null, seen: typeof seen === 'number' ? seen : 0 }] : [];
    });
  }

  private save(me: Player): void {
    const now = this.deps.now();
    for (const [room, { at }] of me.tokens) if (room !== this.room && now - at > FORGET) me.tokens.delete(room);
    this.write(this.deps.tab, TAB_KEY, writePlayer(me));
    const others = this.book().filter((e) => e.id !== me.id && now - e.seen < FORGET);
    this.put([{ ...me, holder: this.page, seen: now }, ...others].slice(0, MAX_PLAYERS));
  }

  private put(book: Entry[]): void {
    this.write(this.deps.browser, BROWSER_KEY, book.map((e) => ({ ...writePlayer(e), holder: e.holder, seen: e.seen })));
  }

  private read(store: TextStore | null, key: string): string | null {
    try {
      return store?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }

  private write(store: TextStore | null, key: string, value: unknown): void {
    try {
      store?.setItem(key, JSON.stringify(value));
    } catch {
      // Storage full or blocked: coming back after a reload is a convenience, not a requirement.
    }
  }
}

/* ------------------------------------------------------------ on the host */

/** Straight from a guest, so nothing about it is certain. Older tabs send only a token. */
export interface Claim {
  playerId?: unknown;
  sessionToken?: unknown;
}

export interface SeatRecord {
  seat: string;
  playerId: string | null;
  token: string;
}

export type SeatAnswer<Line> =
  /** The very same seat. `replaced` is an older line of the same player: hang it up, or the two will fight for the seat. */
  | { kind: 'returned'; seat: string; replaced: Line | null }
  /** Never seen here: find a seat and call assign(). */
  | { kind: 'unknown' }
  | { kind: 'refused'; reason: 'wrongToken' | 'invalid' };

const text = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 && v.length <= 64 ? v : null);

/** Which seat belongs to whom. Only the host has it, and it moves to the next host inside the backup. */
export class SeatLedger<Line = unknown> {
  private readonly records: SeatRecord[];
  /** Who sits there right now, by seat. */
  private readonly lines = new Map<string, Line>();

  constructor(saved: readonly SeatRecord[] = []) {
    this.records = saved.map((r) => ({ ...r }));
  }

  claim(who: Claim, line: Line): SeatAnswer<Line> {
    const token = text(who.sessionToken);
    const id = text(who.playerId);
    if (!token || (who.playerId !== undefined && !id)) return { kind: 'refused', reason: 'invalid' };
    // The id alone is public. Without the secret that belongs to it, it opens nothing.
    const record = (id && this.records.find((r) => r.playerId === id)) || this.records.find((r) => r.token === token && (r.playerId === null || !id));
    if (!record) return { kind: 'unknown' };
    if (record.token !== token) return { kind: 'refused', reason: 'wrongToken' };
    record.playerId ??= id;
    const replaced = this.lines.get(record.seat) ?? null;
    this.lines.set(record.seat, line);
    return { kind: 'returned', seat: record.seat, replaced: replaced === line ? null : replaced };
  }

  /** Seats a player whom claim() did not know. Whoever had the seat before gives it up. */
  assign(seat: string, who: Claim, line: Line): void {
    const token = text(who.sessionToken);
    if (!token) return;
    this.forget(seat);
    this.records.push({ seat, playerId: text(who.playerId), token });
    this.lines.set(seat, line);
  }

  /** A line has closed. false when the player is already back on another one. */
  drop(seat: string, line: Line): boolean {
    return this.lines.get(seat) === line && this.lines.delete(seat);
  }

  /** Removed by the host, or left for good. */
  forget(seat: string): void {
    const i = this.records.findIndex((r) => r.seat === seat);
    if (i >= 0) this.records.splice(i, 1);
    this.lines.delete(seat);
  }

  save(): SeatRecord[] {
    return this.records.map((r) => ({ ...r }));
  }
}
