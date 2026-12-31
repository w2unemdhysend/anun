import { closing, pluck, type Kit } from './kit';

/**
 * The effects of VATRA: bone, iron, stone, leather and fire. Everything is dull and heavy rather than bright, because a night
 * lasts twenty minutes. A sound that comes often has several takes.
 */

export type EffectId =
  | 'hit' | 'crit' | 'kill' | 'shade' | 'plate'
  | 'maul' | 'flare' | 'bow' | 'shimmer'
  | 'slam' | 'ring' | 'rain' | 'bless'
  | 'hurt' | 'down' | 'rise' | 'heal'
  | 'soul' | 'ember' | 'heart' | 'lure' | 'burst'
  | 'kindle' | 'snuff' | 'level' | 'take' | 'horn' | 'roar' | 'dawn' | 'dusk'
  | 'windup' | 'windupBig' | 'burstChain' | 'breakdown'
  | 'splash' | 'freeze' | 'arcs' | 'steam' | 'whoomp' | 'vortex' | 'collapse'
  | 'stone' | 'well' | 'hurl' | 'scythe' | 'rage' | 'guardSet' | 'guardShot' | 'snare' | 'kick'
  | 'crate' | 'amphora' | 'anvil' | 'chest' | 'shrine' | 'path'
  | 'spore' | 'bounce' | 'gust' | 'thunderFar'
  | 'pulse' | 'flow' | 'findMagic' | 'findRare' | 'findBest' | 'cardPlus' | 'cardReverse' | 'cardSkip' | 'cardWild'
  | 'uiMove' | 'uiPick' | 'uiGift' | 'uiStart' | 'uiBack' | 'uiReady';

/** What a beam can be made of. */
export type BeamElement = 'fire' | 'water' | 'oil' | 'frost' | 'storm' | 'force' | 'light';

export interface Recipe {
  seconds: number;
  takes?: number;
  /** Loudness of the loudest moment in dB, with the slider all the way up. */
  loud: number;
  draw(k: Kit, take: number): void;
}

/** A piece of bone: hollow, short, never quite the same pitch. */
const bone = (k: Kit, at: number, f: number, gain: number, into?: AudioNode): void => {
  k.struck([f, f * 2.13, f * 3.42], { at, dur: k.from(0.045, 0.085), gain, into });
  k.hiss({ at, f: f * 2.4, q: 1.2, dur: 0.014, gain: gain * 0.9, attack: 0.0006, into });
};

/** Iron under a cloth: its pitches are strangers to each other. */
const iron = (k: Kit, at: number, f: number, dur: number, gain: number, into?: AudioNode): void =>
  k.struck([1, 1.67, 2.41, 3.36, 4.63].map((r) => f * r * k.from(0.985, 1.015)), { at, dur, gain, into });

/** Air that a flame pulls in, and the flame that follows. */
const blaze = (k: Kit, o: { at?: number; dur: number; attack: number; f: number; via: number; to: number; gain: number; into?: AudioNode }): void => {
  k.hiss({ ...o, type: 'lowpass', q: 0.6, into: k.flicker(26, 0.8, o.into) });
  k.hiss({ ...o, f: o.f * 1.6, via: o.via * 1.3, to: o.to * 1.8, q: 0.8, gain: o.gain * 0.5, into: o.into });
};

/** Sparks that jump out of a fire. */
const sparks = (k: Kit, at: number, until: number, count: number, gain: number, into?: AudioNode): void => {
  for (let i = 0; i < count; i++) k.hiss({ at: k.from(at, until), f: k.from(700, 2400), q: 3, dur: k.from(0.008, 0.024), gain: gain * k.from(0.3, 1), attack: 0.0006, into });
};

/** A throat or a hinge: something rough goes through the shape of a mouth, and the mouth opens on the way. */
export const throat = (k: Kit, o: { at?: number; dur: number; attack: number; f: readonly number[]; by: number; mouth: readonly (readonly [f: number, to: number, q: number, gain: number])[]; shake: number; gain: number; into?: AudioNode }): void => {
  const { at = 0, dur } = o;
  // The grit makes everything equally loud, so the growing is done after it.
  const grown = k.gain(0, o.into);
  grown.gain.setValueAtTime(o.gain * 0.12, at);
  grown.gain.linearRampToValueAtTime(o.gain, at + o.attack);
  const rough = k.flicker(o.shake, 0.9, k.grit(2.2, grown));
  const open = k.gain(1, rough);
  const voice = k.ctx.createGain();
  for (const [f, to, q, gain] of o.mouth) {
    const shape = k.filter('bandpass', f, q, k.gain(gain, open));
    shape.frequency.setValueAtTime(f, at);
    shape.frequency.exponentialRampToValueAtTime(to, at + dur);
    voice.connect(shape);
  }
  for (const f of o.f) k.tone({ at, f, to: f * o.by, dur, attack: o.attack, gain: 0.5, type: 'sawtooth', into: voice });
};

/** Bubbles and drops: each rises a little in pitch, which is what makes it wet. */
const bubbles = (k: Kit, at: number, seconds: number, many: number, f: readonly [number, number], gain: number, into?: AudioNode): void =>
  k.play(k.specks(seconds, (t) => k.chance(many * (1.15 - t / seconds)), (t) => ({ f: k.from(...f), bend: k.from(1.2, 1.7), fall: k.from(0.007, 0.022), gain: gain * k.from(0.2, 1) * (1 - t / seconds), rough: 0.06 })), at, into);

/** Glass that is touched once: a clear tone with one thin one above it. */
const glass = (k: Kit, at: number, f: number, dur: number, gain: number, into?: AudioNode): void => {
  k.tone({ at, f, dur, gain, attack: 0.002, into });
  k.tone({ at, f: f * 2.76, dur: dur * 0.35, gain: gain * 0.22, attack: 0.001, into });
};
/** The notes of the night, D minor without its sad sixth. */
const [D5, F5, G5, A5, C6, D6, F6, A6] = [587.3, 698.5, 784, 880, 1046.5, 1174.7, 1396.9, 1760];
/** A stiff card goes over and is laid down. */
const card = (k: Kit): void => {
  k.hiss({ f: 1500, to: 3400, q: 0.9, dur: 0.12, gain: 0.5, attack: 0.05 });
  k.hiss({ at: 0.17, f: 900, q: 0.8, dur: 0.05, gain: 0.8, attack: 0.001 });
  k.tone({ at: 0.17, f: 190, to: 120, dur: 0.09, gain: 0.4 });
};

