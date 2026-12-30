import { describe, expect, it } from 'vitest';
import { BEATS, faders, MODE, MOTIF, Score, spread, type Bar, type Mood, type Note } from './score';

const play = (mood: Mood, bars: number, press: number | ((n: number) => number) = 0.5, seed = 1): Bar[] => {
  const score = new Score(seed);
  score.turn(mood);
  return Array.from({ length: bars }, (_, n) => score.bar(typeof press === 'number' ? press : press(n)));
};
const all = (bars: Bar[]): Note[] => bars.flatMap((b) => b.notes);
const tuned = (n: Note): boolean => n.voice !== 'drum' && n.voice !== 'tom';
/** What is played in a bar, without how hard. */
const shape = (b: Bar): string => b.notes.map((n) => `${n.voice}${n.midi}@${n.at.toFixed(2)}`).sort().join(' ');
/** A whole night of 20 minutes at 60 beats a minute. */
const NIGHT = 300;

describe('the score', () => {
  it('is the same night for the same seed and another one for another', () => {
    const a = play('night', 60, 0.7, 5).map(shape);
    expect(play('night', 60, 0.7, 5).map(shape)).toEqual(a);
    expect(play('night', 60, 0.7, 6).map(shape)).not.toEqual(a);
  });

  it('keeps the night and the champion in D phrygian', () => {
    for (const mood of ['menu', 'night', 'champion'] as const) for (const n of all(play(mood, 80, 0.9)).filter(tuned)) expect(MODE).toContain((n.midi - 38 + 120) % 12);
  });

  it('never repeats eight bars during a whole night', () => {
    for (const seed of [1, 2, 3]) {
      const bars = play('night', NIGHT, (n) => Math.min(1, n / 200), seed).map(shape);
      const eights = bars.slice(0, -8).map((_, i) => bars.slice(i, i + 8).join('|'));
      expect(new Set(eights).size).toBe(eights.length);
    }
  });

  it('brings the theme back again and again, but with long pauses', () => {
    for (const seed of [1, 2, 3, 4]) {
      const bars = play('night', NIGHT, 0, seed);
      // Without pressure only the theme has the half tone above the fifth right after it.
      const starts = bars.map((b) => (['string', 'bell', 'aah'] as const).some((v) => [0, 7, 8].every((s, i) => b.notes.some((n) => n.voice === v && n.at === MOTIF[i]!.at && (n.midi - 50) % 12 === s))));
      const count = starts.filter(Boolean).length;
      expect(count).toBeGreaterThan(8);
      expect(count).toBeLessThan(26);
    }
  });

  it('lets the parts come in one after the other', () => {
    const voices = (p: number): Set<string> => new Set(all(play('night', 60, p)).map((n) => n.voice));
    expect(voices(0).has('drum') || voices(0).has('tom')).toBe(false);
    expect(voices(0).has('ooh')).toBe(true);
    expect(voices(0.35).has('drum')).toBe(true);
    expect(voices(0.35).has('tom')).toBe(false);
    expect(voices(0.65).has('tom')).toBe(true);
    for (const part of ['beat', 'tom', 'string', 'drone', 'open'] as const) for (let p = 0; p < 1; p += 0.05) expect(faders('night', p + 0.05)[part]).toBeGreaterThanOrEqual(faders('night', p)[part]);
  });

  it('never asks for more than a small orchestra', () => {
    for (const mood of ['menu', 'night', 'champion', 'morok', 'won', 'lost'] as const)
      for (const bar of play(mood, 200, 1)) {
        expect(bar.notes.length).toBeLessThan(42);
        for (const n of bar.notes) {
          expect(n.at).toBeGreaterThanOrEqual(0);
          expect(n.at).toBeLessThan(BEATS);
          expect(n.gain).toBeLessThanOrEqual(1.2);
        }
      }
  });

  it('puts the theme into the bass when Morok is here', () => {
    const low = all(play('morok', 12)).filter((n) => n.voice === 'brass' && n.midi < 50);
    for (const m of MOTIF) expect(low.some((n) => n.midi === 38 + m.step)).toBe(true);
  });

  it('ends in light after a victory', () => {
    const notes = all(play('won', 60)).filter(tuned);
    expect(notes.some((n) => n.midi % 12 === 6)).toBe(true);
    // No F and no E flat any more: neither belongs to D major.
    expect(notes.some((n) => n.midi % 12 === 5 || n.midi % 12 === 3)).toBe(false);
  });

  it('falls apart after a defeat and leaves almost nothing', () => {
    const bars = play('lost', 60);
    expect(bars.slice(0, 5).flatMap((b) => b.notes).some((n) => (n.cents ?? 0) < -30)).toBe(true);
    expect(all(bars.slice(6)).length).toBeLessThan(28);
  });

  it('is silent when it is off', () => {
    expect(all(play('off', 20, 1))).toEqual([]);
  });
});

it('spreads blows evenly', () => {
  for (let k = 1; k <= 8; k++) for (let turn = 0; turn < 8; turn++) expect(spread(k, 8, turn).filter(Boolean)).toHaveLength(k);
  expect(spread(2, 8, 0)).toEqual([true, false, false, false, true, false, false, false]);
});
