import { mixer } from '../../../audio/mixer';
import type { Outs } from './desk';
import { breathe, LEAD, render } from './bank';
import { dice } from './dice';
import { CLEAR, dive } from './dive';
import { sides } from './instruments';
import { closing, finish, level, seamless, type Kit } from './kit';
import { RECIPES, throat, type Held } from './recipes';

/**
 * What a place sounds like while nothing happens: loops of different length that never fall into step, and now and then
 * something single. All of it lies far below the blows. Nothing in it swells like a siren, drones like an engine or cracks
 * like a shot.
 */

export type BedId = 'hearth' | 'crypt' | 'cavern' | 'nave' | 'foundry' | 'pines' | 'jungle' | 'leaves' | 'fungal' | 'city' | 'canal' | 'void' | 'surf' | 'desert' | 'ice';

/** A loop. */
export interface Layer extends Held {
  /** What is left of it when no wind blows. Without this the wind does not touch it. */
  calm?: number;
}
/** Something that is heard now and then. */
export interface Drop {
  seconds: number;
  takes?: number;
  loud: number;
  /** The shortest and the longest pause until the next one, in seconds. */
  every: readonly [number, number];
  /** Is it all around, or does it come from one place? */
  wide?: boolean;
  /** How far its pitch may be from the written one. */
  near?: number;
  draw(k: Kit, take: number): void;
}
export interface Bed {
  layers: readonly Layer[];
  drops: readonly Drop[];
}

const RATE = 24000;

/**
 * Air that moves: noise through one window. It gets stronger and weaker at random, and its colour drifts a little, but never
 * far: a wind that slides up and down would be a siren. What comes from afar has no edge, so its top is taken off as well.
 */
function wind(k: Kit, into: AudioNode, o: { f: number; q?: number; type?: BiquadFilterType; gain: number; rate: number; depth: number; wander?: number }): void {
  const alive = k.gain(o.gain, k.flicker(o.rate, o.depth, into));
  const f = k.filter(o.type ?? 'bandpass', o.f, o.q ?? 0.7, k.filter('lowpass', Math.max(700, o.f * 1.9), 0.5, alive));
  if (o.wander) k.drift(o.rate * 0.8, o.wander, f.detune);
  k.air().connect(f);
}

/** A tone that comes and goes by itself and is never quite in tune with the other side. */
function hum(k: Kit, into: AudioNode, f: number, gain: number, rate: number, seconds: number, long: number): void {
  const o = k.ctx.createOscillator();
  o.frequency.value = closing(f * k.from(0.998, 1.002), long);
  o.connect(k.gain(gain, k.flicker(rate, 0.95, into)));
  o.start(k.rnd() * 0.05);
  o.stop(seconds);
}

/** A drop falls into a puddle: a clear blip that rises, and a smaller one after it. */
const drip = (k: Kit, at: number, f: number, gain: number, into: AudioNode): void => {
  k.tone({ at, f, to: f * 1.38, dur: 0.07, gain, attack: 0.002, into });
  k.tone({ at: at + k.from(0.05, 0.11), f: f * 1.22, to: f * 1.6, dur: 0.045, gain: gain * 0.35, attack: 0.002, into });
  k.hiss({ at, f: f * 0.9, q: 1, dur: 0.012, gain: gain * 0.3, into });
};

const drips = (every: readonly [number, number], loud: number, echo: number): Drop => ({
  seconds: echo + 0.5,
  takes: 3,
  loud,
  every,
  near: 0.12,
  draw(k, take) {
    const far = k.filter('lowpass', 1900, 0.5);
    far.connect(k.vault(echo, 1700, 1.1));
    drip(k, 0.01, [690, 910, 560][take]!, 0.5, far);
    if (take === 2) drip(k, 0.27, 740, 0.24, far);
  },
});

/** What is so far away has lost its bottom as well: only the voice of it arrives, and the wind does not cover it. */
const afar = (k: Kit, top: number, echo: number, cut: number, wet: number): AudioNode => {
  const thin = k.filter('highpass', 140, 0.6);
  const far = k.filter('lowpass', top, 0.5, thin);
  far.connect(k.vault(echo, cut, wet, thin));
  return far;
};

/** Wood or a hinge under a load. */
const creak = (every: readonly [number, number], loud: number, f: number, mouth: readonly (readonly [f: number, to: number, q: number, gain: number])[]): Drop => ({
  seconds: 2,
  takes: 3,
  loud,
  every,
  near: 0.1,
  draw(k, take) {
    const far = afar(k, 1500, 0.8, 900, 0.5);
    const p = k.from(0.88, 1.12);
    throat(k, { dur: 0.8 + take * 0.16, attack: 0.36, f: [f * p, f * 1.51 * p], by: take === 1 ? 0.8 : 1.22, mouth, shake: 19, gain: 1, into: far });
    if (take) throat(k, { at: 0.95, dur: 0.42, attack: 0.18, f: [f * 1.12 * p], by: 0.86, mouth, shake: 23, gain: 0.5, into: far });
  },
});

