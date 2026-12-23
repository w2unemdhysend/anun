import { describe, expect, it } from 'vitest';
import { FRESH, FULL_SHARDS, pick, planOf, TIERS, tune, type Tier } from '../perf/tiers';
import { dropsOf, weather } from './weather';

const plan = (tier: Tier) => planOf(pick(FRESH, tier), 'high');

describe('weather over the terrace', () => {
  const hour = Array.from({ length: 3600 }, (_, t) => weather(t));

  it('never stops raining and never asks for more than there is', () => {
    for (const w of hour) {
      expect(w.rain).toBeGreaterThan(0.5);
      expect(w.rain).toBeLessThanOrEqual(1);
    }
  });

  it('swells and calms down, so it does not sound or look like a loop', () => {
    const rain = hour.map((w) => w.rain);
    expect(Math.max(...rain) - Math.min(...rain)).toBeGreaterThan(0.25);
  });

  it('changes slowly: drops in the air never jump sideways between two frames', () => {
    for (let t = 0; t < 600; t += 0.1) {
      const [a, b] = [weather(t), weather(t + 1 / 60)];
      expect(Math.hypot(b.wind[0] - a.wind[0], b.wind[1] - a.wind[1])).toBeLessThan(0.12);
      expect(Math.abs(b.rain - a.rain)).toBeLessThan(0.01);
    }
  });

  it('blows harder when it pours', () => {
    const sorted = [...hour].sort((a, b) => a.rain - b.rain);
    const mean = (l: typeof hour) => l.reduce((s, w) => s + Math.hypot(...w.wind), 0) / l.length;
    expect(mean(sorted.slice(-400))).toBeGreaterThan(mean(sorted.slice(0, 400)));
  });
});

describe('how much rain a preset can carry', () => {
  it('grows with the preset and is nothing at all on Ultra-Lite', () => {
    const drops = TIERS.map((t) => dropsOf(plan(t).shards));
    expect(drops[0]).toBe(0);
    for (let i = 1; i < drops.length; i++) expect(drops[i]!).toBeGreaterThan(drops[i - 1]!);
    expect(dropsOf(FULL_SHARDS)).toBeLessThanOrEqual(3000);
  });

  it('computes waves only on High and Ultra, finer on Ultra', () => {
    expect(TIERS.map((t) => plan(t).waves)).toEqual([0, 0, 0, 512, 1024]);
  });

  it('has no waves without drops', () => {
    expect(planOf(tune(pick(FRESH, 'ultra'), 'high', { ambience: 'off' }), 'high').waves).toBe(0);
  });
});
