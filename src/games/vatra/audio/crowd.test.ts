import { describe, expect, it } from 'vitest';
import { Crowd, hear, nearest, soulStep } from './crowd';

describe('the crowd of blows', () => {
  it('lets a single blow through at full loudness', () => {
    expect(new Crowd(0.05, 4, 6).take(1, 1)).toEqual({ count: 1, gain: 1 });
  });

  it('plays a few of sixty, and those softer', () => {
    const { count, gain } = new Crowd(0.05, 4, 6).take(1, 60);
    expect(count).toBeGreaterThan(1);
    expect(count).toBeLessThanOrEqual(4);
    expect(gain).toBeLessThan(0.7);
  });

  it('never starts more than four in 50 ms, however the frames fall', () => {
    for (const fps of [30, 60, 144]) {
      const crowd = new Crowd(0.05, 4, 6);
      const times: number[] = [];
      for (let f = 0; f < fps * 2; f++) {
        const { count } = crowd.take(f / fps, 60);
        for (let i = 0; i < count; i++) times.push(f / fps);
      }
      // Two neighbouring spans may meet, so a window is measured from the start of each.
      const spans = new Map<number, number>();
      for (const t of times) spans.set(Math.floor(t / 0.05 + 1e-6), (spans.get(Math.floor(t / 0.05 + 1e-6)) ?? 0) + 1);
      expect(Math.max(...spans.values())).toBeLessThanOrEqual(4);
      expect(times.length / 2).toBeLessThanOrEqual(45);
    }
  });

  it('gets thinner and softer in a long rush and recovers in the quiet after it', () => {
    const crowd = new Crowd(0.05, 4, 6);
    const first = crowd.take(0, 8);
    let late = first;
    for (let f = 1; f < 60; f++) {
      const now = crowd.take(f * 0.05, 8);
      if (now.count) late = now;
    }
    expect(late.count).toBeLessThan(first.count);
    expect(late.gain).toBeLessThan(first.gain);
    expect(late.gain).toBeGreaterThan(0.3);
    const rested = crowd.take(6, 1);
    expect(rested.count).toBe(1);
    expect(rested.gain).toBeCloseTo(1, 2);
  });

  it('asks for nothing when nothing happened', () => {
    expect(new Crowd(0.05, 4, 6).take(0, 0)).toEqual({ count: 0, gain: 0 });
  });
});

describe('where a sound comes from', () => {
  it('is softer the farther away, and on the side where it is', () => {
    const me = { x: 3, z: 1 };
    expect(hear(me, 3, 1)).toEqual({ gain: 1, pan: 0 });
    const gains = [2, 6, 12, 30].map((d) => hear(me, 3 + d, 1).gain);
    expect([...gains].sort((a, b) => b - a)).toEqual(gains);
    expect(hear(me, -20, 1).pan).toBe(-0.8);
    expect(hear(me, 8, 1).pan).toBeGreaterThan(0.2);
  });

  it('picks the nearest few', () => {
    const list = [9, 2, 7, 1, 5, 3].map((x) => ({ x, z: 0 }));
    expect(nearest({ x: 0, z: 0 }, list, 3).map((p) => p.x)).toEqual([1, 2, 3]);
    expect(nearest({ x: 0, z: 0 }, list.slice(0, 1), 3)).toHaveLength(1);
  });
});

it('climbs with every soul and stays below what would be shrill', () => {
  const steps = Array.from({ length: 40 }, (_, n) => soulStep(n));
  expect(steps.slice(0, 9)).toEqual([...steps.slice(0, 9)].sort((a, b) => a - b));
  expect(new Set(steps.slice(0, 9)).size).toBe(9);
  expect(Math.max(...steps)).toBeLessThanOrEqual(19);
  expect(new Set(steps.slice(20)).size).toBeGreaterThan(1);
});
