import { mixer } from '../../../audio/mixer';
import type { Outs } from './desk';
import type { Bank } from './bank';
import { CLEAR, dive } from './dive';
import { INSTRUMENTS, type InstrumentId } from './instruments';
import { BEATS, faders, Score, type Mood, type Note, type Voice } from './score';

/** How far ahead notes go to the audio clock, and how often it is looked at (ms). Survives half a second of a busy page. */
const AHEAD = 0.6;
const TICK = 130;
/** Seconds the pressure takes to be believed. Without it every small wave would switch the drums on and off. */
const PATIENCE = 3;

/** How loud each voice is against the others. */
const VOLUME: Record<Voice, number> = { ooh: 0.46, aah: 0.36, drum: 0.48, tom: 0.33, string: 0.46, bell: 0.42, bow: 0.3, brass: 0.42 };
const BEDS = { fire: 0.2, drone: 0.36, shade: 0.36 };
type BedId = keyof typeof BEDS;

/** A sound that goes on and on. */
interface Bed {
  source: AudioBufferSourceNode;
  gain: GainNode;
  level: number;
}

/** Which recording is nearest to a note. */
function recording({ voice, midi }: Note): InstrumentId {
  if (voice === 'ooh') return midi < 58 ? 'oohLow' : 'oohHigh';
  if (voice === 'aah') return midi < 58 ? 'aahLow' : 'aahHigh';
  return voice;
}

/** Plays what the score writes. */
export class Music {
  private readonly score: Score;
  private readonly out: GainNode;
  private readonly wet: GainNode;
  /** Shuts for a moment when somebody goes through a portal. */
  private readonly water: BiquadFilterNode;
  /** The drone goes through a slowly moving filter. */
  private readonly veil: BiquadFilterNode;
  /** All notes of one mood. The next mood gets a new one, so that no chord hangs over into it. */
  private stage: GainNode;
  private readonly living = new Set<AudioBufferSourceNode>();
  private readonly beds = new Map<BedId, Bed>();
  private readonly timer: ReturnType<typeof setInterval>;
  private now: Mood = 'off';
  private queue: { t: number; pace: number; note: Note }[] = [];
  /** When the next bar begins. */
  private next = 0;
  private wanted = 0;
  private pressed = 0;

  constructor(
    private readonly ctx: AudioContext,
    private readonly bank: Bank,
    seed: number,
    outs: Outs = mixer,
  ) {
    this.score = new Score(seed);
    this.out = ctx.createGain();
    this.water = ctx.createBiquadFilter();
    this.water.type = 'lowpass';
    this.water.frequency.value = CLEAR;
    this.out.connect(this.water).connect(outs.music);
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.35;
    this.wet.connect(outs.hall);
    this.veil = ctx.createBiquadFilter();
    this.veil.type = 'lowpass';
    this.veil.frequency.value = 200;
    this.veil.Q.value = 0.9;
    this.veil.connect(this.out);
    this.stage = this.open();
    this.timer = setInterval(() => this.feed(), TICK);
  }

  mood(m: Mood): void {
    if (m === this.now) return;
    // An end comes at once, everything else flows over.
    const over = m === 'won' || m === 'lost';
    // A new night does not begin with the pressure of the last one.
    if (this.now === 'menu' || this.now === 'off') this.pressed = this.wanted;
    this.now = m;
    this.score.turn(m);
    this.clear(over ? 0.35 : 0.8);
    this.next = this.ctx.currentTime + (over ? 0.5 : 0.8);
    this.feed();
  }

  dive(soft: boolean): void {
    dive(this.water, this.ctx.currentTime, soft);
  }

  press(v: number): void {
    this.wanted = Math.min(1, Math.max(0, v || 0));
  }

  dispose(): void {
    clearInterval(this.timer);
    this.clear(0.25);
    for (const id of this.beds.keys()) this.lay(id, 0, 0.25);
    // Everything has gone quiet by then.
    setTimeout(() => {
      this.water.disconnect();
      this.wet.disconnect();
    }, 2000);
  }

  private open(): GainNode {
    const g = this.ctx.createGain();
    g.connect(this.out);
    g.connect(this.wet);
    return g;
  }

  /** Lets go of everything that was played or planned. */
  private clear(ease: number): void {
    this.queue = [];
    if (!this.living.size) return;
    const t = this.ctx.currentTime;
    const old = this.stage;
    old.gain.setTargetAtTime(0, t, ease);
    for (const s of this.living) s.stop(t + ease * 6);
    this.living.clear();
    this.stage = this.open();
    setTimeout(() => old.disconnect(), ease * 6000 + 1000);
  }

