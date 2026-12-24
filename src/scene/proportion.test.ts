import { describe, expect, it } from 'vitest';
import { drawBack, drawFace, drawGround } from './cardArt';
import { DH, DW } from './cardInk';
import { BACKS, SKINS } from './palette';
import { spyCanvas, type Mark } from './spy';

/** Points with no partner on the other side of the middle. Marks close to the middle are the sign itself, which has a right way up. */
function loners(marks: Mark[], near = 0): string[] {
  const far = marks.filter(({ points }) => {
    for (let i = 0; i < points.length; i += 2) if (Math.hypot(points[i]! - DW / 2, points[i + 1]! - DH / 2) > near) return true;
    return false;
  });
  const count = new Set<string>();
  const key = (x: number, y: number): string => `${Math.round(x)} ${Math.round(y)}`;
  // Rounding may land on either side of a half, so a partner within one unit counts.
  const keys = (list: Mark[]): string[] => list.flatMap(({ points }) => points.flatMap((x, i) => (i % 2 ? [] : [key(x, points[i + 1]!)])));
  keys(marks).forEach((k) => count.add(k));
  return [...new Set(keys(far))].filter((k) => {
    const [x, y] = k.split(' ').map(Number) as [number, number];
    for (const dx of [0, -1, 1]) for (const dy of [0, -1, 1]) if (count.has(key(DW - x + dx, DH - y + dy))) return false;
    return true;
  });
}

describe('a card has no wrong way up', () => {
  it.each(SKINS.flatMap((skin) => [0, 1, 2, 3].map((suit) => [skin, suit] as const)))('the picture of %s, suit %i', (skin, suit) => {
    for (const rank of [0, 7, 12]) {
      const { c, marks } = spyCanvas();
      drawGround(c, skin, suit, rank);
      expect(marks.length).toBeGreaterThan(0);
      expect(loners(marks)).toEqual([]);
    }
  });

  it.each(BACKS)('the back %s', (back) => {
    const { c, marks } = spyCanvas();
    drawBack(c, back);
    expect(loners(marks, 96)).toEqual([]);
  });
});

describe('the pixel deck is drawn with pixels of one size', () => {
  const cards: [string, (c: Parameters<typeof drawBack>[0]) => void][] = [
    ...[0, 5, 6, 9, 10, 11, 12, 13 + 4, 26 + 10, 39 + 11, 52, 53].flatMap((face) => [false, true].map((symbols): [string, (c: Parameters<typeof drawBack>[0]) => void] => [`face ${face}${symbols ? ' with symbols' : ''}`, (c) => drawFace(c, face, 'pixel', symbols)])),
    ['back', (c) => drawBack(c, 'pixel')],
  ];
  it.each(cards)('%s', (_, draw) => {
    const { c, marks } = spyCanvas();
    draw(c);
    // Nothing round and no lettering from a font: those have edges between the pixels.
    expect(marks.filter((m) => m.kind !== 'rect')).toEqual([]);
    // Every rectangle begins on the grid. It may reach a hair over its end, which hides the seam to the next one.
    const off = marks.filter(({ points: [x, y] }) => x! % 5 > 1e-6 || y! % 5 > 1e-6);
    expect(off).toEqual([]);
    const sizes = new Set(marks.flatMap(({ points: p }) => [(p[2]! - p[0]!) % 5, (p[5]! - p[1]!) % 5].map((over) => (over < 1 ? 'whole' : `odd ${over}`))));
    expect([...sizes]).toEqual(['whole']);
  });
});
