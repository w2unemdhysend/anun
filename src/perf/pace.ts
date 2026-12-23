/** How often to draw, and how to tell that drawing has become too much. */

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

/** stutter: hard to play. dull: playable but never smooth, worth a cheaper picture if there is one to spare. */
export type Verdict = 'fine' | 'stutter' | 'dull';

const STUTTER = { fps: 24, seconds: 4 };
const DULL = { fps: 38, seconds: 10 };
/** New shaders and textures cost a few slow frames that say nothing about the setting. */
const SETTLE = 3;
/** A gap this long is a sleeping tab or a dialog, not a slow frame. */
const PAUSE = 700;

/** Judges whole seconds, not single frames: one hitch is nothing, several bad seconds in a row are a verdict. */
export class FrameGuard {
  private spent = 0;
  private frames = 0;
  private stutter = 0;
  private dull = 0;
  private settle = 0;

  /** Forgets everything and waits for the picture to settle. */
  reset(settle = SETTLE): void {
    this.spent = this.frames = this.stutter = this.dull = 0;
    this.settle = settle;
  }

  sample(ms: number): Verdict {
    if (ms > PAUSE) {
      this.reset(1);
      return 'fine';
    }
    this.spent += ms;
    this.frames++;
    if (this.spent < 999.5) return 'fine';
    const fps = (this.frames * 1000) / this.spent;
    this.spent = this.frames = 0;
    if (this.settle > 0) {
      this.settle--;
      return 'fine';
    }
    this.stutter = fps < STUTTER.fps ? this.stutter + 1 : 0;
    this.dull = fps < DULL.fps ? this.dull + 1 : 0;
    const verdict = this.stutter >= STUTTER.seconds ? 'stutter' : this.dull >= DULL.seconds ? 'dull' : 'fine';
    if (verdict !== 'fine') this.reset();
    return verdict;
  }
}
