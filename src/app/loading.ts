/** How far the game has come and how long to wait for it, for the cartridge on the loading screen. Nothing here touches the page. */

/** Parts of different weight that arrive in any order. */
export class Gauge<P extends string> {
  private readonly done = new Map<P, number>();
  private readonly whole: number;

  constructor(private readonly weights: Readonly<Record<P, number>>) {
    this.whole = Object.values<number>(weights).reduce((a, b) => a + b, 0);
  }

  /** So much of this part is here, 0..1. It never becomes less. */
  set(part: P, share: number): void {
    this.done.set(part, Math.max(this.done.get(part) ?? 0, Math.min(1, share || 0)));
  }

  get share(): number {
    let sum = 0;
    for (const [part, share] of this.done) sum += share * this.weights[part];
    return this.full ? 1 : sum / this.whole;
  }

  /** The cartridge creeps on this far while nothing new arrives. */
  get limit(): number {
    const { share } = this;
    return share + (1 - share) * 0.35;
  }

  get full(): boolean {
    return (Object.keys(this.weights) as P[]).every((part) => this.done.get(part) === 1);
  }
}

/** Milliseconds after which somebody may go in without the rest, and after which the door opens by itself. */
const ASK = 8000;
const STUCK = 12_000;

/** Nobody is locked out by a slow connection, or by a file that never comes. */
export class Patience {
  private share = -1;
  private moved = 0;

  /** `now` counts from the moment the page was opened. */
  look(now: number, share: number): 'wait' | 'ask' | 'open' {
    if (share !== this.share) [this.share, this.moved] = [share, now];
    return now - this.moved >= STUCK ? 'open' : now >= ASK ? 'ask' : 'wait';
  }
}