export const BEDS: Record<BedId, Bed> = {
  // A calm fire, and the hall around it gives a little of it back.
  hearth: {
    layers: [
      {
        seconds: 11.5,
        loop: 0.9,
        loud: -35.5,
        draw(k, seconds) {
          const hall = k.vault(1.5, 900, 0.35);
          for (const side of sides(k)) {
            const near = k.gain(1, side);
            near.connect(hall);
            wind(k, near, { f: 240, type: 'lowpass', gain: 0.62, rate: 4, depth: 0.55 });
            wind(k, near, { f: 560, gain: 0.22, rate: 7, depth: 0.8 });
            // The wood speaks in small groups and then keeps quiet for a while.
            let group = 0;
            const next = (): number => {
              if (group > 0) return k.chance(17);
              group = 2 + Math.floor(k.rnd() * 5);
              return k.from(0.5, 1.7);
            };
            k.play(k.specks(seconds, next, () => (group--, { f: k.from(300, 1500), fall: k.from(0.002, 0.008), gain: 0.08 + 0.7 * k.rnd() ** 3, rough: 0.45 })), 0, k.filter('lowpass', 2300, 0.5, near));
          }
        },
      },
      { seconds: 8.9, loop: 1.6, loud: -41.5, draw: (k) => sides(k).forEach((side) => wind(k, side, { f: 170, q: 1.1, gain: 1, rate: 0.5, depth: 0.7 })) },
    ],
    // A log gives way and settles.
    drops: [{
      seconds: 1.1,
      takes: 2,
      loud: -34,
      every: [13, 34],
      near: 0.1,
      draw(k) {
        k.tone({ f: 132, to: 82, dur: 0.16, attack: 0.012, gain: 0.5 });
        k.struck([230, 520], { dur: 0.09, gain: 0.2 });
        k.play(k.specks(0.8, (t) => k.chance(60 * (1 - t)), (t) => ({ f: k.from(300, 1300), fall: k.from(0.002, 0.007), gain: 0.3 * (1 - t), rough: 0.5 })), 0.02, k.filter('lowpass', 2000));
      },
    }],
  },

  // The stone itself hums, so low that it is felt more than heard.
  crypt: {
    layers: [
      {
        seconds: 12.6,
        loop: 2.4,
        loud: -35,
        draw(k, seconds, long) {
          for (const side of sides(k)) {
            for (const [f, q, gain] of [[73.4, 9, 2.4], [110, 11, 2.6], [146.8, 14, 1.8], [220, 16, 0.9]] as const) wind(k, side, { f, q, gain, rate: 0.6, depth: 0.7 });
            hum(k, side, 110, 0.03, 0.3, seconds, long);
          }
        },
      },
      { seconds: 9.4, loop: 1.8, loud: -41, draw: (k) => sides(k).forEach((side) => (wind(k, side, { f: 380, q: 0.9, gain: 0.7, rate: 0.5, depth: 0.8, wander: 160 }), wind(k, side, { f: 900, q: 0.8, gain: 0.12, rate: 0.4, depth: 0.9 }))) },
    ],
    drops: [drips([3, 9.5], -35, 1.9)],
  },

  // The ground works, and somewhere below it boils.
  cavern: {
    layers: [
      {
        seconds: 11.7,
        loop: 1.2,
        loud: -35.5,
        draw(k) {
          for (const side of sides(k)) {
            // Uneven like something that rolls, and not even like an engine.
            wind(k, k.flicker(9, 0.6, side), { f: 150, type: 'lowpass', gain: 1.3, rate: 1.7, depth: 0.8 });
            wind(k, side, { f: 300, q: 0.8, gain: 0.3, rate: 2.6, depth: 0.9 });
          }
        },
      },
      {
        seconds: 9.1,
        loop: 0.7,
        loud: -37,
        draw(k, seconds) {
          for (const side of sides(k)) {
            const thick = k.filter('lowpass', 1100, 0.5, side);
            k.play(k.specks(seconds, () => k.chance(4.5), () => ({ f: k.from(84, 230), bend: k.from(1.5, 2.4), fall: k.from(0.02, 0.05), gain: k.from(0.15, 0.7), rough: 0.05, soft: 0.006 })), 0, thick);
            wind(k, thick, { f: 620, q: 0.7, gain: 0.08, rate: 5, depth: 0.9 });
          }
        },
      },
    ],
    drops: [{
      seconds: 1.5,
      takes: 3,
      loud: -34,
      every: [4, 11],
      near: 0.16,
      draw(k) {
        // A big bubble comes up slowly and lets go.
        const far = k.filter('lowpass', 900, 0.5);
        far.connect(k.vault(0.9, 700, 0.4));
        k.tone({ f: k.from(64, 78), to: k.from(118, 150), dur: 0.36, attack: 0.16, gain: 0.5, into: far });
        k.tone({ at: 0.3, f: k.from(170, 210), to: 380, dur: 0.12, attack: 0.008, gain: 0.4, into: far });
        k.play(k.specks(0.6, (t) => k.chance(22 * (1 - t)), (t) => ({ f: k.from(150, 420), bend: 1.7, fall: 0.022, gain: 0.35 * (1 - t), rough: 0.05, soft: 0.003 })), 0.36, far);
      },
    }],
  },

  // Much air under a high roof. If one listens long, there seems to be a voice in it.
  nave: {
    layers: [
      {
        seconds: 12.4,
        loop: 2,
        loud: -37,
        draw(k) {
          const roof = k.vault(2.6, 1300, 0.4);
          for (const side of sides(k)) {
            const near = k.gain(1, side);
            near.connect(roof);
            wind(k, near, { f: 230, q: 1.4, gain: 1, rate: 0.5, depth: 0.7, wander: 120 });
            wind(k, near, { f: 520, q: 1.6, gain: 0.4, rate: 0.4, depth: 0.9, wander: 120 });
            wind(k, near, { f: 1150, q: 0.9, gain: 0.07, rate: 0.5, depth: 0.9 });
          }
        },
      },
      {
        seconds: 10.3,
        loop: 2.6,
        loud: -41.5,
        draw(k, seconds, long) {
          const roof = k.vault(2.6, 1800, 0.7);
          for (const side of sides(k)) {
            const near = k.gain(1, side);
            near.connect(roof);
            for (const [f, gain] of [[220, 0.3], [293.7, 0.34], [440, 0.22], [587.3, 0.1], [880, 0.04]] as const) hum(k, near, f, gain, 0.4, seconds, long);
          }
        },
      },
    ],
    drops: [],
  },

  // Wheels as high as a house, far away and in no hurry.
  foundry: {
    layers: [
      {
        // Ten ticks, so that the last one meets the first one in the blend.
        seconds: 11.6,
        loop: 0.6,
        loud: -34.5,
        draw(k, seconds) {
          const hall = k.vault(1, 900, 0.5);
          const out = sides(k);
          const near = out.map((side) => k.filter('lowpass', 1500, 0.5, side));
          near.forEach((n) => n.connect(hall));
          for (let i = 0; i * 1.1 < seconds; i++) {
            const n = i % 10;
            const wheel = near[n % 2]!;
            k.struck([318, 731, 1140].map((f) => f * (n % 2 ? 0.86 : 1)), { at: i * 1.1, dur: 0.09, gain: 0.13 + (n % 5 ? 0 : 0.05), into: wheel });
            k.tone({ at: i * 1.1, f: 150, to: 104, dur: 0.1, attack: 0.008, gain: 0.2, into: wheel });
          }
          for (const side of out) wind(k, side, { f: 230, type: 'lowpass', gain: 0.62, rate: 2, depth: 0.6 });
        },
      },
      {
        // The big wheel turns slower. Its axle rubs.
        seconds: 9.2,
        loop: 0.4,
        loud: -36.5,
        draw(k, seconds) {
          for (const side of sides(k)) {
            const slow = k.filter('lowpass', 1000, 0.5, side);
            for (let t = 0.2; t < seconds; t += 2.2) {
              k.hiss({ at: t, f: 210, via: 330, to: 230, q: 2.2, dur: 1.5, attack: 0.6, gain: 0.5, into: k.flicker(21, 0.8, slow) });
              k.struck([204, 463], { at: t + 1.3, dur: 0.14, gain: 0.12, into: slow });
            }
            wind(k, slow, { f: 420, q: 0.8, gain: 0.1, rate: 1.2, depth: 0.7 });
          }
        },
      },
    ],
    drops: [
      {
        seconds: 1.4,
        takes: 2,
        loud: -31.5,
        every: [4, 10],
        near: 0.08,
        draw(k) {
          // A press comes down behind walls: dull, with the weight of iron and no bang.
          const far = k.filter('lowpass', 700, 0.5);
          far.connect(k.vault(1, 600, 0.6));
          k.tone({ f: 126, to: 70, dur: 0.24, attack: 0.018, gain: 0.5, into: far });
          k.struck([158, 281, 433], { at: 0.01, dur: 0.3, gain: 0.2, into: far });
          k.hiss({ f: 300, to: 130, type: 'lowpass', dur: 0.18, attack: 0.02, gain: 0.4, into: far });
        },
      },
      {
        seconds: 2.2,
        takes: 2,
        loud: -37,
        every: [9, 24],
        near: 0.1,
        draw: (k) => k.hiss({ f: 800, via: 1100, to: 640, q: 0.8, dur: k.from(1.5, 2), attack: 0.35, gain: 0.6, into: k.flicker(8, 0.4, k.filter('lowpass', 1700, 0.5)) }),
      },
    ],
  },

  // Needles comb the wind: there is no single leaf in it, only one soft breath as wide as the slope.
  pines: {
    layers: [
      {
        seconds: 12.7,
        loop: 1.6,
        loud: -36.5,
        calm: 0.62,
        draw: (k) => sides(k).forEach((side) => (wind(k, side, { f: 330, q: 0.7, gain: 0.7, rate: 0.45, depth: 0.75, wander: 130 }), wind(k, side, { f: 780, q: 0.8, gain: 0.42, rate: 0.6, depth: 0.85, wander: 130 }))),
      },
      {
        seconds: 9.7,
        loop: 1.3,
        loud: -37,
        calm: 0.14,
        draw: (k) => sides(k).forEach((side) => (wind(k, side, { f: 1080, q: 0.8, gain: 0.7, rate: 0.9, depth: 0.7, wander: 110 }), wind(k, side, { f: 480, q: 0.7, gain: 0.5, rate: 0.7, depth: 0.7 }))),
      },
    ],
    drops: [creak([8, 22], -32, 41, [[330, 380, 5, 1.6], [690, 760, 6, 1.4], [1130, 1200, 7, 0.6]])],
  },

  // Warm and wet. The insects are a haze and not a whistle.
  jungle: {
    layers: [
      {
        seconds: 11.3,
        loop: 1.2,
        loud: -37,
        draw(k) {
          for (const side of sides(k)) {
            const haze = k.gain(1, k.filter('lowpass', 2900, 0.5, side));
            // Every swarm has a pace of its own. They are few: real ones are recorded beside them, and one's own steps have to be heard.
            for (const [f, rasp, gain] of [[1750, 31, 0.15], [2250, 43, 0.12], [1280, 23, 0.13]] as const) wind(k, k.flicker(rasp, 0.9, haze), { f, q: 5, gain, rate: 0.5, depth: 0.9 });
            wind(k, side, { f: 260, q: 0.7, gain: 0.5, rate: 0.5, depth: 0.6 });
          }
        },
      },
      {
        seconds: 9.8,
        loop: 0.6,
        loud: -37,
        draw(k, seconds) {
          for (const side of sides(k)) {
            const leaf = k.filter('lowpass', 1500, 0.5, side);
            k.play(k.specks(seconds, () => k.chance(6.5), () => ({ f: k.from(190, 760), bend: k.from(0.8, 1.2), fall: k.from(0.006, 0.02), gain: 0.06 + 0.5 * k.rnd() ** 2, rough: 0.25, soft: 0.0015 })), 0, leaf);
            wind(k, leaf, { f: 640, q: 0.7, gain: 0.1, rate: 0.8, depth: 0.7 });
          }
        },
      },
    ],
    drops: [{
      seconds: 1.8,
      takes: 3,
      loud: -33,
      every: [7, 21],
      near: 0.12,
      draw(k, take) {
        const far = afar(k, 1200, 0.8, 900, 0.5);
        const f = [58, 71, 49][take]!;
        for (let i = 0; i <= take; i++) throat(k, { at: i * 0.38, dur: 0.3, attack: 0.09, f: [f, f * 1.01], by: 1.12, mouth: [[360, 470, 5, 1.6], [820, 960, 6, 1]], shake: 27, gain: 1 - i * 0.2, into: far });
      },
    }],
  },

  // Everything here is dry, and as soon as the air moves, it talks.
  leaves: {
    layers: [
      {
        seconds: 11.9,
        loop: 1.5,
        loud: -36.5,
        calm: 0.6,
        draw: (k) => sides(k).forEach((side) => (wind(k, side, { f: 300, q: 0.7, gain: 0.8, rate: 0.5, depth: 0.75, wander: 140 }), wind(k, side, { f: 680, q: 0.7, gain: 0.3, rate: 0.7, depth: 0.85 }))),
      },
      {
        seconds: 10.1,
        loop: 1,
        loud: -36,
        calm: 0.34,
        draw(k, seconds) {
          for (const side of sides(k)) {
            const dry = k.filter('lowpass', 2300, 0.5, side);
            wind(k, k.flicker(26, 0.95, dry), { f: 1300, q: 0.7, gain: 0.5, rate: 0.9, depth: 0.9 });
            // Single leaves that knock against each other, thicker when the wind is stronger.
            let thick = 40;
            k.play(k.specks(seconds, () => k.chance((thick = Math.min(110, Math.max(12, thick * k.from(0.9, 1.11))))), () => ({ f: k.from(500, 1700), fall: k.from(0.002, 0.009), gain: 0.05 + 0.3 * k.rnd() ** 2, rough: 0.6, soft: 0.001 })), 0, dry);
          }
        },
      },
    ],
    // A few of them run over the ground.
    drops: [{
      seconds: 1.5,
      takes: 3,
      loud: -34,
      every: [5, 14],
      near: 0.14,
      draw(k) {
        const dry = k.filter('lowpass', 2200, 0.5);
        k.play(k.specks(1.3, () => k.from(0.02, 0.11), (t) => ({ f: k.from(520, 1300), fall: k.from(0.003, 0.012), gain: k.from(0.2, 0.7) * Math.sin((t / 1.3) * Math.PI), rough: 0.55, soft: 0.001 })), 0, dry);
      },
    }],
  },

  // A damp cave whose caps ring when something falls on them.
  fungal: {
    layers: [
      {
        seconds: 12.2,
        loop: 1.8,
        loud: -37,
        draw: (k) => sides(k).forEach((side) => (wind(k, side, { f: 190, q: 1.3, gain: 1, rate: 0.5, depth: 0.7 }), wind(k, side, { f: 430, q: 1, gain: 0.3, rate: 0.6, depth: 0.8, wander: 120 }))),
      },
      {
        seconds: 10.6,
        loop: 2.2,
        loud: -40,
        draw(k, seconds, long) {
          const cave = k.vault(1.8, 1700, 0.5);
          for (const side of sides(k)) {
            const near = k.gain(1, side);
            near.connect(cave);
            for (const [f, gain] of [[293.7, 0.3], [440, 0.2], [698.5, 0.1]] as const) hum(k, near, f, gain, 0.5, seconds, long);
            // Spores drift past, each one hardly there.
            k.play(k.specks(seconds, () => k.chance(9), () => ({ f: k.from(700, 1700), fall: k.from(0.01, 0.03), gain: 0.05 * k.rnd(), rough: 0.1, soft: 0.006 })), 0, near);
          }
        },
      },
    ],
    drops: [
      {
        seconds: 3.4,
        takes: 4,
        loud: -33,
        every: [2.6, 7.5],
        draw(k, take) {
          const near = k.gain(1);
          near.connect(k.vault(2, 1900, 0.8));
          const f = [440, 587.3, 349.2, 523.3][take]!;
          for (const [r, g, d] of [[1, 0.4, 1.9], [1.003, 0.3, 1.8], [2.76, 0.06, 0.7]] as const) k.tone({ f: f * r, dur: d, attack: 0.05, gain: g, into: near });
        },
      },
      drips([4, 12], -37.5, 1.4),
    ],
  },

  // The wind blows over the mouths of empty streets as over bottles. Each has its own note and keeps it.
  city: {
    layers: [
      {
        seconds: 12.8,
        loop: 1.8,
        loud: -36.5,
        draw(k) {
          const walls = k.vault(1.4, 1100, 0.4);
          for (const side of sides(k)) {
            const near = k.gain(1, side);
            near.connect(walls);
            wind(k, near, { f: 210, q: 0.8, gain: 0.8, rate: 0.4, depth: 0.8, wander: 90 });
            wind(k, near, { f: 660, q: 0.8, gain: 0.16, rate: 0.6, depth: 0.9 });
          }
        },
      },
      {
        seconds: 10.7,
        loop: 2,
        loud: -38.5,
        draw(k) {
          const walls = k.vault(1.4, 1300, 0.6);
          for (const side of sides(k)) {
            const near = k.gain(1, side);
            near.connect(walls);
            for (const [f, gain] of [[165, 0.9], [247, 0.8], [392, 0.4]] as const) wind(k, near, { f: f * k.from(0.97, 1.03), q: 5, gain, rate: 0.4, depth: 0.95 });
          }
        },
      },
    ],
    drops: [creak([11, 29], -34, 52, [[470, 520, 7, 1.6], [960, 1040, 8, 1]])],
  },

  canal: {
    layers: [
      {
        seconds: 11.8,
        loop: 0.9,
        loud: -35,
        draw(k, seconds) {
          const arch = k.vault(1.3, 1300, 0.45);
          for (const side of sides(k)) {
            const near = k.gain(1, k.filter('lowpass', 1900, 0.5, side));
            near.connect(arch);
            // It comes against the wall in small waves: a handful of bubbles, then nothing.
            let left = 0;
            const next = (): number => {
              if (left-- > 0) return k.chance(30);
              left = 5 + Math.floor(k.rnd() * 14);
              return k.from(0.35, 1.3);
            };
            k.play(k.specks(seconds, next, () => {
              // Large ones are rare, deep and slow, small ones many and gone at once.
              const large = k.rnd() ** 2;
              return { f: 950 - 700 * large, bend: k.from(1.2, 1.7), fall: 0.007 + 0.03 * large, gain: 0.05 + 0.26 * large * k.rnd() + 0.05 * k.rnd(), rough: 0.03, soft: 0.002 };
            }), 0, near);
            wind(k, near, { f: 420, q: 0.9, gain: 0.32, rate: 1.4, depth: 0.95 });
          }
        },
      },
      { seconds: 9.5, loop: 1.4, loud: -39, draw: (k) => sides(k).forEach((side) => (wind(k, side, { f: 180, q: 1, gain: 1, rate: 0.7, depth: 0.7 }), wind(k, side, { f: 820, q: 0.8, gain: 0.1, rate: 1, depth: 0.9 }))) },
    ],
    drops: [drips([3, 10], -36, 1.6)],
  },

  // No walls and no ground. Something shines slowly, very far on both sides.
  void: {
    layers: [
      {
        seconds: 12.9,
        loop: 3,
        loud: -36.5,
        draw(k, seconds, long) {
          const far = k.vault(2.8, 1500, 0.7);
          for (const side of sides(k)) {
            const near = k.gain(1, side);
            near.connect(far);
            for (const [f, gain] of [[146.8, 0.34], [220, 0.3], [329.6, 0.16], [440, 0.1]] as const) hum(k, near, f, gain, 0.3, seconds, long);
            wind(k, near, { f: 300, q: 1, gain: 0.5, rate: 0.3, depth: 0.8 });
          }
        },
      },
      {
        seconds: 11.2,
        loop: 2.8,
        loud: -41.5,
        draw(k, seconds, long) {
          const far = k.vault(2.8, 2200, 0.9);
          for (const side of sides(k)) {
            for (const [f, gain] of [[587.3, 0.2], [659.3, 0.13], [880, 0.12], [1174.7, 0.05]] as const) hum(k, k.gain(1, far), f, gain, 0.6, seconds, long);
            wind(k, side, { f: 1100, q: 0.9, gain: 0.16, rate: 0.4, depth: 0.9 });
          }
        },
      },
    ],
    drops: [],
  },

  // The sea far out never stops. The waves at the shore come one by one, each when it wants.
  surf: {
    layers: [
      {
        seconds: 11.6,
        loop: 1.6,
        loud: -36.5,
        draw: (k) => sides(k).forEach((side) => (wind(k, side, { f: 260, type: 'lowpass', gain: 0.8, rate: 0.6, depth: 0.6 }), wind(k, side, { f: 620, q: 0.7, gain: 0.24, rate: 0.8, depth: 0.7 }))),
      },
    ],
    drops: [
      {
        seconds: 8.6,
        takes: 2,
        loud: -35,
        every: [7, 11],
        wide: true,
        near: 0.07,
        draw(k) {
          for (const side of sides(k)) {
            // It rises, lies down, and runs back through the pebbles.
            const [up, off] = [k.from(2.5, 2.8), k.from(0, 0.25)];
            const soft = k.filter('lowpass', 2000, 0.5, side);
            const uneven = k.flicker(3, 0.4, soft);
            k.hiss({ at: off, f: 170, via: 420, to: 180, type: 'lowpass', q: 0.5, dur: 6.4, attack: up, gain: 1, into: uneven });
            k.hiss({ at: off + 0.8, f: 380, via: 1050, to: 420, q: 0.5, dur: 5.6, attack: up - 0.7, gain: 0.7, into: uneven });
            k.hiss({ at: off + up, f: 1250, to: 900, q: 0.7, dur: 5, attack: 0.9, gain: 0.22, into: k.flicker(24, 0.8, soft) });
            k.play(k.specks(3.4, (t) => k.chance(60 * (1.1 - t / 3.4)), (t) => ({ f: k.from(420, 1300), bend: 1.3, fall: k.from(0.004, 0.012), gain: 0.05 * Math.sin((t / 3.4) * Math.PI), rough: 0.2, soft: 0.001 })), off + up + 0.7, soft);
          }
        },
      },
      { seconds: RECIPES.thunderFar.seconds, takes: 1, loud: -37, every: [38, 90], near: 0.12, draw: (k) => RECIPES.thunderFar.draw(k, 0) },
    ],
  },

  // It lives from the gusts: without them there is hardly more than a breath over the sand.
  desert: {
    layers: [
      {
        seconds: 12.6,
        loop: 1.8,
        loud: -35,
        calm: 0.42,
        draw: (k) => sides(k).forEach((side) => (wind(k, side, { f: 240, q: 0.6, gain: 1, rate: 0.5, depth: 0.75, wander: 140 }), wind(k, side, { f: 560, q: 0.7, gain: 0.45, rate: 0.7, depth: 0.85, wander: 120 }))),
      },
      {
        seconds: 9.9,
        loop: 1.2,
        loud: -38,
        calm: 0.2,
        draw(k) {
          for (const side of sides(k)) {
            const sand = k.filter('lowpass', 2700, 0.5, side);
            wind(k, k.flicker(17, 0.6, sand), { f: 1500, q: 0.6, gain: 0.6, rate: 0.9, depth: 0.85 });
          }
        },
      },
    ],
    // A handful of sand runs down a stone.
    drops: [{
      seconds: 1.7,
      takes: 2,
      loud: -35,
      every: [7, 19],
      near: 0.12,
      draw: (k) => k.play(k.specks(1.5, (t) => k.chance(30 + 260 * Math.sin((t / 1.5) * Math.PI)), (t) => ({ f: k.from(800, 1900), fall: k.from(0.001, 0.004), gain: k.from(0.1, 0.5) * Math.sin((t / 1.5) * Math.PI), rough: 0.6 })), 0, k.filter('lowpass', 2200, 0.5)),
    }],
  },

  // A thin wind over a frozen lake, and the lake answers from far away.
  ice: {
    layers: [
      {
        seconds: 12.3,
        loop: 1.7,
        loud: -38,
        draw: (k) => sides(k).forEach((side) => (wind(k, side, { f: 860, q: 1.6, gain: 0.5, rate: 0.5, depth: 0.85, wander: 90 }), wind(k, side, { f: 260, q: 0.8, gain: 0.6, rate: 0.4, depth: 0.75 }))),
      },
      { seconds: 10.4, loop: 1.5, loud: -44.5, draw: (k) => sides(k).forEach((side) => wind(k, side, { f: 1240, q: 1.5, gain: 0.7, rate: 0.7, depth: 0.95, wander: 70 })) },
    ],
    drops: [{
      seconds: 3,
      takes: 3,
      loud: -32.5,
      every: [8, 24],
      near: 0.14,
      draw(k) {
        // It groans first and then gives way in a run of tiny breaks, never in one bang.
        const far = afar(k, 1500, 1.8, 1100, 0.7);
        throat(k, { dur: 0.95, attack: 0.5, f: [k.from(66, 84), 112], by: 0.72, mouth: [[260, 210, 4, 1.5], [540, 430, 5, 1]], shake: 14, gain: 0.45, into: far });
        k.play(k.specks(1.1, (t) => k.chance(8 + 34 * Math.sin((t / 1.1) * Math.PI)), (t) => ({ f: k.from(380, 1300), fall: k.from(0.004, 0.014), gain: k.from(0.1, 0.5) * Math.sin((t / 1.1) * Math.PI) ** 0.6, rough: 0.35, soft: 0.0015 })), 0.45, far);
      },
    }],
  },
};

