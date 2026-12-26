import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { P } from '../ui/icons';
import { kitFiles } from './files';
import { readThemes, RADII, type Theme } from './tokens';

const text = (path: string): string => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const css = text('src/theme.css');
const themes = readThemes(css);
const files = kitFiles(css);
const tokens = JSON.parse(text('figma-export/design-tokens.json')) as Record<string, any>;

/** Every token of a tree with its path. */
function* leaves(node: Record<string, any>, path: string[] = []): Generator<[string, { $type: string; $value: any }]> {
  for (const [key, v] of Object.entries(node)) {
    if (key.startsWith('$') || typeof v !== 'object') continue;
    if ('$value' in v) yield [[...path, key].join('.'), v];
    else yield* leaves(v, [...path, key]);
  }
}
const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string): number => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
};

describe('the colours of both themes', () => {
  test('name the same roles', () => {
    expect([...themes.light.keys()].sort()).toEqual([...themes.dark.keys()].sort());
  });

  test('match what index.html paints before the styles arrive', () => {
    const page = text('index.html');
    expect(page).toContain(`html { background: ${themes.dark.get('bg-surface')}; }`);
    expect(page).toContain(`html[data-theme='light'] { background: ${themes.light.get('bg-surface')}; }`);
    expect(page).toContain(`.content = theme === 'light' ? '${themes.light.get('bg-surface')}' : '${themes.dark.get('bg-surface')}'`);
  });

  test('match what the invite page paints, and link previews get the yellow of the game', () => {
    const invite = text('public/join/index.html');
    expect(invite).toContain(`html { background: ${themes.dark.get('bg-surface')}; }`);
    expect(invite).toContain(`.content = '${themes.dark.get('bg-surface')}'`);
    for (const page of [text('index.html'), invite]) expect(page).toContain(`<meta name="theme-color" content="${themes.core.get('yellow')}" />`);
  });

  test.each<[Theme, string, string]>(
    (['dark', 'light'] as const).flatMap((theme) => [
      // Plates: what lies on the page.
      ...['bg-elevated', 'bg-panel', 'bg-raised', 'bg-quiet', 'bg-sunken', 'bg-selected', 'bg-own'].map((bg): [Theme, string, string] => [theme, 'text-primary', bg]),
      ...['bg-elevated', 'bg-panel', 'bg-raised', 'bg-sunken'].map((bg): [Theme, string, string] => [theme, 'text-muted', bg]),
      ...['accent-good', 'accent-warn', 'accent-bad'].map((ink): [Theme, string, string] => [theme, ink, 'bg-panel']),
      // Ground: the page itself, keys, and plates over the table.
      ...['bg-surface', 'bg-tool', 'bg-key', 'bg-hud', 'ground-sunken', 'ground-raised', 'ground-hover'].map((bg): [Theme, string, string] => [theme, 'ground-text', bg]),
      ...['bg-surface', 'bg-tool', 'bg-hud', 'ground-sunken'].map((bg): [Theme, string, string] => [theme, 'ground-muted', bg]),
      ...['ground-gold', 'ground-good', 'ground-warn', 'ground-bad'].flatMap((ink) => ['bg-tool', 'bg-hud'].map((bg): [Theme, string, string] => [theme, ink, bg])),
      [theme, 'text-inverse', 'bg-inverse'],
      [theme, 'ground-inverse-text', 'ground-inverse'],
      [theme, 'tile-text', 'tile'],
    ]),
  )('%s: %s can be read on %s', (theme, ink, bg) => {
    expect(contrast(themes[theme].get(ink)!, themes[theme].get(bg)!)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('design-tokens.json', () => {
  test('holds what the styles say today', () => {
    expect(text('figma-export/design-tokens.json')).toBe(files['design-tokens.json']);
  });

  test('has a shared, a dark and a light set in the Design Tokens format', () => {
    expect(tokens.$metadata.tokenSetOrder).toEqual(['core', 'dark', 'light']);
    expect(tokens.$themes.map((t: { name: string }) => t.name)).toEqual(['Dark', 'Light']);
    const names = (set: string): string[] => [...leaves(tokens[set])].map(([path]) => path);
    expect(names('dark')).toEqual(names('light'));
    expect(names('dark')).toContain('color.bg.surface');
    expect(tokens.light.color.bg.surface.$value).toBe(themes.light.get('bg-surface'));
  });

  test('gives every token a type and a value of that type', () => {
    const all = ['core', 'dark', 'light'].flatMap((set) => [...leaves(tokens[set])]);
    const shape: Record<string, (v: any) => boolean> = {
      color: (v) => /^#([\da-f]{6}|[\da-f]{8})$/i.test(v),
      dimension: (v) => /^\d+(\.\d+)?px$/.test(v),
      number: (v) => typeof v === 'number',
      fontFamily: (v) => typeof v === 'string' && v.length > 0,
      typography: (v) => typeof v.fontFamily === 'string' && v.fontWeight >= 100 && /px$/.test(v.fontSize) && v.lineHeight > 0,
      shadow: (v) => [v].flat().every((s) => /^#/.test(s.color) && /px$/.test(s.offsetY) && /px$/.test(s.blur)),
    };
    for (const [path, { $type, $value }] of all) expect([path, $type, shape[$type]?.($value)]).toEqual([path, $type, true]);
    expect(new Set(all.map(([, t]) => t.$type))).toEqual(new Set(Object.keys(shape)));
  });

  test('lists only corner radii that the interface has', () => {
    const styles = ['styles', 'profile', 'performance', 'console', 'games/spygrid/spygrid', 'games/memes/ui/memes', 'games/memes/ui/editor', 'games/memes/ui/show', 'games/memes/ui/setup', 'games/memes/ui/workshop', 'games/memes/ui/save'].map((f) => text(`src/${f}.css`)).join('\n');
    for (const px of Object.values(RADII)) expect(styles).toContain(`border-radius: ${px}px`);
  });
});

describe('the files for Figma', () => {
  test('are all written, and nothing in them is out of date', () => {
    for (const [name, body] of Object.entries(files)) expect(text(`figma-export/${name}`), name).toBe(body);
  });

  test('one file of variables per mode, with the same names and types', () => {
    const [dark, light] = ['dark', 'light'].map((m) => [...leaves(JSON.parse(files[`variables/${m}.json`]!))]);
    expect(dark!.map(([path, t]) => [path, t.$type])).toEqual(light!.map(([path, t]) => [path, t.$type]));
    const surface = light!.find(([path]) => path === 'color.bg.surface')![1].$value;
    expect(surface.colorSpace).toBe('srgb');
    expect(surface.hex.toLowerCase()).toBe(themes.light.get('bg-surface'));
    expect(surface.components[0]).toBeCloseTo(parseInt(surface.hex.slice(1, 3), 16) / 255, 3);
  });

  test('every icon, on its own 24 unit square and without anything a drawing program cannot know', () => {
    for (const name of Object.keys(P).filter((n) => !n.startsWith('wifi'))) expect(files[`icons/ui/${name}.svg`], name).toContain('viewBox="0 0 24 24"');
    for (const state of ['strong', 'weak', 'poor', 'connecting', 'offline']) {
      const [dark, light] = ['dark', 'light'].map((m) => files[`icons/wifi/${state}-${m}.svg`]!);
      expect(dark).toContain('viewBox="0 0 24 24"');
      expect(dark).not.toBe(light);
    }
    const svgs = Object.entries(files).filter(([name]) => name.endsWith('.svg'));
    expect(svgs.length).toBeGreaterThan(100);
    for (const [name, body] of svgs) {
      expect(body, name).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"[^>]* width="[\d.]+" height="[\d.]+"/);
      expect(body, name).not.toMatch(/var\(|currentColor|class=|style=|NaN|undefined|Infinity/);
    }
  });
});
