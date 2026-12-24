import type { PeerState } from './heartbeatMonitor';
import { majority, type BackupPiece } from './sealedBackup';
import { compareStamps, type Stamp } from './snapshotSync';

/*
 * How a room survives its host.
 *
 * Guests only have a line to the host. Once it is gone they cannot ask each other anything, so everything an
 * election needs is shared in advance: the host sends everybody the same Roster, and keepers get their pieces of
 * the sealed backup (sealedBackup.ts). From the same roster every peer works out the same candidate.
 *
 *   stable          somebody hosts, and answers
 *   host_suspected  the host is silent. On the host itself: too many keepers are silent, so it stands still
 *   electing        everybody goes to the candidate and brings what they have: pieces, and turns that may be lost
 *   migrating       the candidate has the table and asks for a promise to follow. Then it leads: stable again
 *
 * Every attempt is a new term with one candidate. A candidate who does not manage within a round is passed over by
 * going to the next term. A peer promises itself once per term, and a backup opens for more than half of its keepers.
 *
 * A host that comes back while nobody leads yet simply goes on. If somebody does, the room has two halves, and the
 * bigger one keeps it. A host only ever yields to a higher term, so two hosts can never both give up.
 */

/* ------------------------------------------------------------ the roster */

/** What the host knows about somebody at the table. Leave out tabs that are too old to know these messages: they never answer. */
export interface PeerFacts {
  id: string;
  /** false for bots. They never lead. */
  human: boolean;
  online: boolean;
  /** Round trip measured by the host. One measurement for all: guests must not compare numbers of their own. */
  rttMs: number | null;
  /** When this connection began. Only the order matters. */
  since: number;
}

export interface RosterPeer extends PeerFacts {
  /** Holds pieces of the backup, and may be elected. */
  keeper: boolean;
}

/** The facts an election rests on. The newest one wins, by term and then by version. */
export interface Roster {
  term: number;
  version: number;
  host: string;
  /** A random word that only this room knows. Strangers who know the room code cannot guess where the players meet. */
  door: string;
  /** Whether a single guest gets a backup that it could open by itself. Without it, two people cannot change hosts. */
  loneGuest: boolean;
  /** Keepers that have to agree. 0: nobody can take over, the room waits for its host as it always did. */
  need: number;
  peers: RosterPeer[];
}

/** Lines that differ by less than this are equally quick, or chance would decide. */
export const LATENCY_STEP = 60;
/** More keepers would only make every move heavier to send. */
export const MAX_KEEPERS = 5;

const latency = (ms: number | null): number => (ms === null ? Number.MAX_SAFE_INTEGER : Math.floor(ms / LATENCY_STEP));
/** Quickest line first, then the oldest connection, then the id. No localeCompare: it depends on the browser's language. */
const byMerit = (a: PeerFacts, b: PeerFacts): number => latency(a.rttMs) - latency(b.rttMs) || a.since - b.since || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** `before` keeps the same keepers while they are here, so that backups do not change hands with every ping. */
export function makeRoster(facts: readonly PeerFacts[], base: Pick<Roster, 'term' | 'version' | 'host' | 'door' | 'loneGuest'>, before?: Roster): Roster {
  const had = new Set(before?.peers.filter((p) => p.keeper).map((p) => p.id));
  const able = facts.filter((p) => p.human && p.online && p.id !== base.host).sort((a, b) => Number(had.has(b.id)) - Number(had.has(a.id)) || byMerit(a, b));
  const chosen = able.length === 1 && !base.loneGuest ? [] : able.slice(0, MAX_KEEPERS);
  const { term, version, host, door, loneGuest } = base;
  const peers = facts.map(({ id, human, online, rttMs, since }) => ({ id, human, online, rttMs, since, keeper: chosen.some((p) => p.id === id) }));
  return { term, version, host, door, loneGuest, need: majority(chosen.length), peers };
}

/** Who takes over, best first. */
export const electionOrder = (r: Roster): string[] =>
  r.peers
    .filter((p) => p.keeper)
    .sort(byMerit)
    .map((p) => p.id);

/** The one candidate of a term. The roster's own term belongs to its host, and so does every other one if nobody can replace it. */
export function candidateFor(r: Roster, term: number): string {
  const order = electionOrder(r);
  return term <= r.term || !order.length ? r.host : order[(term - r.term - 1) % order.length]!;
}