  private feed(): void {
    if (this.ctx.state !== 'running') return;
    if (!mixer.audible.music) {
      // The slider is all the way down: nothing goes on playing for nobody.
      this.clear(0.05);
      for (const id of this.beds.keys()) this.lay(id, 0, 0.05);
      return;
    }
    const t = this.ctx.currentTime;
    this.pressed += (this.wanted - this.pressed) * (1 - Math.exp(-TICK / 1000 / PATIENCE));
    this.ground();
    if (this.now === 'off') return;
    // After a pause the music goes on from here and does not hurry after what it missed.
    if (this.next < t) this.next = t + 0.05;
    while (this.next < t + AHEAD) {
      const { pace, notes } = this.score.bar(this.pressed);
      for (const note of notes) this.queue.push({ t: this.next + note.at * pace, pace, note });
      this.wander(this.next, BEATS * pace);
      this.next += BEATS * pace;
    }
    this.queue = this.queue.filter((q) => {
      if (q.t >= t + AHEAD) return true;
      if (q.t > t - 0.15) this.play(q.note, Math.max(q.t, t), q.pace);
      return false;
    });
  }

  /** The beds follow the mood and the pressure. */
  private ground(): void {
    const f = faders(this.now, this.pressed);
    this.lay('fire', f.fire, 1.2);
    this.lay('drone', f.drone, 1.6);
    this.lay('shade', f.shade, 2.5);
  }

  private lay(id: BedId, level: number, ease: number): void {
    const bed = this.beds.get(id);
    const t = this.ctx.currentTime;
    if (!bed) {
      const buffer = level > 0 && this.bank.voice(id === 'fire' ? 'fire' : 'drone');
      if (!buffer) return;
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      if (id === 'shade') source.playbackRate.value = 2 ** (6 / 12);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0, t);
      gain.gain.setTargetAtTime(level * BEDS[id], t, ease);
      source.connect(gain).connect(id === 'fire' ? this.out : this.veil);
      source.onended = () => gain.disconnect();
      source.start(t, Math.random() * buffer.duration);
      this.beds.set(id, { source, gain, level });
      return;
    }
    // Small steps are not worth an event on the clock.
    if (level > 0 && Math.abs(level - bed.level) < 0.02) return;
    bed.level = level;
    bed.gain.gain.setTargetAtTime(level * BEDS[id], t, ease);
    if (level > 0) return;
    bed.source.stop(t + ease * 6);
    this.beds.delete(id);
  }

  /** The filter of the drone is always on its way somewhere. */
  private wander(t: number, seconds: number): void {
    const { open } = faders(this.now, this.pressed);
    this.veil.frequency.setTargetAtTime(open * (0.72 + Math.random() * 0.7), t, seconds * 0.6);
  }

  private play(note: Note, t: number, pace: number): void {
    const id = recording(note);
    const buffer = this.bank.voice(id);
    if (!buffer) return;
    const { root, loop } = INSTRUMENTS[id];
    const s = this.ctx.createBufferSource();
    const g = this.ctx.createGain();
    const rate = 2 ** ((note.midi - root + (note.cents ?? 0) / 100) / 12);
    const gain = note.gain * VOLUME[note.voice];
    s.buffer = buffer;
    s.playbackRate.value = rate;
    let from: AudioNode = s;
    if (loop) {
      // A held voice swells and goes.
      const long = note.long * pace;
      const brass = note.voice === 'brass';
      const attack = Math.min(brass ? 1.1 : 2.4, long * 0.38);
      const fall = Math.min(brass ? 0.9 : 2.6, long * 0.4);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gain, t + attack);
      g.gain.setValueAtTime(gain, t + long - fall * 0.5);
      g.gain.linearRampToValueAtTime(0, t + long + fall * 0.5);
      if (brass) from = this.swell(s, t, attack, long, note.gain);
      s.loop = true;
      s.start(t, Math.random() * buffer.duration);
      s.stop(t + long + fall * 0.5 + 0.05);
    } else {
      g.gain.setValueAtTime(gain, t);
      s.start(t);
      if (note.voice === 'string') {
        // Short notes of a pattern are damped, otherwise a dozen of them would ring at once.
        const ring = 0.35 + note.long * pace * 1.1;
        g.gain.setTargetAtTime(0, t + ring, 0.13);
        s.stop(t + ring + 0.6);
      }
    }
    from.connect(g).connect(this.stage);
    this.living.add(s);
    s.onended = () => {
      this.living.delete(s);
      g.disconnect();
    };
  }

  /** Brass gets brighter as it gets louder. */
  private swell(s: AudioNode, t: number, attack: number, long: number, force: number): AudioNode {
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 0.8;
    f.frequency.setValueAtTime(170, t);
    f.frequency.linearRampToValueAtTime(380 + 520 * force, t + attack);
    f.frequency.setTargetAtTime(190, t + long * 0.6, long * 0.22);
    s.connect(f);
    return f;
  }
}