/* ------------------------------------------------------------ which of it is heard */

/** How loud the two beds are. On the way from one to the other the power stays the same. A bed that is silent is not in it. */
export function share(a: BedId | null, b?: BedId | null, mix = 0): Map<BedId, number> {
  const out = new Map<BedId, number>();
  const k = b === undefined ? 0 : Math.min(1, Math.max(0, mix || 0));
  if (a !== null && a === b) return out.set(a, 1);
  const [one, two] = [Math.cos((k * Math.PI) / 2), Math.sin((k * Math.PI) / 2)];
  if (a && one > 0.01) out.set(a, one);
  if (b && two > 0.01) out.set(b, two);
  return out;
}

/** How loud a layer is while the wind blows so hard, 0 to 1. */
export function swell({ calm = 1 }: Pick<Layer, 'calm'>, gust: number): number {
  const v = Math.min(1, Math.max(0, gust || 0));
  return calm + (1 - calm) * v;
}

/** Says when the next one falls. */
export class Rarely {
  private next: number | null = null;

  constructor(
    private readonly rnd: () => number,
    private readonly every: readonly [number, number],
  ) {}

  due(now: number): boolean {
    const [least, most] = this.every;
    // Whoever comes in does not wait for the whole pause, but is not greeted with it either.
    this.next ??= now + 1 + this.rnd() * (most - 1);
    if (now < this.next) return false;
    this.next = now + least + this.rnd() * (most - least);
    return true;
  }
}

