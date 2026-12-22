/** Every sound in the game is synthesised here with Web Audio: no samples, no downloads. */

type Wave = OscillatorType;

interface ToneOptions {
  f: number;
  to?: number;
  dur: number;
  type?: Wave;
  gain?: number;
  at?: number;
  attack?: number;
  pan?: number;
}

interface NoiseOptions {
  dur: number;
  f: number;
  to?: number;
  q?: number;
  gain?: number;
  at?: number;
  attack?: number;
  type?: BiquadFilterType;
  pan?: number;
}

/** Major pentatonic steps, so rising sequences always sound musical. */
const SCALE = [0, 2, 4, 7, 9];
const step = (n: number): number => 2 ** ((Math.floor(n / 5) * 12 + SCALE[((n % 5) + 5) % 5]!) / 12);

class Sfx {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private wet!: GainNode;
  private noiseBuf!: AudioBuffer;
  private volume = 0.7;
  private muted = false;
  private lastRustle = 0;

  /** Browsers only allow sound after a gesture; call from the first click or key press. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.ratio.value = 7;
    limiter.attack.value = 0.003;
    limiter.connect(ctx.destination);
    this.out = ctx.createGain();
    this.out.connect(limiter);

    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // Small synthetic room gives everything the same space.
    const ir = ctx.createBuffer(2, ctx.sampleRate * 0.9, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const b = ir.getChannelData(ch);
      for (let i = 0; i < b.length; i++) b[i] = (Math.random() * 2 - 1) * (1 - i / b.length) ** 3.4;
    }
    const verb = ctx.createConvolver();
    verb.buffer = ir;
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.2;
    this.wet.connect(verb).connect(this.out);
    this.apply();
  }

  set(volume: number, muted: boolean): void {
    this.volume = volume;
    this.muted = muted;
    this.apply();
  }

  private apply(): void {
    if (this.ctx) this.out.gain.setTargetAtTime(this.muted ? 0 : this.volume ** 1.6, this.ctx.currentTime, 0.02);
  }

  private get ready(): boolean {
    return !!this.ctx && !this.muted && this.ctx.state === 'running' && !document.hidden;
  }

  private route(node: AudioNode, gain: GainNode, pan = 0): void {
    const p = this.ctx!.createStereoPanner();
    p.pan.value = Math.max(-0.85, Math.min(0.85, pan));
    node.connect(gain).connect(p);
    p.connect(this.out);
    p.connect(this.wet);
  }

  private tone({ f, to, dur, type = 'sine', gain = 0.2, at = 0, attack = 0.004, pan }: ToneOptions): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    this.route(o, g, pan);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  private noise({ dur, f, to, q = 1, gain = 0.2, at = 0, attack = 0.003, type = 'bandpass', pan }: NoiseOptions): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + at;
    const s = ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const flt = ctx.createBiquadFilter();
    flt.type = type;
    flt.Q.value = q;
    flt.frequency.setValueAtTime(f, t);
    if (to) flt.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(flt);
    this.route(flt, g, pan);
    s.start(t, Math.random());
    s.stop(t + dur + 0.03);
  }

  /* ------------------------------------------------------------ cards */

  rustle(pan = 0): void {
    if (!this.ready || performance.now() - this.lastRustle < 28) return;
    this.lastRustle = performance.now();
    const v = 0.85 + Math.random() * 0.3;
    this.noise({ dur: 0.075, f: 2600 * v, to: 5200 * v, q: 0.8, gain: 0.16, pan });
    this.noise({ dur: 0.03, f: 900 * v, q: 1.5, gain: 0.08, at: 0.05, pan });
  }

  hover(): void {
    if (this.ready) this.noise({ dur: 0.025, f: 4200, q: 2, gain: 0.035 });
  }

  whoosh(pan = 0): void {
    if (this.ready) this.noise({ dur: 0.24, f: 500, to: 2400, q: 0.9, gain: 0.12, attack: 0.1, pan });
  }

  slap(power = 1, pan = 0): void {
    if (!this.ready) return;
    this.noise({ dur: 0.05, f: 2900, to: 1200, q: 0.6, gain: 0.5 * power, pan });
    this.noise({ dur: 0.13, f: 420, to: 160, q: 0.8, gain: 0.55 * power, pan });
    this.tone({ f: 170, to: 62, dur: 0.13, gain: 0.42 * power, pan });
  }

  deal(i: number): void {
    if (!this.ready) return;
    this.noise({ dur: 0.05, f: 2300 + (i % 7) * 190, to: 4300, q: 1, gain: 0.13, pan: Math.sin(i * 1.3) * 0.5 });
  }

