import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { bite, type Rect } from './layout';
import { LEDGE, solveMesa, type Mesa } from './mesa';

const SCREENS: [string, number, number][] = [
  ['tablet on its side', 1024, 768],
  ['laptop', 1280, 720],
  ['laptop 1366', 1366, 768],
  ['desktop', 1440, 810],
  ['full HD', 1920, 1080],
  ['ultrawide', 2560, 1080],
];
const PHONES: [string, number, number][] = [
  ['phone 360', 360, 780],
  ['phone 390', 390, 844],
  ['tablet', 768, 1024],
  ['phone on its side', 844, 390],
];

/** A picture in the middle, and the desk with the scale under it. */
const spec = (W: number, H: number, seats: number): Mesa => {
  const w = Math.min(W * 0.56, (H - 260) * 1.8);
  const board: Rect = { x: (W - w) / 2, y: 70, w, h: H - 260 };
  const desk: Rect = { x: (W - Math.min(780, W * 0.56)) / 2, y: H - 130, w: Math.min(780, W * 0.56), h: 124 };
  return { board, desk, seats };
};
const solve = (W: number, H: number, m: Mesa) => {
  const cam = new PerspectiveCamera();
  return { cam, l: solveMesa(cam, W, H, m) };
};
const toPx = (cam: PerspectiveCamera, W: number, H: number, v: Vector3) => {
  const p = v.clone().project(cam);
  return { x: ((p.x + 1) / 2) * W, y: ((1 - p.y) / 2) * H };
};

describe.each(SCREENS)('a table under a picture on a %s (%i x %i)', (_, W, H) => {
  it.each([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])('seats %i people at its sides, off the picture, the desk and one another', (n) => {
    const m = spec(W, H, n);
    const { places } = solve(W, H, m).l;
    expect(places).toHaveLength(n);
    places!.forEach(({ badge }, i) => {
      expect(badge.x, `${i} left`).toBeGreaterThanOrEqual(4);
      expect(badge.x + badge.w, `${i} right`).toBeLessThanOrEqual(W - 4);
      expect(badge.y, `${i} top`).toBeGreaterThanOrEqual(66);
      expect(badge.y + badge.h, `${i} bottom`).toBeLessThanOrEqual(H - 4);
      expect(bite(badge, m.board), `${i} on the picture`).toBe(0);
      expect(bite(badge, m.desk!), `${i} on the desk`).toBe(0);
      places!.slice(i + 1).forEach((o) => expect(bite(badge, o.badge), `${i} on another`).toBe(0));
    });
  });
  it('goes round the table clockwise from the near left corner', () => {
    const { places } = solve(W, H, spec(W, H, 6)).l;
    const mid = places!.map(({ badge }) => ({ x: badge.x + badge.w / 2, y: badge.y + badge.h / 2 }));
    expect(mid.slice(0, 3).every((p) => p.x < W / 2) && mid.slice(3).every((p) => p.x > W / 2)).toBe(true);
    expect(mid[0]!.y > mid[1]!.y && mid[1]!.y > mid[2]!.y && mid[3]!.y < mid[4]!.y && mid[4]!.y < mid[5]!.y).toBe(true);
  });
});

describe.each([...SCREENS, ...PHONES])('a table under a picture on a %s (%i x %i)', (_, W, H) => {
  const m = spec(W, H, 0);
  it('has the lower edge of the picture on its ledge', () => {
    const { cam, l } = solve(W, H, m);
    const foot = toPx(cam, W, H, l.discardPos.clone().setY(LEDGE));
    expect(foot.y).toBeCloseTo(m.board.y + m.board.h, 0);
    expect(foot.x).toBeCloseTo(W / 2, 0);
    expect(Math.hypot(l.discardPos.x / l.table.x, l.discardPos.z / l.table.z)).toBeLessThan(0.7);
  });
  it('is seen on both sides of the picture and in front of it', () => {
    const { l } = solve(W, H, m);
    const xs = l.rail.map((p) => p.x);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(-W * 0.04);
    expect(Math.max(...xs)).toBeLessThanOrEqual(W * 1.04);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(m.board.w * 1.02);
    expect(Math.max(...l.rail.map((p) => p.y))).toBeGreaterThan(m.board.y + m.board.h + 40);
  });
  it('follows a picture that does not stand in the middle of the window', () => {
    const board = { ...m.board, x: 10, w: W * 0.5 };
    const { cam, l } = solve(W, H, { board, desk: null, seats: 0 });
    expect(toPx(cam, W, H, l.discardPos.clone().setY(LEDGE)).x).toBeCloseTo(10 + W * 0.25, 0);
    // What the page is told is where it is on the screen.
    expect(l.centre.x).toBeCloseTo(10 + W * 0.25, 0);
  });
});

it('keeps the size of the table when only the place of the picture changes', () => {
  const a = solve(1440, 810, spec(1440, 810, 6)).l.table;
  const b = solve(1440, 810, { board: { x: 20, y: 70, w: 800, h: 560 }, desk: null, seats: 0 }).l.table;
  expect(b).toEqual(a);
});
