import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { en } from '../i18n/en';
import { uk } from '../i18n/uk';
import { placeOf, shareOf, STROKES, strokesOf, tongue } from './first';
import { dress } from './dress';

const text = (file: string): string => readFileSync(file, 'utf8');

describe('the counter on the console', () => {
  it('draws every digit in its own way', () => {
    expect(new Set(STROKES).size).toBe(10);
    for (const s of STROKES) expect(s).toMatch(/^[01]{7}$/);
  });

  it('leaves the places in front of a short number dark', () => {
    expect(strokesOf(0)).toEqual(['0000000', '0000000', STROKES[0]]);
    expect(strokesOf(42)).toEqual(['0000000', STROKES[4], STROKES[2]]);
    expect(strokesOf(100)).toEqual([STROKES[1], STROKES[0], STROKES[0]]);
  });
});

describe('the cartridge in its slot', () => {
  it('says how far it is in by where it is', () => {
    for (const share of [0, 0.25, 0.5, 1]) expect(shareOf(placeOf(share))).toBeCloseTo(share);
    expect(placeOf(1)).toBeGreaterThan(placeOf(0));
  });
});

describe('the language before the game can tell', () => {
  it('is what the player chose, and English otherwise, as in the game', () => {
    expect(tongue('{"lang":"uk"}')).toBe('uk');
    expect(tongue('{"lang":"en"}')).toBe('en');
    for (const saved of [null, '{}', '{oops', 'null']) expect(tongue(saved)).toBe('en');
  });
});

describe('the page with the first picture in it', () => {
  const page = '<html><head><title>x</title><script type="module" src="./assets/a.js"></script><link rel="stylesheet" crossorigin href="./assets/a.css"></head><body><!--first-picture--><div id="ui"></div></body></html>';
  const made = dress(page, { css: '.a { color: $&; }', html: '<div id="load"></div>', js: "say('$1')", files: { 'assets/a.js': 10 }, words: { uk: uk.boot, en: en.boot } });

  it('does not wait for the styles of the game', () => {
    expect(made.indexOf('rel="stylesheet"')).toBeGreaterThan(made.indexOf('id="load"'));
    expect(made.match(/rel="stylesheet"/g)).toHaveLength(1);
    expect(made.indexOf('<style id="load-paint">')).toBeLessThan(made.indexOf('</head>'));
  });

  it('takes everything over letter by letter', () => {
    expect(made).toContain('$&');
    expect(made).toContain("say('$1')");
    expect(made).toContain('{"assets/a.js":10}');
    expect(made).not.toContain('<!--first-picture-->');
  });

  it('fails loudly when the page has no place for it', () => {
    expect(() => dress('<html></html>', { css: '', html: '', js: '', files: {}, words: { uk: uk.boot, en: en.boot } })).toThrow();
  });

  it('has its place in index.html', () => {
    expect(text('index.html')).toContain('<!--first-picture-->');
  });
});

describe('the colours of the first picture', () => {
  // The styles of the game are not there yet, so it has to bring its own copy.
  const dark = /:root,\s*\[data-theme='dark'\] \{([\s\S]*?)\n\}/.exec(text('src/theme.css'))![1]!;
  const mine = text('src/boot/first.css');
  it.each(['wall-top', 'wall-mid', 'wall-low', 'wall-beam', 'slot-top', 'slot-low', 'lip-light', 'lip-top', 'lip-face', 'lip-low'])('--%s is the one of the shelf', (name) => {
    const value = (css: string): string | undefined => new RegExp(`--${name}: (#\\w+);`).exec(css)?.[1];
    expect(value(mine)).toBeDefined();
    expect(value(mine)).toBe(value(dark));
  });
});