  /* ------------------------------------------------------------ actions */

  skip(): void {
    if (!this.ready) return;
    this.tone({ f: 220, to: 70, dur: 0.3, type: 'square', gain: 0.16 });
    this.noise({ dur: 0.22, f: 900, to: 180, q: 0.7, gain: 0.55 });
    this.tone({ f: 1250, to: 1150, dur: 0.09, type: 'triangle', gain: 0.12, at: 0.02 });
  }

  reverse(): void {
    if (!this.ready) return;
    this.noise({ dur: 0.5, f: 300, to: 5200, q: 1.6, gain: 0.34, attack: 0.22, pan: -0.5 });
    this.noise({ dur: 0.42, f: 5200, to: 300, q: 1.6, gain: 0.3, attack: 0.04, at: 0.24, pan: 0.5 });
    this.tone({ f: 330, to: 880, dur: 0.26, type: 'triangle', gain: 0.13 });
    this.tone({ f: 880, to: 390, dur: 0.3, type: 'triangle', gain: 0.13, at: 0.24 });
  }

  /** Each extra link in the chain is higher and nastier than the last. */
  stack(total: number): void {
    if (!this.ready) return;
    const n = Math.min(14, total / 2);
    const f = 196 * step(n);
    this.tone({ f, dur: 0.34, type: 'sawtooth', gain: 0.15 });
    this.tone({ f: f * 1.5, dur: 0.3, type: 'square', gain: 0.07, at: 0.05 });
    this.tone({ f: f * 2, dur: 0.26, type: 'square', gain: 0.06, at: 0.1 });
    this.tone({ f: 60, to: 42, dur: 0.42, gain: 0.45 });
  }

  /** One card of a rapid-fire penalty. */
  shot(i: number, pan = 0): void {
    if (!this.ready) return;
    const f = 260 * step(Math.min(i, 16));
    this.tone({ f, to: f * 0.7, dur: 0.09, type: 'square', gain: 0.1, pan });
    this.noise({ dur: 0.07, f: 1700, to: 700, q: 0.8, gain: 0.34, pan });
  }

  shockwave(big: boolean): void {
    if (!this.ready) return;
    this.tone({ f: 130, to: 34, dur: big ? 0.95 : 0.5, gain: big ? 0.6 : 0.3 });
    this.noise({ dur: big ? 0.9 : 0.45, f: 240, to: 4600, q: 0.5, gain: big ? 0.3 : 0.14, attack: 0.06 });
    if (big) [0, 4, 7, 12].forEach((s, i) => this.tone({ f: 392 * 2 ** (s / 12), dur: 0.7, type: 'triangle', gain: 0.075, at: 0.05 + i * 0.045 }));
  }

  colorTick(i: number): void {
    if (this.ready) this.tone({ f: 420 * step(i), dur: 0.09, type: 'triangle', gain: 0.1 });
  }

  swap(): void {
    if (!this.ready) return;
    for (let i = 0; i < 5; i++) this.noise({ dur: 0.3, f: 500 + i * 260, to: 3200, q: 1, gain: 0.13, attack: 0.12, at: i * 0.06, pan: i % 2 ? 0.6 : -0.6 });
    this.tone({ f: 294, to: 587, dur: 0.5, type: 'triangle', gain: 0.1 });
    this.tone({ f: 587, to: 294, dur: 0.5, type: 'triangle', gain: 0.1 });
  }

  jumpIn(): void {
    if (!this.ready) return;
    this.noise({ dur: 0.18, f: 6500, to: 900, q: 0.7, gain: 0.5 });
    [0, 7, 12, 19].forEach((s, i) => this.tone({ f: 440 * 2 ** (s / 12), dur: 0.14, type: 'sawtooth', gain: 0.1, at: i * 0.035 }));
  }

  anun(): void {
    if (!this.ready) return;
    [0, 5, 9, 12].forEach((s, i) => {
      this.tone({ f: 392 * 2 ** (s / 12), dur: 0.2, type: 'sawtooth', gain: 0.12, at: i * 0.07 });
      this.tone({ f: 784 * 2 ** (s / 12), dur: 0.2, type: 'square', gain: 0.045, at: i * 0.07 });
    });
    this.tone({ f: 784, dur: 0.65, type: 'sawtooth', gain: 0.12, at: 0.3 });
    this.tone({ f: 988, dur: 0.65, type: 'sawtooth', gain: 0.1, at: 0.3 });
    this.tone({ f: 80, to: 45, dur: 0.4, gain: 0.5, at: 0.3 });
  }

