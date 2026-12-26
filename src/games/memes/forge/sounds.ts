import { sfx, type Note } from '../../../audio/sfx';
import type { SoundId } from './kit';

const tone = (n: Omit<Extract<Note, { kind: 'tone' }>, 'kind'>): Note => ({ kind: 'tone', ...n });
const noise = (n: Omit<Extract<Note, { kind: 'noise' }>, 'kind'>): Note => ({ kind: 'noise', ...n });
/** The same sound a few times, each `gap` seconds later. */
const row = (times: number, gap: number, make: (i: number) => Note[]): Note[] => Array.from({ length: times }, (_, i) => make(i).map((n) => ({ ...n, at: (n.at ?? 0) + i * gap }))).flat();

/** Struck iron: the blow itself, then partials that are not in tune with each other, as in a real anvil. */
const iron = (f: number, gain: number, dur: number): Note[] => [
  noise({ dur: 0.035, f: 3200, to: 1100, q: 0.7, gain: gain * 1.5 }),
  tone({ f: f * 0.24, to: f * 0.12, dur: 0.12, gain: gain * 1.4 }),
  tone({ f, dur, type: 'triangle', gain: gain * 0.62 }),
  tone({ f: f * 2.76, dur: dur * 0.62, gain: gain * 0.34 }),
  tone({ f: f * 5.4, dur: dur * 0.34, gain: gain * 0.16 }),
];

