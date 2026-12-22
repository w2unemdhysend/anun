import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import manifest from '../../public/bluemoji/manifest.json';
import { matchSlot, type StickerSlot } from './match';

const slots = manifest.slots as StickerSlot[];
const id = (file: string) => matchSlot(file, slots)?.id ?? null;

describe('bluemoji pack', () => {
  it('has a picture for every slot, and every form of its name leads back to it', () => {
    const files = new Set(readdirSync('public/bluemoji'));
    for (const s of slots) {
      expect(files.has(s.file), s.file).toBe(true);
      expect(id(s.file)).toBe(s.id);
      expect(id(s.source!)).toBe(s.id);
      // What the Download button on bluemoji.io calls the file, in any colour.
      expect(id(`${s.slug}-violet.png`)).toBe(s.id);
    }
    expect(new Set(slots.map((s) => s.id)).size).toBe(slots.length);
  });

  it('does not guess when a number is shared or the file is not a picture', () => {
    const numbers = slots.map((s) => /_(\d+)\./.exec(s.source!)?.[1]);
    const shared = numbers.find((n, i) => n && numbers.indexOf(n) !== i)!;
    expect(id(`picture_${shared}.png`)).toBeNull();
    expect(id('manifest.json')).toBeNull();
    expect(id('holiday.png')).toBeNull();
  });
});
