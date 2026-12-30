import { pluck, type Kit } from './kit';

/**
 * The instruments of the music. Each is played once into a buffer, with the echo of the vault already in it, and then only
 * turned faster or slower to reach a note. That way a whole choir costs as much as one sample.
 */

export type InstrumentId = 'fire' | 'drone' | 'oohLow' | 'oohHigh' | 'aahLow' | 'aahHigh' | 'drum' | 'tom' | 'string' | 'bell' | 'bow' | 'brass';

export interface Instrument {
  /** The note it was played on, as a MIDI number. */
  root: number;
  seconds: number;
  /** Seconds that are blended to close the loop, for voices that can be held. */
  loop?: number;
  loud: number;
  draw(k: Kit, seconds: number): void;
}

const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

/** Left and right side of a stereo take. */
export function sides(k: Kit): [AudioNode, AudioNode] {
  const merge = k.ctx.createChannelMerger(2);
  merge.connect(k.out);
  const side = (ch: number): AudioNode => {
    const g = k.ctx.createGain();
    g.connect(merge, 0, ch);
    return g;
  };
  return [side(0), side(1)];
}

/** Singers far away behind a wall: saws through the shape of a mouth, each with a slow tremble and a pitch of its own. */
function choir(root: number, mouth: readonly (readonly [f: number, q: number, gain: number])[], bright: number) {
  return (k: Kit, seconds: number): void => {
    const f = hz(root);
    const echo = k.vault(3, 2200, 0.5);
    for (const side of sides(k)) {
      const mix = k.gain(0.55, side);
      const far = k.gain(1, echo);
      const throat = k.ctx.createGain();
      for (const [mf, q, g] of mouth) {
        const shape = k.filter('bandpass', mf * k.from(0.97, 1.03), q, k.gain(g, mix));
        shape.connect(far);
        throat.connect(shape);
      }
      const soft = k.filter('lowpass', bright, 0.5, throat);
      for (let i = 0; i < 3; i++) {
        const o = k.ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = f;
        o.detune.value = k.from(-11, 11);
        const wave = k.ctx.createOscillator();
        wave.frequency.value = k.from(4.3, 5.5);
        wave.connect(k.gain(k.from(7, 15), o.detune));
        o.connect(k.gain(k.from(0.24, 0.36), k.flicker(0.9, 0.5, soft)));
        o.start(k.rnd() * 0.05);
        wave.start(k.rnd() * 0.2);
        o.stop(seconds);
        wave.stop(seconds);
      }
      // Breath between the voices.
      const air = k.source();
      air.connect(k.gain(0.035, throat));
      air.start(0, k.rnd());
      air.stop(seconds);
    }
  };
}

/** A loop of fire: a low restless roar, and pops of sap that come in small showers. */
function fire(k: Kit, seconds: number): void {
  const rate = k.ctx.sampleRate;
  sides(k).forEach((side) => {
    const s = k.source();
    s.connect(k.filter('lowpass', 210, 0.4, k.gain(1.5, k.flicker(5, 0.7, side))));
    s.connect(k.filter('bandpass', 620, 0.6, k.gain(0.13, k.flicker(9, 0.9, side))));
    s.start(0, k.rnd());
    s.stop(seconds);
    const pops = new Float32Array(Math.ceil(seconds * rate));
    let t = 0;
    let shower = 0;
    while ((t += (-Math.log(1 - k.rnd()) / (shower-- > 0 ? 26 : 3.4)) * rate) < pops.length) {
      if (k.rnd() < 0.12) shower = 4 + Math.floor(k.rnd() * 7);
      const big = k.rnd() ** 5;
      const [f, fall, gain] = [k.from(420, 2300) * (1 - 0.6 * big), k.from(0.0016, 0.006) * (1 + 2 * big), 0.1 + 0.75 * big];
      const start = Math.floor(t);
      const end = Math.min(pops.length, start + fall * 7 * rate);
      // A wave that dies away, worked out from its last two values, and some rubble on top.
      const less = Math.exp(-1 / (fall * rate));
      const turn = 2 * Math.cos((2 * Math.PI * f) / rate);
      let [loud, one, two] = [gain, 0, -Math.sin((2 * Math.PI * f) / rate)];
      for (let i = start; i < end; i++) {
        pops[i]! += loud * (0.6 * one + 0.4 * (k.rnd() * 2 - 1));
        loud *= less;
        [one, two] = [turn * one - two, one];
      }
    }
    k.play(pops, 0, k.filter('lowpass', 3600, 0.5, side));
  });
}

/** The floor under everything: saws an octave and a fifth apart that drift against each other, and air moving in the vault. */
function drone(k: Kit, seconds: number): void {
  for (const side of sides(k)) {
    const soft = k.filter('lowpass', 1300, 0.5, side);
    for (const [midi, gain, type] of [[26, 0.2, 'sawtooth'], [38, 0.4, 'sawtooth'], [38, 0.34, 'sawtooth'], [45, 0.2, 'sawtooth'], [50, 0.12, 'triangle']] as const) {
      const o = k.ctx.createOscillator();
      o.type = type;
      o.frequency.value = hz(midi);
      o.detune.value = k.from(-5, 5);
      o.connect(k.gain(gain, k.flicker(0.35, 0.7, soft)));
      o.start(k.rnd() * 0.03);
      o.stop(seconds);
    }
    const s = k.source();
    s.connect(k.filter('bandpass', 230, 1.2, k.gain(0.2, k.flicker(0.5, 1, side))));
    s.connect(k.filter('bandpass', 540, 4, k.gain(0.09, k.flicker(0.4, 1, side))));
    s.start(0, k.rnd());
    s.stop(seconds);
  }
}