/* ------------------------------------------------------------ playing it */

export interface Drawn {
  layers: AudioBuffer[];
  drops: AudioBuffer[][];
}

const seedOf = (id: BedId, n: number): number => [...id].reduce((h, c) => (h * 33 + c.charCodeAt(0)) >>> 0, n + 17);

/** Draws a bed. `more` says after every piece whether the rest is still wanted. */
export async function drawBed(id: BedId, more: () => boolean = () => true): Promise<Drawn | null> {
  const { layers, drops } = BEDS[id];
  const out: Drawn = { layers: [], drops: [] };
  for (const [i, l] of layers.entries()) {
    const long = l.seconds + LEAD;
    out.layers.push(level(seamless(await render(seedOf(id, i), 2, long, RATE, (k) => l.draw(k, long, l.seconds - l.loop)), LEAD, l.loop), l.loud));
    await breathe();
    if (!more()) return null;
  }
  for (const [i, d] of drops.entries()) {
    const takes: AudioBuffer[] = [];
    for (let t = 0; t < (d.takes ?? 1); t++) {
      takes.push(level(finish(await render(seedOf(id, 100 + i * 10 + t), d.wide ? 2 : 1, d.seconds, RATE, (k) => d.draw(k, t)), d.seconds * 0.1), d.loud));
      await breathe();
      if (!more()) return null;
    }
    out.drops.push(takes);
  }
  return out;
}

