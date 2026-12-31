import { options } from '../../words/options';
import { graphics } from './kept';

/** Milliseconds between two readings. */
const EVERY = 500;

/** Counts pictures. It writes twice a second and leaves nothing behind in between. */
export class Meter {
  /** Where it writes. */
  at: HTMLElement | null = null;
  private frames = 0;
  private spent = 0;

  /** One more picture. `calls` says what the card was asked for in it. */
  frame(ms: number, calls: () => number): void {
    if (!this.at) return;
    this.frames++;
    this.spent += ms;
    if (this.spent < EVERY) return;
    // A page that slept has nothing to tell.
    if (this.spent < EVERY * 4) this.at.textContent = options.peek().picture.read(Math.round((this.frames * 1000) / this.spent), this.spent / this.frames, calls());
    this.frames = this.spent = 0;
  }
}

export const MeterPlate = ({ meter }: { meter: Meter }) => (graphics.value.meter ? <output class="vo-meter ir-over" aria-hidden="true" ref={(el: HTMLElement | null) => void (meter.at = el)} /> : null);
