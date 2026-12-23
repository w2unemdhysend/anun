import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const store = new Map<string, string>();
const page = { documentElement: { lang: 'en' } };
beforeEach(() => {
  store.clear();
  page.documentElement.lang = '';
  vi.resetModules();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('document', page);
});
afterEach(() => vi.unstubAllGlobals());

it('greets a first-time visitor in English', async () => {
  const { lang, t } = await import('./settings');
  expect(lang.value).toBe('en');
  expect(page.documentElement.lang).toBe('en');
  expect(t.value.menu.settings).toBe('Settings');
});

it('switches to Ukrainian at once and remembers it on the next visit', async () => {
  const first = await import('./settings');
  first.patch({ lang: 'uk' });
  expect(first.t.value.menu.settings).toBe('Налаштування');
  expect(page.documentElement.lang).toBe('uk');

  vi.resetModules();
  const second = await import('./settings');
  expect(second.lang.value).toBe('uk');
});

it('falls back to English when the saved language is unknown', async () => {
  store.set('anun.settings', JSON.stringify({ lang: 'xx', name: 'Bora' }));
  const { settings } = await import('./settings');
  expect(settings.value).toMatchObject({ lang: 'en', name: 'Bora' });
});

it('remembers the performance preset, its overrides and the FPS counter', async () => {
  const first = await import('./settings');
  expect(first.settings.value.perf.preset).toBe('auto');
  const { tune, pick } = await import('../perf/tiers');
  const mix = { ...tune(pick(first.settings.value.perf, 'lite'), 'high', { fps: 60 }), meter: true };
  first.patch({ perf: mix });

  vi.resetModules();
  const second = await import('./settings');
  expect(second.settings.value.perf).toEqual(mix);
});

it('turns the old graphics switch into a preset', async () => {
  store.set('anun.settings', JSON.stringify({ quality: 'low' }));
  const { settings } = await import('./settings');
  expect(settings.value.perf.preset).toBe('low');
  expect(settings.value).not.toHaveProperty('quality');
});
