import { describe, expect, it } from 'vitest';
import { CRAFT, GIFTS, ORBS, PER } from '../sim/data';
import type { GiftId } from '../types';
import { giftText } from '../ui/numbers';
import { en } from './en';
import { uk } from './uk';

const ids = Object.keys(GIFTS) as GiftId[];

/** Every text with the way to it. */
function texts(value: unknown, path = ''): [string, string][] {
  if (typeof value === 'string') return [[path, value]];
  if (typeof value === 'function') return [[path, String((value as (...all: unknown[]) => string)(3, 5))]];
  return Object.entries(value as object).flatMap(([key, one]) => texts(one, `${path}.${key}`));
}

describe('the words of VATRA', () => {
  it('are complete in both languages', () => {
    for (const words of [uk, en]) for (const [path, text] of texts(words)) expect(text.trim(), path).not.toBe('');
    expect(texts(en).map(([path]) => path)).toEqual(texts(uk).map(([path]) => path));
  });

  it('keep to the letters of their language', () => {
    for (const [path, text] of texts(uk)) {
      expect(text, path).not.toMatch(/[ыэъё'"]/i);
      expect(text.replace(/WASD|Esc|P2P/g, ''), path).not.toMatch(/[a-z]/i);
    }
    for (const [path, text] of texts(en)) expect(text, path).not.toMatch(/[а-яіїєґ]/i);
  });
});

describe('the text of a gift', () => {
  it('has a number for every gap, at every level', () => {
    for (const words of [uk, en])
      for (const id of ids)
        for (let level = 1; level <= GIFTS[id].max; level++) {
          const text = giftText(words, id, level);
          expect(text, id).not.toMatch(/[{}]|NaN|undefined|Infinity/);
          // A gift that says nothing new is no gift.
          if (level > 1) expect(text, id).toContain('→');
          else expect(text, id).not.toContain('→');
        }
  });

  it('tells what the rules do', () => {
    expect(giftText(en, 'might', 1)).toBe(`Damage +${Math.round(PER.might * 100)}%`);
    expect(giftText(en, 'might', 2)).toBe(`Damage +${Math.round(PER.might * 100)}% → +${Math.round(PER.might * 200)}%`);
    expect(giftText(en, 'orbs', 1)).toContain(`: ${ORBS.count + 1},`);
    expect(giftText(en, 'smite', 2)).toContain(`${CRAFT.smite.damage} → ${CRAFT.smite.damage * 2}`);
    // What takes away has a real minus.
    expect(giftText(en, 'guard', 1)).toBe(`Damage taken −${Math.round(PER.guard * 100)}%`);
  });

  it('writes tenths the way the language does', () => {
    expect(giftText(uk, 'mend', 1)).toContain(String(PER.mend).replace('.', ','));
    expect(giftText(en, 'mend', 1)).toContain(String(PER.mend));
  });
});
