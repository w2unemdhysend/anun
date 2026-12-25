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

it('lights playable cards softly at first, whatever the glow of the table, and remembers another choice', async () => {
  const first = await import('./settings');
  expect(first.settings.value.cardGlow).toBe('subtle');
  first.patch({ glow: 0 });
  expect(first.settings.value.cardGlow).toBe('subtle');
  first.patch({ cardGlow: 'vivid' });
  expect(first.glow.value).toBe(0);

  vi.resetModules();
  expect((await import('./settings')).settings.value.cardGlow).toBe('vivid');
  store.set('anun.settings', JSON.stringify({ cardGlow: 'blinding' }));
  vi.resetModules();
  expect((await import('./settings')).settings.value.cardGlow).toBe('subtle');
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

it('gives music and effects the one volume there was before they were split, and the same silence', async () => {
  store.set('anun.settings', JSON.stringify({ volume: 0.35, muted: true }));
  const { settings } = await import('./settings');
  expect(settings.value).toMatchObject({ music: 0.35, sfx: 0.35, musicOff: true, sfxOff: true });
  expect(settings.value).not.toHaveProperty('volume');
  expect(settings.value).not.toHaveProperty('muted');
});

it('remembers music and effects separately once they are changed', async () => {
  const first = await import('./settings');
  first.patch({ music: 0.2, sfxOff: true });
  vi.resetModules();
  const { settings } = await import('./settings');
  expect(settings.value).toMatchObject({ music: 0.2, musicOff: false, sfxOff: true });
});

it('gives the shouts a volume of their own, which starts where the effects are', async () => {
  store.set('anun.settings', JSON.stringify({ sfx: 0.4, sfxOff: true }));
  const first = await import('./settings');
  expect(first.settings.value).toMatchObject({ voice: 0.4, voiceOff: true });
  first.patch({ voice: 0.1, voiceOff: false });
  vi.resetModules();
  const { settings } = await import('./settings');
  expect(settings.value).toMatchObject({ sfx: 0.4, sfxOff: true, voice: 0.1, voiceOff: false });
});

it('silences everything with one key and brings back only what was playing', async () => {
  const { patch, settings, toggleSound } = await import('./settings');
  patch({ musicOff: true });
  toggleSound();
  expect(settings.value).toMatchObject({ musicOff: true, sfxOff: true, voiceOff: true });
  toggleSound();
  expect(settings.value).toMatchObject({ musicOff: true, sfxOff: false, voiceOff: false });
});

it('edits only the slot that is on, and finds all four after a restart', async () => {
  const first = await import('./settings');
  const before = first.settings.value.designs;
  first.patch({ slot: 2 });
  first.setDesign({ theme: 'rain', call: 'horn' });
  expect(first.design.value).toEqual({ ...before[2], theme: 'rain', call: 'horn' });

  vi.resetModules();
  const second = await import('./settings');
  expect(second.settings.value.slot).toBe(2);
  expect(second.settings.value.designs).toEqual(before.map((d, i) => (i === 2 ? { ...d, theme: 'rain', call: 'horn' } : d)));
});

it('moves a look saved before there were slots into slot 1', async () => {
  store.set('anun.settings', JSON.stringify({ theme: 'club', skin: 'noir', back: 'tide', name: 'Bora' }));
  const { design, settings } = await import('./settings');
  expect(settings.value.slot).toBe(0);
  expect(design.value).toMatchObject({ theme: 'club', skin: 'noir', back: 'tide', vfx: 'shockwave', music: 'solar', call: 'fanfare' });
  expect(settings.value).not.toHaveProperty('theme');
});

it('lets it snow in winter for everybody who has not said no, also with settings from before there was snow', async () => {
  store.set('anun.settings', JSON.stringify({ name: 'Bora' }));
  const first = await import('./settings');
  expect(first.settings.value.festive).toBe(true);
  first.patch({ festive: false });

  vi.resetModules();
  const second = await import('./settings');
  expect(second.settings.value.festive).toBe(false);
});
