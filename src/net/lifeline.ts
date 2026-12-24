import { HEARTBEAT, HeartbeatMonitor, type PeerHealth } from '../network/resilience/heartbeatMonitor';
import type { Link } from './adapter';
import type { ToGuest, ToHost } from './protocol';

/** The host counts a guest as gone after 14 seconds without a word. */
const BEAT = 4000;
const TICK = 1000;
/** After a nap the line has this long to prove that it still works. */
const PROOF = 4000;
/** Together with the growing breaks between them this is about a minute. */
const TRIES = 14;
/** So long does the last word get to arrive. */
const LAST_WORD = 3000;
const HOST = 'host';

interface Deps {
  /** One try to reach the room. */
  join(): Promise<Link>;
  /** Said first on every new line. */
  hello(): ToHost;
  receive(m: ToGuest): void;
  /** false: another tab plays as this player now. */
  mine(): boolean;
  /** What the browser says about the internet. */
  online(): boolean;
  /** A new host is being chosen: keep looking for as long as that takes. */
  patient?(): boolean;
  /** The line is gone, and the way back is being looked for. */
  away(): void;
  /** It is over. lost: nobody answers. elsewhere: another tab has the seat. */
  over(why: 'lost' | 'elsewhere'): void;
  /** About once a second while there is a line. */
  tick(): void;
}

/** A guest's line to the room. It notices when the line dies, even without a word, and finds the way back. */
export class Lifeline {
  private link: Link | null = null;
  private readonly pulse = new HeartbeatMonitor(Date.now);
  private beat: ReturnType<typeof setInterval> | undefined;
  private watch: ReturnType<typeof setInterval> | undefined;
  private heard = 0;
  private ticked = 0;
  private done = false;
  private nudged = false;
  private wake: (() => void) | null = null;
  /** Counts the searches for a way back. Only the latest one matters. */
  private search = 0;

  constructor(private readonly deps: Deps) {}

  /** The first way in. Rejects when it does not work. */
  async enter(): Promise<void> {
    const l = await this.deps.join();
    if (this.done) l.close();
    else this.hold(l);
  }

  /** Back to a room this player was in before. */
  async comeBack(delay = 50): Promise<void> {
    const mine = ++this.search;
    const stale = (): boolean => this.done || mine !== this.search;
    this.deps.away();
    for (let i = 0, failed = 0; failed < TRIES; i++) {
      await this.pause(i ? Math.min(5000, 700 + i * 600) : delay);
      if (stale()) return;
      if (!this.deps.mine()) return this.end('elsewhere');
      try {
        const l = await this.deps.join();
        if (stale()) return l.close();
        // hello() takes the player over, so this is the last moment to ask.
        if (!this.deps.mine()) {
          l.close();
          return this.end('elsewhere');
        }
        return this.hold(l);
      } catch {
        if (stale()) return;
        // The host may be reloading their page. Without internet here nobody can answer, so that does not count.
        if (this.deps.online() && !this.deps.patient?.()) failed++;
      }
    }
    this.end('lost');
  }

  send(m: ToHost): void {
    this.link?.send(m);
  }

  get open(): boolean {
    return this.link !== null;
  }

  /** The table is somewhere else now, and join() knows where. The old host knows as well, or is gone: no goodbye. */
  move(delay?: number): void {
    const l = this.link;
    this.link = null;
    this.rest();
    l?.close();
    // Ends a break that belongs to the last search.
    this.wake?.();
    void this.comeBack(delay);
  }

  /** Nobody could take the table over. */
  giveUp(): void {
    if (!this.done) this.end('lost');
  }

  /** The table is right here now. */
  abandon(): void {
    const l = this.link;
    this.stop();
    l?.close();
  }

  /** The table is about to be right here, and the old host waits on this line for one last word. Returns the way to say it. */
  finish(): (m: ToHost) => void {
    const l = this.link;
    this.stop();
    return (m) => {
      l?.send(m);
      setTimeout(() => l?.close(), LAST_WORD);
    };
  }

  /** null while there is no line. */
  health(): PeerHealth | null {
    return this.link && this.pulse.health(HOST);
  }

  /** The page is visible again or the network has changed: find out at once where things stand. */
  nudge(): void {
    if (this.link) return this.prove(this.link);
    this.nudged = true;
    this.wake?.();
  }

  /** Leaves on purpose. */
  close(): void {
    const l = this.link;
    this.stop();
    if (!l) return;
    l.send({ t: 'bye' } satisfies ToHost);
    setTimeout(() => l.close(), 200);
  }

  private hold(l: Link): void {
    this.link = l;
    this.nudged = false;
    this.pulse.add(HOST);
    this.ticked = Date.now();
    l.onData((d) => {
      if (this.link !== l) return;
      const m = d as ToGuest;
      this.heard = Date.now();
      if (m.t === 'pong') return this.pulse.pong(HOST);
      this.pulse.heard(HOST);
      this.deps.receive(m);
    });
    l.onClose(() => {
      if (this.link !== l) return;
      this.link = null;
      this.rest();
      void this.comeBack();
    });
    l.send(this.deps.hello());
    this.ask(l);
    this.beat = setInterval(() => this.ask(l), BEAT);
    this.watch = setInterval(() => this.look(l), TICK);
  }

  private ask(l: Link): void {
    if (!this.deps.mine()) return this.end('elsewhere');
    this.pulse.ping(HOST);
    l.send({ t: 'ping' } satisfies ToHost);
  }

  private look(l: Link): void {
    const now = Date.now();
    const napped = now - this.ticked > HEARTBEAT.overdueMs;
    this.ticked = now;
    this.pulse.check();
    if (napped) this.prove(l);
    // Channels can die without saying so.
    else if (this.pulse.health(HOST)?.state === 'offline') l.close();
    this.deps.tick();
  }

  private prove(l: Link): void {
    const asked = Date.now();
    this.ask(l);
    setTimeout(() => this.link === l && this.heard < asked && l.close(), PROOF);
  }

  private pause(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const go = () => {
        clearTimeout(timer);
        this.wake = null;
        this.nudged = false;
        resolve();
      };
      const timer = setTimeout(go, this.nudged ? 0 : ms);
      this.wake = go;
    });
  }

  private rest(): void {
    clearInterval(this.beat);
    clearInterval(this.watch);
  }

  private stop(): void {
    this.done = true;
    this.link = null;
    this.rest();
    this.wake?.();
  }

  /** The seat belongs to somebody else now, or nobody is there: no goodbye. */
  private end(why: 'lost' | 'elsewhere'): void {
    const l = this.link;
    this.stop();
    l?.close();
    this.deps.over(why);
  }
}
