import { dice } from './dice';

/**
 * The workbench: small tools that put a sound together inside an offline context. Nothing here is heard directly, a finished
 * sound is a buffer that is only played back, so what goes into one may be as rich as it likes.
 */

export interface Tone {
  f: number;
  to?: number;
  dur: number;
  at?: number;
  gain?: number;
  attack?: number;
  type?: OscillatorType;
  into?: AudioNode;
}
export interface Hiss {
  f: number;
  /** The filter goes over `via` to `to`. */
  via?: number;
  to?: number;
  q?: number;
  type?: BiquadFilterType;
  dur: number;
  at?: number;
  gain?: number;
  attack?: number;
  into?: AudioNode;
}

/** Something tiny: a wave that dies away in `fall` seconds, with some rubble on top. */
export interface Speck {
  f: number;
  /** The pitch it has gone to when it is over, as a share of the first one. Bubbles rise. */
  bend?: number;
  fall: number;
  gain: number;
  /** 0 is a clear drop, 1 is only noise. */
  rough: number;
  /** Seconds until it is loud. */
  soft?: number;
}

/** One stretch of noise for each rate. Every use starts somewhere else in it. */
const noises = new Map<number, AudioBuffer>();
function noiseAt(rate: number): AudioBuffer {
  let b = noises.get(rate);
  if (!b) {
    noises.set(rate, (b = new AudioBuffer({ length: rate * 2, sampleRate: rate })));
    const [d, rnd] = [b.getChannelData(0), dice(rate)];
    for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1;
  }
  return b;
}

export class Kit {
  readonly rnd: () => number;
  private readonly noise: AudioBuffer;
  private long: AudioBuffer | null = null;

  constructor(
    readonly ctx: OfflineAudioContext,
    readonly out: AudioNode,
    seed: number,
  ) {
    this.rnd = dice(seed);
    this.noise = noiseAt(ctx.sampleRate);
  }

  /** A number between two others. */
  from(a: number, b: number): number {
    return a + (b - a) * this.rnd();
  }

  /** A fader on the way to a node, or a depth on the way to something that is being moved. */
  gain(value: number, into: AudioNode | AudioParam = this.out): GainNode {
    const g = this.ctx.createGain();
    g.gain.value = value;
    if (into instanceof AudioParam) g.connect(into);
    else g.connect(into);
    return g;
  }

  filter(type: BiquadFilterType, f: number, q = 0.7, into: AudioNode = this.out): BiquadFilterNode {
    const b = this.ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    b.connect(into);
    return b;
  }

