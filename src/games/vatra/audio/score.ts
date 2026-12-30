import { dice } from './dice';

/**
 * What the music plays, bar by bar, as plain data: no sound is made here. D phrygian, slow, over a drone that never leaves D.
 * All choices come from a seed. Harmony, patterns, rests and the returns of the theme change in stretches of different
 * length, so twenty minutes never settle into a loop.
 */

export type Mood = 'off' | 'menu' | 'night' | 'champion' | 'morok' | 'won' | 'lost';
export type Voice = 'ooh' | 'aah' | 'drum' | 'tom' | 'string' | 'bell' | 'bow' | 'brass';

export interface Note {
  voice: Voice;
  /** Beats from the start of the bar. */
  at: number;
  midi: number;
  gain: number;
  /** Beats, for voices that can hold a note. */
  long: number;
  cents?: number;
}
export interface Bar {
  /** Seconds a beat takes. */
  pace: number;
  notes: Note[];
}

/** Every bar has so many beats. */
export const BEATS = 4;
const TEMPO: Record<Mood, number> = { off: 60, menu: 60, night: 60, champion: 66, morok: 57, won: 62, lost: 56 };

/** Semitones of the mode, counted from D. */
export const MODE = [0, 1, 3, 5, 7, 8, 10] as const;

/** The theme: a leap up like a flame, a sigh, and the slow way down. Semitones from D, three bars. */
export const MOTIF = [
  { step: 0, at: 0, long: 2 },
  { step: 7, at: 2, long: 1 },
  { step: 8, at: 3, long: 1 },
  { step: 7, at: 4, long: 2 },
  { step: 3, at: 6, long: 1 },
  { step: 1, at: 7, long: 1 },
  { step: 0, at: 8, long: 4 },
] as const;
const MOTIF_BARS = 3;
/** The same tune when the night is over: every note a shade lighter. */
const LIGHT: Record<number, number> = { 1: 2, 3: 4, 8: 9 };

/** How loud each part is and how far the filter of the drone opens (Hz). */
export interface Faders {
  drone: number;
  open: number;
  /** The second drone, a tritone higher. Only darkness itself has one. */
  shade: number;
  fire: number;
  choir: number;
  beat: number;
  tom: number;
  string: number;
  metal: number;
  brass: number;
  theme: number;
}

/** Comes in between a and b, softly at both ends. */
const comes = (v: number, a: number, b: number): number => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

export function faders(mood: Mood, press: number): Faders {
  const p = Math.min(1, Math.max(0, press));
  const quiet: Faders = { drone: 0, open: 160, shade: 0, fire: 0, choir: 0, beat: 0, tom: 0, string: 0, metal: 0, brass: 0, theme: 0 };
  switch (mood) {
    case 'off':
      return quiet;
    case 'menu':
      return { ...quiet, drone: 0.62, open: 230, fire: 1, metal: 0.6, theme: 1 };
    case 'night':
      return {
        ...quiet,
        drone: 0.8 + 0.2 * p,
        open: 240 + 420 * p,
        fire: 0.4 - 0.2 * p,
        choir: 0.85 + 0.15 * p,
        beat: comes(p, 0.1, 0.45),
        tom: comes(p, 0.42, 0.75),
        string: comes(p, 0.55, 0.9),
        metal: 0.8,
        theme: 0.85,
      };
    case 'champion':
      return { ...quiet, drone: 0.95, open: 620 + 200 * p, fire: 0.18, choir: 0.66, beat: 0.8, tom: 0.5 + 0.3 * p, string: 0.55 + 0.3 * p, metal: 0.7, brass: 0.95, theme: 0.95 };
    case 'morok':
      return { ...quiet, drone: 1, open: 760, shade: 0.34, fire: 0.12, choir: 0.76, beat: 0.86, tom: 0.62 + 0.2 * p, string: 0.45 + 0.3 * p, metal: 0.9, brass: 0.8, theme: 0.8 };
    case 'won':
      return { ...quiet, drone: 0.42, open: 260, fire: 0.75, choir: 0.9, beat: 0.5, metal: 0.8, theme: 1 };
    case 'lost':
      return { ...quiet, drone: 0.17, open: 170, beat: 0.7, metal: 0.4, theme: 0.9 };
  }
}

