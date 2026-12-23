import { mixer } from './mixer';

/**
 * Rain around a table under an awning, synthesised like every other sound: the hiss of thousands of drops, single ones that
 * hit the stone, and the duller drumming on the cloth overhead.
 */

const TAU = Math.PI * 2;

type Ears = [Float32Array, Float32Array];

/** A loop for both ears. Everything wraps around its end, so it starts over unnoticed. Pauses often, to be made between frames. */
export function* rainSteps(rate: number, seconds: number, rand: () => number = Math.random): Generator<void, Ears> {
  const n = Math.round(rate * seconds);
  const side = function* (): Generator<void, Float32Array> {
    const b = new Float32Array(n);
    // Hiss: white noise with the lows and the shrillest highs taken off. The filters run in before the loop begins.
    const white = new Float32Array(n);
    for (let i = 0; i < n; i++) white[i] = rand() * 2 - 1;
    yield;
    const low = 1 - Math.exp((-TAU * 700) / rate);
    const high = 1 - Math.exp((-TAU * 5200) / rate);
    let [a, c] = [0, 0];
    for (let i = -2000; i < n; i++) {
      const w = white[(i + n) % n]!;
      a += (w - a) * low;
      c += (w - a - c) * high;
      if (i >= 0) b[i] = c * 0.16;
    }
    yield;
    const tap = (at: number, f: number, dur: number, gain: number, bend: number): void => {
      const len = Math.min(n, Math.round(dur * 5 * rate));
      let phase = 0;
      for (let i = 0; i < len; i++) {
        const t = i / rate;
        phase += (TAU * f * (1 + bend * Math.exp(-t / (dur * 0.6)))) / rate;
        const k = (at + i) % n;
        b[k] = b[k]! + Math.sin(phase) * gain * Math.min(1, i / 12) * Math.exp(-t / dur);
      }
    };
    const place = (): number => Math.floor(rand() * n);
    // On stone: short and bright, a few of them close by.
    for (let i = 0; i < seconds * 90; i++) {
      tap(place(), 1800 + rand() ** 2 * 5200, 0.002 + rand() * 0.003, 0.02 + 0.1 * rand() ** 5, 0.5);
      if (i % 8 === 7) yield;
    }
    // On the awning: low and round.
    for (let i = 0; i < seconds * 46; i++) {
      tap(place(), 170 + rand() * 260, 0.008 + rand() * 0.01, 0.03 + 0.1 * rand() ** 3, 0.9);
      if (i % 4 === 3) yield;
    }
    // Into a puddle: the little upward chirp of a bubble.
    for (let i = 0; i < seconds * 3; i++) tap(place(), 700 + rand() * 900, 0.012 + rand() * 0.014, 0.02 + rand() * 0.035, -0.35);
    return b;
  };
  const both: Ears = [yield* side(), yield* side()];
  const top = Math.max(...both.map((b) => b.reduce((m, v) => Math.max(m, Math.abs(v)), 0)));
  if (top > 0.95) for (const b of both) for (let i = 0; i < n; i++) b[i]! *= 0.95 / top;
  return both;
}

/** The same loop in one go. */
export function bakeRain(rate: number, seconds: number, rand?: () => number): Ears {
  const steps = rainSteps(rate, seconds, rand);
  for (;;) {
    const made = steps.next();
    if (made.done) return made.value;
  }
}

/** Half of what sound cards use is enough: nothing in this rain is higher than 10 kHz. */
const RATE = 24000;

class Rainfall {
  private wanted = false;
  private loop: Promise<AudioBuffer> | null = null;
  private now: { source: AudioBufferSourceNode; tone: BiquadFilterNode; gain: GainNode } | null = null;
  private timer = 0;

  /** `force` tells how hard it rains right now, 0..1. Safe to call before the first click. */
  play(on: boolean, force: () => number): void {
    if (on === this.wanted) return;
    this.wanted = on;
    if (!on) return this.stop();
    mixer.whenReady(async (ctx) => {
      if (!this.wanted) return;
      const loop = await (this.loop ??= this.record(ctx));
      if (!this.wanted || this.now) return;
      const source = ctx.createBufferSource();
      const tone = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      source.buffer = loop;
      source.loop = true;
      tone.type = 'lowpass';
      gain.gain.value = 0;
      source.connect(tone).connect(gain).connect(mixer.sfx);
      source.start(0, Math.random() * loop.duration);
      this.now = { source, tone, gain };
      const follow = (): void => {
        const k = force();
        // Harder rain is louder and brighter.
        gain.gain.setTargetAtTime(0.1 + 0.26 * k * k, ctx.currentTime, 0.9);
        tone.frequency.setTargetAtTime(2600 + 7000 * k * k, ctx.currentTime, 0.9);
      };
      follow();
      this.timer = window.setInterval(follow, 400);
    });
  }

  private stop(): void {
    clearInterval(this.timer);
    const { now } = this;
    this.now = null;
    if (!now) return;
    const t = mixer.ctx!.currentTime;
    now.gain.gain.cancelScheduledValues(t);
    now.gain.gain.setTargetAtTime(0, t, 0.25);
    now.source.stop(t + 1.5);
    now.source.onended = () => now.gain.disconnect();
  }

  /** A few milliseconds of work at a time, with room for the game in between. */
  private async record(ctx: AudioContext): Promise<AudioBuffer> {
    const steps = rainSteps(RATE, 6);
    let made = steps.next();
    while (!made.done) {
      const until = performance.now() + 4;
      while (!made.done && performance.now() < until) made = steps.next();
      await new Promise((go) => setTimeout(go));
    }
    const [l, r] = made.value;
    const b = ctx.createBuffer(2, l.length, RATE);
    b.getChannelData(0).set(l);
    b.getChannelData(1).set(r);
    return b;
  }
}

export const rainfall = new Rainfall();