/**
 * The address where a candidate waits for the others, for NetworkAdapter.host() and join(). It is the same in every
 * term: peers who are a few terms apart have to meet before they can tell each other.
 */
export const meetingCode = (code: string, r: Roster, candidate: string): string => [code, r.door, candidate].join('-').replace(/[^\w-]/g, '_');

/* ------------------------------------------------------------ turns */

/** A move with a number, so that it can be sent again without being played again. */
export interface Turn {
  /** One page load. A reloaded page starts counting anew. */
  run: string;
  n: number;
  /** The table that the player was looking at. */
  base: Stamp;
  action: unknown;
}
export type OwnedTurn = Turn & { player: string };

/** The player's end: the last few moves, in case the host dies with them. */
export class TurnOutbox {
  private n = 0;
  private turns: Turn[] = [];

  /** `run` is any fresh random word. */
  constructor(
    private readonly run: string,
    private readonly keep = 8,
  ) {}

  add(action: unknown, base: Stamp): Turn {
    const turn = { run: this.run, n: ++this.n, base: { ...base }, action };
    this.turns = [...this.turns, turn].slice(-this.keep);
    return turn;
  }

  /** The rules said no. Offering it to the next host could play it at a moment the player never meant. */
  refused(n: number): void {
    this.turns = this.turns.filter((t) => t.n !== n);
  }

  /** Send all of these after every hello, to an old host or a new one. It knows which ones it has already seen. */
  recent(): Turn[] {
    return [...this.turns];
  }
}

export type PlayedTurns = Record<string, { run: string; n: number }>;

/** The host's end. Its numbers belong into the backup, next to the table they have shaped. */
export class TurnInbox {
  private readonly last: Map<string, { run: string; n: number }>;

  constructor(saved: PlayedTurns = {}) {
    this.last = new Map(Object.entries(saved));
  }

  /** Whether this move is new. Older tabs send no number, and every message of theirs counts, as it does today. */
  accept(player: string, turn: Pick<Turn, 'run' | 'n'> | undefined): boolean {
    if (!turn) return true;
    const last = this.last.get(player);
    if (last?.run === turn.run && turn.n <= last.n) return false;
    this.last.set(player, { run: turn.run, n: turn.n });
    return true;
  }

  save(): PlayedTurns {
    return Object.fromEntries(this.last);
  }
}

/* ------------------------------------------------------------ messages and effects */

/** What a voter brings along. */
interface Ballot {
  term: number;
  roster: Roster;
  pieces: BackupPiece[];
  turns: Turn[];
}

export type MigrationMessage =
  /** From its own host: "I lead", with everybody who is with it and the version of its table. From anybody else: news. */
  | { t: 'roster'; roster: Roster; crew: string[]; played: number }
  /** Whom the sender follows, or null while it is looking for somebody. */
  | { t: 'with'; host: string | null }
  /** "You are behind: the room is already at this term." */
  | { t: 'newer'; term: number }
  | ({ t: 'ballot' } & Ballot)
  /** From the candidate: "I have the table. Will you follow me?" */
  | { t: 'claim'; term: number }
  | { t: 'ok'; term: number };

/** What the game has to do, in this order. */
export type Effect =
  /** Deliver it if there is a line to that peer, and forget it otherwise: whatever matters is repeated. */
  | { do: 'send'; to: string; message: MigrationMessage }
  /** Join the candidate at its meetingCode(). A keeper opens its own as well, and leaves it open until the election is over. Keep trying the room's own code. */
  | { do: 'meet'; term: number; candidate: string }
  /**
   * openBackup(pieces), set the match up without starting it, play `turns` that TurnInbox accepts, and answer with
   * ready() or failed(). A later take or follow replaces it.
   */
  | { do: 'take'; term: number; stamp: Stamp; pieces: BackupPiece[]; turns: OwnedTurn[] }
  /**
   * This peer is the host now. Start what take has prepared, play the TurnOutbox.recent() of this very player,
   * send out fresh backups, and claim the room's own code for newcomers.
   */
  | { do: 'lead'; term: number; roster: Roster }
  /** Host only: from now on every version of the table belongs to this term. */
  | { do: 'term'; term: number }
  /** Host only: nobody plays, bots neither. Turns that arrive are kept until resume. */
  | { do: 'pause' }
  | { do: 'resume' }
  /**
   * Stop hosting, if this peer did. Sit down at that host's table with the usual hello, unless this peer is there
   * already, and send it TurnOutbox.recent() either way: a host with a new term may have missed something.
   */
  | { do: 'follow'; host: string; term: number }
  | { do: 'giveUp' };

