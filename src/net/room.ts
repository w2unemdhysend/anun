import { HEARTBEAT, HeartbeatMonitor, type PeerHealth, type PeerState } from '../network/resilience/heartbeatMonitor';
import { candidateFor, electionOrder, HostMigration, isRoster, makeRoster, meetingCode, TurnOutbox, type Effect, type MigrationMessage, type OwnedTurn, type PeerFacts, type Roster } from '../network/resilience/hostMigration';
import { keepPiece, openBackup, sealBackup, type BackupPiece } from '../network/resilience/sealedBackup';
import type { Stamp } from '../network/resilience/snapshotSync';
import { newRoomCode, type HostPort, type Link, type NetworkAdapter } from './adapter';
import { HostGame, inherited, type Snapshot } from './host';
import { Lifeline } from './lifeline';
import { PROTOCOL, type Profile, type ToGuest, type ToHost } from './protocol';

const TICK = 500;
/** The host asks everybody how they are this often, and every guest hears from the host at least as often. */
const PING = 3000;
/** Between two tries to open an address or to reach one. */
const RETRY = 700;
/** The heir of a host who leaves has this long to open the room. */
const HANDOVER = 8000;
/** A host who has lost everybody looks this often whether they are playing somewhere else, and gives up after a few minutes. */
const SEARCH = 10_000;
const SEARCHES = 18;
/** Tries to get the room's own code back after a reload. */
const RETURN_TRIES = 8;

export interface RoomDeps {
  net(): Promise<NetworkAdapter>;
  /** Who this tab is in this room. The same answer for as long as the room lasts. */
  who(): { token: string; player: string };
  profile(): Profile;
  /** What lies on the table of a new room. */
  setup(): { game: string; rules: Record<string, unknown> };
  lang(): string;
  /** Before this player sits down at a table: what the last host was told, the next one does not know. */
  greet(): void;
  receive(m: ToGuest): void;
  /** Uploaded avatars by seat. They are not part of the table that is handed over. */
  pictures(): Record<string, string>;
  /** The same for card backs that players have made. */
  covers(): Record<string, string>;
  /** false: another tab plays as this player now. */
  mine(): boolean;
  /** What the browser says about the internet. */
  online(): boolean;
  /** This browser hosts from now on, or not any more. Comes before the first message from the new table. */
  hosting(game: HostGame | null): void;
  /** The table does not answer. host: it may be back in a moment. election: somebody else is about to take over. */
  waiting(what: 'host' | 'election'): void;
  over(why: 'lost' | 'elsewhere'): void;
  tick(): void;
}

/** A line on which two browsers first talk about who hosts. It can become the line to the table later. */
interface Met {
  link: Link;
  /** Opened from here. A line that came in ends together with the meeting. */
  out: boolean;
  adopt(): Link;
}

/** An address that waits for its players. */
interface Place {
  over: boolean;
  port: HostPort | null;
}
/** A new host is being chosen. */
interface Meeting extends Place {
  opened: boolean;
  /** Whom this player goes to right now. */
  goal: string;
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** The first line that opens. The others hang up. */
function quickest(tries: Promise<Link>[]): Promise<Link> {
  return new Promise((resolve, reject) => {
    let left = tries.length;
    let won = false;
    for (const t of tries)
      t.then(
        (l) => {
          if (won) return l.close();
          won = true;
          resolve(l);
        },
        (e: unknown) => --left === 0 && !won && reject(e as Error),
      );
  });
}

/** Whether the other end hosts the room. A candidate who is still being chosen has nothing to offer yet. */
const leads = (link: Link, me: string): Promise<boolean> =>
  new Promise((resolve) => {
    let peer = '';
    const timer = setTimeout(() => resolve(false), 3000);
    link.onClose(() => resolve(false));
    link.onData((raw) => {
      const m = raw as ToGuest | null;
      if (m?.t === 'meet') peer = m.id;
      if (m?.t !== 'mig') return;
      clearTimeout(timer);
      resolve(m.m.t === 'roster' && m.m.roster?.host === peer);
    });
    link.send({ t: 'meet', id: me } satisfies ToHost);
  });

/**
 * A room, seen from one browser. It is a guest here or the host, and it can become the other in the middle of a match.
 *
 * As the host it runs the HostGame, gives the guests their pieces of the sealed table and watches who is there. As a
 * guest it holds the line to the host. When the host is gone, HostMigration (src/network/resilience) says what to do,
 * and this class does it: it opens and finds meeting places, and swaps the roles.
 */
export class Room {
  private game: HostGame | null = null;
  private line: Lifeline | null = null;
  /** The way from this player to the table, wherever it is. */
  private say: ((m: ToHost) => void) | null = null;
  /** This player's seat. */
  private me = '';
  /** null while the host is too old to know about any of this. */
  private machine: HostMigration | null = null;
  private readonly heart = new HeartbeatMonitor(Date.now);
  private readonly outbox = new TurnOutbox(crypto.randomUUID());
  /** The table on this player's screen. */
  private seen: Stamp = { term: 0, version: 0 };
  private pieces: BackupPiece[] = [];
  /** Guest: whose table the line leads to, when that host last spoke, and what the machine was told about it. */
  private table = '';
  private heard = Date.now();
  private told: PeerState = 'strong';