/** Chords of the choir over the standing D, with where each of them may go. */
const CHORDS: readonly { notes: readonly number[]; next: readonly number[] }[] = [
  { notes: [50, 57, 65], next: [2, 3, 4, 5] },
  { notes: [50, 57, 62], next: [2, 3, 4, 6] },
  { notes: [51, 58, 67], next: [0, 1, 4] },
  { notes: [53, 58, 62], next: [0, 2, 5, 6] },
  { notes: [50, 55, 58], next: [0, 2, 3, 6] },
  { notes: [48, 55, 63], next: [0, 1, 3] },
  { notes: [53, 57, 60], next: [2, 4, 5] },
];
/** Chords that hurt a little: a half tone or a tritone in each. */
const DARK = [[50, 57, 58], [50, 51, 57], [56, 62, 63], [50, 56, 65], [51, 57, 62]] as const;
/** Morning, and the slow swing between home and the fourth. */
const DAWN = [[50, 57, 66], [55, 59, 62], [50, 57, 66], [54, 57, 62], [55, 57, 62], [52, 57, 62]] as const;

/** Spreads k blows over n steps as evenly as it goes. */
export function spread(k: number, n: number, turn: number): boolean[] {
  return Array.from({ length: n }, (_, i) => ((((i + turn) % n) * k) % n) < k);
}

/** One stretch of the night with a character of its own. */
interface Stretch {
  left: number;
  toms: boolean[];
  cell: (number | null)[];
  /** What keeps silent for a while. */
  rest: 'none' | 'beat' | 'tom' | 'string';
  high: boolean;
}

export class Score {
  private readonly rnd: () => number;
  private mood: Mood = 'off';
  /** Bars since this mood began. */
  private n = 0;
  private chord = 0;
  private chordLeft = 0;
  private stretch: Stretch = { left: 0, toms: [], cell: [], rest: 'none', high: false };
  /** Which bar of the theme is being played, -1 between two of them, and how long it still waits. */
  private theme = -1;
  private wait = 0;
  private singer: 'string' | 'bell' | 'choir' = 'string';
  private bellIn = 2;
  private bowIn = 4;
  private last = -1;

  constructor(seed: number) {
    this.rnd = dice(seed);
  }

  /** The next bar begins with this mood. */
  turn(mood: Mood): void {
    this.mood = mood;
    this.n = 0;
    this.chordLeft = 0;
    this.stretch.left = 0;
    this.theme = -1;
    this.wait = { off: 0, menu: 1, night: 9 + this.whole(4), champion: 2, morok: 1, won: 0, lost: 0 }[mood];
    this.bellIn = mood === 'morok' ? 0 : 1 + this.whole(3);
    this.bowIn = 3 + this.whole(4);
  }

  bar(press: number): Bar {
    const notes: Note[] = [];
    const f = faders(this.mood, press);
    if (this.mood === 'menu') this.menu(notes, f);
    else if (this.mood === 'night') this.night(notes, f, press);
    else if (this.mood === 'champion') this.champion(notes, f, press);
    else if (this.mood === 'morok') this.morok(notes, f, press);
    else if (this.mood === 'won') this.won(notes, f);
    else if (this.mood === 'lost') this.lost(notes, f);
    this.n++;
    return { pace: 60 / TEMPO[this.mood], notes: notes.filter((x) => x.gain > 0.01) };
  }

  /* ------------------------------------------------------------ moods */

  private menu(to: Note[], f: Faders): void {
    const k = this.themeBar(2, 3);
    if (k < 0) return;
    // Now and then it is told an octave lower, and a far bell answers the last note.
    if (k === 0) this.singer = this.rnd() < 0.3 ? 'bell' : 'string';
    this.sing(to, k, { voice: 'string', from: this.singer === 'bell' ? 50 : 62, gain: f.theme });
    // An open low string under each bar carries it.
    to.push({ voice: 'string', at: 0, midi: k === 1 ? 45 : 50, gain: 0.45 * f.theme, long: 3 });
    if (k === 2 && this.rnd() < 0.7) to.push({ voice: 'bell', at: 2, midi: 50, gain: 0.5 * f.metal, long: 6 });
  }

