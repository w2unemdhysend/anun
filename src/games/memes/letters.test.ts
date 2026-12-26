import { describe, expect, it, vi } from 'vitest';
import { chalk } from './fonts/chalk';
import { charsOf, inkOf, type Face } from './fonts/face';
import { forged } from './fonts/forged';
import { hand } from './fonts/hand';
import { pixel } from './fonts/pixel';
import { fit, lay, type Pen } from './letters';
import { ALIGNS, FONTS, LOOKS, SIZES, type TextBox } from './meme';

/** A pen that only measures: every character is half as wide as the letters are large, the room between words is a quarter. */
const pen = { font: '', measureText: (s: string) => ({ width: s.length * 50 }) } as unknown as Pen;
/** 100 units of the sheet are one size, ten characters fit into a line, or a little more in several words. */
const box = (s: string, more: Partial<TextBox> = {}): TextBox => ({ s, x: 0.5, y: 0.5, w: 0.5, a: 0, z: 0.1, f: 'plain', c: '#ffffff', k: 'plain', al: 'c', ...more });
const linesOf = (s: string, more?: Partial<TextBox>): string[] => lay(pen, box(s, more), 1000).lines.map((l) => l.s);

const FACES: Record<string, Face> = { hand, chalk, forged, pixel };
const UKR = 'абвгґдеєжзиіїйклмнопрстуфхцчшщьюя';
const LAT = 'abcdefghijklmnopqrstuvwxyz';
const SIGNS = '0123456789.,!?:;…’\'"«»„“()–-/+=%&@#*_№₴$€<>~^';

describe('lines', () => {
  it('break where the next word does not fit', () => {
    expect(linesOf('комусь що кіт і пес')).toEqual(['комусь що', 'кіт і пес']);
    expect(linesOf('кіт сидить удома')).toEqual(['кіт сидить', 'удома']);
  });

  it('keep the breaks a player has made', () => {
    expect(linesOf('кіт\n\nпес')).toEqual(['кіт', '', 'пес']);
  });

  it('do not leave a word of one letter behind', () => {
    expect(linesOf('ходив я в кіно')).toEqual(['ходив', 'я в кіно']);
  });

  it('make a long word narrower, then break it', () => {
    const narrow = lay(pen, box('тринадцятеро!'), 1000);
    expect(narrow.lines).toHaveLength(1);
    expect(narrow.lines[0]!.k).toBeCloseTo(500 / 650);
    expect(narrow.broken).toBe(false);
    const word = 'найнесподіваніший';
    const broken = lay(pen, box(word), 1000);
    expect(broken.broken).toBe(true);
    expect(broken.lines.map((l) => l.s).join('')).toBe(word);
    for (const l of broken.lines) expect(l.k).toBeGreaterThanOrEqual(0.7);
  });

  it('prefer a hyphen to a break in the middle', () => {
    const l = lay(pen, box('жовто-блакитний'), 1000);
    expect(l.lines.map((x) => x.s)).toEqual(['жовто-', 'блакитний']);
    expect(l.broken).toBe(false);
  });

  it('know Ukrainian capitals', () => {
    expect(linesOf('п’ять ґав', { up: true })).toEqual(['П’ЯТЬ ҐАВ']);
    expect(linesOf('її', { up: true })).toEqual(['ЇЇ']);
  });

  it('keep joined pictures together', () => {
    expect(charsOf('a👩‍👩‍👧é👍🏽б')).toEqual(['a', '👩‍👩‍👧', 'é', '👍🏽', 'б']);
  });
});

describe('the frame', () => {
  it('holds everything drawn, however the text stands', () => {
    for (const f of FONTS)
      for (const k of LOOKS)
        for (const al of ALIGNS) {
          const l = lay(pen, box('Щука їсть\nйогурт', { f, k, al, w: 0.9 }), 1000);
          const { x, y, w, h } = l.ink;
          for (const v of [x, y, w, h]) expect(v).toSatisfy(Number.isFinite);
          expect(l.w / 2 + 0.01).toBeGreaterThanOrEqual(Math.max(-x, x + w));
          expect(l.h / 2 + 0.01).toBeGreaterThanOrEqual(Math.max(-y, y + h));
          for (const line of l.lines) {
            expect(line.x).toBeGreaterThanOrEqual(x - 0.01);
            expect(line.x + line.w).toBeLessThanOrEqual(x + w + 0.01);
          }
        }
  });

  it('keeps to the side it is told', () => {
    expect(lay(pen, box('кіт', { al: 'l' }), 1000).lines[0]!.x).toBe(-250);
    expect(lay(pen, box('кіт', { al: 'r' }), 1000).lines[0]!.x).toBe(100);
  });
});

