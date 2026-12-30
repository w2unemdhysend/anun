import { cleanCode, CODE_LENGTH, NetError, newRoomCode, type HostPort, type NetworkAdapter } from '../../../net/adapter';
import type { ClassId, Deed, Input, Limits, Sight } from '../types';
import { clock } from './clock';
import { GuestSide } from './guest';
import { HostSide } from './host';
import { rules } from './rules';
import { now, QUICK_GAP, type Ending, type Makers, type Me, type Side } from './side';
import type { Member } from './talk';

export type { Member } from './talk';
export type Trouble = 'notFound' | 'network' | 'full' | 'hostLeft' | 'running' | 'unsupported' | 'version';

export interface Status {
  stage: 'idle' | 'joining' | 'lobby' | 'match';
  code: string | null;
  members: Member[];
  /** The id of the own place in `members`. */
  mine: string;
  host: boolean;
  paused: boolean;
  /** The line of this guest is down, and the way back is being looked for. Nothing moves meanwhile. */
  away: boolean;
  trouble: Trouble | null;
}

/** Rooms of VATRA and of the card games never meet, even if they have the same code. */
const address = (code: string): string => `VATRA${code}`;
/** The night never makes up for more than this at once, or a page that stood still would throw everybody to the dead. */
const LEAP = 0.25;
/** Without a frame for so long (ms) nobody is looking, and the clock takes over. */
const STILL = 100;
/** What happened so long (ms) without a frame is of no interest any more. */
const FORGET = 1000;
const TRIES = 5;
const IDLE: Input = { x: 0, z: 0, aim: null, act: false };

const troubleOf = (why: Ending): Trouble | null => (why === 'elsewhere' ? null : why === 'taken' ? 'network' : why);
const hidden = (): boolean => typeof document !== 'undefined' && document.hidden;

/** Everything a screen needs for a match, alone or with friends. It holds one room at a time. */
export class Session {
  private side: Side | null = null;
  private stage: Status['stage'] = 'idle';
  private code: string | null = null;
  private hosting = false;
  private trouble: Trouble | null = null;
  /** Grows with every room, so that a late answer from an old one is ignored. */
  private epoch = 0;
  /** When the night was last moved on, and by how much the clock did that since the last frame. */
  private moved = 0;
  private ahead = 0;
  private framed = 0;
  private stopClock: (() => void) | null = null;
  private listening: AbortController | null = null;

  constructor(
    private readonly o: { adapter(): Promise<NetworkAdapter>; me: Me; limits: Limits; changed(s: Status): void; makers?: Makers },
  ) {}

  get status(): Status {
    const room = this.side?.room;
    return {
      stage: this.stage,
      code: this.code,
      members: room?.members ?? [],
      mine: this.side?.mine ?? '',
      host: this.hosting,
      paused: room?.paused ?? false,
      away: this.side?.away ?? false,
      trouble: this.trouble,
    };
  }

  get seat(): number {
    const { mine, room } = this.side ?? {};
    return room?.members.find((m) => m.id === mine)?.seat ?? 0;
  }

  /* ------------------------------------------------------------ the ways in */

  solo(cls: ClassId): void {
    this.leave();
    this.hosting = true;
    this.lead(cls, null);
  }

  async open(cls: ClassId): Promise<void> {
    const mine = this.begin(true);
    try {
      const net = await this.o.adapter();
      for (let i = 1; ; i++) {
        const code = newRoomCode();
        try {
          const port = await net.host(address(code));
          if (mine !== this.epoch) return port.close();
          this.code = code;
          return this.lead(cls, port);
        } catch (e) {
          if (i === TRIES || !(e instanceof NetError) || e.code !== 'taken') throw e;
        }
      }
    } catch (e) {
      if (mine === this.epoch) this.end(e instanceof NetError ? e.code : 'network');
    }
  }

