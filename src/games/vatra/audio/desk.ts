import { mixer } from '../../../audio/mixer';
import type { Tier } from '../../../perf/tiers';
import { Echo, type Space } from './acoustics';
import { CLEAR } from './dive';

/** Where sounds go: straight to the ear, into the room around them, and the same two for the music. The mixer of ADUN.io is one as well. */
export interface Outs {
  readonly sfx: AudioNode;
  readonly room: AudioNode;
  readonly music: AudioNode;
  readonly hall: AudioNode;
  /** Nearly nothing is heard for `long` seconds, from `at` seconds from now on. */
  breath?(at: number, long: number): void;
}

/** Octaves a second: how quickly the ears go dull, and how slowly they open again. From the worst to wide open that is a good second and a half. */
const SHUT = 14;
const OPEN = 2.2;
/** A picture that took long does not open them at once. */
const LONG = 0.1;
/** What is left of everything in the breath before a hard blow. */
const BREATH = { sfx: 0.1, music: 0.4, ease: 0.018 } as const;

/** The desk of one game. All of it ends in the two sliders of ADUN.io, which stay the masters. */
export class Desk implements Outs {
  readonly sfx: GainNode;
  readonly room: GainNode;
  readonly music: GainNode;
  readonly hall: GainNode;
  private readonly dulls: BiquadFilterNode[];
  /** The one small room that everything stood in before anybody told what the place is like. */
  private readonly small: GainNode;
  private readonly echo: Echo;
  private hz = CLEAR;
  private at = 0;
  private told = false;

  constructor(private readonly ctx: AudioContext) {
    const [near, tune, far] = [mixer.sfx, mixer.music, mixer.hall].map((to) => {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.Q.value = 0.3;
      f.frequency.value = CLEAR;
      f.connect(to);
      return f;
    }) as [BiquadFilterNode, BiquadFilterNode, BiquadFilterNode];
    this.dulls = [near, tune, far];
    this.sfx = ctx.createGain();
    this.sfx.connect(near);
    this.music = ctx.createGain();
    this.music.connect(tune);
    this.hall = ctx.createGain();
    this.hall.connect(far);
    this.room = ctx.createGain();
    this.small = ctx.createGain();
    this.room.connect(this.small).connect(mixer.room);
    this.echo = new Echo(ctx, this.sfx);
    this.room.connect(this.echo.in);
  }

  /** What the place around the hero is like. On `lite` nothing answers at all. May be called as often as one likes. */
  space(s: Space | null, tier: Tier): void {
    if (!this.told && s) {
      this.told = true;
      this.small.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
    }
    this.echo.tell(s, tier);
  }

  /** Which spaces a place has, so that no picture has to wait for one when somebody walks into it. */
  expect(list: readonly Space[], tier: Tier): void {
    this.echo.expect(list, tier);
  }

  /** Everything through a filter at so many Hz, CLEAR is open. Called with every picture: it goes there octave by octave, as the ear counts. */
  dull(hz: number): void {
    const t = this.ctx.currentTime;
    const dt = Math.min(LONG, t - this.at);
    this.at = t;
    const way = Math.log2(hz / this.hz);
    if (Math.abs(way) < 0.02) return;
    const step = Math.max(-SHUT * dt, Math.min(OPEN * dt, way));
    // The last bit is taken at once, so it does end.
    this.hz = Math.abs(way - step) < 0.02 ? hz : this.hz * 2 ** step;
    for (const f of this.dulls) f.frequency.setTargetAtTime(this.hz, t, 0.02);
  }

  /** Open again by itself: whoever leaves in the middle of a fight has no more pictures that would do it. */
  open(): void {
    if (this.hz === CLEAR) return;
    const t = this.ctx.currentTime;
    for (const { frequency } of this.dulls) {
      frequency.cancelScheduledValues(t);
      frequency.setValueAtTime(this.hz, t);
      frequency.exponentialRampToValueAtTime(CLEAR, t + Math.log2(CLEAR / this.hz) / OPEN);
    }
    this.hz = CLEAR;
  }

  /** The breath before a hard blow. */
  breath(at: number, long: number): void {
    const t = this.ctx.currentTime + at;
    for (const [g, left] of [[this.sfx.gain, BREATH.sfx], [this.music.gain, BREATH.music]] as const) {
      g.cancelScheduledValues(t);
      g.setTargetAtTime(left, t, BREATH.ease);
      g.setTargetAtTime(1, t + long, BREATH.ease / 3);
    }
  }

  dispose(): void {
    this.echo.dispose();
    for (const n of [this.sfx, this.music, this.hall, this.room, this.small, ...this.dulls]) n.disconnect();
  }
}