  private readonly mets = new Map<string, Met>();
  /** All lines of that kind, also second ones to the same player. */
  private readonly talks = new Set<Met>();
  private meeting: Meeting | null = null;
  /** Host: the ways into this room. The code it is known by, and the place where this host was chosen. */
  private ports: HostPort[] = [];
  private enter: (l: Link) => void = () => {};
  /** The table that this browser is about to lead. */
  private taken: { saved: Snapshot; turns: OwnedTurn[] } | null = null;
  private taking = {};
  /** What the machine knows about the people here. */
  private known = '';
  private sealing = false;
  private stale = false;
  /** A line that is already open, for the next hello. */
  private spare: Link | null = null;
  private visiting = false;
  private searches = 0;
  private searchAt = 0;
  private leaving: Roster | null = null;
  private done = false;
  private ticked = Date.now();
  private pinged = 0;
  private readonly beat = setInterval(() => this.tick(), TICK);

  constructor(
    readonly code: string,
    private readonly deps: RoomDeps,
  ) {}

  /* ------------------------------------------------------------ what the app asks for */

  /** Opens the room, or goes on with one that this browser hosted before its page was reloaded. */
  host(port: HostPort, saved: Snapshot | null): void {
    this.ports = [];
    const roster = saved?.roster;
    const game = this.sit(saved);
    this.add(port);
    const facts = this.people();
    const first = makeRoster(facts, { term: game.term, version: 0, host: this.me, door: newRoomCode() + newRoomCode(), loneGuest: false });
    const returning = !!roster && roster.host === this.me;
    this.machine = new HostMigration(this.me, returning ? roster : first, this.supply, { returning });
    // They may have found another host by now, or be about to. Nobody plays before enough of them are back.
    if (this.machine.phase === 'host_suspected') game.pause();
    this.attend();
  }

  /** Takes a room up again after a reload. If somebody else leads it by now, this player sits down there. false: neither worked. */
  async resume(saved: Snapshot): Promise<boolean> {
    let looking = false;
    const me = saved.seats.find((s) => s.host)?.id ?? '';
    const look = async (): Promise<void> => {
      looking = true;
      const link = await this.seek(saved.roster, me);
      looking = false;
      // Should this browser have got its room back meanwhile, that is itself.
      if (this.done || this.game || this.line) return link?.close();
      if (!link) return;
      this.spare = link;
      await this.join();
    };
    for (let i = 0; i < RETURN_TRIES; i++) {
      try {
        const port = await (await this.deps.net()).host(this.code);
        if (this.done || this.line) port.close();
        else this.host(port, saved);
        return true;
      } catch {
        // The broker frees the code a few seconds after a reload.
        if (!looking) void look();
      }
      await sleep(1500);
      if (this.done || this.line) return true;
    }
    return false;
  }

  /** Finds out whether somebody has taken over, and where. */
  private async seek(roster: Roster | null | undefined, me: string): Promise<Link | null> {
    const net = await this.deps.net();
    const places = [this.code];
    // The next few candidates. Whoever has made it still waits at the meeting place.
    if (roster) for (let i = 1; i <= Math.min(3, electionOrder(roster).length); i++) places.push(meetingCode(this.code, roster, candidateFor(roster, roster.term + i)));
    const link = await quickest(places.map((p) => net.join(p))).catch(() => null);
    if (!link || (await leads(link, me))) return link;
    link.close();
    return null;
  }

  /** The first way in. Rejects when there is no such room. */
  join(): Promise<void> {
    return this.newLine().enter();
  }