/** Time constants in seconds: a bed that comes or goes takes about a second and a half, a changed mix is followed faster. */
const SLOW = 0.5;
const SOFT = 0.18;
const BREEZE = 0.4;
/** How often it is looked whether something falls, in ms. */
const TICK = 250;

interface Playing {
  out: GainNode;
  level: number;
  /** Until then it is still coming in. */
  young: number;
  parts: { source: AudioBufferSourceNode; gain: GainNode; layer: Layer }[];
  rare: Rarely[];
}

/** Plays the sound of the place where one is, and of the next one while one walks over. */
export class Beds {
  private readonly rnd: () => number;
  private readonly drawn = new Map<BedId, Drawn>();
  private readonly asked = new Set<BedId>();
  private readonly playing = new Map<BedId, Playing>();
  private readonly water: BiquadFilterNode;
  private readonly timer: ReturnType<typeof setInterval>;
  /** One bed after the other, so that a weak phone still has room for the picture. */
  private line: Promise<void> = Promise.resolve();
  private a: BedId | null = null;
  private b: BedId | null | undefined;
  private mix = 0;
  private blow = 0;
  private blown = 0;
  private gone = false;

  constructor(
    private readonly ctx: AudioContext,
    seed: number,
    outs: Outs = mixer,
  ) {
    this.rnd = dice(seed);
    this.water = ctx.createBiquadFilter();
    this.water.type = 'lowpass';
    this.water.frequency.value = CLEAR;
    this.water.connect(outs.sfx);
    this.timer = setInterval(() => this.tick(), TICK);
  }