export const RECIPES: Record<EffectId, Recipe> = {
  /* ------------------------------------------------------------ about oneself */

  // The own heart. The deep half is felt; the one at 130 is there for speakers that have no deep half.
  pulse: {
    seconds: 0.5,
    loud: -27,
    draw(k) {
      for (const [at, by] of [[0, 1], [0.21, 0.62]] as const) {
        k.tone({ at, f: 76, to: 44, dur: 0.17, gain: 0.8 * by, attack: 0.012 });
        k.tone({ at, f: 142, to: 96, dur: 0.1, gain: 0.45 * by, attack: 0.008 });
        k.hiss({ at, f: 320, type: 'lowpass', dur: 0.05, gain: 0.12 * by, attack: 0.006 });
      }
    },
  },
  // The next blow is a sure one: two notes up, over before the blow is there.
  flow: {
    seconds: 0.45,
    loud: -25,
    draw(k) {
      k.hiss({ f: 1200, to: 4200, q: 1.4, dur: 0.12, gain: 0.16, attack: 0.05 });
      glass(k, 0.02, A5, 0.2, 0.36);
      glass(k, 0.085, D6, 0.34, 0.42);
      // The octave above: up there a fight has little to say, so the sign gets through it without being loud.
      k.tone({ at: 0.02, f: A5 * 2, dur: 0.16, gain: 0.3, attack: 0.002 });
      k.tone({ at: 0.085, f: D6 * 2, dur: 0.32, gain: 0.42, attack: 0.002 });
    },
  },
  findMagic: { seconds: 0.9, loud: -32, draw: (k) => glass(k, 0.02, A5, 0.8, 0.5) },
  findRare: {
    seconds: 1.4,
    loud: -29,
    draw(k) {
      glass(k, 0.02, D5, 1, 0.4);
      glass(k, 0.11, A5, 1.1, 0.42);
      glass(k, 0.2, D6, 1.1, 0.3);
    },
  },
  findBest: {
    seconds: 2.8,
    loud: -25,
    draw(k) {
      k.tone({ f: 73.4, dur: 2.2, gain: 0.5, attack: 0.02 });
      k.tone({ f: 146.8, dur: 2, gain: 0.4, attack: 0.03 });
      for (const [i, f] of [D5, F5, A5, D6, F6].entries()) glass(k, 0.08 + i * 0.12, f, 2.2 - i * 0.12, 0.4 - i * 0.03);
    },
  },

  /* ------------------------------------------------------------ cards of chaos: each of them is known by what comes after the paper */

  cardPlus: {
    seconds: 1,
    loud: -27,
    draw(k) {
      card(k);
      glass(k, 0.22, D5, 0.5, 0.36);
      glass(k, 0.34, A5, 0.6, 0.38);
    },
  },
  cardReverse: {
    seconds: 1.1,
    loud: -27,
    draw(k) {
      card(k);
      k.tone({ at: 0.2, f: A5, to: D5, dur: 0.34, gain: 0.32, attack: 0.03 });
      k.tone({ at: 0.5, f: D5, to: A5, dur: 0.42, gain: 0.32, attack: 0.05 });
    },
  },
  cardSkip: {
    seconds: 0.8,
    loud: -27,
    draw(k) {
      card(k);
      k.struck([D5 / 2, D5 / 2 * 1.5], { at: 0.24, dur: 0.12, gain: 0.5 });
      k.struck([D5 / 2, D5 / 2 * 1.5], { at: 0.42, dur: 0.12, gain: 0.5 });
    },
  },
  cardWild: {
    seconds: 1.4,
    loud: -26,
    draw(k) {
      card(k);
      for (const [i, f] of [D5, G5, C6, A6].entries()) glass(k, 0.2 + i * 0.075, f, 0.8 - i * 0.06, 0.36);
      k.hiss({ at: 0.2, f: 900, to: 5200, q: 1.2, dur: 0.6, gain: 0.14, attack: 0.3 });
    },
  },

  /* ------------------------------------------------------------ blows on the dead */

  hit: {
    seconds: 0.24,
    takes: 6,
    loud: -24,
    draw(k) {
      const p = k.from(0.82, 1.2);
      const near = k.filter('lowpass', 2900, 0.5);
      k.struck([292 * p, 655 * p, 1130 * p, 1710 * p], { dur: 0.085, gain: 0.42, into: near });
      k.cracks({ count: 5, gap: 0.014, f: [560 * p, 1650 * p], gain: 1.3, into: near });
      k.tone({ f: 176 * p, to: 84, dur: 0.11, gain: 0.6 });
    },
  },
  crit: {
    seconds: 0.5,
    takes: 3,
    loud: -20,
    draw(k) {
      const p = k.from(0.9, 1.1);
      const near = k.filter('lowpass', 3800, 0.5);
      k.tone({ f: 156 * p, to: 52, dur: 0.24, gain: 0.7 });
      k.cracks({ count: 9, gap: 0.017, f: [430 * p, 1500 * p], gain: 2.2, into: near });
      bone(k, 0.02, 380 * p, 0.6, near);
      // The edge of the iron rings on for a moment.
      iron(k, 0.006, 560 * p, 0.42, 0.42, near);
    },
  },
  kill: {
    seconds: 0.72,
    takes: 5,
    loud: -25,
    draw(k) {
      const near = k.filter('lowpass', 3400, 0.5);
      k.cracks({ count: 4, gap: 0.018, f: [560, 1500], gain: 1, into: near });
      let at = 0.03;
      const count = 8 + Math.floor(k.rnd() * 4);
      for (let i = 0; i < count; i++) {
        bone(k, at, k.from(330, 860) * (1 + i * 0.03), 0.62 * 0.86 ** i * k.from(0.7, 1.1), near);
        at += k.from(0.02, 0.085);
      }
      k.tone({ at: 0.09, f: 122, to: 70, dur: 0.13, gain: 0.5 });
    },
  },
  // A wraith has no bones. It is let out like a breath.
  shade: {
    seconds: 1,
    takes: 2,
    loud: -27,
    draw(k) {
      const p = k.from(0.9, 1.12);
      k.hiss({ f: 640 * p, to: 230, q: 4, dur: 0.9, attack: 0.07, gain: 1 });
      k.hiss({ f: 1250 * p, to: 520, q: 5, dur: 0.7, attack: 0.09, gain: 0.5 });
      for (const r of [1, 1.06, 1.5]) k.tone({ f: 392 * r * p, to: 165 * r, dur: 0.85, attack: 0.06, gain: 0.16, into: k.flicker(14, 0.7) });
    },
  },
  plate: {
    seconds: 1.5,
    takes: 2,
    loud: -19,
    draw(k) {
      const near = k.filter('lowpass', 3000, 0.5);
      near.connect(k.vault(1.1, 1300, 0.35));
      k.tone({ f: 112, to: 44, dur: 0.42, gain: 0.9 });
      k.hiss({ f: 460, to: 110, type: 'lowpass', dur: 0.24, gain: 0.8 });
      for (const [at, f, g] of [[0, 205, 0.42], [0.15, 262, 0.34], [0.27, 338, 0.26], [0.49, 231, 0.24], [0.56, 402, 0.12]] as const) {
        iron(k, at + k.rnd() * 0.02, f * k.from(0.95, 1.05), 0.5, g, near);
        k.hiss({ at, f: 900, q: 0.8, dur: 0.03, gain: g, into: near });
      }
      for (let i = 0; i < 6; i++) bone(k, k.from(0.2, 0.75), k.from(300, 640), 0.18, near);
    },
  },

  /* ------------------------------------------------------------ weapons */

  maul: {
    seconds: 0.55,
    takes: 3,
    loud: -25,
    draw(k) {
      const p = k.from(0.9, 1.12);
      k.hiss({ f: 130 * p, via: 480 * p, to: 210, q: 1.1, dur: 0.27, attack: 0.11, gain: 1.5 });
      k.tone({ at: 0.13, f: 112 * p, to: 48, dur: 0.24, gain: 0.55 });
      k.tone({ at: 0.13, f: 215 * p, to: 120, dur: 0.14, gain: 0.35 });
      k.hiss({ at: 0.13, f: 560, to: 160, type: 'lowpass', dur: 0.15, gain: 0.9 });
    },
  },
  flare: {
    seconds: 0.55,
    takes: 3,
    loud: -28,
    draw(k) {
      const p = k.from(0.88, 1.15);
      blaze(k, { dur: 0.46, attack: 0.055, f: 220 * p, via: 1050 * p, to: 260, gain: 0.8 });
      k.tone({ f: 158 * p, to: 92, dur: 0.24, attack: 0.03, gain: 0.2 });
      sparks(k, 0.08, 0.36, 4, 0.5);
    },
  },
  bow: {
    seconds: 0.36,
    takes: 4,
    loud: -28,
    draw(k) {
      const p = k.from(0.92, 1.1);
      const wood = k.filter('peaking', 430, 1.4, k.filter('lowpass', 2100, 0.5));
      wood.gain.value = 6;
      k.play(pluck(131 * p, 0.2, k.ctx.sampleRate, k.rnd, { ring: 0.93, soft: 0.45 }), 0, k.gain(0.9, wood));
      k.hiss({ f: 540, q: 1, dur: 0.02, gain: 0.5 });
      k.hiss({ at: 0.012, f: 800 * p, via: 1700 * p, to: 950, q: 1.4, dur: 0.2, attack: 0.04, gain: 0.32 });
    },
  },
  shimmer: {
    seconds: 0.95,
    takes: 3,
    loud: -30,
    draw(k, take) {
      const f = [587.3, 523.3, 698.5][take]!;
      for (const [r, g] of [[0.5, 0.34], [1, 0.3], [1.004, 0.24], [1.5, 0.2], [2, 0.07]] as const) k.tone({ f: f * r, dur: k.from(0.6, 0.85), at: r * 0.03, attack: 0.12, gain: g });
      k.hiss({ f: 1500, to: 2000, q: 3, dur: 0.6, attack: 0.2, gain: 0.12 });
    },
  },

  /* ------------------------------------------------------------ skills */

  slam: {
    seconds: 1.19,
    loud: -15,
    draw(k) {
      const near = k.filter('lowpass', 3000, 0.5);
      near.connect(k.vault(0.8, 900, 0.3));
      const heavy = k.grit(1.8);
      k.tone({ f: 96, to: 33, dur: 0.95, gain: 0.6, into: heavy });
      k.tone({ f: 224, to: 88, dur: 0.42, gain: 0.6, into: heavy });
      k.hiss({ f: 1200, to: 120, type: 'lowpass', dur: 0.7, gain: 1.5, into: near });
      k.cracks({ count: 7, gap: 0.021, f: [380, 1300], gain: 1.1, into: near });
      iron(k, 0, 236, 0.55, 0.16, near);
      // Stones that were thrown up come down again.
      for (let i = 0; i < 15; i++) {
        const at = k.from(0.16, 0.95);
        k.struck([k.from(210, 620), k.from(640, 1300)], { at, dur: 0.05, gain: 0.3 * (1.1 - at), into: near });
        k.hiss({ at, f: k.from(500, 1400), q: 1.2, dur: 0.02, gain: 0.32 * (1.1 - at), into: near });
      }
    },
  },
  ring: {
    seconds: 1.19,
    loud: -17,
    draw(k) {
      blaze(k, { dur: 1.12, attack: 0.2, f: 150, via: 1500, to: 190, gain: 1.1 });
      k.tone({ at: 0.1, f: 58, to: 82, dur: 0.95, attack: 0.16, gain: 0.55 });
      k.hiss({ at: 0.18, f: 300, to: 90, type: 'lowpass', dur: 0.4, attack: 0.02, gain: 0.8 });
      for (const f of [146.8, 220, 311.1]) k.tone({ at: 0.1, f, dur: 0.95, attack: 0.2, gain: 0.07, type: 'sawtooth', into: k.filter('lowpass', 700) });
      sparks(k, 0.2, 1, 16, 0.7);
    },
  },
  rain: {
    seconds: 1.19,
    loud: -20,
    draw(k) {
      const near = k.filter('lowpass', 3000, 0.5);
      // Many strings let go one after the other,
      for (let i = 0; i < 5; i++) k.play(pluck(k.from(118, 176), 0.24, k.ctx.sampleRate, k.rnd, { ring: 0.94, soft: 0.5 }), i * 0.017, k.gain(0.5, near));
      k.hiss({ at: 0.03, f: 500, via: 1500, to: 1900, q: 0.8, dur: 0.42, attack: 0.16, gain: 0.5, into: near });
      // and what goes up comes down all around.
      for (let i = 0; i < 15; i++) {
        const at = 0.26 + i * 0.052 + k.rnd() * 0.03;
        k.hiss({ at: at - 0.1, f: 1450 * k.from(0.85, 1.2), to: 760, q: 4, dur: 0.13, attack: 0.07, gain: 0.5, into: near });
        k.struck([k.from(260, 430), k.from(620, 980)], { at, dur: 0.05, gain: 0.34, into: near });
        k.hiss({ at, f: 700, q: 0.8, dur: 0.018, gain: 0.4, into: near });
      }
    },
  },
  bless: {
    seconds: 1.19,
    loud: -19,
    draw(k) {
      const near = k.gain(1);
      near.connect(k.vault(0.9, 2000, 0.4));
      const warm = k.filter('lowpass', 1500, 0.5, near);
      for (const [f, at] of [[146.8, 0], [220, 0.03], [293.7, 0.07], [370, 0.11], [440, 0.16]] as const) {
        for (const c of [0.997, 1.004]) k.tone({ f: f * c, at, dur: 1.15 - at, attack: 0.16, gain: 0.16, type: 'triangle', into: warm });
      }
      k.struck([587.3, 1174.7, 1621], { at: 0.12, dur: 1, gain: 0.2, into: near });
      k.struck([880, 1760], { at: 0.24, dur: 0.8, gain: 0.1, into: near });
      k.hiss({ f: 300, via: 1200, to: 1700, q: 1, dur: 0.9, attack: 0.3, gain: 0.24, into: near });
    },
  },

  /* ------------------------------------------------------------ the hero */

  hurt: {
    seconds: 0.34,
    takes: 4,
    loud: -18.5,
    draw(k) {
      const p = k.from(0.9, 1.12);
      k.tone({ f: 132 * p, to: 62, dur: 0.22, attack: 0.006, gain: 0.6 });
      k.tone({ f: 236 * p, to: 138, dur: 0.17, attack: 0.006, gain: 0.55 });
      k.hiss({ f: 460, to: 170, type: 'lowpass', dur: 0.2, attack: 0.006, gain: 1.1 });
      // Leather takes part of the blow, and the breath goes out.
      k.hiss({ at: 0.01, f: 390 * p, q: 1.8, dur: 0.1, gain: 1, attack: 0.008 });
      k.hiss({ at: 0.07, f: 560 * p, to: 340, q: 2.4, dur: 0.2, attack: 0.05, gain: 0.3 });
    },
  },
  down: {
    seconds: 1.5,
    loud: -16,
    draw(k) {
      const far = k.gain(1);
      far.connect(k.vault(1.3, 900, 0.4));
      k.tone({ f: 118, to: 46, dur: 0.4, gain: 0.8 });
      k.hiss({ f: 500, to: 120, type: 'lowpass', dur: 0.24, gain: 0.7 });
      for (const [f, to] of [[293.7, 146.8], [311.1, 155.6], [220, 109]] as const) k.tone({ at: 0.06, f, to, dur: 1.3, attack: 0.05, gain: 0.2, type: 'triangle', into: far });
      // The last air goes out of the flame.
      k.hiss({ at: 0.12, f: 900, to: 170, q: 0.8, dur: 1.1, attack: 0.1, gain: 0.5, into: k.flicker(18, 0.9, far) });
    },
  },
  rise: {
    seconds: 1.45,
    loud: -18.5,
    draw(k) {
      const far = k.gain(1);
      far.connect(k.vault(1.1, 1500, 0.4));
      blaze(k, { dur: 1, attack: 0.32, f: 170, via: 1300, to: 420, gain: 0.7, into: far });
      for (const [f, at] of [[146.8, 0.14], [220, 0.26], [293.7, 0.38], [349.2, 0.38]] as const) k.tone({ at, f: f * 0.985, to: f, dur: 1.3 - at, attack: 0.09, gain: 0.26, type: 'triangle', into: far });
      sparks(k, 0.3, 0.9, 7, 0.4);
    },
  },
  heal: {
    seconds: 0.95,
    loud: -28,
    draw(k) {
      for (const [f, at] of [[293.7, 0], [349.2, 0.09], [440, 0.18]] as const) k.tone({ at, f, dur: 0.7, attack: 0.09, gain: 0.3 });
      k.hiss({ f: 420, via: 900, to: 700, q: 1.2, dur: 0.7, attack: 0.2, gain: 0.2 });
    },
  },

  /* ------------------------------------------------------------ what lies on the ground */

  soul: {
    seconds: 0.2,
    takes: 3,
    loud: -30,
    draw(k, take) {
      const f = 523.3 * [1, 1.003, 0.997][take]!;
      for (const [r, g, d] of [[1, 0.6, 0.17], [2.02, 0.16, 0.09], [2.76, 0.13, 0.06]] as const) k.tone({ f: f * r, dur: d, gain: g, attack: 0.0025 });
      k.hiss({ f: 1500, q: 2, dur: 0.01, gain: 0.12 });
    },
  },
  ember: {
    seconds: 0.8,
    loud: -22,
    draw(k) {
      blaze(k, { dur: 0.6, attack: 0.09, f: 220, via: 1200, to: 280, gain: 0.7 });
      k.tone({ at: 0.03, f: 220, dur: 0.6, attack: 0.05, gain: 0.3, type: 'triangle' });
      k.tone({ at: 0.09, f: 329.6, dur: 0.6, attack: 0.05, gain: 0.22, type: 'triangle' });
      sparks(k, 0.05, 0.4, 9, 0.7);
    },
  },
  heart: {
    seconds: 1,
    loud: -20,
    draw(k) {
      for (const [at, g] of [[0, 0.8], [0.19, 0.6]] as const) {
        k.tone({ at, f: 118, to: 62, dur: 0.17, attack: 0.008, gain: g });
        k.hiss({ at, f: 300, to: 130, type: 'lowpass', dur: 0.08, attack: 0.006, gain: g * 0.6 });
      }
      for (const f of [261.6, 329.6, 392]) k.tone({ at: 0.2, f, dur: 0.75, attack: 0.09, gain: 0.17, type: 'triangle' });
    },
  },
  lure: {
    seconds: 1.15,
    loud: -22,
    draw(k) {
      k.hiss({ f: 220, via: 1150, to: 560, q: 1.8, dur: 1, attack: 0.62, gain: 0.9 });
      [0, 3, 7, 10, 12].forEach((s, i) => k.struck([523.3, 1057, 1444].map((f) => f * 2 ** (s / 12)), { at: 0.22 + i * 0.09, dur: 0.24, gain: 0.05 + i * 0.022 }));
    },
  },
  burst: {
    seconds: 0.95,
    takes: 3,
    loud: -22,
    draw(k) {
      const p = k.from(0.9, 1.12);
      const heavy = k.grit(2);
      k.tone({ f: 124 * p, to: 41, dur: 0.42, gain: 0.5, into: heavy });
      k.tone({ f: 260 * p, to: 110, dur: 0.24, gain: 0.35, into: heavy });
      k.hiss({ f: 1600 * p, to: 170, type: 'lowpass', dur: 0.6, attack: 0.006, gain: 1.3, into: heavy });
      k.hiss({ at: 0.05, f: 700 * p, to: 260, q: 0.7, dur: 0.75, attack: 0.05, gain: 0.5, into: k.flicker(24, 0.9) });
      sparks(k, 0.08, 0.7, 8, 0.45);
    },
  },

  /* ------------------------------------------------------------ the night */

  kindle: {
    seconds: 2.4,
    loud: -18.5,
    draw(k) {
      const far = k.gain(1);
      far.connect(k.vault(1.8, 1600, 0.4));
      blaze(k, { dur: 1.7, attack: 0.34, f: 150, via: 1350, to: 300, gain: 0.9, into: far });
      k.hiss({ at: 0.28, f: 420, to: 90, type: 'lowpass', dur: 0.4, attack: 0.02, gain: 0.8 });
      // Light over the dark ground note: B flat major with its seventh.
      const warm = k.filter('lowpass', 1300, 0.5, far);
      [116.5, 174.6, 233.1, 293.7, 440].forEach((f, i) => k.tone({ at: 0.3 + i * 0.05, f, dur: 1.9 - i * 0.05, attack: 0.16, gain: 0.2, type: 'triangle', into: warm }));
      sparks(k, 0.3, 1.5, 15, 0.45);
    },
  },
  snuff: {
    seconds: 1.8,
    loud: -17,
    draw(k) {
      const far = k.gain(1);
      far.connect(k.vault(1.4, 1000, 0.4));
      k.hiss({ f: 1500, to: 110, type: 'lowpass', dur: 0.95, attack: 0.05, gain: 1, into: far });
      k.tone({ f: 164.8, to: 73.4, dur: 1.2, attack: 0.03, gain: 0.34, type: 'triangle', into: far });
      k.tone({ f: 174.6, to: 73.4, dur: 1.2, attack: 0.03, gain: 0.3, type: 'triangle', into: far });
      // Wet embers.
      k.hiss({ at: 0.25, f: 1700, to: 900, q: 1.1, dur: 1.2, attack: 0.12, gain: 0.16, into: k.flicker(40, 0.9) });
    },
  },
  // The first notes of the theme and home, on small old bells.
  level: {
    seconds: 2.1,
    loud: -18.5,
    draw(k) {
      const near = k.filter('lowpass', 3400, 0.5);
      near.connect(k.vault(1.6, 2000, 0.4));
      ([[293.7, 0], [440, 0.13], [466.2, 0.26], [440, 0.39], [587.3, 0.54]] as const).forEach(([f, at], i) => {
        k.struck([f, f * 2, f * 2.76, f * 4.1], { at, dur: i === 4 ? 1.7 : 0.9, gain: i === 4 ? 0.42 : 0.34, into: near });
        k.tone({ at, f: f / 2, dur: 0.6, attack: 0.01, gain: 0.2, type: 'triangle', into: near });
      });
    },
  },
  take: {
    seconds: 0.95,
    loud: -21,
    draw(k) {
      // A stone falls into its place, and what is written on it wakes up.
      k.tone({ f: 164, to: 88, dur: 0.12, gain: 0.7 });
      k.struck([356, 742, 1190], { dur: 0.05, gain: 0.4 });
      k.hiss({ f: 640, to: 300, q: 0.7, dur: 0.07, gain: 0.7 });
      for (const [f, at] of [[220, 0.05], [293.7, 0.1]] as const) k.play(pluck(f, 0.85, k.ctx.sampleRate, k.rnd, { ring: 0.99, soft: 0.7 }), at, k.gain(0.75, k.filter('lowpass', 1900, 0.5)));
    },
  },
  // Somebody blows a horn behind the walls. Two notes, a half tone apart.
  horn: {
    seconds: 3.4,
    loud: -17,
    draw(k) {
      const far = k.filter('lowpass', 1000, 0.5, k.gain(0.7));
      far.connect(k.vault(2.6, 900, 0.8));
      for (const [f, at, dur] of [[73.4, 0, 1.35], [77.8, 1.05, 1.9]] as const) {
        const swell = k.ctx.createBiquadFilter();
        swell.type = 'lowpass';
        swell.Q.value = 1.4;
        swell.frequency.setValueAtTime(170, at);
        swell.frequency.linearRampToValueAtTime(720, at + dur * 0.45);
        swell.frequency.linearRampToValueAtTime(200, at + dur);
        swell.connect(far);
        for (const [r, g] of [[1, 0.3], [1.006, 0.26], [2, 0.24], [2.99, 0.12]] as const) k.tone({ at, f: f * r * 0.965, to: f * r, dur: dur * 1.25, attack: dur * 0.34, gain: g, type: 'sawtooth', into: swell });
        k.hiss({ at, f: f * 5, q: 2, dur, attack: dur * 0.4, gain: 0.2, into: far });
      }
    },
  },
  // It does not jump at anybody: it comes up from below and passes over.
  roar: {
    seconds: 3.6,
    loud: -14,
    draw(k) {
      const far = k.gain(0.8);
      far.connect(k.vault(2.4, 1000, 0.55));
      const throat = k.grit(2.4, far);
      const mouth = k.ctx.createGain();
      for (const [q, gain, path] of [[2.4, 1.3, [190, 430, 170]], [3.4, 0.9, [420, 860, 330]], [4, 0.3, [1100, 1700, 800]]] as const) {
        const f = k.filter('bandpass', path[0], q, k.gain(gain, throat));
        f.frequency.setValueAtTime(path[0], 0);
        f.frequency.linearRampToValueAtTime(path[1], 0.95);
        f.frequency.exponentialRampToValueAtTime(path[2], 3);
        mouth.connect(f);
      }
      const growl = k.flicker(46, 0.95, mouth);
      for (const [f, to] of [[52, 36], [55.4, 38.5], [78, 53], [110, 71]] as const) k.tone({ f, to, dur: 3.2, attack: 0.55, gain: 0.34, type: 'sawtooth', into: growl });
      k.hiss({ f: 340, via: 900, to: 220, q: 0.5, dur: 3, attack: 0.7, gain: 1.1, into: growl });
      k.tone({ f: 47, to: 34, dur: 3.1, attack: 0.5, gain: 0.5 });
    },
  },
  dawn: {
    seconds: 3.2,
    loud: -17,
    draw(k) {
      const near = k.filter('lowpass', 2800, 0.5);
      near.connect(k.vault(2.4, 2000, 0.5));
      [293.7, 370, 440, 587.3].forEach((f, i) => k.struck([f, f * 2, f * 2.76], { at: i * 0.2, dur: 2.1, gain: 0.26, into: near }));
      for (const f of [73.4, 146.8, 220, 370]) k.tone({ f, dur: 2.9, attack: 0.7, gain: 0.2, type: 'triangle', into: near });
      k.hiss({ f: 260, via: 1100, to: 800, q: 0.8, dur: 2.4, attack: 0.9, gain: 0.2, into: near });
    },
  },
  dusk: {
    seconds: 3.6,
    loud: -16,
    draw(k) {
      const near = k.filter('lowpass', 1300, 0.5);
      near.connect(k.vault(2.8, 900, 0.5));
      // A cracked gong, and the pitch sinks with it.
      for (const [r, g, d] of [[1, 0.5, 3.4], [1.02, 0.3, 3.2], [1.48, 0.3, 2.6], [2.13, 0.26, 2], [2.94, 0.16, 1.4], [3.71, 0.1, 1]] as const) k.tone({ f: 82 * r, to: 73.4 * r, dur: d, attack: 0.02, gain: g, into: near });
      k.hiss({ f: 420, to: 90, type: 'lowpass', dur: 0.7, attack: 0.012, gain: 0.7, into: near });
      k.hiss({ at: 0.5, f: 520, to: 170, q: 1, dur: 2.4, attack: 0.6, gain: 0.22, into: near });
    },
  },

  /* ------------------------------------------------------------ warnings, and what breaks */

  // A blow is being raised. It grows until the very end, and its edge says from which side it will come.
  windup: {
    seconds: 0.76,
    loud: -23,
    draw(k) {
      throat(k, { dur: 0.73, attack: 0.62, f: [66, 69.5, 99], by: 1.5, mouth: [[260, 470, 2.4, 0.8], [620, 1150, 3, 1.1]], shake: 42, gain: 0.8 });
      k.hiss({ f: 900, to: 1750, q: 2.6, dur: 0.73, attack: 0.64, gain: 1.2, into: k.flicker(60, 0.7) });
      k.tone({ f: 88, to: 132, dur: 0.72, attack: 0.6, gain: 0.16 });
    },
  },
  windupBig: {
    seconds: 1.2,
    loud: -19.5,
    draw(k) {
      const far = k.gain(1);
      far.connect(k.vault(0.7, 1100, 0.3));
      throat(k, { dur: 1.13, attack: 0.98, f: [43, 45.4, 65, 87], by: 1.6, mouth: [[190, 400, 2.2, 1], [460, 940, 3, 1], [1000, 1600, 3, 0.4]], shake: 34, gain: 0.9, into: far });
      k.hiss({ f: 640, to: 1350, q: 2.4, dur: 1.13, attack: 1, gain: 1.1, into: k.flicker(48, 0.8, far) });
      k.tone({ f: 58, to: 104, dur: 1.12, attack: 0.95, gain: 0.26, into: far });
    },
  },
  // A foe that was filled up to the brim gives way: weight first, then stone and iron that break.
  burstChain: {
    seconds: 0.95,
    loud: -17,
    draw(k) {
      const near = k.filter('lowpass', 2800, 0.5);
      near.connect(k.vault(0.5, 1000, 0.3));
      const heavy = k.grit(1.7);
      k.tone({ f: 118, to: 46, dur: 0.4, attack: 0.005, gain: 0.55, into: heavy });
      k.tone({ f: 236, to: 104, dur: 0.24, attack: 0.004, gain: 0.45, into: heavy });
      k.hiss({ f: 900, to: 140, type: 'lowpass', dur: 0.32, attack: 0.005, gain: 0.8, into: near });
      k.cracks({ at: 0.012, count: 11, gap: 0.019, f: [420, 1500], gain: 2.4, into: near });
      iron(k, 0.02, 312, 0.42, 0.34, near);
      iron(k, 0.075, 203, 0.34, 0.24, near);
      for (let i = 0; i < 7; i++) k.struck([k.from(240, 560), k.from(640, 1150)], { at: k.from(0.16, 0.62), dur: 0.05, gain: 0.16, into: near });
    },
  },
  // What held a master upright breaks deep inside, and a plate comes down after it.
  breakdown: {
    seconds: 1.7,
    loud: -15.5,
    draw(k) {
      const near = k.filter('lowpass', 2600, 0.5);
      near.connect(k.vault(1.2, 1000, 0.4));
      const heavy = k.grit(1.6);
      k.tone({ f: 142, to: 49, dur: 0.5, attack: 0.005, gain: 0.6, into: heavy });
      k.tone({ f: 268, to: 122, dur: 0.2, gain: 0.5, into: heavy });
      k.cracks({ count: 6, gap: 0.034, f: [260, 900], gain: 2.6, into: near });
      k.hiss({ at: 0.03, f: 700, to: 130, type: 'lowpass', dur: 0.4, attack: 0.01, gain: 0.8, into: near });
      for (const [at, f, g] of [[0.4, 158, 0.5], [0.61, 214, 0.36], [0.75, 176, 0.24], [0.84, 247, 0.14]] as const) {
        iron(k, at, f, 0.62, g, near);
        k.tone({ at, f: 128, to: 74, dur: 0.12, gain: g, into: near });
        k.hiss({ at, f: 760, q: 0.8, dur: 0.035, gain: g * 1.4, into: near });
      }
    },
  },

  /* ------------------------------------------------------------ what the elements do to each other */

  splash: {
    seconds: 0.62,
    takes: 3,
    loud: -28,
    draw(k) {
      const p = k.from(0.86, 1.16);
      const near = k.filter('lowpass', 2700, 0.5);
      k.tone({ f: 214 * p, to: 118, dur: 0.11, attack: 0.008, gain: 0.45 });
      k.hiss({ f: 760 * p, to: 260, type: 'lowpass', dur: 0.15, attack: 0.008, gain: 0.75, into: near });
      // The water that was pushed away falls back.
      k.hiss({ at: 0.03, f: 1250 * p, to: 640, q: 0.8, dur: 0.38, attack: 0.05, gain: 0.34, into: k.flicker(40, 0.8, near) });
      bubbles(k, 0.05, 0.45, 60, [380 * p, 1250 * p], 0.3, near);
    },
  },
  freeze: {
    seconds: 1,
    loud: -25,
    draw(k) {
      const near = k.filter('lowpass', 2600, 0.5);
      near.connect(k.vault(0.6, 1800, 0.25));
      // It runs over the water, closer and closer together, and then it stands.
      k.play(k.specks(0.6, (t) => k.chance(26 + 170 * t), (t) => ({ f: k.from(520, 1000) * (1 + t), fall: k.from(0.003, 0.009), gain: 0.16 + 0.5 * t, rough: 0.35 })), 0, near);
      k.hiss({ f: 330, to: 820, q: 3, dur: 0.62, attack: 0.45, gain: 0.5, into: k.flicker(44, 0.9, near) });
      k.struck([392, 831, 1290, 1720], { at: 0.6, dur: 0.34, gain: 0.34, into: near });
      k.tone({ at: 0.6, f: 148, to: 84, dur: 0.14, gain: 0.5 });
      k.hiss({ at: 0.6, f: 800, q: 0.8, dur: 0.03, gain: 0.6, into: near });
    },
  },
  arcs: {
    seconds: 0.95,
    loud: -25,
    draw(k) {
      const near = k.filter('lowpass', 2500, 0.5);
      // Three runs, one after the other, each a rough hum that is torn to pieces.
      for (const [at, dur, f] of [[0, 0.32, 1], [0.21, 0.3, 1.26], [0.44, 0.42, 0.84]] as const) {
        const torn = k.flicker(54, 1, k.grit(3, k.gain(0.5, near)));
        k.tone({ at, f: 98 * f, to: 82 * f, dur, attack: 0.02, gain: 0.4, type: 'sawtooth', into: k.filter('bandpass', 880 * f, 1.2, torn) });
        k.hiss({ at, f: 1500 * f, to: 760 * f, q: 1.6, dur, attack: 0.012, gain: 0.7, into: torn });
      }
      bubbles(k, 0.1, 0.8, 34, [260, 800], 0.4, near);
      k.tone({ f: 132, to: 74, dur: 0.3, attack: 0.01, gain: 0.3 });
    },
  },
  steam: {
    seconds: 1.8,
    loud: -26,
    draw(k) {
      const near = k.filter('lowpass', 3000, 0.5);
      k.hiss({ f: 620, via: 1500, to: 760, q: 0.7, dur: 1.7, attack: 0.13, gain: 0.8, into: k.flicker(11, 0.5, near) });
      k.hiss({ f: 260, via: 420, to: 180, type: 'lowpass', dur: 1.3, attack: 0.1, gain: 0.7, into: near });
      bubbles(k, 0, 0.6, 40, [180, 520], 0.5, near);
    },
  },
  // Oil or dry brush: the air is pulled in, and then the flame lies down over it. No bang.
  whoomp: {
    seconds: 1.15,
    loud: -19,
    draw(k) {
      blaze(k, { dur: 1.05, attack: 0.14, f: 150, via: 1050, to: 200, gain: 1.5 });
      k.tone({ f: 66, to: 92, dur: 0.6, attack: 0.13, gain: 0.3 });
      k.tone({ at: 0.03, f: 172, to: 128, dur: 0.42, attack: 0.1, gain: 0.34 });
      sparks(k, 0.16, 0.95, 12, 0.5);
    },
  },
  // Two beams have crossed. Everything around is pulled in for 1.4 s.
  vortex: {
    seconds: 1.5,
    loud: -19.5,
    draw(k) {
      const turning = k.gain(0.72);
      const wheel = k.ctx.createOscillator();
      wheel.frequency.setValueAtTime(2.4, 0);
      wheel.frequency.exponentialRampToValueAtTime(9, 1.4);
      wheel.connect(k.gain(0.26, turning.gain));
      wheel.start();
      k.hiss({ f: 170, via: 760, q: 1.1, dur: 1.47, attack: 1.38, gain: 2.2, into: turning });
      k.hiss({ f: 420, via: 1500, q: 1.6, dur: 1.47, attack: 1.38, gain: 0.7, into: turning });
      k.tone({ f: 58, to: 98, dur: 1.46, attack: 1.36, gain: 0.26 });
      for (const f of [87, 116.5]) k.tone({ f, to: f * 1.3, dur: 1.46, attack: 1.36, gain: 0.16, type: 'triangle', into: turning });
      k.play(k.specks(1.36, (t) => k.chance(4 + 30 * t), () => ({ f: k.from(260, 900), fall: k.from(0.005, 0.014), gain: k.from(0.1, 0.4), rough: 0.5 })), 0);
    },
  },
  collapse: {
    seconds: 1.3,
    loud: -16,
    draw(k) {
      const near = k.filter('lowpass', 2300, 0.5);
      near.connect(k.vault(0.9, 900, 0.35));
      const heavy = k.grit(1.6);
      // The last breath in, and then it falls together.
      k.hiss({ f: 360, via: 1100, q: 1.2, dur: 0.1, attack: 0.085, gain: 0.7, into: near });
      k.tone({ at: 0.09, f: 104, to: 38, dur: 0.7, attack: 0.012, gain: 0.6, into: heavy });
      k.tone({ at: 0.09, f: 198, to: 84, dur: 0.36, attack: 0.01, gain: 0.5, into: heavy });
      k.hiss({ at: 0.09, f: 820, to: 110, type: 'lowpass', dur: 0.5, attack: 0.014, gain: 1, into: near });
      for (let i = 0; i < 13; i++) {
        const at = k.from(0.2, 0.9);
        k.struck([k.from(200, 520), k.from(560, 1050)], { at, dur: 0.06, gain: 0.3 * (1.1 - at), into: near });
      }
    },
  },

  /* ------------------------------------------------------------ those who came later */

  stone: {
    seconds: 0.42,
    takes: 3,
    loud: -26,
    draw(k) {
      const p = k.from(0.9, 1.12);
      k.tone({ f: 96 * p, to: 158 * p, dur: 0.26, attack: 0.09, gain: 0.26 });
      k.tone({ f: 188 * p, to: 290 * p, dur: 0.22, attack: 0.09, gain: 0.16 });
      k.hiss({ f: 230 * p, via: 640 * p, to: 330, q: 1.2, dur: 0.34, attack: 0.09, gain: 1.4 });
      // It scrapes free of the ground.
      for (let i = 0; i < 4; i++) k.struck([k.from(250, 420) * p, k.from(560, 900) * p], { at: i * 0.018 + k.rnd() * 0.01, dur: 0.05, gain: 0.3 });
      k.hiss({ f: 520, to: 280, q: 0.8, dur: 0.07, gain: 0.4 });
    },
  },
  well: {
    seconds: 1.3,
    loud: -20.5,
    draw(k) {
      k.tone({ f: 146, to: 62, dur: 1.2, attack: 0.5, gain: 0.34 });
      k.tone({ f: 292, to: 124, dur: 1.15, attack: 0.55, gain: 0.36, type: 'triangle', into: k.filter('lowpass', 900) });
      k.hiss({ f: 760, via: 420, to: 150, type: 'lowpass', dur: 1.2, attack: 0.62, gain: 1.3, into: k.flicker(16, 0.6) });
      // Gravel is pressed to the ground.
      k.play(k.specks(1, (t) => k.chance(12 + 40 * t), () => ({ f: k.from(300, 1000), fall: k.from(0.004, 0.01), gain: k.from(0.1, 0.45), rough: 0.6 })), 0.05, k.filter('lowpass', 1800));
    },
  },
  hurl: {
    seconds: 0.62,
    loud: -20.5,
    draw(k) {
      k.hiss({ f: 120, via: 560, to: 180, q: 0.9, dur: 0.5, attack: 0.15, gain: 1.6 });
      k.tone({ f: 78, to: 128, dur: 0.42, attack: 0.14, gain: 0.34 });
      k.tone({ f: 162, to: 246, dur: 0.3, attack: 0.13, gain: 0.3 });
      k.struck([176, 390, 640], { dur: 0.09, gain: 0.36 });
      k.hiss({ f: 640, to: 300, q: 0.8, dur: 0.08, gain: 0.6 });
    },
  },
  scythe: {
    seconds: 0.62,
    takes: 3,
    loud: -26,
    draw(k) {
      const p = k.from(0.88, 1.14);
      k.hiss({ f: 260 * p, via: 1150 * p, to: 380 * p, q: 1.9, dur: 0.52, attack: 0.21, gain: 1 });
      k.hiss({ f: 190 * p, via: 420 * p, to: 200 * p, q: 0.9, dur: 0.46, attack: 0.19, gain: 0.8 });
      // So long a blade sings a little.
      for (const [f, g] of [[523, 0.07], [782, 0.05], [1290, 0.03]] as const) k.tone({ f: f * p * 1.02, to: f * p * 0.97, dur: 0.56, attack: 0.2, gain: g });
    },
  },
  rage: {
    seconds: 1.6,
    loud: -16.5,
    draw(k) {
      const far = k.gain(1);
      far.connect(k.vault(0.9, 1200, 0.3));
      blaze(k, { dur: 1.45, attack: 0.3, f: 170, via: 1350, to: 260, gain: 1.2, into: far });
      throat(k, { at: 0.05, dur: 1.25, attack: 0.34, f: [73.4, 77, 110], by: 0.86, mouth: [[430, 560, 2.6, 1], [860, 1050, 3.2, 0.7]], shake: 38, gain: 0.55, into: far });
      k.tone({ f: 73.4, to: 98, dur: 1.2, attack: 0.28, gain: 0.34 });
      k.hiss({ at: 0.27, f: 380, to: 95, type: 'lowpass', dur: 0.4, attack: 0.02, gain: 0.7 });
      sparks(k, 0.26, 1.35, 18, 0.6, far);
    },
  },
  guardSet: {
    seconds: 0.72,
    loud: -23,
    draw(k) {
      const near = k.filter('lowpass', 2600, 0.5);
      // Three legs come out one after the other, a pawl runs over its wheel, and it stands.
      for (const [at, f, g] of [[0, 372, 0.26], [0.09, 331, 0.24], [0.19, 298, 0.28]] as const) {
        iron(k, at, f, 0.16, g, near);
        k.hiss({ at, f: 720, q: 0.9, dur: 0.02, gain: g * 1.6, into: near });
      }
      for (let i = 0; i < 5; i++) k.struck([540 + i * 22, 1130 + i * 40], { at: 0.27 + i * 0.032, dur: 0.03, gain: 0.2, into: near });
      k.tone({ at: 0.45, f: 138, to: 82, dur: 0.13, gain: 0.6 });
      iron(k, 0.45, 247, 0.34, 0.36, near);
    },
  },
  guardShot: {
    seconds: 0.26,
    takes: 2,
    loud: -30,
    draw(k) {
      const p = k.from(0.94, 1.07);
      const near = k.filter('lowpass', 2100, 0.5);
      // A small spring lets go. The string is short, so it is higher than a bow.
      k.play(pluck(208 * p, 0.13, k.ctx.sampleRate, k.rnd, { ring: 0.9, soft: 0.5 }), 0, k.gain(0.8, near));
      k.struck([446 * p, 930 * p], { dur: 0.04, gain: 0.24, into: near });
      k.hiss({ at: 0.012, f: 900 * p, via: 1400 * p, to: 800, q: 1.6, dur: 0.14, attack: 0.025, gain: 0.26, into: near });
    },
  },
  snare: {
    seconds: 0.6,
    loud: -21,
    draw(k) {
      const near = k.filter('lowpass', 2700, 0.5);
      // Two jaws, hardly apart, and the spring shivers after them.
      for (const [at, f] of [[0, 268], [0.016, 351]] as const) {
        iron(k, at, f, 0.26, 0.42, near);
        k.hiss({ at, f: 780, q: 0.9, dur: 0.02, gain: 0.7, into: near });
      }
      k.tone({ f: 186, to: 92, dur: 0.12, gain: 0.65 });
      k.play(pluck(98, 0.42, k.ctx.sampleRate, k.rnd, { ring: 0.975, soft: 0.3 }), 0.02, k.gain(0.6, k.filter('lowpass', 1100, 0.5)));
    },
  },
  // A piston in a brass pipe: hollow, round, without any crack.
  kick: {
    seconds: 0.6,
    loud: -19,
    draw(k) {
      k.tone({ f: 104, to: 66, dur: 0.28, attack: 0.012, gain: 0.7 });
      // A pipe that is closed at one end has only the odd voices.
      for (const [r, g, d] of [[1, 0.42, 0.26], [3, 0.2, 0.17], [5, 0.08, 0.1]] as const) k.tone({ f: 156 * r, to: 149 * r, dur: d, attack: 0.01, gain: g });
      k.hiss({ f: 240, via: 420, to: 160, type: 'lowpass', dur: 0.2, attack: 0.016, gain: 0.8 });
      k.hiss({ at: 0.04, f: 420, via: 700, to: 380, q: 1.1, dur: 0.3, attack: 0.05, gain: 0.3 });
      // The piston falls back into its seat.
      iron(k, 0.27, 286, 0.2, 0.12, k.filter('lowpass', 1700, 0.5));
      k.tone({ at: 0.27, f: 120, to: 84, dur: 0.07, gain: 0.2 });
    },
  },

  /* ------------------------------------------------------------ what stands around */

  crate: {
    seconds: 0.62,
    takes: 3,
    loud: -22.5,
    draw(k) {
      const p = k.from(0.88, 1.14);
      const near = k.filter('lowpass', 2300, 0.5);
      k.tone({ f: 148 * p, to: 78, dur: 0.13, gain: 0.6 });
      k.struck([196 * p, 437 * p, 742 * p], { dur: 0.11, gain: 0.5, into: near });
      k.cracks({ count: 9, gap: 0.016, f: [320 * p, 1150 * p], gain: 1.9, into: near });
      // Boards on stone.
      let at = 0.12;
      for (let i = 0; i < 6; i++) {
        const f = k.from(210, 420) * p;
        k.struck([f, f * 2.36, f * 3.9], { at, dur: 0.07, gain: 0.32 * 0.84 ** i, into: near });
        k.hiss({ at, f: f * 2, q: 0.9, dur: 0.016, gain: 0.3 * 0.84 ** i, into: near });
        at += k.from(0.035, 0.11);
      }
    },
  },
  amphora: {
    seconds: 1,
    takes: 2,
    loud: -23.5,
    draw(k) {
      const near = k.filter('lowpass', 2700, 0.5);
      k.tone({ f: 182, to: 104, dur: 0.12, gain: 0.55 });
      k.cracks({ count: 6, gap: 0.013, f: [480, 1350], gain: 1.3, into: near });
      for (let i = 0; i < 11; i++) {
        const [at, f] = [i < 3 ? i * 0.012 : k.from(0.07, 0.5), k.from(430, 1050)];
        k.struck([f, f * 1.58, f * 2.3], { at, dur: k.from(0.035, 0.07), gain: 0.36 * (0.9 - at), into: near });
      }
      // Oil is thicker than water: slow, low and round.
      k.play(k.specks(0.75, (t) => k.chance(26 - 24 * t), (t) => ({ f: k.from(130, 330), bend: k.from(1.3, 1.9), fall: k.from(0.02, 0.05), gain: k.from(0.2, 0.6) * (1 - t), rough: 0.03 })), 0.1);
      k.hiss({ at: 0.05, f: 480, to: 190, type: 'lowpass', dur: 0.6, attack: 0.07, gain: 0.5, into: k.flicker(20, 0.8) });
    },
  },
  anvil: {
    seconds: 1.5,
    loud: -21,
    draw(k) {
      const near = k.filter('lowpass', 2500, 0.5);
      near.connect(k.vault(0.9, 1500, 0.25));
      for (const [f, g, d] of [[392, 0.42, 1.3], [394.5, 0.26, 1.2], [886, 0.3, 0.8], [1327, 0.16, 0.5], [1902, 0.07, 0.3]] as const) k.tone({ f, dur: d, gain: g, attack: 0.0012, into: near });
      k.struck([204, 611], { dur: 0.09, gain: 0.5, into: near });
      k.tone({ f: 146, to: 88, dur: 0.12, gain: 0.5 });
      k.hiss({ f: 800, q: 0.8, dur: 0.024, gain: 0.5, into: near });
    },
  },
  chest: {
    seconds: 1.75,
    loud: -22,
    draw(k) {
      const near = k.filter('lowpass', 2400, 0.5);
      near.connect(k.vault(0.9, 1100, 0.3));
      // The bolt goes back, the hinges complain, and the lid falls against the wall.
      iron(k, 0, 322, 0.16, 0.32, near);
      iron(k, 0.13, 263, 0.22, 0.4, near);
      k.tone({ at: 0.13, f: 140, to: 86, dur: 0.1, gain: 0.5, into: near });
      throat(k, { at: 0.3, dur: 0.72, attack: 0.3, f: [58, 87], by: 1.36, mouth: [[430, 560, 6, 2.4], [930, 1180, 7, 2]], shake: 26, gain: 0.6, into: near });
      k.tone({ at: 1.04, f: 116, to: 62, dur: 0.24, gain: 0.7, into: near });
      iron(k, 1.04, 187, 0.5, 0.42, near);
      k.hiss({ at: 1.04, f: 560, q: 0.8, dur: 0.05, gain: 0.7, into: near });
    },
  },
  // It does not ring in the air but under the feet.
  shrine: {
    seconds: 3.2,
    loud: -18.5,
    draw(k) {
      const near = k.filter('lowpass', 1100, 0.5);
      near.connect(k.vault(2.4, 800, 0.6));
      for (const [r, g, d] of [[0.5, 0.36, 3], [1, 0.5, 2.7], [1.19, 0.32, 2.2], [1.5, 0.16, 1.6], [2, 0.3, 1.6], [2.52, 0.12, 1], [3.01, 0.1, 0.8]] as const)
        for (const beat of [-0.4, 0.5]) k.tone({ f: (110 * r + beat) * 0.985, to: 110 * r + beat, dur: d, attack: 0.028, gain: g * 0.5, into: near });
      k.hiss({ f: 110, via: 240, to: 90, type: 'lowpass', dur: 1.9, attack: 0.5, gain: 0.9, into: k.flicker(17, 0.8, near) });
    },
  },
  // Somebody becomes who he is from now on. It opens slowly, and nothing in it hurts.
  path: {
    seconds: 3,
    loud: -17.5,
    draw(k) {
      const near = k.gain(1);
      near.connect(k.vault(1.7, 1600, 0.45));
      const warm = k.filter('lowpass', 320, 0.6, near);
      warm.frequency.setValueAtTime(320, 0);
      warm.frequency.linearRampToValueAtTime(1500, 1.25);
      warm.frequency.linearRampToValueAtTime(520, 2.5);
      ([[73.4, 0, 0.3], [146.8, 0, 0.26], [220, 0.12, 0.2], [293.7, 0.3, 0.17], [370, 0.5, 0.15], [440, 0.7, 0.1]] as const).forEach(([f, at, gain]) => {
        for (const c of [0.9975, 1.003]) k.tone({ f: f * c, at, dur: 2.5 - at, attack: 1.2 - at * 0.5, gain: gain * 0.6, type: 'triangle', into: warm });
        k.tone({ f, at, dur: 2.4 - at, attack: 1.2 - at * 0.5, gain: gain * 0.2, type: 'sawtooth', into: warm });
      });
      k.tone({ f: 98, to: 62, dur: 0.7, attack: 0.02, gain: 0.16, into: near });
      k.struck([587.3, 1174.7, 1621], { at: 1.15, dur: 1.3, gain: 0.1, into: near });
      k.hiss({ f: 240, via: 900, to: 420, q: 0.8, dur: 2.3, attack: 1.2, gain: 0.3, into: near });
    },
  },

  /* ------------------------------------------------------------ the lands */

  spore: {
    seconds: 0.7,
    takes: 2,
    loud: -26,
    draw(k) {
      const p = k.from(0.9, 1.12);
      const soft = k.filter('lowpass', 1500, 0.5);
      k.tone({ f: 236 * p, to: 122, dur: 0.1, attack: 0.007, gain: 0.55 });
      k.hiss({ f: 420 * p, to: 230, q: 1.4, dur: 0.07, attack: 0.005, gain: 0.7 });
      k.hiss({ at: 0.02, f: 980 * p, to: 480, q: 0.7, dur: 0.6, attack: 0.05, gain: 0.32, into: k.flicker(30, 0.6, soft) });
      k.play(k.specks(0.5, (t) => k.chance(70 * (1.1 - t * 2)), (t) => ({ f: k.from(600, 1500), fall: k.from(0.002, 0.006), gain: 0.2 * (0.55 - t), rough: 0.3 })), 0.04, soft);
    },
  },
  bounce: {
    seconds: 0.62,
    loud: -22.5,
    draw(k) {
      // A thick skin gives way, throws back and shivers after it.
      k.tone({ f: 152, to: 84, dur: 0.1, attack: 0.006, gain: 0.55 });
      const skin = k.flicker(24, 0.5);
      k.tone({ at: 0.06, f: 92, to: 186, dur: 0.42, attack: 0.05, gain: 0.36, into: skin });
      k.tone({ at: 0.06, f: 184, to: 368, dur: 0.34, attack: 0.05, gain: 0.32, into: skin });
      k.hiss({ at: 0.06, f: 260, via: 560, to: 900, q: 1.1, dur: 0.42, attack: 0.1, gain: 0.8 });
      k.hiss({ f: 380, to: 160, type: 'lowpass', dur: 0.09, attack: 0.005, gain: 0.5 });
    },
  },
  gust: {
    seconds: 2,
    takes: 2,
    loud: -27,
    draw(k) {
      const p = k.from(0.9, 1.12);
      k.hiss({ f: 230 * p, via: 480 * p, to: 260, q: 0.7, dur: 1.95, attack: 0.72, gain: 1, into: k.flicker(6, 0.5) });
      k.hiss({ at: 0.1, f: 760 * p, via: 1250 * p, to: 700, q: 0.8, dur: 1.7, attack: 0.7, gain: 0.34, into: k.flicker(9, 0.6) });
    },
  },
  // Weather behind the mountains. It has no beginning that one could jump at.
  thunderFar: {
    seconds: 5,
    loud: -25,
    draw(k) {
      const far = k.filter('lowpass', 520, 0.5);
      far.connect(k.vault(2.4, 500, 0.7));
      for (const [at, dur, attack, f, g] of [[0, 2.4, 0.7, 210, 0.7], [0.6, 2.8, 0.9, 150, 1], [1.5, 2.6, 0.7, 240, 0.6], [2.3, 2.4, 0.8, 130, 0.5]] as const)
        k.hiss({ at, f: f * 0.8, via: f, to: f * 0.55, type: 'lowpass', q: 0.6, dur, attack, gain: g * 1.4, into: k.flicker(5, 0.8, far) });
    },
  },

  /* ------------------------------------------------------------ the screens */

  uiMove: {
    seconds: 0.09,
    takes: 3,
    loud: -36,
    draw(k) {
      const p = k.from(0.9, 1.1);
      k.hiss({ f: 760 * p, q: 1, dur: 0.028, gain: 0.8, attack: 0.002 });
      k.struck([430 * p, 910 * p], { dur: 0.036, gain: 0.34 });
    },
  },
  uiPick: {
    seconds: 0.3,
    loud: -25,
    draw(k) {
      // A stone is pushed over leather and drops into its bed.
      k.hiss({ f: 330, to: 520, q: 1.6, dur: 0.09, attack: 0.05, gain: 0.5 });
      k.struck([268, 431], { at: 0.075, dur: 0.17, gain: 0.55 });
      k.tone({ at: 0.075, f: 150, to: 92, dur: 0.14, gain: 0.55 });
      k.hiss({ at: 0.075, f: 700, to: 400, q: 0.8, dur: 0.03, gain: 0.4 });
    },
  },
  uiGift: {
    seconds: 0.55,
    loud: -23,
    draw(k) {
      // A latch: it lifts, it falls.
      const near = k.filter('lowpass', 2600, 0.5);
      k.hiss({ f: 900, q: 1, dur: 0.02, gain: 0.5, into: near });
      iron(k, 0, 388, 0.16, 0.22, near);
      iron(k, 0.1, 301, 0.42, 0.4, near);
      k.tone({ at: 0.1, f: 142, to: 82, dur: 0.13, gain: 0.6 });
      k.hiss({ at: 0.1, f: 600, q: 0.8, dur: 0.035, gain: 0.7, into: near });
    },
  },
  uiStart: {
    seconds: 1.6,
    loud: -17,
    draw(k) {
      const near = k.filter('lowpass', 2200, 0.5);
      near.connect(k.vault(1.2, 900, 0.4));
      // A bolt, a slab that grinds over the floor, and it stands still.
      iron(k, 0, 246, 0.4, 0.28, near);
      k.hiss({ f: 800, q: 0.8, dur: 0.03, gain: 0.6, into: near });
      k.hiss({ at: 0.1, f: 190, via: 330, to: 170, q: 0.8, dur: 0.95, attack: 0.3, gain: 1.6, into: k.flicker(34, 1, near) });
      k.hiss({ at: 0.12, f: 640, q: 1.6, dur: 0.8, attack: 0.3, gain: 0.22, into: k.flicker(52, 1, near) });
      k.tone({ at: 0.92, f: 108, to: 42, dur: 0.5, gain: 0.8, into: near });
      k.hiss({ at: 0.92, f: 460, to: 110, type: 'lowpass', dur: 0.2, gain: 0.7, into: near });
    },
  },
  uiBack: {
    seconds: 0.3,
    loud: -26,
    draw(k) {
      k.hiss({ f: 820, to: 260, q: 0.9, dur: 0.17, attack: 0.035, gain: 0.8 });
      k.tone({ at: 0.09, f: 128, to: 74, dur: 0.12, gain: 0.6 });
      k.hiss({ at: 0.09, f: 330, to: 160, type: 'lowpass', dur: 0.07, gain: 0.5 });
    },
  },
  uiReady: {
    seconds: 0.6,
    loud: -22,
    draw(k) {
      const near = k.filter('lowpass', 2800, 0.5);
      iron(k, 0, 524, 0.5, 0.34, near);
      k.struck([228, 498], { dur: 0.09, gain: 0.5, into: near });
      k.tone({ f: 120, to: 66, dur: 0.16, gain: 0.7 });
      k.hiss({ f: 720, q: 0.8, dur: 0.03, gain: 0.7, into: near });
    },
  },
};

