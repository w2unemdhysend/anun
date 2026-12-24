import { describe, expect, it } from 'vitest';
import { GESTURES, gesture, ponder, touchOf, type GestureId, type Pose } from './gesture';

const N = 240;
const run = (id: GestureId, seed = 3): Pose[] => Array.from({ length: N + 1 }, (_, i) => ({ ...gesture(id, i / N, touchOf(seed)) }));
const speeds = (p: Pose[]): number[] => p.slice(1).map((q, i) => (q.go - p[i]!.go) * N);
const peak = (v: number[]): number => v.indexOf(Math.max(...v)) / v.length;

describe('a card moves as if a hand moved it', () => {
  it.each(GESTURES)('%s begins where the card lies and never jumps', (id) => {
    for (const seed of [0, 1, 2, 7, 40]) {
      const p = run(id, seed);
      for (const v of Object.values(p[0]!)) expect(Math.abs(v)).toBeLessThan(1e-9);
      p.slice(1).forEach((q, i) => {
        for (const key of ['go', 'lift', 'sway', 'pitch', 'roll', 'bend', 'flip', 'back', 'slip'] as const) expect(Math.abs(q[key] - p[i]![key])).toBeLessThan(0.04);
        expect(q.lift).toBeGreaterThan(-1e-9);
      });
    }
  });

  it.each(GESTURES)('%s arrives, level and turned the right way', (id) => {
    const end = run(id).at(-1)!;
    expect(end.go).toBeCloseTo(1);
    expect(end.slip).toBeLessThan(0.3);
    expect(end.flip).toBeCloseTo(1);
    for (const key of ['lift', 'sway', 'pitch', 'roll', 'bend', 'back'] as const) expect(end[key]).toBeCloseTo(0);
  });

  it('a throw begins with a small swing backwards', () => {
    for (const id of ['toss', 'slap'] as const) {
      const p = run(id);
      const at = p.findIndex((q) => q.back === Math.max(...p.map((x) => x.back))) / N;
      expect(at).toBeGreaterThan(0.05);
      expect(at).toBeLessThan(0.3);
      expect(p[Math.round(at * N)]!.go).toBeLessThan(0.05);
    }
  });

  it('an arm is fastest before the middle of its way, and a card in the air loses speed', () => {
    const v = speeds(run('toss'));
    expect(peak(v)).toBeGreaterThan(0.25);
    expect(peak(v)).toBeLessThan(0.55);
    expect(v.at(-1)!).toBeLessThan(Math.max(...v) * 0.6);
    // It still has some speed when it touches the table: the rest is a slide.
    expect(v.at(-1)!).toBeGreaterThan(0.1);
    expect(run('toss').at(-1)!.slip).toBeGreaterThan(0.05);
    expect(Math.abs(run('toss').at(-1)!.turn)).toBeGreaterThan(0.02);
  });

  it('a slap gathers speed until it hits', () => {
    const p = run('slap');
    const lift = p.map((q) => q.lift);
    expect(peak(lift)).toBeGreaterThan(0.5);
    expect(p.at(-1)!.go).toBe(1);
  });

  it('a card is dragged off the pile before it is lifted', () => {
    const p = run('pull');
    const loose = p.find((q) => q.go > 0.03)!;
    expect(loose.lift).toBeLessThan(0.1);
    // And a careful hand comes to rest without a bump.
    expect(speeds(p).at(-1)!).toBeLessThan(0.1);
  });

  it('a dealt card stays low and spins', () => {
    const p = run('deal');
    expect(Math.max(...p.map((q) => q.lift))).toBeLessThan(0.6);
    expect(Math.max(...p.map((q) => Math.abs(q.turn)))).toBeGreaterThan(1);
    expect(p.at(-1)!.turn).toBeCloseTo(0);
  });

  it('somebody who thinks tries one card after another, and never one that is not there', () => {
    const tried = new Set<number>();
    for (let t = 0; t < 30; t += 0.05) {
      const { card, up } = ponder(t, 2, 6);
      expect(card).toBeGreaterThanOrEqual(0);
      expect(card).toBeLessThan(6);
      expect(up).toBeGreaterThanOrEqual(0);
      expect(up).toBeLessThanOrEqual(1);
      if (up > 0.9) tried.add(card);
    }
    expect(tried.size).toBeGreaterThan(3);
  });

  it('nobody moves the same way twice, yet never wildly', () => {
    const all = Array.from({ length: 40 }, (_, i) => touchOf(i));
    expect(new Set(all.map((t) => JSON.stringify(t))).size).toBe(40);
    expect(touchOf(5)).toEqual(touchOf(5));
    for (const t of all) for (const v of [t.lift, t.sway, t.wind]) expect(Math.abs(v - 1)).toBeLessThanOrEqual(0.35);
  });
});
