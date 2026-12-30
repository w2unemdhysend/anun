import { vi } from 'vitest';
import { NetError, type HostPort, type Link, type NetworkAdapter, type Quick } from '../../../net/adapter';
import type { Input, Limits, Sight } from '../types';
import { Session, type Status } from './session';
import type { Makers } from './side';

/** A small internet and people in front of their screens, for the tests of this folder. They run on fake timers. */

export const pass = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------------------ a small internet */

export interface Way {
  relayed?: boolean;
  /** false: a browser without the quick way. */
  quick?: boolean;
  /** How many of the quick packets get lost, and how much later than the others some of them arrive. */
  loss?: number;
  jitter?: number;
}

/** Everything travels as it would for real: slower, as a copy, and through JSON on the backup path. */
export class Web {
  readonly places = new Map<string, (l: Link) => void>();
  readonly lines: { cut(): void; mute: boolean }[] = [];
  /** Everything that went over the slow way, per second and end. */
  readonly posted: { at: number; by: 'host' | 'guest'; m: { t: string } }[] = [];
  up = true;
  private dice = 1;

  /** The same luck every time. */
  private luck(): number {
    this.dice = (this.dice * 16807) % 2147483647;
    return this.dice / 2147483647;
  }

  adapter(way: Way = {}): NetworkAdapter {
    return {
      name: 'test',
      host: async (code) => {
        await wait(50);
        if (!this.up) throw new NetError('network');
        if (this.places.has(code)) throw new NetError('taken');
        const links: Link[] = [];
        let arrive = (_: Link): void => {};
        this.places.set(code, (l) => {
          links.push(l);
          arrive(l);
        });
        const port: HostPort = {
          onGuest: (cb) => void (arrive = cb),
          close: () => {
            this.places.delete(code);
            links.forEach((l) => l.close());
          },
        };
        return port;
      },
      join: async (code) => {
        await wait(50);
        if (!this.up) throw new NetError('network');
        const arrive = this.places.get(code);
        if (!arrive) throw new NetError('notFound');
        const [mine, theirs] = this.pair(way);
        arrive(theirs);
        return mine;
      },
    };
  }

  pair({ relayed, quick = !relayed, loss = 0, jitter = 0 }: Way = {}): [Link, Link] {
    const LAG = 20;
    const end = (by: 'host' | 'guest') => {
      const ears: ((d: unknown) => void)[] = [];
      const quickEars: ((b: ArrayBuffer) => void)[] = [];
      const closers: (() => void)[] = [];
      return { by, ears, quickEars, closers, asked: false, open: true };
    };
    const [a, b] = [end('guest'), end('host')];
    const shut = (one: typeof a): void => {
      if (!one.open) return;
      one.open = false;
      setTimeout(() => one.closers.forEach((cb) => cb()), LAG);
    };
    // Nobody hears over a dead line that the other end has given up.
    const line = { cut: () => [a, b].forEach(shut), mute: false };
    this.lines.push(line);
    const link = (me: typeof a, other: typeof a): Link => {
      const swift: Quick = {
        get open() {
          return me.open && me.asked;
        },
        send: (bytes) => {
          if (bytes.byteLength > 1200) throw new Error(`a quick packet of ${bytes.byteLength} bytes`);
          if (!me.open || line.mute || !other.asked || this.luck() < loss) return;
          setTimeout(() => other.open && other.quickEars.forEach((cb) => cb(bytes.slice(0))), LAG + this.luck() * jitter);
        },
        onData: (cb) => void me.quickEars.push(cb),
      };
      return {
        ...(relayed && { relayed }),
        get quick() {
          me.asked = true;
          return quick ? swift : undefined;
        },
        send: (d) => {
          if (!me.open) return;
          const copy: unknown = relayed ? JSON.parse(JSON.stringify(d)) : structuredClone(d);
          this.posted.push({ at: performance.now(), by: me.by, m: copy as { t: string } });
          if (!line.mute) setTimeout(() => other.open && other.ears.forEach((cb) => cb(copy)), LAG);
        },
        onData: (cb) => void me.ears.push(cb),
        onClose: (cb) => void me.closers.push(cb),
        close: () => {
          shut(me);
          if (!line.mute) shut(other);
        },
      };
    };
    return [link(a, b), link(b, a)];
  }
}

/* ------------------------------------------------------------ people */

export const STAND: Input = { x: 0, z: 0, aim: null, act: false };

export class Person {
  readonly heard: Status[] = [];
  readonly session: Session;
  input: Input = STAND;
  /** The page draws: turned off while its tab is hidden. */
  looking = true;
  sight: Sight | null = null;

  constructor(name: string, web: Web, makers: Makers | undefined, o: { way?: Way; token?: string; limits?: Limits; avatar?: string } = {}) {
    this.session = new Session({ adapter: async () => web.adapter(o.way), me: { token: o.token ?? `secret of ${name}`, name, avatar: o.avatar ?? 'p1' }, limits: o.limits ?? { foes: 200, souls: 200 }, changed: (s) => this.heard.push(s), makers });
    setInterval(() => this.looking && (this.sight = this.session.frame(1 / 60, this.input)), 1000 / 60);
  }
  get now(): Status {
    return this.session.status;
  }
  /** Name, seat and what is known about everybody in the room. */
  get people(): string[] {
    return this.now.members.map((m) => `${m.seat} ${m.name}${m.ready ? ' ready' : ''}${m.here ? '' : ' away'}`);
  }
}