  /** Back to a room this player was a guest in before the page was reloaded. */
  comeBack(): Promise<void> {
    return this.newLine().comeBack();
  }

  send(m: ToHost): void {
    this.say?.(m);
  }

  /** A move. It gets a number, so that it can be sent again without being played again. */
  act(action: unknown): void {
    if (this.game) return this.send({ t: 'act', action });
    const { action: _, ...turn } = this.outbox.add(action, this.seen);
    this.send({ t: 'act', action, turn });
  }

  /** null while there is no line, and on the host. */
  health(): PeerHealth | null {
    return this.line?.health() ?? null;
  }

  nudge(): void {
    this.line?.nudge();
  }

  /** The page is going away. It may only be a reload. */
  suspend(): void {
    if (!this.leaving) this.game?.suspend();
  }

  /** Leaves on purpose. A host leaves the table to somebody else, if there is anybody. */
  leave(): void {
    if (this.done || this.leaving) return;
    const { game, machine } = this;
    const heir = game && machine ? this.heir() : null;
    if (!game || !machine || !heir) {
      this.stop();
      this.line?.close();
      return game?.close();
    }
    this.leaving = machine.bequeath(heir);
    game.pause();
    game.vacate();
    game.post(heir, { t: 'crown', roster: this.leaving, saved: game.copy() });
    // No answer. If the others are able to choose for themselves, they will. Everybody else gets the goodbye.
    setTimeout(() => this.part(machine.roster.need > 0 ? 'missing' : 'over'), HANDOVER);
  }

  /* ------------------------------------------------------------ at the table */

  /** Puts a table up in this browser and seats its own player. */
  private sit(saved: Snapshot | null, term?: number): HostGame {
    const { deps } = this;
    const { ports } = this;
    const door: HostPort = { onGuest: (cb) => void (this.enter = cb), close: () => ports.splice(0).forEach((p) => p.close()) };
    const game = new HostGame(this.code, door, deps.setup(), saved);
    game.lang = () => deps.lang();
    if (term !== undefined) game.term = term;
    this.game = game;
    this.known = '';
    deps.hosting(game);
    deps.greet();
    const { token, player } = deps.who();
    this.say = game.attachLocal(token, deps.profile(), (m) => this.fromHere(m), player);
    return game;
  }

  /** From the table in this very browser. */
  private fromHere(m: ToGuest): void {
    if (this.leaving || this.done) return;
    if (m.t === 'welcome') this.me = m.id;
    if (m.t === 'game') this.seen = { term: m.term ?? 0, version: m.seq };
    this.deps.receive(m);
  }

  private newLine(): Lifeline {
    const { deps } = this;
    const line = new Lifeline({
      join: () => this.dial(),
      hello: () => {
        const { token, player } = deps.who();
        deps.greet();
        return { t: 'hello', v: PROTOCOL, token, player, heir: true, profile: deps.profile() };
      },
      receive: (m) => this.fromHost(m),
      mine: () => deps.mine(),
      online: () => deps.online(),
      patient: () => this.meeting !== null,
      away: () => deps.waiting(this.meeting ? 'election' : 'host'),
      over: (why) => {
        this.stop();
        deps.over(why);
      },
      tick: () => deps.tick(),
    });
    this.line = line;
    this.say = (m) => line.send(m);
    this.heard = Date.now();
    return line;
  }

  /** One try to reach the table. */
  private async dial(): Promise<Link> {
    const { machine, spare } = this;
    this.spare = null;
    if (spare) return spare;
    const host = machine?.host;
    const met = host ? this.mets.get(host) : undefined;
    if (met) return met.adopt();
    const net = await this.deps.net();
    const places = [this.code];
    // A host who was chosen waits at the meeting place as well: the room's own code may still be taken.
    if (machine && host && machine.roster.term > 0) places.push(meetingCode(this.code, machine.roster, host));
    return quickest(places.map((p) => net.join(p)));
  }