  caught(): void {
    if (!this.ready) return;
    for (let i = 0; i < 4; i++) this.tone({ f: i % 2 ? 620 : 830, dur: 0.12, type: 'square', gain: 0.11, at: i * 0.12 });
    this.slap(0.9);
  }

  challenge(): void {
    if (!this.ready) return;
    for (let i = 0; i < 9; i++) this.tone({ f: 82, to: 66, dur: 0.12, gain: 0.12 + i * 0.035, at: i * 0.085 });
    this.noise({ dur: 0.9, f: 200, to: 1800, q: 0.8, gain: 0.16, attack: 0.7 });
  }

  verdict(bluff: boolean): void {
    if (!this.ready) return;
    const chord = bluff ? [0, 4, 7, 12] : [0, 3, 6, -12];
    chord.forEach((s) => this.tone({ f: 262 * 2 ** (s / 12), dur: 0.7, type: 'sawtooth', gain: 0.09 }));
    this.slap(1.1);
  }

  win(): void {
    if (!this.ready) return;
    [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => this.tone({ f: 262 * 2 ** (s / 12), dur: 0.3, type: 'triangle', gain: 0.16, at: i * 0.075 }));
    [0, 4, 7, 12, 16].forEach((s) => {
      this.tone({ f: 262 * 2 ** (s / 12), dur: 1.9, type: 'sawtooth', gain: 0.055, at: 0.56, attack: 0.05 });
      this.tone({ f: 523 * 2 ** (s / 12), dur: 1.6, type: 'triangle', gain: 0.06, at: 0.56, attack: 0.03 });
    });
    this.noise({ dur: 1.3, f: 6000, to: 9000, q: 0.5, gain: 0.07, at: 0.56, attack: 0.02 });
  }

  lose(): void {
    if (!this.ready) return;
    [0, -2, -4, -7].forEach((s, i) => this.tone({ f: 330 * 2 ** (s / 12), dur: 0.34, type: 'triangle', gain: 0.15, at: i * 0.16 }));
  }

  /* ------------------------------------------------------------ interface */

  myTurn(): void {
    if (!this.ready) return;
    this.tone({ f: 659, dur: 0.12, type: 'triangle', gain: 0.13 });
    this.tone({ f: 988, dur: 0.22, type: 'triangle', gain: 0.13, at: 0.09 });
  }

  tick(urgent: boolean): void {
    if (this.ready) this.tone({ f: urgent ? 1320 : 880, dur: 0.05, type: 'square', gain: urgent ? 0.09 : 0.045 });
  }

  click(): void {
    if (!this.ready) return;
    this.noise({ dur: 0.03, f: 2400, q: 1.4, gain: 0.2 });
    this.tone({ f: 340, to: 230, dur: 0.05, type: 'triangle', gain: 0.15 });
  }

  toggle(on: boolean): void {
    if (!this.ready) return;
    this.tone({ f: on ? 440 : 520, dur: 0.07, type: 'triangle', gain: 0.14 });
    this.tone({ f: on ? 660 : 390, dur: 0.1, type: 'triangle', gain: 0.14, at: 0.055 });
  }

  deny(): void {
    if (!this.ready) return;
    this.tone({ f: 190, dur: 0.09, type: 'square', gain: 0.09 });
    this.tone({ f: 150, dur: 0.13, type: 'square', gain: 0.09, at: 0.08 });
  }

  /** Rubbery landing of a big emoji, softer with every bounce. */
  bounce(n: number, pan = 0): void {
    if (!this.ready) return;
    const g = 0.6 ** n;
    this.tone({ f: 330 + n * 70, to: 120 + n * 30, dur: 0.15, gain: 0.3 * g, pan });
    this.tone({ f: 660 + n * 140, to: 900 + n * 160, dur: 0.09, type: 'triangle', gain: 0.07 * g, at: 0.03, pan });
    this.noise({ dur: 0.03, f: 900, q: 0.8, gain: 0.16 * g, pan });
  }

  /** Sticker pop: pitch climbs with the combo. */
  pop(combo: number, pan = 0): void {
    if (!this.ready) return;
    const f = 300 * step(Math.min(combo, 24)) * (0.97 + Math.random() * 0.06);
    this.tone({ f: f * 0.55, to: f * 1.7, dur: 0.085, gain: 0.26, pan });
    this.noise({ dur: 0.022, f: 3200, q: 1, gain: 0.13, pan });
  }

  combo(level: number): void {
    if (!this.ready) return;
    [0, 4, 7, 12].forEach((s, i) => this.tone({ f: 440 * 2 ** ((s + level * 3) / 12), dur: 0.16, type: 'square', gain: 0.065, at: i * 0.04 }));
  }
}

export const sfx = new Sfx();
