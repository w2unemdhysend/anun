import type { TuneId } from '../profile/design';
import { mixer } from './mixer';

/**
 * Background music, played live by a handful of small instruments. A tune is a few chords and some patterns; which notes
 * of a pattern sound is decided anew every time, so a loop never comes round exactly the same.
 */

interface Pluck {
  wave: OscillatorType;
  gain: number;
  decay: number;
  /** Semitones above the chord. */
  up?: number;
  /** Share of the sound that goes into the hall. */
  wet?: number;
  /** Second partial, for bells and electric pianos. */
  bell?: number;
}

interface Tune {
  bpm: number;
  /** Steps in a bar. */
  steps: number;
  /** How late every second step comes, as a share of a step. */
  swing?: number;
  /** One chord a bar, bass note first, as MIDI numbers. */
  chords: readonly (readonly number[])[];
  pad?: { wave: OscillatorType; gain: number; cut: number; attack: number };
  /** Digits pick a note of the chord, dots rest. A second line answers in every other pair of bars. */
  arp?: Pluck & { lines: readonly string[]; chance: number };
  /** A wandering voice over the top: which notes it may use and how often it speaks. */
  lead?: Pluck & { scale: readonly number[]; chance: number; every: number };
  bass?: { line: string; wave: OscillatorType; gain: number; cut: number };
  drums?: { kick?: string; snare?: string; hat?: string; gain: number };
  /** A quiet texture under everything. */
  bed?: { f: number; q: number; gain: number; crackle?: boolean };
}