  private envelope(at: number, attack: number, gain: number, dur: number, into: AudioNode): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + attack);
    g.gain.exponentialRampToValueAtTime(gain * 0.0008, at + Math.max(dur, attack + 0.002));
    g.gain.linearRampToValueAtTime(0, at + Math.max(dur, attack + 0.002) + 0.004);
    g.connect(into);
    return g;
  }

  tone({ f, to, dur, at = 0, gain = 0.5, attack = 0.003, type = 'sine', into = this.out }: Tone): void {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
    o.connect(this.envelope(at, attack, gain, dur, into));
    o.start(at);
    o.stop(at + dur + 0.02);
  }

  hiss({ f, via, to, q = 1, type = 'bandpass', dur, at = 0, gain = 0.5, attack = 0.002, into = this.out }: Hiss): void {
    const s = this.source();
    const b = this.filter(type, f, q, this.envelope(at, attack, gain, dur, into));
    b.frequency.setValueAtTime(f, at);
    if (via) b.frequency.exponentialRampToValueAtTime(via, at + attack);
    if (to) b.frequency.exponentialRampToValueAtTime(to, at + dur);
    s.connect(b);
    s.start(at, this.rnd() * 1.9);
    s.stop(at + dur + 0.02);
  }

  /** Something hard is struck: its own few pitches at once, the higher the sooner gone. */
  struck(pitches: readonly number[], { at = 0, dur, gain = 0.5, into = this.out }: { at?: number; dur: number; gain?: number; into?: AudioNode }): void {
    pitches.forEach((f, i) => this.tone({ f, dur: dur / (1 + i * 0.45), at, gain: gain / (1 + i * 0.55), attack: 0.0008, into }));
  }

  /** Dry material breaks: a few tiny cracks close together, each at a pitch of its own. */
  cracks({ at = 0, count, gap, f, gain = 0.6, into = this.out }: { at?: number; count: number; gap: number; f: readonly [number, number]; gain?: number; into?: AudioNode }): void {
    for (let i = 0; i < count; i++) {
      this.hiss({ at, f: this.from(...f), q: 1.3, dur: this.from(0.012, 0.034), gain: gain * 0.8 ** i * this.from(0.7, 1), attack: 0.0006, into });
      at += gap * this.from(0.4, 1.5);
    }
  }

  /** A loudness that trembles like a flame: feed something in and it comes out alive. */
  flicker(rate: number, depth: number, into: AudioNode = this.out): GainNode {
    const g = this.gain(1 - depth / 2, into);
    this.drift(rate, depth / 2, g.gain);
    return g;
  }

  /** Moves something up and down at random, by at most `depth` to each side. */
  drift(rate: number, depth: number, param: AudioParam): void {
    const s = this.source();
    // Noise played this slowly is a random line with `rate` corners a second.
    s.playbackRate.value = rate / this.ctx.sampleRate;
    s.connect(this.gain(depth, param));
    s.start(0, this.rnd());
  }

  source(): AudioBufferSourceNode {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    return s;
  }

  /** Noise that does not come round again during the whole take. In a steady wind the ear finds a repeated stretch at once. */
  air(): AudioBufferSourceNode {
    if (!this.long) {
      this.long = this.ctx.createBuffer(1, this.ctx.length, this.ctx.sampleRate);
      const d = this.long.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = this.rnd() * 2 - 1;
    }
    const s = this.ctx.createBufferSource();
    s.buffer = this.long;
    s.loop = true;
    s.start(0, this.rnd() * this.long.duration);
    return s;
  }

  /** Very many tiny sounds at once, too many to have nodes of their own. `next` says how long until the one after this. */
  specks(seconds: number, next: (t: number) => number, make: (t: number) => Speck | null): Float32Array<ArrayBuffer> {
    const { sampleRate: rate } = this.ctx;
    const out = new Float32Array(Math.ceil(seconds * rate));
    for (let t = next(0); t < seconds; t += Math.max(0.0005, next(t))) {
      const s = make(t);
      if (!s) continue;
      const start = Math.floor(t * rate);
      const n = Math.min(out.length - start, Math.ceil(s.fall * 7 * rate));
      const less = Math.exp(-1 / (s.fall * rate));
      const bend = (s.bend ?? 1) ** (1 / n);
      const rise = (s.soft ?? 0.0008) * rate;
      let [loud, turn, step] = [s.gain, 0, (2 * Math.PI * s.f) / rate];
      for (let i = 0; i < n; i++) {
        out[start + i]! += loud * Math.min(1, i / rise) * ((1 - s.rough) * Math.sin(turn) + s.rough * (this.rnd() * 2 - 1));
        loud *= less;
        turn += step;
        step *= bend;
      }
    }
    return out;
  }

  /** How long until the next of things that come at random, so many a second. */
  chance(perSecond: number): number {
    return -Math.log(1 - this.rnd()) / perSecond;
  }

  play(samples: Float32Array<ArrayBuffer>, at: number, into: AudioNode = this.out): void {
    const b = this.ctx.createBuffer(1, samples.length, this.ctx.sampleRate);
    b.copyToChannel(samples, 0);
    const s = this.ctx.createBufferSource();
    s.buffer = b;
    s.connect(into);
    s.start(at);
  }

  /** Rounds off what gets too loud, which is how a roar gets its grit. */
  grit(drive: number, into: AudioNode = this.out): WaveShaperNode {
    const w = this.ctx.createWaveShaper();
    w.curve = Float32Array.from({ length: 513 }, (_, i) => Math.tanh((i / 256 - 1) * drive) / Math.tanh(drive));
    w.connect(into);
    return w;
  }

  /** The long dark echo of the vault. Worked into the buffer, so that it costs nothing while playing. */
  vault(seconds: number, cut: number, wet: number, into: AudioNode = this.out): GainNode {
    const { sampleRate } = this.ctx;
    const channels = this.ctx.destination.channelCount;
    const ir = this.ctx.createBuffer(channels, Math.ceil(seconds * sampleRate), sampleRate);
    const grain = this.noise.getChannelData(0);
    for (let ch = 0; ch < channels; ch++) {
      const d = ir.getChannelData(ch);
      const n = d.length;
      const rise = 0.012 * sampleRate;
      const fall = Math.exp(-6.2 / n);
      let [low, loud, open, from] = [0, 1, 0, Math.floor(this.rnd() * grain.length)];
      for (let i = 0; i < n; i++) {
        // Stone swallows the high notes first.
        if (i % 64 === 0) open = 0.6 * (1 - i / n) ** 2 + 0.05;
        low += (grain[from]! - low) * open;
        if (++from === grain.length) from = 0;
        d[i] = low * loud * (i < rise ? i / rise : 1);
        loud *= fall;
      }
    }
    const c = this.ctx.createConvolver();
    c.buffer = ir;
    c.connect(this.filter('lowpass', cut, 0.5, into));
    const send = this.ctx.createGain();
    send.gain.value = wet;
    send.connect(c);
    return send;
  }
}