  /** `mix` 0 is only a, 1 is only b. Without b it is a alone. May be called with every frame. */
  play(a: BedId | null, b?: BedId | null, mix = 0): void {
    if (a === this.a && b === this.b && Math.abs(mix - this.mix) < 0.015 && (mix === this.mix || (mix > 0 && mix < 1))) return;
    this.a = a;
    this.b = b;
    this.mix = mix;
    this.follow();
  }

  /** 0 to 1: how hard the wind blows now. */
  gust(v: number): void {
    this.blow = Math.min(1, Math.max(0, v || 0));
    if (Math.abs(this.blow - this.blown) < 0.03) return;
    this.blown = this.blow;
    const t = this.ctx.currentTime;
    for (const { parts } of this.playing.values()) for (const { gain, layer } of parts) if (layer.calm !== undefined) gain.gain.setTargetAtTime(swell(layer, this.blown), t, BREEZE);
  }

  dive(soft: boolean): void {
    dive(this.water, this.ctx.currentTime, soft);
  }

  dispose(): void {
    this.gone = true;
    clearInterval(this.timer);
    setTimeout(() => this.water.disconnect(), 3000);
    for (const id of [...this.playing.keys()]) this.end(id, 0.2);
    this.drawn.clear();
  }

  private tick(): void {
    this.follow();
    if (!mixer.audible.sfx) return;
    const t = this.ctx.currentTime;
    for (const [id, p] of this.playing) p.rare.forEach((r, i) => r.due(t) && this.fall(id, p, i));
  }

