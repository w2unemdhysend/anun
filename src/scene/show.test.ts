import { describe, expect, it } from 'vitest';
import { FRESH, pick, planOf, type Tier } from '../perf/tiers';
import { showOf } from './show';

const plan = (tier: Tier) => planOf(pick(FRESH, tier), 'high');

describe('light and motion of the show', () => {
  it('blooms only where the preset has post-processing', () => {
    expect(showOf(plan('ultra'), 1, false).bloom).toBeGreaterThan(0);
    expect(showOf(plan('high'), 1, false).bloom).toBeGreaterThan(0);
    for (const t of ['balanced', 'low', 'lite'] as const) expect(showOf(plan(t), 1, false)).toMatchObject({ film: false, bloom: 0 });
  });

  it('follows the glow slider smoothly down to nothing', () => {
    const at = (glow: number) => showOf(plan('ultra'), glow, false).bloom;
    const steps = [0, 0.1, 0.25, 0.5, 0.75, 1].map(at);
    expect(steps[0]).toBe(0);
    for (let i = 1; i < steps.length; i++) expect(steps[i]!).toBeGreaterThan(steps[i - 1]!);
    expect(at(0.1)).toBeLessThan(0.2 * at(1));
  });

  it('keeps film colours, lamps and highlights at 0% glow, so materials still look rich', () => {
    const dark = showOf(plan('ultra'), 0, false);
    expect(dark.film).toBe(true);
    expect(dark.bloom).toBe(0);
    expect(dark.flash).toBe(0);
    expect(dark.gloss).toBe(1);
    expect(dark.lamps).toBeGreaterThan(0.3);
  });

  it('takes shake and flashes away in Eye-Comfort and slows everything that drifts', () => {
    for (const t of ['ultra', 'balanced', 'lite'] as const) {
      const calm = showOf(plan(t), 1, true);
      const full = showOf(plan(t), 1, false);
      expect(calm).toMatchObject({ shake: 0, flash: 0 });
      expect(full).toMatchObject({ shake: 1, flash: 1 });
      expect(calm.gloss).toBeLessThan(full.gloss);
      expect(calm.drift).toBeLessThan(0.5);
      expect(calm.bloom).toBeLessThanOrEqual(full.bloom * 0.6);
    }
  });
});