export type Phase = 'stable' | 'host_suspected' | 'electing' | 'migrating';

/** What the machine asks the game for. */
export interface Supply {
  /** Kept with keepPiece(). */
  pieces(): BackupPiece[];
  /** TurnOutbox.recent() */
  turns(): Turn[];
  /** Host: the version of the running match. */
  played(): number;
}

export const MIGRATION = {
  /** Time for one candidate. Finding each other through a public broker takes a few seconds. */
  roundMs: 8000,
  /** Once the backup can be opened: a moment for late voters, who may bring a newer one. */
  gatherMs: 1500,
  /** Unanswered messages are repeated this often. */
  repeatMs: 1000,
  /** A host tells those it has lost sight of who leads. */
  announceMs: 3000,
  giveUpMs: 90_000,
};

/* ------------------------------------------------------------ checking what arrives */

/** Nobody can push a peer further ahead than this with one message, */
const TERM_LEAP = 1000;
/** and no room ever gets this far. */
const TERM_END = 2 ** 40;
const isCount = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const isText = (v: unknown): v is string => typeof v === 'string';
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isStamp = (v: unknown): v is Stamp => isObject(v) && isCount(v.term) && isCount(v.version);
const isPeer = (v: unknown): v is RosterPeer =>
  isObject(v) && isText(v.id) && [v.human, v.online, v.keeper].every((x) => typeof x === 'boolean') && Number.isFinite(v.since) && (v.rttMs === null || Number.isFinite(v.rttMs));
export const isRoster = (v: unknown): v is Roster =>
  isObject(v) && isCount(v.term) && v.term < TERM_END && isCount(v.version) && isCount(v.need) && isText(v.host) && isText(v.door) && typeof v.loneGuest === 'boolean' && Array.isArray(v.peers) && v.peers.length <= 64 && v.peers.every(isPeer);
const isPiece = (v: unknown): v is BackupPiece => isObject(v) && isStamp(v.stamp) && isCount(v.need) && v.need > 0 && isText(v.share) && isText(v.iv) && isText(v.sealed);
const isTurn = (v: unknown): v is Turn => isObject(v) && isText(v.run) && isCount(v.n) && isStamp(v.base);

/** Peers are untrusted: a message that is not whole is no message. */
function check(raw: unknown, term: number): MigrationMessage | null {
  if (!isObject(raw)) return null;
  const near = (v: unknown): v is number => isCount(v) && v <= term + TERM_LEAP;
  const { t, roster } = raw;
  if (t === 'with') return isText(raw.host) || raw.host === null ? { t, host: raw.host } : null;
  if (t === 'roster') {
    const { crew, played } = raw;
    return isRoster(roster) && Array.isArray(crew) && crew.length <= 64 && crew.every(isText) && isCount(played) ? { t, roster, crew, played } : null;
  }
  if (!near(raw.term)) return null;
  if (t === 'newer' || t === 'claim' || t === 'ok') return { t, term: raw.term };
  const { pieces, turns } = raw;
  const good = t === 'ballot' && isRoster(roster) && Array.isArray(pieces) && pieces.every(isPiece) && Array.isArray(turns) && turns.every(isTurn);
  return good ? { t, term: raw.term, roster, pieces, turns } : null;
}

/* ------------------------------------------------------------ the machine */

/** A table that can be opened with what the voters have brought. */
interface Find {
  key: string;
  stamp: Stamp;
  pieces: BackupPiece[];
  /** Whose pieces these are. `need` of them have to promise to follow. */
  voters: string[];
  need: number;
}

const ageOf = (a: Roster, b: Roster): number => a.term - b.term || a.version - b.version;

/**
 * The same machine runs in every browser of a room, on the host and on the guests. It is told what happens, and
 * answers with what to do. It has no timers and no network: call tick() about twice a second.
 */
export class HostMigration {
  phase: Phase = 'stable';
  /** The term of the current host, or the one being decided. */
  term: number;

  private readonly limits: typeof MIGRATION;
  private out: Effect[] = [];
  /** Host: what the heartbeat last said about everybody. */
  private readonly states = new Map<string, PeerState>();
  /** Host: people who were lost and have not said since that they are still with it. They may have found another host. */
  private readonly strayed = new Set<string>();

