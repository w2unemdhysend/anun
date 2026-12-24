import { describe, expect, it } from 'vitest';
import { drawFace } from './cardArt';
import { wildGem, type Ctx } from './cardInk';
import { SKINS, SUITS } from './palette';

const FACE_WILD = 52;
const BASES = SUITS.map((s) => s.base).sort();
/** Every other tone a suit has: what made a Wild look as if there were eight colours. */
const SHADES = SUITS.flatMap((s) => [s.light, s.dark, s.deep]);

/** A canvas that only remembers which paint was used. */
function spy(): { c: Ctx; used: Set<string> } {
  const used = new Set<string>();
  const note = (v: unknown): void => void (typeof v === 'string' && used.add(v.toLowerCase()));
  const gradient = { addColorStop: (_: number, color: string) => note(color) };
  const c = new Proxy(
    {},
    {
      get: (_, key) =>
        key === 'measureText'
          ? () => ({ width: 40, actualBoundingBoxAscent: 30, actualBoundingBoxDescent: 0 })
          : String(key).startsWith('create')
            ? () => gradient
            : () => undefined,
      set: (_, key, value) => {
        if (key === 'fillStyle' || key === 'strokeStyle') note(value);
        return true;
      },
    },
  );
  return { c: c as Ctx, used };
}

describe('a Wild shows the four colours of the game and nothing in between', () => {
  it.each(SKINS.flatMap((skin) => [[skin, 'Wild', FACE_WILD] as const, [skin, 'Wild +4', FACE_WILD + 1] as const]))('%s: %s', (skin, _, face) => {
    for (const symbols of [false, true]) {
      const { c, used } = spy();
      drawFace(c, face, skin, symbols);
      expect(BASES.filter((tone) => !used.has(tone))).toEqual([]);
      expect(SHADES.filter((tone) => used.has(tone))).toEqual([]);
    }
  });

  it('the small gem in the corner has one field for each colour', () => {
    const { c, used } = spy();
    wildGem(c, 0, 0, 15, 17);
    expect([...used].sort()).toEqual(BASES);
  });
});