export const SCORE: Record<TuneId, Tune> = {
  solar: {
    bpm: 98,
    steps: 16,
    chords: [[36, 64, 67, 71, 74], [33, 64, 67, 72, 76], [29, 65, 69, 72, 76], [31, 62, 67, 71, 74]],
    pad: { wave: 'triangle', gain: 0.022, cut: 1500, attack: 0.5 },
    arp: { lines: ['1..2..3..4..3.2.', '1..3..2..4.3..2.'], chance: 0.86, wave: 'sine', gain: 0.085, decay: 0.34, bell: 0.2, wet: 0.5 },
    lead: { scale: [72, 74, 76, 79, 81, 84], chance: 0.34, every: 4, wave: 'triangle', gain: 0.05, decay: 0.55, wet: 0.8 },
    bass: { line: '1.....1...1.....', wave: 'triangle', gain: 0.15, cut: 420 },
    drums: { kick: 'x.......x.x.....', hat: '..x...x...x...x.', gain: 0.5 },
  },
  sakura: {
    bpm: 72,
    steps: 16,
    chords: [[33, 57, 64, 69, 71], [29, 57, 60, 65, 72], [26, 57, 62, 65, 69], [28, 59, 64, 68, 71]],
    pad: { wave: 'triangle', gain: 0.03, cut: 900, attack: 1.4 },
    arp: { lines: ['1...3...2.......', '2.....4...3.....'], chance: 0.8, wave: 'triangle', gain: 0.09, decay: 0.9, wet: 0.8 },
    lead: { scale: [69, 71, 72, 76, 77, 81, 83, 84], chance: 0.46, every: 2, wave: 'triangle', gain: 0.07, decay: 1.1, bell: 0.12, wet: 1 },
    bed: { f: 900, q: 0.4, gain: 0.006 },
  },
  arcade: {
    bpm: 106,
    steps: 16,
    chords: [[33, 57, 60, 64, 69], [29, 57, 60, 65, 69], [36, 55, 60, 64, 67], [31, 55, 59, 62, 67]],
    pad: { wave: 'sawtooth', gain: 0.014, cut: 1100, attack: 0.35 },
    arp: { lines: ['1.2.3.4.3.2.4.3.', '4.3.2.1.2.3.2.4.'], chance: 0.9, up: 12, wave: 'square', gain: 0.02, decay: 0.2, wet: 0.7 },
    lead: { scale: [69, 72, 74, 76, 79, 81], chance: 0.24, every: 4, wave: 'sawtooth', gain: 0.022, decay: 0.7, wet: 1 },
    bass: { line: '1.1.1.1.1.1.1.1.', wave: 'sawtooth', gain: 0.07, cut: 380 },
    drums: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', gain: 0.62 },
  },
  tavern: {
    bpm: 88,
    steps: 12,
    chords: [[38, 57, 62, 65, 69], [36, 55, 60, 64, 67], [31, 55, 59, 62, 67], [38, 57, 62, 65, 69]],
    pad: { wave: 'triangle', gain: 0.02, cut: 700, attack: 0.9 },
    arp: { lines: ['1.23.41.23.4', '1.32.43.21.3'], chance: 0.84, wave: 'triangle', gain: 0.085, decay: 0.42, wet: 0.45 },
    lead: { scale: [69, 71, 72, 74, 76, 77, 81], chance: 0.4, every: 3, wave: 'sine', gain: 0.055, decay: 0.8, bell: 0.05, wet: 0.9 },
    bass: { line: '1.....1..1..', wave: 'triangle', gain: 0.13, cut: 320 },
    drums: { kick: 'x.....x.....', hat: '...x.....x.x', gain: 0.42 },
    bed: { f: 420, q: 0.5, gain: 0.006, crackle: true },
  },
  orbital: {
    bpm: 58,
    steps: 16,
    chords: [[29, 60, 64, 67, 71], [31, 59, 62, 67, 74], [28, 59, 64, 67, 71], [33, 60, 64, 69, 76]],
    pad: { wave: 'sawtooth', gain: 0.013, cut: 620, attack: 2.2 },
    arp: { lines: ['1.......3.......', '....2.......4...'], chance: 0.8, up: 12, wave: 'sine', gain: 0.05, decay: 1.7, bell: 0.25, wet: 1.4 },
    lead: { scale: [83, 86, 88, 90, 91, 95], chance: 0.3, every: 4, wave: 'sine', gain: 0.026, decay: 2, bell: 0.15, wet: 1.6 },
    bass: { line: '1...............', wave: 'sine', gain: 0.13, cut: 200 },
    bed: { f: 260, q: 0.6, gain: 0.012 },
  },
  rain: {
    bpm: 74,
    steps: 16,
    swing: 0.34,
    chords: [[38, 60, 64, 65, 69], [31, 59, 64, 65, 69], [36, 59, 62, 64, 67], [33, 60, 64, 67, 71]],
    pad: { wave: 'sine', gain: 0.03, cut: 900, attack: 0.05 },
    arp: { lines: ['..3...4...2.....', '....4..3....2...'], chance: 0.62, wave: 'sine', gain: 0.07, decay: 0.7, bell: 0.1, wet: 0.7 },
    lead: { scale: [72, 74, 76, 79, 81], chance: 0.2, every: 4, wave: 'sine', gain: 0.045, decay: 0.8, bell: 0.08, wet: 0.9 },
    bass: { line: '1......1..1.....', wave: 'triangle', gain: 0.14, cut: 260 },
    drums: { kick: 'x......x..x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', gain: 0.34 },
    bed: { f: 2400, q: 0.3, gain: 0.018, crackle: true },
  },
  // Hardly a tune: a string, a long pause, another string. The pauses are the point.
  ink: {
    bpm: 46,
    steps: 16,
    chords: [[38, 62, 69, 74, 75], [31, 62, 67, 69, 74], [36, 60, 67, 72, 75], [38, 57, 62, 67, 69]],
    pad: { wave: 'sine', gain: 0.012, cut: 520, attack: 2.4 },
    arp: { lines: ['1.....2.........', '......3...4.....'], chance: 0.78, wave: 'triangle', gain: 0.085, decay: 2.1, bell: 0.06, wet: 1.2 },
    lead: { scale: [74, 75, 79, 81, 84, 86], chance: 0.16, every: 4, wave: 'sine', gain: 0.03, decay: 2.6, wet: 1.6 },
    bed: { f: 480, q: 0.4, gain: 0.004 },
  },
};

