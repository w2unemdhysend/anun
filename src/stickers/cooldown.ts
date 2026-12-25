/** How long a player waits after the first sticker in a row, after the second, and after every one from then on. In ms. */
export const WAITS: readonly number[] = [5_000, 10_000, 15_000];
/** So much quiet, and the count starts again. */
export const FORGET = 30_000;
/** How unevenly messages may travel. The host is this much more patient than the player's own screen, so it never drops an honest throw. */
export const LATE = 2_500;

/** One player's pause between stickers. It grows while they keep throwing. */
export class Cooldown {
  private row = 0;
  private last = -Infinity;

  constructor(private readonly slack = 0) {}

  /** How long the pause after the last throw is as a whole. */
  get wait(): number {
    return this.row ? WAITS[Math.min(this.row, WAITS.length) - 1]! - this.slack : 0;
  }

  left(now: number): number {
    return Math.max(0, this.last + this.wait - now);
  }

  /** Takes the throw if its time has come. */
  take(now: number): boolean {
    if (this.left(now) > 0) return false;
    this.row = now - this.last >= FORGET - this.slack ? 1 : this.row + 1;
    this.last = now;
    return true;
  }
}