/** A plucked string: a burst of noise runs round and round in a loop as long as one wave and loses a little each time. */
export function pluck(f: number, seconds: number, rate: number, rnd: () => number, { ring = 0.996, soft = 0.4 }: { ring?: number; soft?: number } = {}): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.ceil(seconds * rate));
  const wave = rate / f - 0.5;
  const n = Math.floor(wave);
  const line = new Float32Array(n);
  let low = 0;
  let mean = 0;
  for (let i = 0; i < n; i++) {
    low += (rnd() * 2 - 1 - low) * (1 - soft);
    line[i] = low;
    mean += low / n;
  }
  // Where the finger pulls it: a fifth of the way along, which takes the nasal notes out.
  const comb = Math.round(n / 5);
  const dry = Float32Array.from(line, (v) => v - mean);
  for (let i = 0; i < n; i++) line[i] = dry[i]! - 0.8 * dry[(i + n - comb) % n]!;
  // The part of the wave that is shorter than one sample.
  const part = wave - n;
  const c = (1 - part) / (1 + part);
  let [i, before, x1, y1] = [0, 0, 0, 0];
  for (let k = 0; k < out.length; k++) {
    const now = line[i]!;
    out[k] = now * Math.min(1, k / (0.003 * rate));
    const x = ring * 0.5 * (now + before);
    before = now;
    const y = c * x + x1 - c * y1;
    x1 = x;
    y1 = y;
    line[i] = y;
    i = (i + 1) % n;
  }
  return out;
}

/** The pitch next to `f` that closes a loop of so many seconds. A quarter of a wave is left over: then the two ends that are blended are neither with nor against each other, and the tone keeps its loudness. */
export const closing = (f: number, seconds: number): number => (Math.round(f * seconds) + 0.25) / seconds;

const tracks = (b: AudioBuffer): Float32Array<ArrayBuffer>[] => Array.from({ length: b.numberOfChannels }, (_, ch) => b.getChannelData(ch));

/** Turns a take into a loop without a seam: what runs over the end is blended into the beginning. */
export function seamless(take: AudioBuffer, lead: number, over: number): AudioBuffer {
  const rate = take.sampleRate;
  const [skip, blend] = [Math.round(lead * rate), Math.round(over * rate)];
  const length = take.length - skip - blend;
  const loop = new AudioBuffer({ length, numberOfChannels: take.numberOfChannels, sampleRate: rate });
  for (let ch = 0; ch < take.numberOfChannels; ch++) {
    const from = take.getChannelData(ch).subarray(skip);
    const to = loop.getChannelData(ch);
    to.set(from.subarray(0, length));
    for (let i = 0; i < blend; i++) {
      const k = (i / blend) * (Math.PI / 2);
      to[i] = from[i]! * Math.sin(k) + from[length + i]! * Math.cos(k);
    }
  }
  return loop;
}

/** Cuts off the silence at the end, so that a finished sound also stops costing something, and leads the last moments down to nothing: no end clicks. */
export function finish(take: AudioBuffer, seconds: number): AudioBuffer {
  let end = 1;
  const all = tracks(take);
  let peak = 0;
  for (const d of all) for (let i = 0; i < d.length; i++) if (d[i]! > peak) peak = d[i]!;
  for (const d of all) {
    let i = d.length;
    while (i > end && Math.abs(d[i - 1]!) < peak * 0.003) i--;
    end = i;
  }
  const length = Math.min(take.length, end + Math.round(0.01 * take.sampleRate));
  const buffer = new AudioBuffer({ length, numberOfChannels: all.length, sampleRate: take.sampleRate });
  const n = Math.min(length, Math.round(seconds * take.sampleRate));
  all.forEach((d, ch) => {
    for (let i = 0; i < n; i++) d[length - 1 - i]! *= i / n;
    buffer.copyToChannel(d.subarray(0, length), ch);
  });
  return buffer;
}

/** Brings the loudest moment of a sound to `loud` dB (RMS), but no peak above -6.5 dB. */
export function level(buffer: AudioBuffer, loud: number, span = 0.06): AudioBuffer {
  // A quarter of the span at a time, so the loudest place is found wherever it begins.
  const step = Math.max(1, Math.round((span / 4) * buffer.sampleRate));
  const power = new Float64Array(Math.ceil(buffer.length / step) + 3);
  const all = tracks(buffer);
  let peak = 0;
  for (const d of all) {
    for (let i = 0; i < d.length; i++) {
      const v = d[i]!;
      power[(i / step) | 0]! += v * v;
      if (v > peak) peak = v;
      else if (-v > peak) peak = -v;
    }
  }
  let most = 0;
  for (let i = 0; i + 3 < power.length; i++) most = Math.max(most, power[i]! + power[i + 1]! + power[i + 2]! + power[i + 3]!);
  if (!most) return buffer;
  const k = Math.min(10 ** (loud / 20) / Math.sqrt(most / (step * 4 * all.length)), 10 ** (-6.5 / 20) / peak);
  for (const d of all) for (let i = 0; i < d.length; i++) d[i]! *= k;
  return buffer;
}