  private candidate = '';
  /** Whom this peer has promised to follow in this term. */
  private bound: string | null = null;
  /** The last term with such a promise. An older one is never promised again. */
  private promised = -1;
  private readonly ballots = new Map<string, Ballot>();
  private readonly oks = new Set<string>();
  private find: Find | null = null;
  /** Backups that did not open. */
  private readonly spoiled = new Set<string>();
  /** The candidate has the table in its hands. */
  private holds = false;
  private began = 0;
  private ends = 0;
  private again = 0;
  /** Since when the backup could be opened. */
  private openable: number | null = null;
  private over = false;

  constructor(
    readonly me: string,
    /** Host: makeRoster(). Guest: the first one that arrived. Save it with the match, so that a reload can go on. */
    public roster: Roster,
    private readonly supply: Supply,
    /** `returning`: this host's page was reloaded. It starts as host_suspected, which means paused, until enough keepers are with it. */
    options: Partial<typeof MIGRATION> & { returning?: boolean } = {},
  ) {
    const { returning, ...limits } = options;
    this.limits = { ...MIGRATION, ...limits };
    this.term = roster.term;
    if (!returning || !this.leading) return;
    for (const p of this.others()) this.strayed.add(p.id);
    if (this.waits()) this.phase = 'host_suspected';
  }

  /** Whom this peer follows, or null while that is being decided. */
  get host(): string | null {
    return this.phase === 'electing' || this.phase === 'migrating' ? null : this.roster.host;
  }

  get leading(): boolean {
    return this.host === this.me;
  }

  /* ------------------------------------------------------------ what happens */

  /** Every change that HeartbeatMonitor.check() reports. */
  contact(peer: string, state: PeerState, now: number): Effect[] {
    const lost = state === 'reconnecting' || state === 'offline';
    if (this.leading) {
      this.states.set(peer, state);
      if (lost) this.strayed.add(peer);
      else if (this.strayed.has(peer)) this.send(peer, this.word());
      this.weigh();
    } else if (peer === this.host) {
      // Never again in a term that this peer has already given its word in.
      if (state === 'offline') this.round(Math.max(this.term, this.promised) + 1, now);
      else this.phase = lost ? 'host_suspected' : 'stable';
    }
    return this.flush();
  }

  /** Host: somebody came, left or got a slower line. Leave out whoever is gone for good. */
  update(facts: readonly PeerFacts[]): Effect[] {
    if (!this.leading) return [];
    this.roster = makeRoster(facts, { ...this.roster, version: this.roster.version + 1 }, this.roster);
    for (const p of this.others()) if (p.online) this.send(p.id, this.word());
    this.weigh();
    return this.flush();
  }

  /**
   * Host, leaving on purpose: the roster under which `heir` leads from now on. Give it to the heir together with the
   * table, and to the others, as news, once the heir has opened the room.
   */
  bequeath(heir: string): Roster {
    const { roster, term } = this;
    const facts = roster.peers.filter((p) => p.id !== this.me).map((p) => ({ ...p, rttMs: null }));
    return makeRoster(facts, { ...roster, term: term + 1, version: roster.version + 1, host: heir });
  }

  /** The other end of bequeath(). Pass it on only when it comes from the own host. */
  inherit(raw: unknown, now: number): Effect[] {
    if (this.leading || !isRoster(raw) || raw.host !== this.me || raw.term <= this.term || raw.term > this.term + TERM_LEAP) return [];
    this.calm();
    this.phase = 'stable';
    this.roster = raw;
    this.term = raw.term;
    this.again = now + this.limits.announceMs;
    // Everybody else is still on the way here. Bots must not play for them meanwhile.
    for (const p of this.others()) this.strayed.add(p.id);
    this.out.push({ do: 'lead', term: raw.term, roster: raw });
    this.weigh();
    return this.flush();
  }

  /** take has worked: the match stands ready. */
  ready(term: number, now: number): Effect[] {
    if (this.phase === 'migrating' && this.bound === this.me && term === this.term) {
      this.holds = true;
      this.claim();
      this.settle(now);
    }
    return this.flush();
  }

  /** take has failed: somebody's piece was not genuine. An older version may still open. */
  failed(term: number, now: number): Effect[] {
    if (this.phase === 'migrating' && this.bound === this.me && term === this.term && this.find) {
      this.spoiled.add(this.find.key);
      this.find = null;
      this.bound = null;
      this.phase = 'electing';
      this.count(now);
    }
    return this.flush();
  }

