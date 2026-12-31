import { LONG, nearer, row, TILT, whole, type Row } from './pack';

/** No change of what somebody does is faster than that, and none takes longer. Seconds. */
export const QUICKEST = 0.12;
export const SLOWEST = 0.22;

/**
 * One body, and what it does. When it begins something else, what it was doing right then (where it was and how fast it moved)
 * is kept as a difference, and that difference melts away. So a change may come in the middle of a change, and nothing jumps:
 * only one thing has to be worked out for each picture, whatever came before.
 */
export class Mixer {
  /** How the body stands. */
  readonly now: Row = row();
  /** How it stood in the picture before, and how long ago that was: how fast it moves is only asked for when something new begins. */
  private readonly was: Row = row();
  private took = 0;
  private readonly speed: Row = row();
  private readonly off: Row = row();
  private readonly drift: Row = row();
  private age = 1;
  private span = QUICKEST;
  private fresh = true;
  /** What it does. Any number that means something to whoever asks. */
  state = -1;
  /** Chosen by whoever plays: how much longer (or shorter) every change takes. */
  soft = 1;

  /** How much of the picture is what it does now, and how much is still what it did before. Together always 1. */
  get weight(): number {
    if (this.age >= this.span) return 1;
    const u = this.age / this.span;
    return u * u * (3 - 2 * u);
  }
  get rest(): number {
    return 1 - this.weight;
  }

  /** Whether `state` is new. Then the next step crosses over. */
  begins(state: number): boolean {
    return this.fresh || state !== this.state;
  }

  /**
   * One picture further. `aim` is how it should stand, `aimed` where that was a moment before (only asked for when something new begins).
   */
  step(state: number, aim: Row, dt: number, span = QUICKEST, aimed: Row | null = null): Row {
    const { now, was, speed, off, drift } = this;
    if (this.fresh) {
      this.fresh = false;
      this.state = state;
      this.age = this.span;
      now.set(aim);
      whole(now);
      this.took = 0;
      return now;
    }
    if (state !== this.state) {
      this.state = state;
      this.span = Math.max(QUICKEST, Math.min(SLOWEST, span)) * this.soft;
      this.age = 0;
      const per = this.took > 0 ? 1 / this.took : 0;
      for (let i = 0; i < LONG; i++) speed[i] = (now[i]! - was[i]!) * per;
      for (let i = TILT; i < TILT + 3; i++) if (speed[i]! > 4000 || speed[i]! < -4000) speed[i] = 0;
      nearer(now, aim, 0, 0, speed);
      for (let i = 0; i < LONG; i++) {
        off[i] = now[i]! - aim[i]!;
        const own = aimed && dt > 0 ? (aim[i]! - aimed[i]!) / dt : 0;
        drift[i] = speed[i]! - own;
      }
      // Once head over heels is the same as not at all.
      for (let i = TILT; i < TILT + 3; i++) {
        const w = off[i]! - 360 * Math.round(off[i]! / 360);
        off[i] = w;
      }
    }
    this.age += dt;
    const { span: s } = this;
    was.set(now);
    this.took = dt;
    if (this.age >= s) now.set(aim);
    else {
      const u = this.age / s;
      const left = 1 - u;
      const f = left * left * (1 + 2 * u);
      const g = this.age * left * left;
      for (let i = 0; i < LONG; i++) now[i] = aim[i]! + off[i]! * f + drift[i]! * g;
    }
    return now;
  }
  /** Forgets everything: somebody else, or somewhere else. */
  reset(): void {
    this.fresh = true;
    this.state = -1;
  }
}

/** Only in the picture: for a blink the blow stands still in what it has hit. The rules know nothing of it. */
export const STOP = 0.035;
/** The same for everybody around when something really heavy comes down. */
export const HEAVY = 0.04;
export class Stop {
  private left = 0;
  /** So many seconds the picture is behind the rules. */
  behind = 0;
  hit(long = STOP): void {
    if (this.left < long && this.behind < long * 0.5) this.left = long;
  }
  /** Whether it stands still right now. */
  get on(): boolean {
    return this.left > 0;
  }
  clear(): void {
    this.left = this.behind = 0;
  }
  /** How much time passes for the body while `dt` pass for the world. Afterwards it catches up. `held`: the rules hold it already. */
  step(dt: number, held = false): number {
    if (this.left > 0) {
      const still = Math.min(this.left, dt);
      this.left -= still;
      if (held) return 0;
      this.behind += still;
      return dt - still;
    }
    const back = Math.min(this.behind, dt * 0.45);
    this.behind -= back;
    return dt + back;
  }
}