  private night(to: Note[], f: Faders, press: number): void {
    this.move(press);
    const k = this.themeBar(13, 9);
    if (k === 0) this.singer = this.pick(press > 0.6 ? ['choir', 'choir', 'string'] : ['string', 'bell', 'choir']);
    if (k >= 0) this.tell(to, k, f);
    this.choir(to, f.choir, press > 0.8 && this.rnd() < 0.5 ? 'aah' : 'ooh', press);
    this.metal(to, f.metal * (k >= 0 ? 0.5 : 1), 4, 5);
    const { rest } = this.stretch;
    if (rest !== 'beat') this.heart(to, f.beat, press);
    if (rest !== 'tom') this.toms(to, f.tom);
    if (rest !== 'string' && k < 0) this.strings(to, f.string, press);
  }

  private champion(to: Note[], f: Faders, press: number): void {
    this.move(press);
    // The theme in half the time, on brass. In between the brass only swells.
    const k = this.themeBar(4, 3, 2);
    if (k >= 0) this.sing(to, k, { voice: 'brass', from: 50, gain: 0.9 * f.theme, pace: 2 });
    else if (this.n % 2 === 0) {
      const root = this.pick([38, 39, 36, 41]);
      to.push({ voice: 'brass', at: 0, midi: root, gain: 0.8 * f.brass, long: 6 });
      to.push({ voice: 'brass', at: 0.5, midi: root + 7, gain: 0.5 * f.brass, long: 5 });
    }
    this.choir(to, f.choir, 'aah', press);
    for (let b = 0; b < BEATS; b++) {
      to.push({ voice: 'drum', at: b, midi: 38, gain: f.beat * (b % 2 ? 0.55 : 0.95) * this.hand(), long: 1 });
      if (this.rnd() < 0.6) to.push({ voice: 'drum', at: b + 0.5, midi: 41, gain: f.beat * 0.34 * this.hand(), long: 1 });
    }
    if (this.stretch.rest !== 'tom') this.toms(to, f.tom);
    this.strings(to, f.string, press);
    this.metal(to, f.metal, 6, 4);
  }

  private morok(to: Note[], f: Faders, press: number): void {
    this.move(press);
    const k = this.themeBar(2, 2);
    if (k >= 0) {
      this.sing(to, k, { voice: 'brass', from: 38, gain: f.theme });
      // It arrives an octave deeper.
      if (k === MOTIF_BARS - 1) this.sing(to, k, { voice: 'brass', from: 26, gain: 0.55 * f.theme });
    } else if (this.rnd() < 0.7) to.push({ voice: 'brass', at: 0, midi: this.pick([38, 39, 44]), gain: 0.7 * f.brass, long: 4 });
    if (this.chordLeft-- <= 0) {
      this.chordLeft = 1 + this.whole(2);
      const notes = DARK[this.other(DARK.length)]!;
      for (const m of notes) to.push({ voice: 'aah', at: 0, midi: m, gain: 0.62 * f.choir, long: (this.chordLeft + 1) * BEATS });
    }
    for (const [at, g] of [[0, 1], [0.5, 0.5], [2, 0.8], [3.5, 0.45]] as const) if (g > 0.9 || this.rnd() < 0.85) to.push({ voice: 'drum', at, midi: at === 2 ? 36 : 38, gain: f.beat * g * this.hand(), long: 1 });
    this.toms(to, f.tom);
    if (this.stretch.rest !== 'string') this.strings(to, f.string, press, [38, 39, 44, 45, 50, 51]);
    if (this.bellIn-- <= 0) {
      this.bellIn = 2 + this.whole(3);
      to.push({ voice: 'bell', at: 0, midi: this.pick([44, 45, 50]), gain: 0.62 * f.metal, long: 6 });
    }
    if (this.bowIn-- <= 0) {
      this.bowIn = 3 + this.whole(3);
      to.push({ voice: 'bow', at: 1, midi: this.pick([56, 57, 61]), gain: 0.62 * f.metal, long: 6 });
    }
  }

