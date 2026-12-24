/**
 * The Back button of a phone means one step back inside the game, like Esc, and not out of the page in the middle of a match.
 * While there is somewhere to go back to, one extra entry lies on top of the browser's history. Back takes that entry
 * away, the game makes its step, and a new entry is laid if it is still needed.
 */
export class Backstop {
  /** We are on our way back ourselves, because the entry is not needed any more. */
  private clearing = false;

  constructor(
    private readonly page: { push(): void; pop(): void },
    /** Whether there is a step back to make. */
    private readonly needed: () => boolean,
    private readonly step: () => void,
    /** After a reload the entry can still be there. */
    private laid = false,
  ) {}

  /** To be called whenever something may have changed. */
  sync(): void {
    const need = this.needed();
    if (this.clearing || need === this.laid) return;
    this.laid = need;
    if (need) this.page.push();
    else {
      this.clearing = true;
      this.page.pop();
    }
  }

  /** The browser has gone back by one entry. */
  popped(): void {
    if (this.clearing) this.clearing = false;
    else {
      if (!this.laid) return;
      this.laid = false;
      this.step();
    }
    this.sync();
  }
}