  tick(now: number): Effect[] {
    const { repeatMs, announceMs, giveUpMs } = this.limits;
    if (this.leading) {
      if (now >= this.again) {
        this.again = now + announceMs;
        for (const p of this.others()) if (!p.online || this.strayed.has(p.id)) this.send(p.id, this.word());
      }
    } else if (this.host === null && !this.over) {
      if (now - this.began > giveUpMs) {
        this.over = true;
        this.out.push({ do: 'giveUp' });
      } else if (now >= this.ends) this.round(this.term + 1, now);
      else {
        if (now >= this.again) {
          this.again = now + repeatMs;
          if (this.phase === 'electing') this.vote();
          else if (this.holds) this.claim();
        }
        this.count(now);
      }
    }
    return this.flush();
  }

  /** `from` has to be who the line belongs to, never what a message says about itself. */
  receive(from: string, raw: unknown, now: number): Effect[] {
    const m = from === this.me ? null : check(raw, this.term);
    if (m?.t === 'roster') this.onRoster(from, m, now);
    else if (m?.t === 'with') this.onWith(from, m.host);
    else if (m?.t === 'newer') this.onNewer(m.term, now);
    else if (m?.t === 'ballot') this.onBallot(from, m, now);
    else if (m?.t === 'claim') this.onClaim(from, m.term, now);
    else if (m?.t === 'ok' && this.phase === 'migrating' && this.bound === this.me && m.term === this.term) {
      this.oks.add(from);
      this.settle(now);
    }
    return this.flush();
  }

  /* ------------------------------------------------------------ while somebody leads */

  private onRoster(from: string, m: Extract<MigrationMessage, { t: 'roster' }>, now: number): void {
    const r = m.roster;
    if (from !== r.host) this.news(from, r, now);
    else if (this.leading) this.rival(r, m.crew, m.played);
    else if (this.host === null) {
      if (r.term >= this.term || (!this.bound && r.term >= this.roster.term)) this.follow(r);
      // A host from an earlier term is back. Once it knows how far the others are, it can speak above that.
      else this.send(from, { t: 'newer', term: this.term });
    } else if (r.term >= this.term && (from === this.host || this.phase === 'host_suspected')) this.follow(r);
    else if (from !== this.host) {
      this.send(from, { t: 'with', host: this.host });
      // While the own host answers, somebody else's word is not enough. But it is worth a question.
      if (r.term > this.term) this.send(this.host, { t: 'with', host: this.host });
    }
  }

  /**
   * Two hosts in one room. The half with more people keeps it, and of equal halves the one that has played on longer.
   * Only people whom both know count, and nobody counts for the other side who is here: a single guest with a changed
   * game cannot talk a host out of its room.
   */
  private rival(r: Roster, crew: string[], played: number): void {
    this.strayed.add(r.host);
    this.weigh();
    if (r.term < this.term) return this.send(r.host, this.word());
    const here = this.crew();
    const known = new Set(r.peers.map((p) => p.id));
    const mine = here.filter((id) => known.has(id)).length;
    const theirs = this.others().filter((p) => !here.includes(p.id) && (p.id === r.host || crew.includes(p.id))).length;
    if (r.term > this.term && (theirs > mine || (theirs === mine && played >= this.supply.played()))) this.follow(r);
    // Answering at once could go back and forth without end. The other one hears it with the next announcement.
    else if (r.term > this.term || this.me < r.host) this.raise(r.term);
  }

  /** Stays the host, above everything that was said in the meantime. */
  private raise(above: number): void {
    const term = Math.min(above, this.term + TERM_LEAP) + 1;
    this.term = term;
    this.roster = { ...this.roster, term, version: this.roster.version + 1 };
    this.out.push({ do: 'term', term });
    for (const id of this.crew()) this.send(id, this.word());
  }

  /** A roster from somebody who is not its host. */
  private news(from: string, r: Roster, now: number): void {
    const own = from === this.host;
    if (this.leading || (this.phase === 'stable' && !own) || ageOf(r, this.roster) <= 0) return;
    // The own host has stepped down in favour of this very peer, which knows nothing about it.
    if (r.host === this.me) return this.round(r.term + 1, now);
    const elsewhere = r.term > this.roster.term;
    this.roster = r;
    if (this.bound) return;
    // Another election is already over. Its host answers to a ballot like to any other call.
    if (elsewhere) this.round(r.term, now);
    else if (this.phase === 'electing' && candidateFor(r, this.term) !== this.candidate) this.round(this.term, now);
  }

