import { describe, expect, it } from 'vitest';
import { DataUtils } from 'three';
import { inset, marquee, ring, shine, type Dot } from './glass';

const SQUARE: readonly Dot[] = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];

describe('glass for a sign', () => {
  it('runs inside a letter, everywhere at the same distance from its edge', () => {
    for (const pts of [SQUARE, [...SQUARE].reverse()]) for (const [x, y] of inset(pts, 0.1)) expect([Math.abs(x), Math.abs(y)]).toEqual([expect.closeTo(0.4), expect.closeTo(0.4)]);
  });

  it('goes once round and dives into the board at both ends, with a small gap between them', () => {
    const path = ring(SQUARE, 0.1);
    const [a, b] = [path.getPoint(0), path.getPoint(1)];
    expect(a.z).toBeLessThan(-0.05);
    expect(b.z).toBeLessThan(-0.05);
    expect(a.distanceTo(b)).toBeGreaterThan(0.03);
    expect(a.distanceTo(b)).toBeLessThan(0.12);
    expect(path.getLength()).toBeGreaterThan(3.7);
    // Glass has no corners.
    for (let i = 1; i < 400; i++) expect(path.getTangent(i / 400).angleTo(path.getTangent((i - 1) / 400))).toBeLessThan(0.6);
  });

  it('lights what is near more than what is far, evenly on both sides, and nothing at the rim', () => {
    const n = 48;
    const map = shine([ring(SQUARE, 0.125)], 2, n);
    const data = map.image.data as Uint16Array;
    const at = (x: number, y: number): number => [0, 1, 2, 3].reduce((sum, c) => sum + DataUtils.fromHalfFloat(data[(Math.round((y / 2 + 0.5) * (n - 1)) * n + Math.round((x / 2 + 0.5) * (n - 1))) * 4 + c]!), 0);
    expect(at(0.5, 0)).toBeGreaterThan(at(0.7, 0) * 1.5);
    expect(at(0.7, 0)).toBeGreaterThan(at(0.9, 0));
    expect(at(0.6, 0) / at(-0.6, 0)).toBeCloseTo(1, 0);
    expect(at(1, 1)).toBeLessThan(0.001);
    expect(at(1, 0)).toBeLessThan(0.001);
  });
});

describe('the lamps round the sign', () => {
  const { rim, board, tag, bulbs, grips, size } = marquee();
  /** From a point to the nearest place on a closed outline. */
  const to = ([x, y]: Dot, line: readonly Dot[]): number =>
    Math.min(
      ...line.map(([ax, ay], i) => {
        const [bx, by] = line[(i + 1) % line.length]!;
        const [dx, dy] = [bx - ax, by - ay];
        const k = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
        return Math.hypot(x - ax - dx * k, y - ay - dy * k);
      }),
    );

  it('sit in the very middle of the steel and fill most of it, round the corners too', () => {
    expect(bulbs.length).toBeGreaterThan(30);
    for (const b of bulbs) {
      const [out, inner] = [to(b, rim), to(b, board)];
      expect(Math.abs(out - inner)).toBeLessThan(0.02);
      expect((size * 2) / (out + inner)).toBeGreaterThan(0.6);
      expect((size * 2) / (out + inner)).toBeLessThan(0.8);
    }
  });

  it('are all as far from each other, and both ends as far from the card', () => {
    const gaps = bulbs.slice(1).map((b, i) => Math.hypot(b[0] - bulbs[i]![0], b[1] - bulbs[i]![1]));
    expect(Math.max(...gaps) / Math.min(...gaps)).toBeLessThan(1.12);
    expect(Math.min(...gaps)).toBeGreaterThan(size * 3);
    const ends = [bulbs[0]!, bulbs.at(-1)!].map((b) => to(b, tag));
    expect(ends[0]).toBeCloseTo(ends[1]!, 1);
    for (const end of ends) expect(end).toBeGreaterThan(size + 0.04);
  });

  it('never touch what the sign hangs on', () => {
    expect(grips).toHaveLength(2);
    for (const g of grips) {
      for (const [x, y] of bulbs) expect(Math.hypot(Math.max(0, Math.abs(x - g.x) - g.w / 2), Math.max(0, Math.abs(y - g.y) - g.h / 2))).toBeGreaterThan(size + 0.015);
      // It still holds the board: it stands on the edge of the steel.
      expect(g.y - g.h / 2).toBeLessThan(Math.max(...rim.map(([, y]) => y)));
      for (const p of tag) expect(p[0] - g.x).toBeGreaterThan(g.w / 2);
    }
  });
});
