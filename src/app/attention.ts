/** What reaches a player who is looking at something else: the title of the tab, a nudge from the phone, a screen that does not go dark. */

const NAME = 'ANUN.io';
export const tabTitle = (away: boolean, waited: boolean, words: string): string => (away && waited ? `${words} · ${NAME}` : NAME);

/** Shorter than this between two waits, and it is still the same turn: a card was only being shown. */
const PAUSE = 2500;

/** The phone shakes once when the table starts to wait for its player. */
export class Nudge {
  private waited = false;
  private since = -Infinity;

  constructor(
    private readonly shake: () => unknown,
    private readonly now: () => number = () => performance.now(),
  ) {}

  set(waited: boolean, on: boolean): void {
    if (waited === this.waited) return;
    this.waited = waited;
    if (!waited) this.since = this.now();
    else if (on && this.now() - this.since > PAUSE) this.shake();
  }
}

/** Only phones and tablets: some desktop browsers know the word, too, but have nothing to shake. */
export const canShake = (): boolean => typeof navigator.vibrate === 'function' && matchMedia('(pointer: coarse)').matches;

interface Lock {
  release(): Promise<void>;
}
/** Keeps the screen on. The browser drops the lock by itself when the tab is hidden, so then it has to be asked for again. */
export class Awake {
  private lock: Lock | null = null;
  private wanted = false;
  private busy = false;

  constructor(private readonly api: { request(type: 'screen'): Promise<Lock> } | undefined) {}

  set(on: boolean): void {
    this.wanted = on;
    void this.settle();
  }

  private async settle(): Promise<void> {
    if (!this.api || this.busy) return;
    this.busy = true;
    try {
      while (this.wanted !== !!this.lock) {
        if (this.wanted) this.lock = await this.api.request('screen');
        else {
          const { lock } = this;
          this.lock = null;
          await lock!.release();
        }
      }
    } catch {
      // Low battery or a page nobody looks at. The next change asks again.
    } finally {
      this.busy = false;
    }
  }
}
