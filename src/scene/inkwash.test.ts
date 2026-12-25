import { Color, SRGBColorSpace, Vector3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { cleanDesigns, PACKS } from '../profile/design';
import { BOARD } from './boards';
import { bamboo, blocksOf, GROWS, pine, stones } from './brushwork';
import { patches, PATCHES, wetPaper } from './inkwash';
import { SUITS, THEME, THEMES } from './palette';
import { SPOTS } from './yard';

const hsl = (hex: string): { h: number; s: number; l: number } => new Color(hex).getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace);

describe('Ink and Silence', () => {
  it('has a place and a tune of its own, and Sakura keeps hers', () => {
    expect(PACKS.ink).toMatchObject({ theme: 'ink', music: 'ink' });
    expect(PACKS.sakura).toMatchObject({ theme: 'sakura', music: 'sakura' });
    expect(BOARD.ink.art).not.toBe(BOARD.sakura.art);
    expect(BOARD.ink.form).not.toBe(BOARD.sakura.form);
  });

  it('goes to the end of the list, so that every place saved before still is the same one', () => {
    expect(THEMES.at(-1)).toBe('ink');
  });

  it('costs a game that does not know it only the place: the rest of a saved look stays', () => {
    const [seen] = cleanDesigns([{ ...PACKS.ink, theme: 'nowhere' }]);
    expect(THEMES).toContain(seen!.theme);
    expect(seen!.skin).toBe('ink');
    expect(seen!.vfx).toBe('ink');
  });

  it('dissolves four pigments that nobody takes for one another, each close to its suit', () => {
    const { idle, suits } = THEME.ink;
    expect(hsl(idle.mid).s).toBeLessThan(0.08);
    const hues = suits.map(({ mid }) => hsl(mid));
    hues.forEach((c, i) => {
      expect(c.s).toBeGreaterThan(0.45);
      const off = Math.abs(c.h - hsl(SUITS[i]!.base).h);
      expect(Math.min(off, 1 - off)).toBeLessThan(0.06);
      for (const other of hues.slice(i + 1)) expect(Math.min(Math.abs(c.h - other.h), 1 - Math.abs(c.h - other.h))).toBeGreaterThan(0.1);
    });
  });
});

describe('what grows around the paper', () => {
  it('has something for every place', () => {
    expect(GROWS).toHaveLength(SPOTS.length);
  });

  it.each([['pine', pine], ['bamboo', bamboo], ['stones', stones]] as const)('%s: light enough for any computer, and no taller than its place', (_, draw) => {
    const g: BufferGeometry = draw();
    expect(g.getAttribute('position').count / 3).toBeLessThan(9000);
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    // From the floor, 2.6 below the table.
    expect(min.y).toBeGreaterThan(-0.3);
    expect(max.y - 2.6).toBeLessThan(1.9);
    expect(Math.max(-min.x, max.x)).toBeLessThan(1.6);
    for (const v of g.getAttribute('position').array) if (!Number.isFinite(v)) throw new Error('a hole in the drawing');
  });

  it.each(['pine', 'bamboo', 'stones'] as const)('%s out of blocks hangs together', (kind) => {
    const b = blocksOf(kind);
    expect(b.pieces()).toBe(1);
    // With its leaves: they are what a loose corner would lose first.
    expect(b.size).toBeGreaterThan(kind === 'bamboo' ? 4200 : 900);
    expect(new Set(b.list().map(({ hue }) => hue)).size).toBeLessThanOrEqual(7);
  });

  it('leaves no wet patch where nothing stands', () => {
    wetPaper([new Vector3(3, 0, 1)]);
    expect(patches.uPatchAt.value).toHaveLength(PATCHES);
    expect(patches.uPatchAt.value[0]!.toArray()).toEqual([3, 1]);
    for (const p of patches.uPatchAt.value.slice(1)) expect(p.length()).toBeGreaterThan(100);
  });
});