  private won(to: Note[], f: Faders): void {
    const { n } = this;
    if (n < MOTIF_BARS) {
      this.sing(to, n, { voice: 'string', from: 62, gain: f.theme, light: true });
      this.sing(to, n, { voice: 'bell', from: 62, gain: 0.3 * f.metal, light: true });
      this.sing(to, n, { voice: 'aah', from: 62, gain: 0.6 * f.choir, light: true });
      for (const m of DAWN[n]!) to.push({ voice: 'ooh', at: 0, midi: m, gain: 0.6 * f.choir, long: n === 2 ? 10 : 5 });
      if (n !== 1) to.push({ voice: 'drum', at: 0, midi: 38, gain: f.beat, long: 1 });
      return;
    }
    // Then only warmth: one wide chord after another, each a little softer until they stay there.
    if (n < MOTIF_BARS + 2 || this.chordLeft-- > 0) return;
    this.chordLeft = 2 + this.whole(2);
    for (const m of DAWN[2 + this.other(4)]!) to.push({ voice: 'ooh', at: 0, midi: m, gain: Math.max(0.34, 0.5 - n * 0.01) * f.choir, long: (this.chordLeft + 1) * BEATS + 2 });
  }

  private lost(to: Note[], f: Faders): void {
    // The theme comes later and later, sinks out of tune, loses notes and never gets home.
    const falling = [
      [0, 62, 0, 1],
      [2.4, 69, -8, 0.8],
      [4.3, 70, -20, 0.62],
      [7.1, 69, -45, 0.45],
      [11.4, 65, -80, 0.3],
      [16.6, 50, -30, 0.24],
    ] as const;
    for (const [at, midi, cents, gain] of falling) if (Math.floor(at / BEATS) === this.n) to.push({ voice: 'string', at: at % BEATS, midi, cents, gain: gain * f.theme, long: 3 });
    // A heart that slows down.
    for (const [at, gain] of [[0, 1], [0.4, 0.6], [2.2, 0.75], [2.7, 0.4], [5.4, 0.5], [6, 0.26], [10.2, 0.3]] as const)
      if (Math.floor(at / BEATS) === this.n) to.push({ voice: 'drum', at: at % BEATS, midi: 38, gain: gain * f.beat, long: 1 });
    if (this.n > 6) this.metal(to, f.metal, 5, 5);
  }

  /* ------------------------------------------------------------ parts */

  /** Goes on to the next stretch when this one is over. */
  private move(press: number): void {
    const s = this.stretch;
    if (s.left-- > 0) {
      // One note of the pattern of the strings changes now and then.
      if (s.cell.length && this.rnd() < 0.55) s.cell[1 + this.whole(s.cell.length - 1)] = this.rnd() < 0.25 ? null : this.whole(5);
      return;
    }
    const steps = this.rnd() < 0.7 ? 8 : 6;
    this.stretch = {
      left: 4 + this.whole(8),
      toms: spread(2 + this.whole(press > 0.7 ? 4 : 3), 8, this.whole(8)),
      cell: Array.from({ length: steps }, (_, i) => (i === 0 ? 0 : this.rnd() < 0.24 ? null : this.whole(5))),
      rest: this.pick(['none', 'none', 'none', 'beat', 'tom', 'string']),
      high: this.rnd() < 0.35,
    };
  }

  /** The bar of the theme that is due now, or -1. After it there is a pause of `rest` bars and up to `more` on top. */
  private themeBar(rest: number, more: number, bars = MOTIF_BARS): number {
    if (this.theme >= 0 && ++this.theme >= bars) {
      this.theme = -1;
      this.wait = rest + this.whole(more + 1);
    }
    if (this.theme < 0 && this.wait-- <= 0) this.theme = 0;
    return this.theme;
  }

  /** One bar of the theme. `pace` 2 plays it twice as fast. */
  private sing(to: Note[], k: number, o: { voice: Voice; from: number; gain: number; pace?: number; light?: boolean }): void {
    const pace = o.pace ?? 1;
    for (const m of MOTIF) {
      const at = m.at / pace - k * BEATS;
      if (at < 0 || at >= BEATS) continue;
      const step = o.light ? (LIGHT[m.step] ?? m.step) : m.step;
      to.push({ voice: o.voice, at, midi: o.from + step, gain: o.gain * (m.long > 1 ? 1 : 0.8), long: (m.long / pace) * 1.15 });
    }
  }

  private tell(to: Note[], k: number, f: Faders): void {
    if (this.singer === 'choir') this.sing(to, k, { voice: 'aah', from: 62, gain: 0.8 * f.theme });
    else this.sing(to, k, { voice: this.singer, from: this.singer === 'bell' ? 50 : 62, gain: (this.singer === 'bell' ? 0.55 : 0.9) * f.theme });
  }