describe('fit', () => {
  const texts = ['Ні', 'Коли сказав «ще п’ять хвилин», а минуло пів дня', 'Суперкаліфраджилістика', 'а\nб\nв\nг', 'А'.repeat(60), 'The quick brown fox jumps over the lazy dog'];

  it('never exceeds the space', () => {
    for (const f of FONTS)
      for (const k of LOOKS)
        for (const s of texts)
          for (const [w, maxH] of [[0.3, 90], [0.9, 160]] as const) {
            const b = box(s, { f, k, w });
            const z = fit(pen, b, 640, maxH, 0.2);
            expect(z).toBeLessThanOrEqual(0.2);
            if (z <= SIZES.min) continue;
            const l = lay(pen, { ...b, z }, 640);
            expect(l.h).toBeLessThanOrEqual(maxH + 0.01);
            expect(l.w).toBeLessThanOrEqual(w * 640 + 0.02);
          }
  });

  it('takes all the space there is', () => {
    const z = fit(pen, box('кіт сидить удома'), 1000, 150, 0.3);
    expect(lay(pen, box('кіт сидить удома', { z: z * 1.02 }), 1000).h > 150 || lay(pen, box('кіт сидить удома', { z: z * 1.02 }), 1000).broken || lay(pen, box('кіт сидить удома', { z: z * 1.02 }), 1000).lines.some((l) => l.k <= 0.84)).toBe(true);
    expect(fit(pen, box('Ні'), 1000, 400, 0.2)).toBe(0.2);
  });
});

describe('our own typefaces', () => {
  it.each(Object.entries(FACES))('%s has every letter and sign', (_, face) => {
    for (const ch of UKR + UKR.toLocaleUpperCase('uk') + LAT + LAT.toUpperCase() + SIGNS)
      for (const at of [0, 1, 2]) {
        const g = face.glyph(ch, at);
        expect(g, ch).not.toBeNull();
        expect(g!.shape.length, ch).toBeGreaterThan(0);
        for (const { p } of [...g!.shape, ...(g!.detail ?? []).flatMap((d) => d.shape)]) {
          expect(p.length % 2, ch).toBe(0);
          expect(p.every((v) => Number.isFinite(v) && Math.abs(v) < 130), ch).toBe(true);
        }
      }
  });

  it.each(Object.entries(FACES))('%s keeps letters apart and in order', (_, face) => {
    let w = 0;
    for (const n of [1, 2, 3, 4, 5, 6]) {
      const ink = inkOf(face, 'ГАЇРТЙ'.slice(0, n), () => 0);
      expect(ink.w).toBeGreaterThan(w + 8);
      w = ink.w;
    }
  });

  it('asks another typeface for what they do not have', () => {
    const { rest, w } = inkOf(hand, 'зł漢!', (s) => s.length * 50);
    expect(rest.map((r) => r.s)).toEqual(['ł漢']);
    expect(w).toBeGreaterThan(100);
  });

  it('draws the same strokes for the same words', async () => {
    const now = Object.values(FACES).map((f) => JSON.stringify(inkOf(f, 'Їжак і Fox 7', () => 0)));
    vi.resetModules();
    const [a, b, c, d, { inkOf: again }] = await Promise.all([import('./fonts/hand'), import('./fonts/chalk'), import('./fonts/forged'), import('./fonts/pixel'), import('./fonts/face')]);
    expect([a.hand, b.chalk, c.forged, d.pixel].map((f) => JSON.stringify(again(f, 'Їжак і Fox 7', () => 0)))).toEqual(now);
  });

  it('writes neighbours by hand in different ways', () => {
    expect(hand.glyph('о', 0)).not.toEqual(hand.glyph('о', 1));
  });

  it('lets a letter come closer under an open arm', () => {
    const width = (s: string): number => inkOf(hand, s, () => 0).w;
    expect(width('Го') - width('о')).toBeLessThan(width('По') - width('о'));
    const squares = (s: string): number => inkOf(pixel, s, () => 0).w / 10;
    expect(squares('НН')).toBe(11);
    expect(squares('То')).toBe(9);
  });

  it('outlines squares without lines between them', () => {
    const area = (ch: string): number => pixel.glyph(ch, 0)!.shape.reduce((sum, { p }) => sum + p.reduce((q, v, i) => (i % 2 ? q : q + v * p[(i + 3) % p.length]! - p[(i + 2) % p.length]! * p[i + 1]!), 0) / 2, 0) / 100;
    expect(pixel.glyph('п', 0)!.shape).toHaveLength(1);
    expect(Math.abs(area('п'))).toBe(12);
    // Squares that only touch at a corner, and a hole in the middle.
    expect(Math.abs(area('о'))).toBe(10);
  });
});