export const INSTRUMENTS: Record<InstrumentId, Instrument> = {
  fire: { root: 60, seconds: 12, loop: 0.6, loud: -20, draw: fire },
  drone: { root: 38, seconds: 17, loop: 3, loud: -20, draw: drone },
  oohLow: { root: 52, seconds: 7, loop: 1.8, loud: -20, draw: choir(52, [[330, 5, 1], [760, 7, 0.4], [2250, 9, 0.05]], 900) },
  oohHigh: { root: 63, seconds: 7, loop: 1.8, loud: -20, draw: choir(63, [[360, 4, 1], [820, 6, 0.42], [2350, 9, 0.05]], 1000) },
  aahLow: { root: 52, seconds: 7, loop: 1.8, loud: -20, draw: choir(52, [[620, 5, 1], [1040, 7, 0.6], [2350, 9, 0.12]], 1500) },
  aahHigh: { root: 63, seconds: 7, loop: 1.8, loud: -20, draw: choir(63, [[680, 4, 1], [1130, 6, 0.55], [2500, 9, 0.1]], 1500) },
  // A big skin drum under a cloth. What small speakers can play of it sits between 100 and 300 Hz.
  drum: {
    root: 38,
    seconds: 1.4,
    loud: -16,
    draw(k) {
      const wet = k.vault(1.5, 700, 0.5);
      const hit = k.gain(1);
      hit.connect(wet);
      k.tone({ f: 104, to: 50, dur: 0.95, gain: 0.9, attack: 0.004, into: hit });
      k.tone({ f: 168, to: 118, dur: 0.34, gain: 0.34, attack: 0.004, into: hit });
      k.tone({ f: 251, to: 196, dur: 0.16, gain: 0.16, attack: 0.004, into: hit });
      k.hiss({ f: 420, to: 130, type: 'lowpass', dur: 0.12, gain: 0.7, attack: 0.004, into: hit });
    },
  },
  tom: {
    root: 45,
    seconds: 0.85,
    loud: -18,
    draw(k) {
      const wet = k.vault(1, 1100, 0.4);
      const hit = k.gain(1);
      hit.connect(wet);
      k.tone({ f: 148, to: 106, dur: 0.5, gain: 0.8, into: hit });
      k.tone({ f: 236, to: 182, dur: 0.26, gain: 0.34, into: hit });
      k.tone({ f: 339, to: 281, dur: 0.13, gain: 0.16, into: hit });
      k.hiss({ f: 700, to: 260, dur: 0.07, q: 0.6, gain: 0.7, into: hit });
    },
  },
  string: {
    root: 57,
    seconds: 4.2,
    loud: -18,
    draw(k, seconds) {
      const rate = k.ctx.sampleRate;
      const wet = k.vault(2.4, 2400, 0.42);
      const body = k.filter('peaking', 320, 1.1, k.filter('lowpass', 2300, 0.5));
      body.gain.value = 5;
      body.connect(wet);
      for (const cents of [-3, 4]) k.play(pluck(hz(57) * 2 ** (cents / 1200), seconds, rate, k.rnd, { ring: 0.9955, soft: 0.62 }), 0, k.gain(0.5, body));
    },
  },
  bell: {
    root: 50,
    seconds: 8,
    loud: -20,
    draw(k) {
      const near = k.filter('lowpass', 2300, 0.5);
      near.connect(k.vault(3.4, 1700, 0.5));
      // The voices of a cast bell. The third above the strike note is a minor one, that is why bells sound sad.
      for (const [ratio, gain, dur] of [[0.5, 0.42, 7.6], [1, 0.5, 5.6], [1.19, 0.4, 4.6], [1.5, 0.16, 3], [2, 0.44, 3.4], [2.52, 0.12, 1.8], [3.01, 0.18, 1.6], [4.1, 0.1, 1], [5.43, 0.05, 0.6]] as const)
        for (const beat of [-0.35, 0.4]) k.tone({ f: hz(50) * ratio + beat, dur, gain: gain * 0.5, attack: 0.006, into: near });
      k.hiss({ f: 900, dur: 0.05, q: 0.7, gain: 0.1, into: near });
    },
  },
  // A bow drawn over the edge of an iron sheet.
  bow: {
    root: 57,
    seconds: 7,
    loud: -22,
    draw(k) {
      const near = k.filter('lowpass', 1900, 0.5);
      near.connect(k.vault(3, 1500, 0.8));
      for (const [ratio, gain] of [[1, 0.4], [1.006, 0.3], [2.23, 0.24], [2.76, 0.18], [4.07, 0.1], [5.12, 0.06]] as const) {
        const shiver = k.flicker(7, 0.55, near);
        k.tone({ f: hz(57) * ratio * 1.012, to: hz(57) * ratio, dur: 5.6 - ratio * 0.4, attack: 1.3 + ratio * 0.12, gain, into: shiver });
      }
      k.hiss({ f: 640, q: 9, dur: 4.6, attack: 1.4, gain: 0.7, into: near });
    },
  },
  brass: {
    root: 45,
    seconds: 4.2,
    loop: 1.2,
    loud: -18,
    draw(k, seconds) {
      const echo = k.vault(2.2, 1200, 0.3);
      for (const side of sides(k)) {
        const horn = k.filter('peaking', 480, 1.2, side);
        horn.gain.value = 6;
        horn.connect(echo);
        const breath = k.flicker(3, 0.25, horn);
        for (let i = 0; i < 3; i++) {
          const o = k.ctx.createOscillator();
          o.type = 'sawtooth';
          o.frequency.value = hz(45);
          o.detune.value = k.from(-8, 8);
          o.connect(k.gain(0.3, breath));
          o.start(k.rnd() * 0.03);
          o.stop(seconds);
        }
      }
    },
  },
};
