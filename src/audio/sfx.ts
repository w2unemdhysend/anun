import type { CallId } from '../profile/design';
import { mixer } from './mixer';
import { isVoice, paceOf, Voices, type VoiceId } from './voice';

/** Every sound effect in the game is synthesised here with Web Audio, without samples. Only the people who shout are recordings. */

type Wave = OscillatorType;

/** One part of a sound that is written down as data. */
export type Note = ({ kind: 'tone' } & ToneOptions) | ({ kind: 'noise' } & NoiseOptions);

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

/** How long a shout may wait for its recording, in ms. Later than this it would no longer belong to what is on screen. */
const PATIENCE = 700;

class Sfx {
  private lastRustle = 0;
  /** While a shout is being put together, its sounds go to the bus of the shouts. */
  private calling = false;

  private get ready(): boolean {
    return mixer.audible.sfx;
  }

  private route(node: AudioNode, gain: GainNode, pan = 0): void {
    const p = mixer.ctx!.createStereoPanner();
    p.pan.value = Math.max(-0.85, Math.min(0.85, pan));
    node.connect(gain).connect(p);
    p.connect(this.calling ? mixer.voice : mixer.sfx);
    p.connect(this.calling ? mixer.booth : mixer.room);
  }

  private tone({ f, to, dur, type = 'sine', gain = 0.2, at = 0, attack = 0.004, pan }: ToneOptions): void {
    const ctx = mixer.ctx!;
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
    const ctx = mixer.ctx!;
    const t = ctx.currentTime + at;
    const s = ctx.createBufferSource();
    s.buffer = mixer.noise;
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

  /** Plays a sound that is written down as data. */
  notes(notes: readonly Note[]): void {
    if (!this.ready) return;
    for (const n of notes) n.kind === 'tone' ? this.tone(n) : this.noise(n);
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

  /** A pack bent and let go: one dry run of edges. */
  riffle(): void {
    if (!this.ready) return;
    for (let i = 0; i < 9; i++) this.noise({ dur: 0.022, f: 1700 + i * 210, to: 3600, q: 1.2, gain: 0.05 + i * 0.008, at: 0.02 * i + 0.0009 * i * i });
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

  /* ------------------------------------------------------------ calls */

  /** Somebody is down to one card. Each player picks how that sounds; the music steps back to let it through. */
  call(id: CallId): void {
    if (!mixer.audible.voice) return;
    mixer.duck(1.2);
    if (isVoice(id)) this.shout(id);
    else this.compose(id);
  }

  private compose(id: Exclude<CallId, VoiceId>): void {
    this.calling = true;
    this.calls[id]();
    this.calling = false;
  }

  private readonly voices = new Voices<AudioBuffer>(async (url) => {
    const reply = await fetch(url);
    if (!reply.ok) throw new Error(`${url}: ${reply.status}`);
    return mixer.ctx!.decodeAudioData(await reply.arrayBuffer());
  });

  /** Fetches the voices of these players while nobody is waiting for them. */
  rehearse(calls: readonly CallId[]): void {
    const cast = [...new Set(calls)].filter(isVoice);
    if (cast.length) mixer.whenReady(() => cast.forEach((id) => void this.voices.prepare(id)));
  }

  /** A voice that is here speaks at once. One that is not gets a moment to arrive, and if it does not make it, the brass steps in. */
  private shout(id: VoiceId): void {
    const here = this.voices.next(id);
    if (here) return this.play(here);
    void this.voices.soon(id, PATIENCE).then((late) => {
      if (!mixer.audible.voice) return;
      if (late) this.play(late);
      else this.compose('fanfare');
    });
  }

  private play(voice: AudioBuffer): void {
    const s = mixer.ctx!.createBufferSource();
    s.buffer = voice;
    s.playbackRate.value = paceOf();
    // All recordings are equally loud and each comes with a place of its own around it, so neither a level nor the shared room is needed.
    s.connect(mixer.voice);
    s.start();
    // The music waits until the last note is over.
    mixer.duck(Math.max(1.2, voice.duration / s.playbackRate.value));
  }

  /** The calls without a person in them. */
  private readonly calls: Record<Exclude<CallId, VoiceId>, () => void> = {
    // A robot announcer: a buzz pushed through the shapes a mouth makes for "a-dun".
    hype: () => {
      const ctx = mixer.ctx!;
      const t = ctx.currentTime + 0.02;
      const out = ctx.createGain();
      const env = [[0, 0.0001], [0.03, 0.9], [0.2, 0.8], [0.24, 0.05], [0.31, 0.05], [0.335, 1], [0.66, 0.85], [0.72, 0.4], [0.95, 0.3], [1.05, 0.0001]] as const;
      out.gain.setValueAtTime(0.0001, t);
      for (const [at, v] of env.slice(1)) out.gain.exponentialRampToValueAtTime(v, t + at);
      // First three formants of A, D, U, N. The mouth is shut for the D, and then it bursts open.
      const mouth = [[780, 1200, 2500], [260, 1750, 2700], [360, 900, 2300], [280, 1500, 2600]] as const;
      const starts = [0, 0.22, 0.33, 0.68];
      const buzz = ctx.createGain();
      buzz.gain.value = 0.5;
      for (const [k, detune] of [[1, -9], [1, 9], [2.01, 0]] as const) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.detune.value = detune;
        o.frequency.setValueAtTime(165 * k, t);
        o.frequency.linearRampToValueAtTime(150 * k, t + 0.24);
        o.frequency.linearRampToValueAtTime(236 * k, t + 0.42);
        o.frequency.linearRampToValueAtTime(196 * k, t + 1);
        o.connect(buzz);
        o.start(t);
        o.stop(t + 1.1);
      }
      [1, 0.55, 0.28].forEach((level, i) => {
        const f = ctx.createBiquadFilter();
        const g = ctx.createGain();
        f.type = 'bandpass';
        f.Q.value = 7;
        g.gain.value = level;
        starts.forEach((at, k) => f.frequency.setTargetAtTime(mouth[k]![i]!, t + at, 0.022));
        buzz.connect(f).connect(g).connect(out);
      });
      const loud = ctx.createGain();
      loud.gain.value = 0.9;
      this.route(out, loud);
      this.noise({ dur: 0.02, f: 3000, q: 0.8, gain: 0.3, at: 0.33, attack: 0.002 });
      // The rush before it stops where the mouth shuts, or the D would sound like an S.
      this.noise({ dur: 0.24, f: 900, to: 5000, q: 0.8, gain: 0.12, attack: 0.2 });
      this.tone({ f: 96, to: 44, dur: 0.4, gain: 0.45, at: 0.34 });
    },
    fanfare: () => {
      [0, 5, 9, 12].forEach((s, i) => {
        this.tone({ f: 392 * 2 ** (s / 12), dur: 0.2, type: 'sawtooth', gain: 0.12, at: i * 0.07 });
        this.tone({ f: 784 * 2 ** (s / 12), dur: 0.2, type: 'square', gain: 0.045, at: i * 0.07 });
      });
      this.tone({ f: 784, dur: 0.65, type: 'sawtooth', gain: 0.12, at: 0.3 });
      this.tone({ f: 988, dur: 0.65, type: 'sawtooth', gain: 0.1, at: 0.3 });
      this.tone({ f: 80, to: 45, dur: 0.4, gain: 0.5, at: 0.3 });
    },
    chip: () => {
      [0, 4, 7, 12, 7, 12, 16, 19].forEach((s, i) => this.tone({ f: 523 * 2 ** (s / 12), dur: 0.085, type: 'square', gain: 0.1, at: i * 0.062, attack: 0.001 }));
      for (let i = 0; i < 8; i++) this.tone({ f: 1047 * (i % 2 ? 1.5 : 1.26), dur: 0.05, type: 'square', gain: 0.07 - i * 0.006, at: 0.52 + i * 0.048, attack: 0.001 });
      [131, 131, 196, 262].forEach((f, i) => this.tone({ f, dur: 0.12, type: 'triangle', gain: 0.24, at: i * 0.125, attack: 0.001 }));
      this.noise({ dur: 0.06, f: 7000, type: 'highpass', gain: 0.08, at: 0.5 });
    },
    drop: () => {
      this.noise({ dur: 0.3, f: 300, to: 6000, q: 1.2, gain: 0.2, attack: 0.27 });
      this.tone({ f: 420, to: 1500, dur: 0.28, type: 'sawtooth', gain: 0.05, attack: 0.2 });
      this.tone({ f: 150, to: 33, dur: 1, gain: 0.75, at: 0.32 });
      for (let i = 0; i < 6; i++) this.noise({ dur: 0.11, f: 260 + (i % 2) * 240, to: 90, q: 3, gain: 0.42 - i * 0.05, at: 0.34 + i * 0.115, type: 'lowpass' });
      this.tone({ f: 98, to: 49, dur: 0.75, type: 'sawtooth', gain: 0.11, at: 0.33 });
      this.noise({ dur: 0.05, f: 3000, q: 0.6, gain: 0.35, at: 0.32 });
    },
    chime: () => {
      // Partials of a struck glass bowl: not whole multiples, and the higher the sooner gone.
      [0, 7, 12, 16].forEach((s, i) => {
        const f = 587 * 2 ** (s / 12);
        for (const [k, g, d] of [[1, 0.13, 1.5], [2.76, 0.05, 0.8], [5.4, 0.022, 0.4]] as const) this.tone({ f: f * k, dur: d, gain: g, at: i * 0.085, attack: 0.002, pan: (i - 1.5) * 0.3 });
      });
      this.noise({ dur: 0.7, f: 8500, q: 2, gain: 0.03, attack: 0.05 });
    },
    horn: () => {
      for (const [f, at, dur] of [[98, 0, 0.42], [147, 0.36, 0.95]] as const) {
        for (const k of [1, 1.006, 1.5, 2]) this.tone({ f: f * k * 0.97, to: f * k, dur, type: 'sawtooth', gain: k > 1.4 ? 0.05 : 0.11, at, attack: 0.09 });
        this.noise({ dur, f: f * 6, q: 2.2, gain: 0.07, at, attack: 0.12 });
      }
      this.tone({ f: 73, dur: 1, gain: 0.3, at: 0.36, attack: 0.1 });
    },
  };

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

  /* ------------------------------------------------------------ word grid */

  /** A tile turns over. */
  flip(): void {
    if (!this.ready) return;
    this.noise({ dur: 0.16, f: 700, to: 3400, q: 1.1, gain: 0.22, attack: 0.05 });
    this.noise({ dur: 0.05, f: 1500, to: 500, q: 0.8, gain: 0.4, at: 0.2 });
    this.tone({ f: 190, to: 95, dur: 0.1, gain: 0.32, at: 0.2 });
  }

  /** The right word. Every further one in a row rings higher. */
  hit(n: number): void {
    if (!this.ready) return;
    const f = 392 * step(Math.min(n - 1, 8));
    [1, 1.25, 1.5].forEach((k, i) => this.tone({ f: f * k, dur: 0.3, type: 'triangle', gain: 0.12, at: 0.24 + i * 0.06 }));
    this.tone({ f: 110, to: 46, dur: 0.36, gain: 0.4, at: 0.22 });
  }

  /** Nobody's word: wood on wood, and that was that. */
  thud(): void {
    if (!this.ready) return;
    this.tone({ f: 128, to: 58, dur: 0.24, gain: 0.55, at: 0.22 });
    this.noise({ dur: 0.12, f: 320, to: 130, q: 0.7, gain: 0.5, at: 0.22 });
  }

  /** A rival's word: two short stings. */
  alarm(): void {
    if (!this.ready) return;
    for (const at of [0.22, 0.4]) {
      this.tone({ f: 622, to: 466, dur: 0.15, type: 'sawtooth', gain: 0.1, at });
      this.tone({ f: 311, to: 233, dur: 0.15, type: 'square', gain: 0.06, at });
    }
  }

  /** The Black Signal: glass, then the floor goes. */
  blackout(): void {
    if (!this.ready) return;
    this.noise({ dur: 0.5, f: 7200, to: 1800, q: 0.6, gain: 0.32, at: 0.2, attack: 0.002 });
    [2093, 1661, 2637, 1318].forEach((f, i) => this.tone({ f, to: f * 0.8, dur: 0.22, type: 'triangle', gain: 0.07, at: 0.22 + i * 0.045 }));
    this.tone({ f: 98, to: 27, dur: 1.5, type: 'sawtooth', gain: 0.2, at: 0.3 });
    this.tone({ f: 62, to: 30, dur: 1.6, gain: 0.6, at: 0.3 });
  }

  /** A clue goes out over the wire. */
  transmit(): void {
    if (!this.ready) return;
    [880, 1175, 880, 1568].forEach((f, i) => this.tone({ f, dur: 0.055, type: 'square', gain: 0.06, at: i * 0.075 }));
  }

  /* ------------------------------------------------------------ interface */

  /** The set goes dark: a switch, the picture falling in, a crackle of static. */
  tubeOff(): void {
    if (!this.ready) return;
    this.noise({ dur: 0.012, f: 3400, q: 0.7, gain: 0.6, attack: 0.001 });
    this.tone({ f: 1900, to: 70, dur: 0.2, type: 'triangle', gain: 0.16 });
    this.tone({ f: 120, to: 40, dur: 0.16, gain: 0.5 });
    this.noise({ dur: 0.2, f: 6200, to: 2400, q: 0.5, gain: 0.07, at: 0.03 });
  }

  /** And comes back: the degauss coil thumps and hums down. */
  /** `deep`: a set that takes its time, for the legendary cartridge. */
  tubeOn(deep = false): void {
    if (!this.ready) return;
    this.noise({ dur: 0.01, f: 2400, q: 0.8, gain: 0.45, attack: 0.001 });
    if (deep) {
      this.tone({ f: 41, to: 36, dur: 1.5, gain: 0.6 });
      this.tone({ f: 62, to: 61, dur: 1.3, type: 'sawtooth', gain: 0.05, attack: 0.3 });
      this.noise({ dur: 1.1, f: 300, to: 1400, q: 0.5, gain: 0.06, at: 0.05, attack: 0.4 });
      return;
    }
    this.tone({ f: 58, to: 50, dur: 0.5, gain: 0.55 });
    this.tone({ f: 100, to: 98, dur: 0.42, type: 'sawtooth', gain: 0.06 });
    this.tone({ f: 200, to: 197, dur: 0.3, type: 'square', gain: 0.025 });
    this.noise({ dur: 0.24, f: 1800, to: 7000, q: 0.4, gain: 0.05, at: 0.04, attack: 0.06 });
  }

  /** A cartridge seats in its slot. */
  insert(): void {
    if (!this.ready) return;
    this.noise({ dur: 0.05, f: 700, to: 300, q: 0.8, gain: 0.5 });
    this.noise({ dur: 0.03, f: 2600, q: 1, gain: 0.35, at: 0.07 });
    this.tone({ f: 150, to: 90, dur: 0.09, gain: 0.4, at: 0.07 });
  }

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

  /** A small pop: the higher the step, the higher its pitch. */
  pop(level: number, pan = 0): void {
    if (!this.ready) return;
    const f = 300 * step(Math.min(level, 24)) * (0.97 + Math.random() * 0.06);
    this.tone({ f: f * 0.55, to: f * 1.7, dur: 0.085, gain: 0.26, pan });
    this.noise({ dur: 0.022, f: 3200, q: 1, gain: 0.13, pan });
  }

  /** A piece of paper comes down flat on the table. */
  pat(pan = 0): void {
    if (!this.ready) return;
    this.noise({ dur: 0.07, f: 1500, to: 620, q: 0.7, gain: 0.2, pan });
    this.tone({ f: 190, to: 96, dur: 0.09, gain: 0.14, pan });
    this.noise({ dur: 0.04, f: 1100, to: 700, q: 0.9, gain: 0.07, at: 0.34, pan });
  }

  /** It is pulled off again. */
  peel(pan = 0): void {
    if (this.ready) this.noise({ dur: 0.36, f: 900, to: 3600, q: 1.4, gain: 0.075, attack: 0.16, at: 0.12, pan });
  }
}

export const sfx = new Sfx();