  async join(raw: string, cls: ClassId): Promise<void> {
    const mine = this.begin(false);
    const code = cleanCode(raw);
    if (code.length !== CODE_LENGTH) return this.end('notFound');
    this.code = code;
    const side = new GuestSide({
      me: this.o.me,
      cls,
      limits: this.o.limits,
      makers: this.o.makers ?? rules,
      join: async () => (await this.o.adapter()).join(address(code)),
      changed: () => mine === this.epoch && this.look(),
      over: (why) => mine === this.epoch && this.end(why),
    });
    this.side = side;
    this.attend();
    this.look();
    await side.enter();
  }

  private begin(hosting: boolean): number {
    this.leave();
    this.hosting = hosting;
    this.stage = 'joining';
    this.look();
    return this.epoch;
  }

  /** This browser has the room now, or the night alone. */
  private lead(cls: ClassId, port: HostPort | null): void {
    const mine = this.epoch;
    const { me, limits, makers = rules } = this.o;
    this.side = new HostSide({ me, cls, limits, port, makers, changed: () => mine === this.epoch && this.side && this.look() });
    this.attend();
    this.look();
  }

  /** Watches over the room for as long as there is one. */
  private attend(): void {
    this.framed = this.moved = now();
    this.ahead = 0;
    // Alone the night stands still whenever nobody looks.
    if (this.code) this.stopClock = clock(QUICK_GAP, () => this.beat());
    if (typeof document === 'undefined') return;
    this.listening = new AbortController();
    const { signal } = this.listening;
    document.addEventListener('visibilitychange', () => document.hidden && this.side?.doze(), { signal });
    // The last chance to say goodbye.
    window.addEventListener('pagehide', () => this.leave(), { signal });
  }

  /** Brings the stage up to date and tells the screen. */
  private look(): void {
    const { side } = this;
    if (side) {
      const stage = side.sight ? 'match' : side.room.members.length ? 'lobby' : 'joining';
      // The time before a match does not count for it.
      if (stage === 'match' && this.stage !== 'match') this.framed = this.moved = now();
      this.stage = stage;
    }
    this.o.changed(this.status);
  }

  leave(): void {
    this.quit(null);
  }

  private end(why: Ending): void {
    this.quit(troubleOf(why));
  }

  private quit(trouble: Trouble | null): void {
    this.epoch++;
    const { side } = this;
    const was = this.stage;
    this.stopClock?.();
    this.listening?.abort();
    this.stopClock = this.listening = this.side = this.code = null;
    this.stage = 'idle';
    this.hosting = false;
    this.trouble = trouble;
    side?.leave();
    if (was !== 'idle' || trouble) this.o.changed(this.status);
  }

  /* ------------------------------------------------------------ the night */

  frame(dt: number, input: Input): Sight | null {
    const { side } = this;
    if (!side?.sight) return null;
    this.framed = now();
    // The clock may have done a part of this already.
    const due = Math.min(LEAP, Math.max(0, dt - this.ahead));
    this.ahead = 0;
    this.move(side, due, input);
    return side.sight;
  }

  private move(side: Side, dt: number, input: Input): void {
    this.moved = now();
    side.advance(dt, input);
  }

  private beat(): void {
    const { side } = this;
    const at = now();
    side?.beat(at);
    // beat() can end everything.
    if (!side?.sight || side !== this.side) return;
    if (hidden()) side.doze();
    if (at - this.framed < STILL || !side.company) return;
    const gap = Math.min(LEAP, (at - this.moved) / 1000);
    this.ahead += gap;
    this.move(side, gap, IDLE);
    // Nobody hears or sees them, and later they would all come at once.
    if (at - this.framed > FORGET) side.deeds();
  }

  deeds(): Deed[] {
    return this.side?.deeds() ?? [];
  }

  /* ------------------------------------------------------------ what the player does */

  pick(cls: ClassId): void {
    this.side?.pick(cls);
  }
  ready(on: boolean): void {
    this.side?.ready(on);
  }
  start(): void {
    this.side?.start();
  }
  again(): void {
    this.side?.again();
  }
  pause(on: boolean): void {
    this.side?.pause(on);
  }
  choose(index: number): void {
    this.side?.choose(index);
  }
}