  private fromHost(m: ToGuest): void {
    if (this.done) return;
    switch (m.t) {
      case 'welcome':
        if (m.id !== this.me) {
          this.me = m.id;
          this.machine = null;
          this.pieces = [];
        }
        this.repeat();
        break;
      case 'lobby':
        this.table = m.lobby.seats.find((s) => s.host)?.id ?? '';
        this.listen();
        break;
      case 'game':
        this.seen = { term: m.term ?? 0, version: m.seq };
        break;
      case 'reject':
        if (m.n !== undefined) this.outbox.refused(m.n);
        break;
      case 'ping':
        this.listen();
        return this.send({ t: 'pong', n: m.n });
      case 'piece':
        this.pieces = keepPiece(this.pieces, m.piece);
        return;
      case 'mig':
        return this.hear(this.table, m.m);
      case 'crown':
        return this.inherit(m.roster, m.saved);
      case 'bye':
        this.stop();
        this.line?.abandon();
        break;
    }
    this.deps.receive(m);
  }

  /** A sign of life counts if it comes from the host whom this player follows. */
  private listen(): void {
    if (!this.machine || this.table === this.machine.host) this.heard = Date.now();
  }

  /** Moves that may have been lost with the last line. The host knows which ones it has played. */
  private repeat(): void {
    for (const { action, ...turn } of this.outbox.recent()) this.send({ t: 'act', action, turn, again: true });
  }

  /* ------------------------------------------------------------ the choice of the next host */

  private readonly supply = {
    pieces: () => this.pieces,
    turns: () => this.outbox.recent(),
    played: () => this.game?.seq ?? 0,
  };

  private hear(from: string, raw: unknown): void {
    const now = Date.now();
    if (!this.machine) {
      const roster = (raw as Partial<Extract<MigrationMessage, { t: 'roster' }>> | null)?.roster;
      // The first word of a host that knows how.
      if (this.game || !isRoster(roster) || roster.host !== from) return;
      this.machine = new HostMigration(this.me, roster, this.supply);
    }
    this.run(this.machine.receive(from, raw, now));
    const { host } = this.machine;
    // This line leads to somebody who does not host any more, or not yet again. They have been told.
    if (this.line?.open && from === this.table && host && host !== from) this.line.move(2000);
  }

  private run(effects: Effect[]): void {
    for (const e of effects) {
      if (this.done) return;
      switch (e.do) {
        case 'send':
          this.deliver(e.to, { t: 'mig', m: e.message });
          break;
        case 'meet':
          this.meet(e.term, e.candidate);
          break;
        case 'take':
          void this.take(e);
          break;
        case 'lead':
          this.lead(e.term, e.roster);
          break;
        case 'term':
          if (this.game) this.game.term = e.term;
          this.seal();
          break;
        case 'pause':
          this.game?.pause();
          break;
        case 'resume':
          this.game?.resume();
          break;
        case 'follow':
          this.follow(e.host);
          break;
        case 'giveUp':
          this.line?.giveUp();
          break;
      }
    }
    if (this.game && this.machine?.leading) this.game.roster = this.machine.roster;
  }

  private deliver(to: string, m: Extract<ToGuest & ToHost, { t: 'mig' }>): void {
    if (this.game?.post(to, m)) return;
    if (!this.game && to === this.table && this.line?.open) return this.line.send(m);
    this.mets.get(to)?.link.send(m);
  }

  /** Everybody goes to the candidate of the term. */
  private meet(term: number, candidate: string): void {
    const { roster } = this.machine!;
    // Nobody is able to take over. All there is to do is to wait for the old host, as ever.
    if (term > roster.term && candidate === roster.host) return this.adjourn();
    if (!this.meeting) {
      this.meeting = { over: false, port: null, opened: false, goal: '' };
      this.deps.waiting('election');
    }
    const { meeting } = this;
    meeting.goal = candidate;
    // Whoever may be asked is there from the start: for the others it may be this player's turn already.
    if (!meeting.opened && roster.peers.some((p) => p.id === this.me && p.keeper)) {
      meeting.opened = true;
      void this.receiveAt(meetingCode(this.code, roster, this.me), meeting);
    }
    if (candidate !== this.me) void this.goTo(candidate, meetingCode(this.code, roster, candidate), meeting);
  }

  private async receiveAt(address: string, place: Place): Promise<void> {
    while (!place.over && !this.done) {
      try {
        const port = await (await this.deps.net()).host(address);
        if (place.over || this.done) return port.close();
        place.port = port;
        return port.onGuest((l) => this.greet(l, false));
      } catch {
        await sleep(RETRY);
      }
    }
  }

