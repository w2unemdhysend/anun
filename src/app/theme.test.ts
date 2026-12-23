import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanMode, followSystem, MODES, nextMode, resolveTheme, systemTheme, type Theme, type ThemeMode } from './theme';

/** A pretend operating system whose theme can be flipped while the page is open. */
function os(dark: boolean) {
  const heard = new Set<(e: { matches: boolean }) => void>();
  const query = {
    matches: dark,
    media: '(prefers-color-scheme: dark)',
    addEventListener: (_: string, cb: (e: { matches: boolean }) => void) => void heard.add(cb),
    removeEventListener: (_: string, cb: (e: { matches: boolean }) => void) => void heard.delete(cb),
  };
  return {
    matchMedia: (q: string) => (q === query.media ? query : { matches: false, media: q }),
    flip(to: boolean) {
      query.matches = to;
      for (const cb of [...heard]) cb({ matches: to });
    },
    heard,
  };
}
const throwing = {
  matchMedia: () => {
    throw new Error('blocked');
  },
};

describe('which theme is on', () => {
  it('follows a dark and a light system', () => {
    expect(resolveTheme('system', systemTheme(os(true)))).toBe('dark');
    expect(resolveTheme('system', systemTheme(os(false)))).toBe('light');
  });

  it('is dark when the browser cannot tell what the system wants', () => {
    for (const win of [{}, throwing, { matchMedia: (q: string) => ({ matches: false, media: q && 'not all' }) }]) {
      expect(systemTheme(win)).toBeNull();
      expect(resolveTheme('system', systemTheme(win))).toBe('dark');
    }
  });

  it('is what the player chose, whatever the system says', () => {
    for (const system of ['dark', 'light', null] as const) {
      expect(resolveTheme('dark', system)).toBe('dark');
      expect(resolveTheme('light', system)).toBe('light');
    }
  });

  it('goes round from system to dark to light', () => {
    expect(MODES.map(nextMode)).toEqual(['dark', 'light', 'system']);
  });

  it('takes anything unknown for the system mode', () => {
    expect(['dark', 'light', 'system', 'neon', 1, null, undefined].map(cleanMode)).toEqual(['dark', 'light', 'system', 'system', 'system', 'system', 'system']);
  });
});

describe('a system that changes its theme while the page is open', () => {
  it('is heard until nobody listens any more', () => {
    const win = os(true);
    const seen: (Theme | null)[] = [];
    const stop = followSystem((theme) => seen.push(theme), win);
    win.flip(false);
    win.flip(true);
    stop();
    win.flip(false);
    expect(seen).toEqual(['light', 'dark']);
    expect(win.heard.size).toBe(0);
  });

  it('is heard in old Safari too', () => {
    let tell: (e: { matches: boolean }) => void = () => undefined;
    const seen: (Theme | null)[] = [];
    const stop = followSystem((theme) => seen.push(theme), { matchMedia: (media: string) => ({ matches: true, media, addListener: (cb: typeof tell) => void (tell = cb), removeListener: () => void (tell = () => undefined) }) });
    tell({ matches: false });
    stop();
    tell({ matches: true });
    expect(seen).toEqual(['light']);
  });

  it('is no trouble when the browser has no way to ask', () => {
    expect(() => followSystem(() => undefined, {})()).not.toThrow();
    expect(() => followSystem(() => undefined, throwing)()).not.toThrow();
  });
});

describe('the choice of a player', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.resetModules();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
    vi.stubGlobal('document', { documentElement: { lang: '' } });
  });
  afterEach(() => vi.unstubAllGlobals());
  const visit = async (win: { matchMedia?: unknown }) => {
    vi.resetModules();
    vi.stubGlobal('matchMedia', win.matchMedia);
    return import('./settings');
  };

  it('starts as the system mode and changes together with the system', async () => {
    const win = os(true);
    const { settings, theme } = await visit(win);
    expect(settings.value.scheme).toBe('system');
    expect(theme.value).toBe('dark');
    win.flip(false);
    expect(theme.value).toBe('light');
  });

  it('is remembered on the next visit and no longer moves with the system', async () => {
    const win = os(true);
    const first = await visit(win);
    first.patch({ scheme: 'light' });
    expect(JSON.parse(store.get('anun.settings')!).scheme).toBe('light');

    const second = await visit(win);
    expect(second.theme.value).toBe('light');
    win.flip(false);
    win.flip(true);
    expect(second.theme.value).toBe('light');
  });

  it('works by hand in a browser without matchMedia', async () => {
    const { patch, theme } = await visit({});
    expect(theme.value).toBe('dark');
    patch({ scheme: 'light' });
    expect(theme.value).toBe('light');
  });

  it('is not confused by the table look that older versions kept under the name "theme"', async () => {
    store.set('anun.settings', JSON.stringify({ theme: 'neon' }));
    const { settings } = await visit(os(false));
    expect(settings.value.scheme).toBe('system');
  });
});

describe('the script in index.html that paints the page before anything else loads', () => {
  const html = readFileSync('index.html', 'utf8');
  const code = /<script id="theme-boot">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? 'throw new Error("no boot script")';
  const run = (saved: string | null | Error, win: { matchMedia?: unknown }) => {
    const bar = { content: 'the accent' };
    const page = { documentElement: { dataset: {} as Record<string, string> }, querySelector: (q: string) => (q === 'meta[name=theme-color]' ? bar : null) };
    const localStorage = {
      getItem: () => {
        if (saved instanceof Error) throw saved;
        return saved;
      },
    };
    new Function('document', 'localStorage', 'matchMedia', code)(page, localStorage, win.matchMedia);
    return { theme: page.documentElement.dataset.theme, bar: bar.content };
  };

  it('stands in the head before the game itself', () => {
    expect(html.indexOf('theme-boot')).toBeGreaterThan(0);
    expect(html.indexOf('theme-boot')).toBeLessThan(html.indexOf('</head>'));
  });

  it('comes to the same theme as the game for every choice and every system', () => {
    for (const scheme of [...MODES, 'neon', undefined] as ThemeMode[])
      for (const win of [os(true), os(false), {}, throwing]) expect(run(JSON.stringify({ scheme }), win).theme, `${scheme}`).toBe(resolveTheme(cleanMode(scheme), systemTheme(win)));
  });

  it('survives an empty, broken or forbidden storage', () => {
    for (const saved of [null, 'null', '{oops', new Error('blocked')]) {
      expect(run(saved, os(false)).theme).toBe('light');
      expect(run(saved, os(true)).theme).toBe('dark');
    }
  });

  it('gives the bars of a phone the colour of the page: the accent in the tag is only for link previews', () => {
    const page = (theme: Theme) => new RegExp(theme === 'light' ? /html\[data-theme='light'\] \{ background: (#\w+)/ : /html \{ background: (#\w+)/).exec(html)![1];
    for (const theme of ['dark', 'light'] as const) expect(run(JSON.stringify({ scheme: theme }), {}).bar).toBe(page(theme));
  });
});