  private choir(to: Note[], gain: number, voice: 'ooh' | 'aah', press: number): void {
    if (this.chordLeft-- > 0) return;
    // Alone in the dark the choir also falls silent for a bar.
    if (this.n && press < 0.5 && this.rnd() < 0.22) return void (this.chordLeft = 0);
    const { next } = CHORDS[this.chord]!;
    this.chord = next[this.whole(next.length)]!;
    const bars = 2 + this.whole(press > 0.6 ? 2 : 3);
    this.chordLeft = bars - 1;
    const { notes } = CHORDS[this.chord]!;
    notes.forEach((m, i) => to.push({ voice, at: i * 0.5 * this.rnd(), midi: m + (this.stretch.high && i === 0 ? 12 : 0), gain: gain * (i === 2 ? 0.42 : 0.56), long: bars * BEATS + 0.8 }));
  }

  private metal(to: Note[], gain: number, rest: number, more: number): void {
    if (this.bellIn-- <= 0) {
      this.bellIn = rest + this.whole(more);
      to.push({ voice: 'bell', at: this.pick([0, 0, 2]), midi: this.pick([50, 50, 45, 57, 51]), gain: gain * (0.4 + 0.3 * this.rnd()), long: 6 });
    }
    if (this.bowIn-- <= 0) {
      this.bowIn = rest + 2 + this.whole(more);
      to.push({ voice: 'bow', at: this.rnd() * 3, midi: this.pick([57, 62, 58, 55]), gain: gain * (0.35 + 0.3 * this.rnd()), long: 6 });
    }
  }

  /** The heartbeat: a blow and its shadow, twice a bar once it gets tense. */
  private heart(to: Note[], gain: number, press: number): void {
    const beats = press > 0.38 ? [0, 2] : [0];
    for (const b of beats) {
      to.push({ voice: 'drum', at: b, midi: 38, gain: gain * (b ? 0.8 : 1) * this.hand(), long: 1 });
      to.push({ voice: 'drum', at: b + 0.36, midi: 36, gain: gain * 0.5 * this.hand(), long: 1 });
    }
    if (press > 0.6 && this.rnd() < 0.35) to.push({ voice: 'drum', at: 3.5, midi: 40, gain: gain * 0.35, long: 1 });
  }

  private toms(to: Note[], gain: number): void {
    if (gain <= 0) return;
    const { toms, left } = this.stretch;
    toms.forEach((on, i) => {
      if (on && this.rnd() < 0.88) to.push({ voice: 'tom', at: i / 2, midi: 45 + this.pick([0, 0, -2, -5]), gain: gain * (i % 4 ? 0.6 : 0.9) * this.hand(), long: 1 });
    });
    // A short run leads over into the next stretch.
    if (left === 0) for (let i = 0; i < 3; i++) to.push({ voice: 'tom', at: 3.25 + i * 0.25, midi: 47 - i * 2, gain: gain * (0.45 + i * 0.15), long: 1 });
  }

  private strings(to: Note[], gain: number, press: number, pool?: readonly number[]): void {
    if (gain <= 0) return;
    // Mostly the notes of the chord that is sung right now, over an open D.
    const tones = pool ?? [50, 57, ...CHORDS[this.chord]!.notes.map((m) => (m < 53 ? m + 12 : m))];
    const { cell } = this.stretch;
    for (let i = 0; i < 8; i++) {
      const pick = cell[(this.n * 8 + i) % cell.length];
      if (pick == null) continue;
      const midi = tones[pick % tones.length]!;
      to.push({ voice: 'string', at: i / 2, midi, gain: gain * (i % 4 ? 0.33 : 0.46) * this.hand(), long: 1 });
      if (press > 0.82 && this.rnd() < 0.2) to.push({ voice: 'string', at: i / 2 + 0.25, midi, gain: gain * 0.2, long: 1 });
    }
  }

  /* ------------------------------------------------------------ chance */

  private whole(n: number): number {
    return Math.floor(this.rnd() * n);
  }
  private pick<T>(list: readonly T[]): T {
    return list[this.whole(list.length)]!;
  }
  /** Another number than last time. */
  private other(n: number): number {
    const i = this.whole(this.last < 0 ? n : n - 1);
    return (this.last = this.last >= 0 && i >= this.last ? i + 1 : i);
  }
  /** No two blows of a hand are alike. */
  private hand(): number {
    return 0.86 + this.rnd() * 0.24;
  }
}