  /** Brings what is heard to what is wished. */
  private follow(): void {
    // The slider is all the way down: nothing goes on playing for nobody.
    const wish = mixer.audible.sfx && !this.gone ? share(this.a, this.b, this.mix) : new Map<BedId, number>();
    for (const id of [...this.playing.keys()]) if (!wish.has(id)) this.end(id, mixer.audible.sfx ? SLOW : 0.05);
    // The neighbour is made ready before the first step towards it.
    if (mixer.audible.sfx) for (const id of [this.a, this.b]) if (id) this.ask(id);
    const t = this.ctx.currentTime;
    for (const [id, level] of wish) {
      const p = this.playing.get(id) ?? this.begin(id);
      if (!p || p.level === level) continue;
      p.level = level;
      p.out.gain.setTargetAtTime(level, t, t < p.young ? SLOW : SOFT);
    }
  }

  private wanted(id: BedId): boolean {
    return !this.gone && (this.a === id || this.b === id);
  }

  private ask(id: BedId): void {
    if (this.drawn.has(id) || this.asked.has(id)) return;
    this.asked.add(id);
    this.line = this.line.then(async () => {
      // Somebody who runs through a land does not make its sounds wait in the line for nothing.
      const made = this.wanted(id) ? await drawBed(id, () => this.wanted(id)).catch(() => undefined) : null;
      // Undefined: this browser cannot draw it, so it is not tried again and again.
      if (made === null) this.asked.delete(id);
      if (!made || this.gone) return;
      this.drawn.set(id, made);
      this.follow();
    });
  }