/** What is heard in the forge, one recipe for each name in ./kit. Quiet: a dozen players may send at nearly the same moment. */
export const SOUNDS: Readonly<Record<SoundId, readonly Note[]>> = {
  hammer: iron(660, 0.17, 0.5),
  bighammer: [...iron(390, 0.21, 0.75), noise({ dur: 0.24, f: 300, to: 90, q: 0.7, gain: 0.34 })],
  hiss: [noise({ dur: 0.95, f: 5200, to: 2100, q: 0.5, gain: 0.15, attack: 0.05 }), noise({ dur: 0.4, f: 900, to: 420, q: 1, gain: 0.09, attack: 0.03 })],
  pour: [noise({ dur: 0.95, f: 380, to: 760, q: 2.2, gain: 0.2, attack: 0.18 }), ...row(5, 0.16, (i) => [tone({ f: 170 + ((i * 53) % 90), to: 260 + ((i * 71) % 110), dur: 0.11, gain: 0.07 })])],
  press: [noise({ dur: 0.18, f: 520, to: 110, q: 0.7, gain: 0.46 }), tone({ f: 96, to: 42, dur: 0.3, gain: 0.42 }), noise({ dur: 0.32, f: 4200, to: 2600, q: 0.6, gain: 0.08, at: 0.12, attack: 0.03 })],
  motor: [tone({ f: 74, to: 98, dur: 0.75, type: 'sawtooth', gain: 0.055 }), tone({ f: 149, to: 197, dur: 0.75, type: 'square', gain: 0.018 }), noise({ dur: 0.7, f: 700, q: 1.5, gain: 0.03, attack: 0.12 })],
  chain: row(6, 0.062, (i) => [noise({ dur: 0.03, f: 3400 + ((i * 710) % 1500), q: 3, gain: 0.1 }), tone({ f: 1500 + ((i * 390) % 800), dur: 0.05, type: 'triangle', gain: 0.028 })]),
  zap: row(7, 0.045, (i) => [noise({ dur: 0.04, f: 5200 + ((i * 930) % 2200), q: 0.8, gain: 0.11 }), tone({ f: 118, to: 104, dur: 0.045, type: 'sawtooth', gain: 0.05 })]),
  laser: [tone({ f: 1240, to: 1180, dur: 0.6, type: 'sawtooth', gain: 0.018 }), tone({ f: 2486, to: 2360, dur: 0.6, gain: 0.02 }), noise({ dur: 0.58, f: 6400, q: 1.2, gain: 0.05, attack: 0.05 })],
  coin: [tone({ f: 1980, dur: 0.55, type: 'triangle', gain: 0.1 }), tone({ f: 2965, dur: 0.42, gain: 0.05 }), tone({ f: 5230, dur: 0.2, gain: 0.022 }), noise({ dur: 0.02, f: 5000, q: 1, gain: 0.12 })],
  gears: row(8, 0.075, (i) => [noise({ dur: 0.022, f: i % 2 ? 1500 : 2100, q: 2.4, gain: 0.14 }), tone({ f: i % 2 ? 230 : 290, dur: 0.03, type: 'triangle', gain: 0.07 })]),
  latch: [noise({ dur: 0.03, f: 1900, q: 1.4, gain: 0.26 }), tone({ f: 250, to: 150, dur: 0.07, type: 'triangle', gain: 0.17 }), noise({ dur: 0.025, f: 2700, q: 2, gain: 0.12, at: 0.075 })],
  paper: [noise({ dur: 0.2, f: 1700, to: 4100, q: 0.9, gain: 0.13, attack: 0.07 }), noise({ dur: 0.05, f: 2900, to: 1500, q: 1, gain: 0.1, at: 0.2 })],
  magic: row(5, 0.075, (i) => [tone({ f: [523, 659, 784, 988, 1319][i]!, dur: 0.5, type: 'triangle', gain: 0.055 }), tone({ f: [1046, 1318, 1568, 1976, 2637][i]!, dur: 0.3, gain: 0.018 })]),
  roar: [noise({ dur: 0.85, f: 190, to: 330, q: 1.1, gain: 0.4, attack: 0.14 }), tone({ f: 84, to: 58, dur: 0.8, type: 'sawtooth', gain: 0.085 }), tone({ f: 127, to: 81, dur: 0.7, type: 'sawtooth', gain: 0.04 })],
  fall: [tone({ f: 1500, to: 240, dur: 0.75, gain: 0.05 }), noise({ dur: 0.75, f: 2600, to: 500, q: 1.3, gain: 0.1, attack: 0.3 })],
  boom: [noise({ dur: 0.6, f: 330, to: 60, q: 0.5, gain: 0.55 }), tone({ f: 82, to: 31, dur: 0.6, gain: 0.46 }), ...row(4, 0.09, (i) => [noise({ dur: 0.05, f: 1100 + ((i * 370) % 900), q: 1, gain: 0.07, at: 0.24 })])],
  meow: [tone({ f: 560, to: 940, dur: 0.16, type: 'triangle', gain: 0.085 }), tone({ f: 940, to: 520, dur: 0.3, type: 'triangle', gain: 0.085, at: 0.14 }), tone({ f: 1870, to: 1050, dur: 0.26, gain: 0.022, at: 0.15 })],
  stamp: [noise({ dur: 0.09, f: 760, to: 230, q: 0.7, gain: 0.42 }), tone({ f: 150, to: 66, dur: 0.14, gain: 0.34 })],
  print: row(9, 0.055, (i) => [noise({ dur: 0.03, f: 2400 + (i % 3) * 420, q: 3, gain: 0.075 }), tone({ f: 420 + (i % 3) * 60, dur: 0.028, type: 'square', gain: 0.017 })]),
  fold: [noise({ dur: 0.14, f: 900, to: 2100, q: 1.2, gain: 0.13, attack: 0.05 }), ...iron(820, 0.055, 0.26).map((n) => ({ ...n, at: (n.at ?? 0) + 0.12 }))],
  fire: [noise({ dur: 0.8, f: 480, to: 1150, q: 0.6, gain: 0.26, attack: 0.16 }), ...row(6, 0.11, (i) => [noise({ dur: 0.022, f: 2300 + ((i * 830) % 1700), q: 1.6, gain: 0.1, at: 0.08 })])],
  ding: [tone({ f: 1568, dur: 0.6, type: 'triangle', gain: 0.1 }), tone({ f: 3140, dur: 0.35, gain: 0.03 })],
  swish: [noise({ dur: 0.22, f: 700, to: 2900, q: 0.9, gain: 0.13, attack: 0.08 })],
};

export const ring = (id: SoundId): void => sfx.notes(SOUNDS[id]);
