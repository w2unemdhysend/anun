/** How often to draw. */

/** Refresh rates are never exact: a frame this many milliseconds ahead of its time still counts. */
const EARLY = 1;

/** Lets through as many animation frames as the limit allows, evenly spaced on any screen. */
export class FrameGate {
  limit: number | 'max' = 'max';
  private due = -Infinity;

  /** The next frame goes through whatever the clock says. */
  reset(): void {
    this.due = -Infinity;
  }

  pass(now: number): boolean {
    if (this.limit === 'max') return true;
    const step = 1000 / this.limit;
    const late = now - this.due;
    if (late < -EARLY) return false;
    // A little early: count from now, so tiny differences never add up. Late: keep the old beat. Very late: start over.
    this.due = late < 0 || late > step ? now + step : this.due + step;
    return true;
  }
}
