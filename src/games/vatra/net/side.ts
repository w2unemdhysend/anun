import type { NetErrorCode } from '../../../net/adapter';
import type { ClassId, Deed, Input, Limits, Sight } from '../types';
import type { Room } from './talk';

/** What the two sides of a room have in common: the browser of the host (./host.ts) and that of a guest (./guest.ts). */

/** The rules, as far as the connection has to know them. */
export interface Rules extends Sight {
  step(dt: number, inputs: Partial<Record<number, Input>>): void;
  place(hero: number, x: number, z: number, face: number, moving: boolean): boolean;
  take(hero: number, index: number): void;
  gone(hero: number, gone: boolean): void;
  deeds(): Deed[];
}
/** Packs what a guest has to know. It remembers what it has already told. */
export interface Post {
  quick(): ArrayBuffer[];
  sure(): unknown | null;
  whole(): unknown;
}
/** What a guest sees of the rules. */
export interface Copy extends Sight {
  quick(bytes: ArrayBuffer): void;
  sure(data: unknown): void;
  step(dt: number, input: Input): void;
  deeds(): Deed[];
  here(): { x: number; z: number; face: number; moving: boolean };
}
/** How the parts of the rules are made. Tests put stand-ins here. */
export interface Makers {
  /** `post` is called once for every line. */
  night(o: { seed: number; heroes: { id: number; cls: ClassId; name: string }[]; limits: Limits }): { world: Rules; post(): Post };
  copy(seat: number): Copy;
}

export interface Me {
  token: string;
  name: string;
  avatar: string;
}

/** Both sides share the names of the lobby, and what a screen can ask for. */
export interface Side {
  readonly room: Room;
  /** The own place in the room, '' while there is none. */
  readonly mine: string;
  readonly sight: Sight | null;
  /** The line is down, and the way back is being looked for. */
  readonly away: boolean;
  /** Somebody else is in this match, or on the way back to it. */
  readonly company: boolean;
  /** Moves the night on and sends what is due. */
  advance(dt: number, input: Input): void;
  /** Whatever has to happen without a match and without frames as well. */
  beat(now: number): void;
  deeds(): Deed[];
  pick(cls: ClassId): void;
  ready(on: boolean): void;
  start(): void;
  again(): void;
  pause(on: boolean): void;
  /** Nobody can see the page. */
  doze(): void;
  choose(index: number): void;
  /** Says goodbye. The lines stay open for a moment, so that the word gets through. */
  leave(): void;
}

export const now = (): number => performance.now();

/** Twenty packets a second on the quick way. */
export const QUICK_GAP = 50;
/** On a direct line without the quick way. Every lost packet holds up the next ones there, so fewer are better. */
export const PLAIN_GAP = 100;
/** One of the public relays silently drops what goes beyond eight messages a second. All lines of a browser share that. */
export const RELAY_GAP = 155;
/** Whoever has nothing else to say says so after this time. */
export const PING_GAP = 2000;
/** A line without a word for so long is dead, even if the browser has not noticed. */
export const SILENCE = 8000;
/** So long does a guest look for the way back, and so long is a place in the lobby kept. */
export const BACK = 20_000;
/** So long do the last words get. */
export const LAST_WORDS = 300;
/** A page that has slept for so long has heard nothing, and that says little about the line. After that it has a moment to prove itself. */
export const NAP = 3000;
export const PROOF = 3000;

/** Says yes once per `gap`, on average exactly so often, and never makes up for a pause. */
export class Pace {
  private next = 0;
  constructor(private readonly gap: number) {}
  due(at: number): boolean {
    if (at < this.next) return false;
    this.next = this.next + this.gap > at ? this.next + this.gap : at + this.gap;
    return true;
  }
}

export type Ending = NetErrorCode | 'full' | 'running' | 'version' | 'hostLeft' | 'elsewhere';
