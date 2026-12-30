import { describe, expect, it } from 'vitest';
import { PLAN, AFFIXES } from '../maps/waystones';
import { ITEM_IDS } from '../items/items';
import { affixText, en, relicText, uk } from './hall';

/** Every text with the way to it. */
function texts(value: unknown, path = ''): [string, string][] {
  if (typeof value === 'string') return [[path, value]];
  if (typeof value === 'function') return [[path, String((value as (...all: unknown[]) => string)(3, 5))]];
  return Object.entries(value as object).flatMap(([key, one]) => texts(one, `${path}.${key}`));
}

describe('the words of the sanctuary', () => {
  it('are complete in both languages', () => {
    for (const words of [uk, en]) for (const [path, text] of texts(words)) expect(text.trim(), path).not.toBe('');
    expect(texts(en).map(([path]) => path)).toEqual(texts(uk).map(([path]) => path));
  });

  it('keep to the letters of their language', () => {
    for (const [path, text] of texts(uk)) {
      expect(text, path).not.toMatch(/[ыэъё'"]/i);
      expect(text.replace(/WASD|Esc|P2P|Shift|ISO|TPS|\b[A-Z]\b/g, ''), path).not.toMatch(/[a-z]/i);
    }
    for (const [path, text] of texts(en)) expect(text, path).not.toMatch(/[а-яіїєґ]/i);
  });

  it('say of a relic what the rules do', () => {
    for (const words of [uk, en]) for (const id of ITEM_IDS) expect(relicText(words, id), id).toMatch(/^[^{}]*[1-9][\d.,]*[^{}]*$/);
    expect(relicText(uk, 'fang')).toContain('1,2%');
    expect(relicText(en, 'fang')).toContain('1.2%');
    expect(relicText(en, 'whetstone')).toContain('12%');
  });

  it('say of an affix what the rules do', () => {
    for (const words of [uk, en]) for (const id of AFFIXES) expect(affixText(words, id), id).not.toMatch(/[{}]|NaN|undefined/);
    expect(affixText(en, 'swift')).toContain(`${Math.round((PLAN.swift.speed! - 1) * 100)}%`);
    expect(affixText(uk, 'dark')).toContain(`${Math.round((1 - PLAN.dark.light!) * 100)}%`);
    expect(affixText(uk, 'thirst')).toContain(`${Math.round((1 - PLAN.thirst.heal!) * 100)}%`);
    expect(affixText(en, 'many')).toContain(`${Math.round((PLAN.many.mods!.packs! - 1) * 100)}%`);
  });
});