  private onWith(from: string, host: string | null): void {
    if (this.leading) {
      if (host === this.me) this.strayed.delete(from);
      else this.strayed.add(from);
      this.weigh();
    } else if (host === this.me) this.send(from, this.word());
  }

  private onNewer(term: number, now: number): void {
    if (this.leading) {
      if (term >= this.term) this.raise(term);
    } else if (this.host === null && !this.bound && term > this.term) this.round(term, now);
  }

  /** Host: so many keepers are missing that they could elect somebody else, and they are not surely gone. */
  private waits(): boolean {
    const lost = this.roster.peers.filter((p) => p.keeper && this.strayed.has(p.id));
    return lost.length > 0 && lost.length >= this.roster.need && lost.some((p) => this.states.get(p.id) !== 'offline');
  }

  private weigh(): void {
    const wait = this.waits();
    if (wait === (this.phase === 'host_suspected')) return;
    this.phase = wait ? 'host_suspected' : 'stable';
    this.out.push({ do: wait ? 'pause' : 'resume' });
  }

  private follow(r: Roster): void {
    const moved = this.host !== r.host || this.term !== r.term;
    // Whoever is still here comes along.
    if (this.leading) for (const id of this.crew()) this.send(id, { t: 'roster', roster: r, crew: [], played: 0 });
    this.roster = r;
    this.term = r.term;
    this.phase = 'stable';
    if (moved) {
      this.calm();
      this.out.push({ do: 'follow', host: r.host, term: r.term });
    }
    this.send(r.host, { t: 'with', host: r.host });
  }

  /** Nothing of the last host or election is left. */
  private calm(): void {
    this.bound = null;
    this.find = null;
    this.holds = false;
    this.over = false;
    this.ballots.clear();
    this.oks.clear();
    this.spoiled.clear();
    this.strayed.clear();
    this.states.clear();
  }

  /* ------------------------------------------------------------ while nobody does */

  private enter(phase: Phase, term: number, candidate: string, now: number): void {
    if (this.host !== null) this.began = now;
    this.phase = phase;
    this.term = term;
    this.candidate = candidate;
    this.bound = null;
    this.find = null;
    this.holds = false;
    this.openable = null;
    this.oks.clear();
    for (const [id, b] of this.ballots) if (b.term !== term) this.ballots.delete(id);
    this.ends = now + this.limits.roundMs;
    this.again = now + this.limits.repeatMs;
  }

  private round(term: number, now: number): void {
    const candidate = candidateFor(this.roster, term);
    this.enter('electing', term, candidate, now);
    this.out.push({ do: 'meet', term, candidate });
    this.vote();
    this.count(now);
  }

  private vote(): void {
    const { term, roster, supply } = this;
    const ballot = { term, roster, pieces: supply.pieces(), turns: supply.turns() };
    if (this.candidate === this.me) this.ballots.set(this.me, ballot);
    else this.send(this.candidate, { t: 'ballot', ...ballot });
    // Should the last host be there after all, it has to know that it was given up. Then it will call.
    this.send(roster.host, { t: 'with', host: null });
  }

  private onBallot(from: string, b: Ballot, now: number): void {
    const behind = ageOf(b.roster, this.roster);
    if (this.host !== null && (this.phase === 'stable' || this.leading || b.term <= this.term)) {
      // Somebody without a host, while there is one. If they come from a later term, the host has to speak above it.
      if (b.roster.term > this.roster.term) {
        if (this.leading) this.raise(b.roster.term);
        else this.send(this.host, { t: 'newer', term: b.roster.term });
      }
      return this.send(from, this.word());
    }
    if (b.term < this.term) return this.send(from, { t: 'newer', term: this.term });
    if (b.term > this.term) {
      if (this.bound) return;
      if (behind > 0) this.roster = b.roster;
      this.round(b.term, now);
    }
    this.ballots.set(from, b);
    if (behind > 0) this.news(from, b.roster, now);
    else if (behind < 0) this.send(from, this.word());
    if (this.holds) this.claim();
    this.count(now);
  }