/** A sound that is held as long as a beam is. `long` is how long the finished loop is. */
export interface Held {
  seconds: number;
  /** Seconds that are blended to close it. */
  loop: number;
  loud: number;
  draw(k: Kit, seconds: number, long: number): void;
}

/** Noise through a window, restless. */
const jet = (k: Kit, o: { f: number; q?: number; type?: BiquadFilterType; gain: number; rate: number; depth: number; into?: AudioNode }): void => {
  k.air().connect(k.filter(o.type ?? 'bandpass', o.f, o.q ?? 0.8, k.gain(o.gain, k.flicker(o.rate, o.depth, o.into))));
};
const held = (k: Kit, f: number, gain: number, seconds: number, into: AudioNode, type: OscillatorType = 'sine'): void => {
  const o = k.ctx.createOscillator();
  o.type = type;
  o.frequency.value = f;
  o.connect(k.gain(gain, into));
  o.start(k.rnd() * 0.02);
  o.stop(seconds);
};

/** Each element has a colour of its own, so that one hears without looking what meets what. */
export const BEAMS: Record<BeamElement, Held> = {
  fire: {
    seconds: 3,
    loop: 0.4,
    loud: -30,
    draw(k, seconds) {
      jet(k, { f: 380, type: 'lowpass', gain: 0.8, rate: 22, depth: 0.7 });
      jet(k, { f: 820, gain: 0.45, rate: 15, depth: 0.7 });
      k.play(k.specks(seconds, () => k.chance(14), () => ({ f: k.from(400, 1600), fall: k.from(0.002, 0.006), gain: 0.3 * k.rnd() ** 2, rough: 0.5 })), 0, k.filter('lowpass', 2200));
    },
  },
  water: {
    seconds: 2.9,
    loop: 0.4,
    loud: -30.5,
    draw(k, seconds) {
      jet(k, { f: 640, gain: 0.6, rate: 13, depth: 0.5 });
      jet(k, { f: 1450, q: 0.9, gain: 0.3, rate: 19, depth: 0.5, into: k.filter('lowpass', 2600) });
      k.play(k.specks(seconds, () => k.chance(55), () => ({ f: k.from(320, 1100), bend: k.from(1.2, 1.7), fall: k.from(0.006, 0.02), gain: 0.22 * k.rnd(), rough: 0.04, soft: 0.002 })), 0);
    },
  },
  oil: {
    seconds: 3.1,
    loop: 0.4,
    loud: -30,
    draw(k, seconds) {
      jet(k, { f: 300, type: 'lowpass', gain: 0.5, rate: 9, depth: 0.6 });
      k.play(k.specks(seconds, () => k.chance(19), () => ({ f: k.from(120, 330), bend: k.from(1.3, 2), fall: k.from(0.016, 0.045), gain: k.from(0.15, 0.55), rough: 0.03, soft: 0.004 })), 0, k.filter('lowpass', 1100));
    },
  },
  frost: {
    seconds: 2.8,
    loop: 0.4,
    loud: -32,
    draw(k, seconds) {
      const thin = k.filter('lowpass', 2700);
      jet(k, { f: 1150, q: 1.5, gain: 0.55, rate: 8, depth: 0.5, into: thin });
      jet(k, { f: 340, gain: 0.35, rate: 6, depth: 0.5 });
      k.play(k.specks(seconds, () => k.chance(26), () => ({ f: k.from(800, 1750), fall: k.from(0.004, 0.012), gain: 0.26 * k.rnd() ** 2, rough: 0.2, soft: 0.001 })), 0, thin);
    },
  },
  storm: {
    seconds: 3,
    loop: 0.4,
    loud: -31,
    draw(k, seconds, long) {
      const near = k.filter('lowpass', 2300);
      const torn = k.flicker(38, 0.8, k.grit(2.4, k.gain(0.5, near)));
      held(k, closing(98, long), 0.4, seconds, k.filter('bandpass', 760, 1.1, torn), 'sawtooth');
      jet(k, { f: 1250, q: 1.4, gain: 0.45, rate: 30, depth: 0.95, into: torn });
      held(k, closing(147, long), 0.06, seconds, near);
    },
  },
  force: {
    seconds: 3.2,
    loop: 0.5,
    loud: -29,
    draw(k, seconds, long) {
      const deep = k.flicker(5, 0.35);
      for (const [f, gain] of [[110, 0.3], [110.7, 0.12], [220, 0.16], [331, 0.06]] as const) held(k, closing(f, long), gain, seconds, deep, 'triangle');
      jet(k, { f: 260, q: 0.9, gain: 0.4, rate: 7, depth: 0.6 });
    },
  },
  light: {
    seconds: 3.3,
    loop: 0.5,
    loud: -31.5,
    draw(k, seconds, long) {
      for (const [f, gain] of [[293.7, 0.3], [370, 0.18], [440, 0.2], [587.3, 0.1], [880, 0.03]] as const) held(k, closing(f, long), gain, seconds, k.flicker(4, 0.5));
      jet(k, { f: 980, q: 0.8, gain: 0.16, rate: 6, depth: 0.6 });
    },
  },
};
