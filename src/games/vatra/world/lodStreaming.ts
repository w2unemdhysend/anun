import type { Slices } from '../rendering/slices';

/**
 * How a land comes into being while people play in another one, and how much of it is drawn how far away.
 * Everything here is plain numbers: the stage (stage/stage.ts) runs the works and draws, tests do it by hand.
 */

/** So many milliseconds of a picture may go into building. */
export const BITE = 3.5;
/** Seconds in which something new comes out of nothing. It never is there at once. */
export const FADE = 0.45;

/** On a fast screen there is less room in a picture: of 8.3 ms the game itself needs most. `period`: milliseconds from one picture to the next. */
export const biteOf = (period: number): number => Math.max(1.2, Math.min(BITE, period * 0.3));

interface Job {
  work: Slices<unknown>;
  done(x: unknown): void;
  fail(e: unknown): void;
  /** What a piece of it takes when it takes long. */
  guess: number;
}
/** What is to be done beside the game, one thing after the other. All of it together gets one bite of every picture. */
export class Works {
  private readonly first: Job[] = [];
  private readonly last: Job[] = [];
  /** The longest time a turn has taken so far, for whoever measures. */
  worst = 0;
  private full = false;

  constructor(private readonly now: () => number = () => performance.now()) {}

  get busy(): boolean {
    return this.first.length + this.last.length > 0;
  }
  /** Said by a piece of work that has given the card so much that nothing else should come in this picture. The clock here does not see what the card does. */
  enough(): void {
    this.full = true;
  }
  /** `idle`: only when nothing else is to be done. */
  add<T>(work: Slices<T>, idle = false): Promise<T> {
    return new Promise<T>((done, fail) => void (idle ? this.last : this.first).push({ work, done: done as (x: unknown) => void, fail, guess: 0 }));
  }
  /** Works for `most` milliseconds. It stops before a piece that would take too long, but does one at least. */
  turn(most: number): number {
    const from = this.now();
    let at = from;
    this.full = false;
    for (let n = 0; ; n++) {
      const list = this.first.length ? this.first : this.last;
      const job = list[0];
      if (!job || (n && at - from + job.guess > most)) break;
      let over = false;
      try {
        const s = job.work.next();
        if (s.done) {
          over = true;
          job.done(s.value);
        }
      } catch (e) {
        over = true;
        job.fail(e);
      }
      if (over) list.shift();
      const now = this.now();
      job.guess = Math.max(now - at, job.guess * 0.96);
      at = now;
      // Whoever waits for this one goes on in the next moment, and may have more to do: that has to come before the rest.
      if (over || this.full) break;
    }
    this.worst = Math.max(this.worst, at - from);
    return at - from;
  }
}

/** So many bytes go to the card within one picture. Whoever brings more makes the next pictures wait, not this one. */
export const FREIGHT = 3e6;
/** What is heavy for the card and comes from the net whenever it likes, pictures above all: one after the other, with a pause after each that is as long as it was heavy. */
export class Turns {
  private readonly line: { go(): void; bytes: number }[] = [];
  private pause = 0;

  /** `free`: nobody plays just now, so nobody has to wait. */
  take(bytes: number, free: boolean): Promise<void> {
    return free ? Promise.resolve() : new Promise((go) => void this.line.push({ go, bytes }));
  }
  /** Once in every picture. Says whether the card has something heavy to do in this one. */
  next(): boolean {
    if (this.pause > 0) return --this.pause >= 0;
    const one = this.line.shift();
    if (!one) return false;
    this.pause = Math.min(8, Math.floor(one.bytes / FREIGHT));
    one.go();
    return true;
  }
  /** Nobody draws any more: everybody goes on. */
  open(): void {
    this.pause = 0;
    for (const { go } of this.line.splice(0)) go();
  }
  get waiting(): number {
    return this.line.length;
  }
}

/* ------------------------------------------------------------ near and far */

export type Lods = readonly [full: number, plain: number, vista: number];
/** Metres in which the finer shape goes over into the coarser one, dot by dot. At a run that takes about as long as FADE. */
export const BAND = 3;
/** What is measured from the hero is a little off for the eye behind the shoulder. */
export const SLACK = 6;

/** Whether something with a sphere around it is drawn in its full shape, in its plain one, or in both while one goes over into the other. `d`: metres to its middle. */
export function shownAt(d: number, r: number, lods: Lods): { full: boolean; plain: boolean } {
  return { full: d - r < lods[0] + SLACK, plain: lods[1] > lods[0] && d + r > lods[0] - BAND - SLACK && d - r < lods[1] + SLACK };
}
/**
 * How far away stone is still drawn in its full shape. From the side a land under the open sky goes over into its plain shape at the first line.
 * What lies above the ways has no plain shape, so the mountain over a hall stays as far as anything does, or one would look through under its top.
 */
export const stoneTo = (o: { high: boolean; open: boolean }, side: boolean, far: number, lods: Lods): number =>
  !o.open || !side ? far + 4 : o.high ? Math.max(far + 4, lods[2]) : Math.min(far + 4, lods[0] + SLACK);
/** How much of the full shape is left at a distance: 1 near, 0 from the first of the three on. The same is in stage/glsl-afar.ts. */
export const fullAt = (d: number, lods: Lods): number => Math.max(0, Math.min(1, (lods[0] - d) / BAND));
