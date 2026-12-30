import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  const store = new Map<string, string>();
  vi.resetModules();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {} }));
  vi.stubGlobal('document', { documentElement: { lang: 'en' } });
});
afterEach(() => vi.unstubAllGlobals());

async function night(at: 'vatra' | 'hub') {
  const perf = await import('./perf');
  const { screen } = await import('./state');
  screen.value = at;
  /** So many seconds with frames that long. */
  return { perf, play: (seconds: number, ms: number) => Array.from({ length: (seconds * 1000) / ms }, () => perf.onFrame(ms)) };
}

describe('a night in VATRA on a slow machine', () => {
  it('gets fewer pixels', async () => {
    const { perf, play } = await night('vatra');
    play(6, 45);
    expect(perf.share.value).toBeLessThan(1);
  });
  it('leaves the looks of the table alone', async () => {
    const { perf, play } = await night('vatra');
    const before = perf.tier.value;
    play(60, 60);
    expect(perf.tier.value).toBe(before);
    expect(perf.offer.value).toBe(false);
  });
  it('is not measured on the shelf of cartridges', async () => {
    const { perf, play } = await night('hub');
    play(20, 60);
    expect(perf.share.value).toBe(1);
  });
});