  private async goTo(candidate: string, address: string, meeting: Meeting): Promise<void> {
    const wanted = (): boolean => !meeting.over && !this.done && meeting.goal === candidate;
    while (wanted() && !this.mets.has(candidate)) {
      try {
        const link = await (await this.deps.net()).join(address);
        if (!wanted()) return link.close();
        this.greet(link, true);
        return link.onClose(() => void sleep(RETRY).then(() => this.goTo(candidate, address, meeting)));
      } catch {
        await sleep(RETRY);
      }
    }
  }

  /** Ends the meeting. The line to the new host stays open. */
  private adjourn(host?: string): void {
    const { meeting } = this;
    this.meeting = null;
    if (meeting) meeting.over = true;
    const kept = host ? this.mets.get(host) : undefined;
    for (const met of [...this.talks]) if (!(met === kept && met.out)) met.link.close();
    meeting?.port?.close();
  }

  /**
   * A line between two browsers of this room. It starts with "it is me" from both ends, unless a guest comes straight
   * for the table. Whoever comes to a meeting has to know its address, which only this room knows.
   */
  private greet(link: Link, first: boolean): void {
    let peer = '';
    let route: ((d: unknown) => void) | null = null;
    const forget = (): void => {
      this.talks.delete(met);
      if (this.mets.get(peer) === met) this.mets.delete(peer);
    };
    const take = (): Link => {
      forget();
      return { send: (d) => link.send(d), onData: (cb) => void (route = cb), onClose: (cb) => link.onClose(cb), close: () => link.close() };
    };
    const met: Met = { link, out: first, adopt: take };
    this.talks.add(met);
    link.onData((raw) => {
      if (route) return route(raw);
      const m = raw as ToHost | null;
      if (!m || typeof m !== 'object') return;
      if (m.t === 'hello') {
        if (!this.game) return link.close();
        this.enter(take());
        return (route as ((d: unknown) => void) | null)?.(raw);
      }
      if (m.t === 'mig' && peer) return this.hear(peer, m.m);
      if (m.t !== 'meet' || peer || typeof m.id !== 'string') return;
      // Its own echo, or somebody who claims to be a player that sits right here.
      if (m.id === this.me || this.game?.people().some((p) => p.id === m.id && p.online && this.heart.health(m.id)?.state === 'strong')) return link.close();
      peer = m.id.slice(0, 64);
      if (first || !this.mets.get(peer)?.out) this.mets.set(peer, met);
      if (!first) link.send({ t: 'meet', id: this.me } satisfies ToGuest);
      if (this.machine?.leading) link.send({ t: 'mig', m: this.machine.word() } satisfies ToGuest);
    });
    link.onClose(forget);
    if (first) link.send({ t: 'meet', id: this.me } satisfies ToHost);
  }

  /** The candidate opens the backup. */
  private async take(e: Extract<Effect, { do: 'take' }>): Promise<void> {
    const key = (this.taking = {});
    const saved = await openBackup<Snapshot>(e.pieces);
    if (this.done || this.taking !== key || !this.machine) return;
    const good = this.isMine(saved);
    if (good) this.taken = { saved, turns: e.turns };
    this.run(good ? this.machine.ready(e.term, Date.now()) : this.machine.failed(e.term, Date.now()));
  }

  private isMine(saved: unknown): saved is Snapshot {
    const s = saved as Partial<Snapshot> | null;
    return s?.v === PROTOCOL && Array.isArray(s.seats) && s.seats.some((x) => x.id === this.me);
  }

  /** This browser is the host now. */
  private lead(term: number, roster: Roster): void {
    const { taken, line, meeting } = this;
    if (!taken) return;
    this.taken = null;
    this.line = null;
    this.meeting = null;
    line?.abandon();
    this.ports = [];
    const here = roster.peers.filter((p) => p.online && p.id !== this.me).map((p) => p.id);
    const game = this.sit({ ...inherited(taken.saved, this.me, this.deps.pictures(), this.deps.covers()), here }, term);
    if (meeting?.port) this.add(meeting.port, false);
    this.attend();
    game.replay(taken.turns);
    game.replay(this.outbox.recent().map((t) => ({ ...t, player: this.me })));
    void this.claim(game);
  }

