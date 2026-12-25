import { describe, expect, it } from 'vitest';
import { GLYPHS, pixelsOf, signPost } from './signs';
import { chosen, hollowed, projector, SHAPES, type ShapeId } from './hologram';
import { Blocks } from './voxels';

const ids = Object.keys(SHAPES) as ShapeId[];

describe('what the arcade projects', () => {
  it.each(ids)('is one whole thing of a handy size: %s', (id) => {
    const b = SHAPES[id]();
    expect(b.pieces()).toBe(1);
    const xs = b.list().map((v) => v.x);
    const ys = b.list().map((v) => v.y);
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(18);
    expect(Math.max(...ys)).toBeLessThanOrEqual(17);
    expect(Math.min(...ys)).toBe(0);
    // Few enough for a table that has four of them.
    expect(hollowed(b, 1).index!.count / 3).toBeLessThan(3000);
  });

  it('has a body, a second colour and something that shines in every one', () => {
    for (const id of ids) expect(new Set(SHAPES[id]().list().map((v) => v.hue)).size).toBeGreaterThanOrEqual(3);
  });

  it('marks the edges of a thing and not the seams between its cubes', () => {
    const b = new Blocks();
    for (const x of [0, 1, 2]) b.set(x, 0, 0, '0');
    const g = hollowed(b, 1);
    const [rim, nor] = [g.getAttribute('aRim'), g.getAttribute('normal')];
    let ends = 0;
    for (let i = 0; i < rim.count; i += 4) {
      const around = [rim.getX(i), rim.getY(i), rim.getZ(i), rim.getW(i)].reduce((a, v) => a + v, 0);
      if (Math.abs(nor.getX(i)) > 0.9) expect(around).toBe(4);
      else ends += around;
    }
    // Four long sides of three faces: two edges on each face, and one more at both ends.
    expect(ends).toBe(4 * (3 * 2 + 2));
  });

  it('never shows more than four, and keeps some of them close by', () => {
    expect(chosen([0, 1, 2, 3, 4, 5, 6, 7])).toEqual([0, 1, 6, 7]);
    expect(chosen([6, 7])).toEqual([6, 7]);
    expect(chosen([])).toEqual([]);
  });

  it('comes out of a projector in one piece', () => {
    expect(projector().pieces()).toBe(1);
  });
});

describe('the signs of the alley', () => {
  it('have letters that all differ and stay inside their square', () => {
    const seen = GLYPHS.map((g) => [...pixelsOf(g, 11)].sort().join(' '));
    expect(new Set(seen).size).toBe(GLYPHS.length);
    for (const g of GLYPHS) for (const p of g.flat()) expect(Math.max(Math.abs(p[0]), Math.abs(p[1]))).toBeLessThanOrEqual(1);
  });

  it.each([-1, 1])('hang on a post out of one piece, on side %i of the street', (m) => {
    const b = signPost(80, m, [1, 0, 2]);
    expect(b.pieces()).toBe(1);
    expect(b.low).toBe(0);
    // It leans out over the street and not over the table.
    const reach = b.list().map((v) => v.x * m);
    expect(Math.max(...reach)).toBeGreaterThan(20);
    expect(Math.min(...reach)).toBeGreaterThan(-9);
  });

  it('are written the same way round on both sides', () => {
    const lit = (m: number): string => signPost(80, m, [1, 0, 2]).list().filter((v) => v.lamp && v.hue === '#ffffff' && Math.abs(v.x) > 3).map((v) => `${v.x - m * 14 + (m < 0 ? 1 : 0)},${v.y}`).sort().join(' ');
    expect(lit(1)).toBe(lit(-1));
  });
});
