import { describe, expect, it } from 'vitest';
import { Gauge, Patience } from './loading';

describe('how far the game has come', () => {
  const gauge = () => new Gauge({ code: 40, table: 50, games: 10 });

  it('adds up what every part has brought', () => {
    const g = gauge();
    expect(g.share).toBe(0);
    g.set('code', 1);
    expect(g.share).toBeCloseTo(0.4);
    g.set('table', 0.5);
    expect(g.share).toBeCloseTo(0.65);
    expect(g.full).toBe(false);
    g.set('table', 1);
    g.set('games', 1);
    expect(g.share).toBe(1);
    expect(g.full).toBe(true);
  });

  it('never goes back and takes no nonsense', () => {
    const g = gauge();
    g.set('table', 0.8);
    g.set('table', 0.2);
    g.set('table', Number.NaN);
    expect(g.share).toBeCloseTo(0.4);
    g.set('table', 7);
    expect(g.share).toBeCloseTo(0.5);
  });

  it('lets the cartridge creep a little further, but never says that it is done', () => {
    const g = gauge();
    let before = 0;
    for (const share of [0, 0.3, 0.6, 0.9, 0.99]) {
      for (const part of ['code', 'table', 'games'] as const) g.set(part, share);
      expect(g.limit).toBeGreaterThan(g.share);
      expect(g.limit).toBeLessThan(1);
      expect(g.limit).toBeGreaterThanOrEqual(before);
      before = g.limit;
    }
  });
});

describe('how long somebody is kept waiting', () => {
  it('offers the way in after a while, and only then', () => {
    const p = new Patience();
    expect(p.look(500, 0.4)).toBe('wait');
    expect(p.look(7900, 0.5)).toBe('wait');
    expect(p.look(8000, 0.5)).toBe('ask');
  });

  it('opens by itself when nothing has moved for a long time', () => {
    const p = new Patience();
    p.look(6000, 0.4);
    expect(p.look(17000, 0.4)).toBe('ask');
    expect(p.look(18000, 0.4)).toBe('open');
  });

  it('goes on waiting for a slow connection that still brings something', () => {
    const p = new Patience();
    for (let at = 6000; at < 60_000; at += 6000) expect(p.look(at, at / 100_000)).not.toBe('open');
  });
});
