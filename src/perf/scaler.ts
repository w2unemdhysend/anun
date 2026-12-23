import type { Tier } from './tiers';

/**
 * Keeps the picture as rich as the device can carry. The canvas resolution is the fine adjustment, the tier the coarse one:
 * down under a load that lasts, up again where there is room. A screen never shows more frames than its refresh rate, so
 * room cannot be measured, only tried. A try that fails is taken back and not repeated soon.
 */

/** scale: `Scaler.scale` changed. down, up: change the tier. floor: too slow, and nothing is left to give up. */
export type Move = 'scale' | 'down' | 'up' | 'floor';

export interface Limits {
  /** Milliseconds a frame should take: the frame limit, or 60 a second where there is none. */
  budget: number;
  /** Whether a lower or a higher tier may be taken. */
  down: boolean;
  up: boolean;
  /** A tier goes only when frames take longer than this, not when merely the last few are missing. See `hardOf`. */
  hard?: number;
}

/** The two rich tiers are there to be smooth. Below them the game has to become hard to play before it loses more of its looks. */
export const hardOf = (tier: Tier): number => (tier === 'ultra' || tier === 'high' ? 22 : HARD);

export const MIN_SCALE = 0.65;
const STEP = 0.1;
/** Where the resolution starts on a cheaper tier. */
const FRESH_SCALE = 0.85;

/** The average remembers about this many frames. */
const FRAMES = 60;
/** Above this share of the budget a frame is late, below that one it is on time. In between nothing happens. */
const LATE = 1.22;
const ON_TIME = 1.08;
const HARD = 38;
/** A gap this long is a sleeping tab or a dialog. */
const PAUSE = 700;

/* All in seconds. */
const PATIENCE = 1.5;
const COOLDOWN = 2.5;
const SETTLE = 1.2;
const ROOM_SCALE = 8;
const ROOM_TIER = 20;
/** Trouble this soon after a step up was caused by it. */
const BLAME = 14;

export class Scaler {
  /** Share of the plan's resolution that is really drawn. */
  scale = 1;
  private ema = 0;
  private late = 0;
  private calm = 0;
  /** Counts down after every change. Frames that build new shaders say nothing about the setting. */
  private rest = SETTLE;
  private sinceUp = Infinity;
  private raised: 'scale' | 'up' | null = null;
  /** Every failed try makes the next one wait longer. */
  private doubt = 1;
  private noTier = false;
  /** Frame time before the resolution was first lowered: did it help at all? */
  private before = 0;
  private futile = false;
  private floored = false;

  /** New surroundings: another preset, another screen. What was learned about step-ups stays. */
  reset(scale = this.scale): void {
    this.scale = scale;
    this.ema = this.late = this.calm = this.before = 0;
    this.rest = SETTLE;
    this.sinceUp = Infinity;
    this.raised = null;
    this.futile = this.floored = false;
  }

  sample(ms: number, { budget, down, up, hard = HARD }: Limits): Move | null {
    if (ms > PAUSE) {
      this.ema = this.late = this.calm = 0;
      this.rest = Math.max(this.rest, SETTLE);
      return null;
    }
    const s = ms / 1000;
    this.sinceUp += s;
    if (this.rest > 0) {
      this.rest -= s;
      this.ema = 0;
      return null;
    }
    this.ema = this.ema ? this.ema + ((ms - this.ema) * 2) / (FRAMES + 1) : ms;
    const share = this.ema / budget;
    this.late = share > LATE ? this.late + s : 0;
    this.calm = share < ON_TIME ? this.calm + s : 0;
    if (this.late >= PATIENCE) return this.ease(budget, down, hard);
    if (this.calm >= (this.scale < 1 ? ROOM_SCALE : ROOM_TIER) * this.doubt) return this.lift(up);
    return null;
  }

  private changed(move: Move): Move {
    this.late = this.calm = 0;
    this.rest = COOLDOWN;
    this.ema = 0;
    return move;
  }

  private ease(budget: number, down: boolean, hard: number): Move | null {
    if (this.raised && this.sinceUp < BLAME) {
      this.doubt = Math.min(16, this.doubt * 2);
      const tier = this.raised === 'up';
      this.raised = null;
      if (tier && down) {
        this.noTier = true;
        this.scale = 1;
        return this.changed('down');
      }
    }
    if (this.scale > MIN_SCALE && !this.futile) {
      if (this.scale === 1) this.before = this.ema;
      // Far too slow: no point in feeling the way down.
      this.scale = Math.max(MIN_SCALE, Math.round((this.scale - (this.ema > budget * 2 ? STEP * 2 : STEP)) * 100) / 100);
      return this.changed('scale');
    }
    if (!this.futile && this.before && this.ema > this.before * 0.94) {
      // Fewer pixels changed nothing, so the pixels were not the reason. They come back, and are left alone from now on.
      this.futile = true;
      this.scale = 1;
      return this.changed('scale');
    }
    if (this.ema < hard) {
      this.late = 0;
      return null;
    }
    if (down) {
      this.before = 0;
      if (!this.futile) this.scale = FRESH_SCALE;
      return this.changed('down');
    }
    if (this.floored) {
      this.late = 0;
      return null;
    }
    this.floored = true;
    return this.changed('floor');
  }

  private lift(up: boolean): Move | null {
    this.calm = 0;
    this.floored = false;
    // Whatever was raised before has held.
    this.raised = null;
    if (this.scale < 1) {
      this.scale = Math.min(1, Math.round((this.scale + STEP) * 100) / 100);
      this.raised = 'scale';
    } else if (up && !this.noTier) this.raised = 'up';
    else return null;
    this.sinceUp = 0;
    return this.changed(this.raised);
  }
}