  /** The host leaves and has picked this player. */
  private inherit(will: unknown, saved: unknown): void {
    const { line, machine } = this;
    if (!line || !machine || !this.isMine(saved)) return;
    this.taken = { saved, turns: [] };
    this.adjourn();
    const effects = machine.inherit(will, Date.now());
    if (!effects.length) return void (this.taken = null);
    const say = line.finish();
    this.line = null;
    this.run(effects);
    const { roster } = machine;
    const place: Place = { over: false, port: null };
    void this.receiveAt(meetingCode(this.code, roster, this.me), place).then(() => {
      if (place.port) this.ports.push(place.port);
      say({ t: 'crowned' });
    });
  }

  /** Another player hosts. */
  private follow(host: string): void {
    const { game, line } = this;
    if (game) {
      game.watch = null;
      game.retire();
      this.game = null;
      this.say = null;
      this.pieces = [];
      this.deps.hosting(null);
    }
    this.adjourn(host);
    this.heard = Date.now();
    this.told = 'strong';
    if (!line) void this.newLine().comeBack();
    else if (line.open && this.table === host) this.repeat();
    else line.move();
  }

  /* ------------------------------------------------------------ while hosting */

  /** One more way into the room. */
  private add(port: HostPort, fresh = true): void {
    this.ports.push(port);
    if (fresh) port.onGuest((l) => this.greet(l, false));
  }

  /** Starts to look after everybody at the table. */
  private attend(): void {
    const { game, machine } = this;
    if (!game || !machine) return;
    for (const p of machine.roster.peers) {
      if (p.id === this.me) continue;
      this.heart.add(p.id);
      // Not here yet: from now on their silence counts.
      this.heart.closed(p.id);
    }
    game.watch = {
      heard: (id) => this.heart.heard(id),
      changed: () => {
        this.census();
        this.seal();
      },
      arrived: (id, able) => {
        this.searches = 0;
        this.heart.add(id);
        this.census();
        if (!able) return;
        // Their page may be a new one, without its piece of the table.
        this.seal();
        this.ask(id);
        // Their page may be new, and know nothing yet.
        if (this.machine) game.post(id, { t: 'mig', m: this.machine.word() });
      },
      message: (id, m) => {
        if (m.t === 'pong') this.heart.pong(id, m.n);
        else if (m.t === 'crowned') this.leaving?.host === id && this.part('handed');
        else if (!this.leaving) this.hear(id, m.m);
      },
    };
    this.census();
    this.seal();
  }

  private ask(id: string): void {
    this.game?.post(id, { t: 'ping', n: this.heart.ping(id) });
  }

  /**
   * Those who could lead this room, with what decides who is asked first. Whoever dropped out a moment ago still
   * counts as here: they are on their way back, and until then nobody should play for them or choose without them.
   */
  private people(): PeerFacts[] {
    const all = this.game?.people() ?? [];
    const before = new Set(this.machine?.roster.peers.flatMap((p) => (p.online ? [p.id] : [])));
    return all
      .filter((p) => p.able && !p.gone)
      .map(({ id, online, since }) => {
        const line = id === this.me ? null : this.heart.health(id);
        return { id, human: true, online: online || (before.has(id) && line?.state === 'reconnecting'), rttMs: line?.rttMs ?? null, since };
      });
  }

  private keepers(): string {
    return this.machine?.roster.peers.filter((p) => p.keeper).map((p) => p.id).join() ?? '';
  }

  /** Tells the machine about everybody who came, left or fell silent. */
  private census(): void {
    const { machine } = this;
    if (!machine?.leading || this.leaving) return;
    for (const p of this.game!.people()) if (!p.here && p.id !== this.me) this.heart.closed(p.id);
    const facts = this.people();
    const known = JSON.stringify(facts.map((p) => [p.id, p.online, p.rttMs === null]));
    if (known === this.known) return;
    this.known = known;
    for (const p of machine.roster.peers) if (!facts.some((f) => f.id === p.id)) this.heart.remove(p.id);
    const before = this.keepers();
    this.run(machine.update(facts));
    // The old pieces belong to people who may be gone.
    if (this.keepers() !== before) this.seal();
  }

  /** Every version of the table goes out in pieces. While one is being sealed, the ones after it wait and become one. */
  private seal(): void {
    const { game, machine } = this;
    if (!game || !machine?.leading || this.leaving) return;
    if (this.sealing) return void (this.stale = true);
    const { peers, need } = machine.roster;
    if (!need) return;
    this.sealing = true;
    this.stale = false;
    const keepers = peers.filter((p) => p.keeper).map((p) => p.id);
    sealBackup(game.copy(), { term: game.term, version: game.seq }, keepers, need)
      .then((pieces) => {
        if (this.game === game && !this.leaving) for (const [id, piece] of pieces) game.post(id, { t: 'piece', piece });
      })
      // Browsers encrypt on https and on this device only. Without that the room depends on its host, as it used to.
      .catch(() => undefined)
      .finally(() => {
        this.sealing = false;
        if (this.stale) this.seal();
      });
  }

