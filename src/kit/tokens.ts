/** src/theme.css, read back as design tokens. The same tree is written for Tokens Studio and, one mode per file, for Figma itself. */

export type Theme = 'dark' | 'light';
type Values = Map<string, string>;
type Token = { $type: string; $value: unknown };
type Tree = { [name: string]: Tree | Token };

/** Corners of the interface: a notch in a bar, a small key, a key, a tile, a panel. */
export const RADII = { notch: 3, small: 6, key: 9, tile: 14, panel: 20 };
/** Gaps and paddings are steps of two up to the edge of a page. */
const SPACE = [2, 4, 6, 8, 10, 12, 14, 16, 20, 26];
/** How thick a plate looks: the hard edge below it. */
const EDGES = { key: 5, tile: 4, panel: 8 };
const FONTS = { display: 'Unbounded', body: 'Rubik' };
/** Font, weight, size, line height. */
const TYPE: Record<string, [font: keyof typeof FONTS, weight: number, size: number, line: number]> = {
  hero: ['display', 900, 34, 1],
  title: ['display', 900, 25, 1],
  heading: ['display', 850, 20, 1.15],
  plate: ['display', 850, 17, 1.12],
  button: ['display', 750, 15, 1.2],
  label: ['display', 850, 13, 1],
  key: ['display', 750, 11.5, 1],
  text: ['body', 500, 16, 1.4],
  small: ['body', 500, 14, 1.35],
  note: ['body', 600, 13, 1.3],
};

/** The constants and both themes, name without the dashes to value. */
export function readThemes(css: string): Record<'core' | Theme, Values> {
  const out = { core: new Map(), dark: new Map(), light: new Map() } as Record<'core' | Theme, Values>;
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, selector = '', body = ''] of bare.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const set = selector.includes("'dark'") ? out.dark : selector.includes("'light'") ? out.light : selector.trim() === ':root' ? out.core : null;
    if (set) for (const [, name, value] of body.matchAll(/--([\w-]+):\s*([^;]+);/g)) set.set(name!, value!.trim());
  }
  return out;
}

const SHADES: Record<string, string> = { l: 'light', d: 'dark' };

/** `--bg-surface` lives at bg.surface, `--red-l` at red.light, and a name without a family in the family `ui`. */
function address(name: string, all: Values): [string, string] {
  const [family = '', ...rest] = name.split('-');
  if (rest.length) return [family, SHADES[rest.join('-')] ?? rest.join('-')];
  return [...all.keys()].some((k) => k.startsWith(`${family}-`)) ? [family, 'base'] : ['ui', family];
}

function branch(values: Values, color: (hex: string) => unknown): Tree {
  const out: { color: Record<string, Tree>; opacity: Tree } = { color: {}, opacity: {} };
  for (const [name, value] of values) {
    if (value.endsWith('%')) out.opacity[name] = { $type: 'number', $value: parseFloat(value) / 100 };
    else {
      const [family, leaf] = address(name, values);
      (out.color[family] ??= {})[leaf] = { $type: 'color', $value: color(value) };
    }
  }
  return Object.keys(out.opacity).length ? out : { color: out.color };
}

const px = (n: number): string => `${n}px`;

/** A plate stands on an edge of its own colour. A panel also throws a soft shadow on the table. */
function shadows(theme: Values): Tree {
  const drop = (color: string, offsetY: number, blur = 0, spread = 0): object => ({ color, offsetX: px(0), offsetY: px(offsetY), blur: px(blur), spread: spread < 0 ? `${spread}px` : px(spread) });
  return {
    key: { $type: 'shadow', $value: drop(theme.get('edge-tool')!, EDGES.key) },
    tile: { $type: 'shadow', $value: [drop(theme.get('edge-raised')!, 0, 0, 2), drop(theme.get('edge-raised')!, EDGES.tile)] },
    panel: { $type: 'shadow', $value: [drop(theme.get('edge-panel')!, EDGES.panel), drop('#0a000299', 30, 60)] },
  };
}

const each = <T>(o: Record<string, T>, fn: (v: T) => Token): Tree => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, fn(v)]));

/** One file with three sets: what never changes, dark, light. Tokens Studio reads the two themes from it. */
export function designTokens(css: string): Record<string, unknown> {
  const { core, dark, light } = readThemes(css);
  const same = (hex: string): string => hex;
  const set = (values: Values): Tree => ({ ...branch(values, same), shadow: shadows(values) });
  const theme = (name: string, on: Theme): object => ({ id: `anun-${on}`, name, selectedTokenSets: { core: 'source', [on]: 'enabled' } });
  return {
    $description: 'ANUN.io interface. Written by "npm run figma:export" from src/theme.css: change the colours there.',
    core: {
      ...branch(core, same),
      font: each(FONTS, (v) => ({ $type: 'fontFamily', $value: v })),
      type: each(TYPE, ([font, fontWeight, size, lineHeight]) => ({ $type: 'typography', $value: { fontFamily: FONTS[font], fontWeight, fontSize: px(size), lineHeight, letterSpacing: px(0) } })),
      radius: each(RADII, (v) => ({ $type: 'dimension', $value: px(v) })),
      space: Object.fromEntries(SPACE.map((v) => [String(v), { $type: 'dimension', $value: px(v) }])),
      edge: each(EDGES, (v) => ({ $type: 'dimension', $value: px(v) })),
    },
    dark: set(dark),
    light: set(light),
    $themes: [theme('Dark', 'dark'), theme('Light', 'light')],
    $metadata: { tokenSetOrder: ['core', 'dark', 'light'] },
  };
}

/** Figma's own import makes one mode out of every file and wants a colour spelled out channel by channel. */
export function figmaMode(css: string, theme: Theme): Tree {
  const themes = readThemes(css);
  const color = (v: string): object => {
    const channel = (i: number): number => +(parseInt(v.slice(i, i + 2), 16) / 255).toFixed(4);
    return { colorSpace: 'srgb', components: [channel(1), channel(3), channel(5)], alpha: v.length > 7 ? channel(7) : 1, hex: v.slice(0, 7).toUpperCase() };
  };
  const size = (v: number): Token => ({ $type: 'dimension', $value: { value: v, unit: 'px' } });
  const own = branch(themes[theme], color);
  return {
    ...own,
    color: { ...(own.color as Tree), ...(branch(themes.core, color).color as Tree) },
    font: each(FONTS, (v) => ({ $type: 'fontFamily', $value: v })),
    fontSize: each(TYPE, ([, , v]) => size(v)),
    radius: each(RADII, size),
    space: Object.fromEntries(SPACE.map((v) => [String(v), size(v)])),
    edge: each(EDGES, size),
  };
}