const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);
/** How far ahead notes are handed to the audio clock. Long enough to survive a busy frame. */
const AHEAD = 0.45;

/** One playing tune: its own fader and the notes still to come. */
class Player {
  readonly out: GainNode;
  private readonly wet: GainNode;
  private readonly bed: AudioBufferSourceNode[] = [];
  private step = 0;
  private bar = 0;
  private next: number;
  private last = 3;

  constructor(
    private readonly ctx: AudioContext,
    private readonly tune: Tune,
  ) {
    this.out = ctx.createGain();
    this.out.gain.setValueAtTime(0.0001, ctx.currentTime);
    this.out.gain.setTargetAtTime(1, ctx.currentTime, 0.7);
    this.out.connect(mixer.music);
    this.wet = ctx.createGain();
    this.out.connect(this.wet);
    this.wet.gain.value = 0.25;
    this.wet.connect(mixer.hall);
    this.next = ctx.currentTime + 0.12;
    const { bed } = tune;
    if (bed) this.air(bed.f, bed.q, bed.gain);
  }

  stop(): void {
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setTargetAtTime(0.0001, now, 0.22);
    setTimeout(() => {
      for (const s of this.bed) s.stop();
      this.out.disconnect();
      this.wet.disconnect();
    }, 1500);
  }

  /** Hands over everything due in the next moment. */
  feed(audible: boolean): void {
    const now = this.ctx.currentTime;
    // After a pause the tune carries on from here instead of rushing through what it missed.
    if (this.next < now) this.next = now + 0.05;
    const len = 60 / this.tune.bpm / (this.tune.steps / (this.tune.steps === 12 ? 3 : 4));
    while (this.next < now + AHEAD) {
      const late = this.step % 2 ? (this.tune.swing ?? 0) * len : 0;
      if (audible) this.play(this.next + late, len);
      this.next += len;
      if (++this.step >= this.tune.steps) {
        this.step = 0;
        this.bar++;
      }
    }
  }

  private play(t: number, len: number): void {
    const { tune, step, bar } = this;
    const chord = tune.chords[bar % tune.chords.length]!;
    // The arrangement breathes over sixteen bars: parts drop out and come back.
    const verse = Math.floor(bar / 4) % 4;
    const barLen = len * tune.steps;
    if (tune.pad && step === 0) for (const n of chord.slice(1)) this.pad(hz(n), t, barLen, tune.pad);
    if (tune.bass?.line[step] === '1') this.bass(hz(chord[0]!), t, len * 2.4, tune.bass);
    const { arp, lead, drums } = tune;
    if (arp) {
      const mark = arp.lines[Math.floor(bar / 2) % arp.lines.length]![step]!;
      if (mark !== '.' && Math.random() < arp.chance) this.pluck(chord[Number(mark)]! + (arp.up ?? 0), t, arp);
    }
    if (lead && verse !== 1 && step % lead.every === 0 && Math.random() < lead.chance) {
      // It mostly steps to a neighbour, which is what makes it a melody.
      this.last = Math.max(0, Math.min(lead.scale.length - 1, this.last + Math.round((Math.random() - 0.5) * 3.4)));
      this.pluck(lead.scale[this.last]!, t, lead);
    }
    if (drums && !(verse === 3 && bar % 4 > 1)) {
      if (drums.kick?.[step] === 'x') this.kick(t, drums.gain);
      if (drums.snare?.[step] === 'x') this.hiss(t, 0.13, 1700, 0.09 * drums.gain);
      if (drums.hat?.[step] === 'x') this.hiss(t, 0.035, 7600, (step % 4 ? 0.045 : 0.03) * drums.gain);
    }
    if (tune.bed?.crackle && Math.random() < 0.3) this.hiss(t + Math.random() * len, 0.008, 3000 + Math.random() * 3000, 0.02 + Math.random() * 0.03);
  }