  /** Takes over the code that everybody knows. The broker frees it a while after the old host is gone. */
  private async claim(game: HostGame): Promise<void> {
    for (let i = 0; this.game === game && !this.done; i++) {
      try {
        const port = await (await this.deps.net()).host(this.code);
        if (this.game !== game || this.done) return port.close();
        return this.add(port);
      } catch {
        // Or the old host is there again, and does not know yet that the others have gone on without it.
        if (i > 1) void this.visit();
      }
      await sleep(Math.min(5000, 1000 + i * 500));
    }
  }

  /** Looks who answers under the room's own code. */
  private async visit(): Promise<void> {
    if (this.visiting) return;
    this.visiting = true;
    try {
      const link = await (await this.deps.net()).join(this.code);
      if (this.done || !this.game) link.close();
      else this.greet(link, true);
    } catch {
      // Nobody.
    } finally {
      this.visiting = false;
    }
  }

  /** Who gets the table if this host leaves: the first in line who is really there at this moment. */
  private heir(): string | null {
    const here = this.game!.people().flatMap((p) => (p.able && p.here && p.id !== this.me ? [p.id] : []));
    const quick = here.filter((id) => this.heart.health(id)?.state !== 'reconnecting');
    const best = electionOrder(this.machine!.roster);
    return best.find((id) => quick.includes(id)) ?? quick[0] ?? here[0] ?? null;
  }

  /** This browser is out of the room. Only an heir who has answered is worth telling the others about. */
  private part(how: 'handed' | 'missing' | 'over'): void {
    const { game, leaving } = this;
    if (!game || !leaving || this.done) return;
    this.stop();
    if (how === 'over') return game.close();
    if (how === 'handed') for (const p of leaving.peers) if (p.id !== leaving.host) game.post(p.id, { t: 'mig', m: { t: 'roster', roster: leaving, crew: [], played: 0 } });
    game.retire();
  }

  /* ------------------------------------------------------------ time */

  private tick(): void {
    const now = Date.now();
    const slept = now - this.ticked > HEARTBEAT.overdueMs;
    this.ticked = now;
    if (this.leaving) return;
    if (this.game) this.lookAfter(now);
    else this.lookUp(now, slept);
    if (this.machine) this.run(this.machine.tick(now));
  }

  private lookAfter(now: number): void {
    const { machine } = this;
    if (now - this.pinged >= PING) {
      this.pinged = now;
      this.deps.mine();
      for (const p of this.game!.people()) if (p.able && p.here && p.id !== this.me) this.ask(p.id);
      this.deps.tick();
    }
    if (!machine) return;
    const changes = this.heart.check();
    for (const c of changes) this.run(machine.contact(c.peer, c.state, now));
    if (changes.length) this.census();
    this.search(now);
  }

  /** Everybody lost at once: the trouble may be here, and the others may have gone on without this host. */
  private search(now: number): void {
    const people = this.game!.people().filter((p) => p.able && !p.gone && p.id !== this.me);
    if (!people.length || people.some((p) => p.online) || now < this.searchAt || this.searches >= SEARCHES) return;
    this.searchAt = now + SEARCH;
    this.searches++;
    void this.visit();
  }

  /** Guest: is the host still there? */
  private lookUp(now: number, slept: boolean): void {
    const { machine } = this;
    // This device was asleep. The host is not to blame for that silence.
    if (slept) this.heard = now;
    // A new host counts from the moment it was chosen, also if there never was a line to it.
    if (!machine?.host) return;
    const quiet = now - this.heard;
    const here = this.line?.open && this.table === machine.host;
    const state: PeerState = quiet > HEARTBEAT.offlineMs ? 'offline' : quiet > HEARTBEAT.overdueMs || !here ? 'reconnecting' : 'strong';
    if (state === this.told) return;
    this.told = state;
    this.run(machine.contact(machine.host, state, now));
  }

  private stop(): void {
    this.done = true;
    clearInterval(this.beat);
    this.adjourn();
  }
}