  /** The candidate sees whether the votes are enough to open a backup, and takes the newest. */
  private count(now: number): void {
    if (this.phase !== 'electing' || this.candidate !== this.me) return;
    const find = this.search();
    if (!find) return;
    this.openable ??= now;
    const missing = this.roster.peers.some((p) => p.human && p.online && p.id !== this.roster.host && !this.ballots.has(p.id));
    if (missing && now - this.openable < this.limits.gatherMs) return;
    this.phase = 'migrating';
    this.find = find;
    this.bound = this.me;
    this.promised = this.term;
    this.oks.add(this.me);
    this.ends = now + this.limits.roundMs;
    const turns = [...this.ballots].flatMap(([player, b]) => {
      // By the table they were made at, but never one player's moves in another order.
      let { base } = b.turns[0] ?? { base: find.stamp };
      return b.turns.map((t): OwnedTurn => ({ ...t, player, base: (base = compareStamps(t.base, base) > 0 ? t.base : base) }));
    });
    turns.sort((a, b) => compareStamps(a.base, b.base) || (a.player < b.player ? -1 : a.player > b.player ? 1 : a.n - b.n));
    this.out.push({ do: 'take', term: this.term, stamp: find.stamp, pieces: find.pieces, turns });
  }

  private search(): Find | null {
    const versions = new Map<string, Map<string, BackupPiece>>();
    for (const [id, b] of this.ballots) {
      for (const p of b.pieces) {
        const key = [p.stamp.term, p.stamp.version, p.need, p.iv].join(' ');
        versions.set(key, (versions.get(key) ?? new Map<string, BackupPiece>()).set(id, p));
      }
    }
    return (
      [...versions]
        .map(([key, held]): Find => {
          const pieces = [...held.values()];
          const { stamp, need } = pieces[0]!;
          return { key, stamp, need, pieces, voters: [...held.keys()] };
        })
        .filter((f) => f.pieces.length >= f.need && !this.spoiled.has(f.key))
        .sort((a, b) => compareStamps(b.stamp, a.stamp))[0] ?? null
    );
  }

  /** Asks everybody who has voted and not promised yet. */
  private claim(): void {
    for (const id of this.ballots.keys()) if (!this.oks.has(id)) this.send(id, { t: 'claim', term: this.term });
  }

  private onClaim(from: string, term: number, now: number): void {
    if (this.leading || this.phase === 'stable') return;
    if (term < this.term) return this.send(from, { t: 'newer', term: this.term });
    if (!(term === this.term && this.bound === from)) {
      if (term <= this.promised) return;
      this.enter('migrating', term, from, now);
      this.bound = from;
      this.promised = term;
    }
    this.send(from, { t: 'ok', term });
  }

  /** The candidate leads as soon as enough of those whose pieces it has used have promised to follow. */
  private settle(now: number): void {
    const { find, term } = this;
    if (!find || !this.holds || find.voters.filter((id) => this.oks.has(id)).length < find.need) return;
    const here = new Set([...this.oks, ...this.ballots.keys()]);
    // The old host's measurements say nothing about lines to this peer.
    const facts = this.roster.peers.map((p) => ({ ...p, rttMs: null, online: !p.human || here.has(p.id) }));
    this.roster = makeRoster(facts, { ...this.roster, term, version: this.roster.version + 1, host: this.me });
    this.phase = 'stable';
    this.calm();
    for (const p of this.others()) if (!p.online) this.strayed.add(p.id);
    this.again = now + this.limits.announceMs;
    this.out.push({ do: 'lead', term, roster: this.roster });
    for (const p of this.others()) this.send(p.id, this.word());
  }

  /* ------------------------------------------------------------ odds and ends */

  private others(): RosterPeer[] {
    return this.roster.peers.filter((p) => p.human && p.id !== this.me);
  }

  /** Host: everybody who is surely with it, itself included. */
  private crew(): string[] {
    return [this.me, ...this.others().filter((p) => p.online && !this.strayed.has(p.id)).map((p) => p.id)];
  }

  /** What this peer knows, and on a host its claim to lead: the first thing to tell on a new line. */
  word(): MigrationMessage {
    return { t: 'roster', roster: this.roster, crew: this.leading ? this.crew() : [], played: this.leading ? this.supply.played() : 0 };
  }

  private send(to: string, message: MigrationMessage): void {
    if (to !== this.me) this.out.push({ do: 'send', to, message });
  }

  private flush(): Effect[] {
    const { out } = this;
    this.out = [];
    return out;
  }
}