  private envelope(t: number, attack: number, gain: number, dur: number): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.out);
    return g;
  }

  private osc(type: OscillatorType, f: number, t: number, dur: number, to: AudioNode, detune = 0): void {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.detune.value = detune;
    o.connect(to);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private low(cut: number, to: AudioNode): BiquadFilterNode {
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cut;
    f.connect(to);
    return f;
  }

  private pad(f: number, t: number, dur: number, p: NonNullable<Tune['pad']>): void {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(p.gain, t + p.attack);
    g.gain.setValueAtTime(p.gain, t + Math.max(p.attack, dur * 0.72));
    g.gain.linearRampToValueAtTime(0.0001, t + dur * 1.18);
    g.connect(this.out);
    const soft = this.low(p.cut, g);
    this.osc(p.wave, f, t, dur * 1.18, soft, -5);
    this.osc(p.wave, f, t, dur * 1.18, soft, 6);
  }

  private pluck(midi: number, t: number, p: Pluck): void {
    const f = hz(midi);
    const force = 0.75 + Math.random() * 0.35;
    const g = this.envelope(t, 0.006, p.gain * force, p.decay);
    if (p.wet) {
      const send = this.ctx.createGain();
      send.gain.value = p.wet;
      g.connect(send).connect(mixer.hall);
    }
    this.osc(p.wave, f, t, p.decay, p.wave === 'sine' ? g : this.low(Math.min(9000, f * 5), g), (Math.random() - 0.5) * 6);
    if (p.bell) this.osc('sine', f * 3.01, t, p.decay * 0.4, this.envelope(t, 0.003, p.gain * p.bell * force, p.decay * 0.4));
  }

  private bass(f: number, t: number, dur: number, b: NonNullable<Tune['bass']>): void {
    this.osc(b.wave, f, t, dur, this.low(b.cut, this.envelope(t, 0.012, b.gain, dur)));
  }

  private kick(t: number, gain: number): void {
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.09);
    o.connect(this.envelope(t, 0.004, 0.3 * gain, 0.2));
    o.start(t);
    o.stop(t + 0.25);
  }

  private hiss(t: number, dur: number, f: number, gain: number): void {
    const s = this.ctx.createBufferSource();
    s.buffer = mixer.noise;
    const b = this.ctx.createBiquadFilter();
    b.type = 'bandpass';
    b.frequency.value = f;
    b.Q.value = 0.8;
    s.connect(b).connect(this.envelope(t, 0.002, gain, dur));
    s.start(t, Math.random() * 1.8);
    s.stop(t + dur + 0.02);
  }

  private air(f: number, q: number, gain: number): void {
    const s = this.ctx.createBufferSource();
    s.buffer = mixer.noise;
    s.loop = true;
    const b = this.ctx.createBiquadFilter();
    b.type = 'bandpass';
    b.frequency.value = f;
    b.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    s.connect(b).connect(g).connect(this.out);
    s.start();
    this.bed.push(s);
  }
}

class Music {
  private wanted: TuneId | null = null;
  private playing: Player | null = null;
  private timer = 0;

  /** Changes over softly; null fades out. Safe to call before the first click: the tune starts once sound is allowed. */
  play(id: TuneId | null): void {
    if (id === this.wanted) return;
    this.wanted = id;
    this.playing?.stop();
    this.playing = null;
    clearInterval(this.timer);
    if (!id) return;
    mixer.whenReady((ctx) => {
      if (this.wanted !== id || this.playing) return;
      const player = (this.playing = new Player(ctx, SCORE[id]));
      this.timer = window.setInterval(() => player.feed(mixer.audible.music), 110);
    });
  }
}

export const music = new Music();