  private begin(id: BedId): Playing | null {
    const made = this.drawn.get(id);
    if (!made) return null;
    const t = this.ctx.currentTime;
    const out = this.ctx.createGain();
    out.gain.setValueAtTime(0, t);
    out.connect(this.water);
    const parts = made.layers.map((buffer, i) => {
      const layer = BEDS[id].layers[i]!;
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(swell(layer, this.blown), t);
      source.connect(gain).connect(out);
      source.start(t, this.rnd() * buffer.duration);
      return { source, gain, layer };
    });
    const p: Playing = { out, level: 0, young: t + SLOW * 3, parts, rare: BEDS[id].drops.map((d) => new Rarely(this.rnd, d.every)) };
    this.playing.set(id, p);
    return p;
  }

  private end(id: BedId, ease: number): void {
    const p = this.playing.get(id)!;
    this.playing.delete(id);
    const t = this.ctx.currentTime;
    p.out.gain.setTargetAtTime(0, t, ease);
    for (const { source } of p.parts) source.stop(t + ease * 7);
    p.parts[0]!.source.onended = () => p.out.disconnect();
  }

  private fall(id: BedId, p: Playing, i: number): void {
    const takes = this.drawn.get(id)?.drops[i];
    if (!takes) return;
    const { near = 0 } = BEDS[id].drops[i]!;
    const s = this.ctx.createBufferSource();
    s.buffer = takes[Math.floor(this.rnd() * takes.length)]!;
    s.playbackRate.value = 1 + (this.rnd() * 2 - 1) * near;
    const g = this.ctx.createGain();
    g.gain.value = 0.55 + 0.45 * this.rnd();
    const place = this.ctx.createStereoPanner();
    place.pan.value = (this.rnd() * 2 - 1) * (s.buffer.numberOfChannels > 1 ? 0.25 : 0.8);
    s.connect(g).connect(place).connect(p.out);
    s.onended = () => place.disconnect();
    s.start();
  }
}
