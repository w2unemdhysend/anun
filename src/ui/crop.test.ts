import { describe, expect, it } from 'vitest';
import { coverScale, drag, matrix, MAX_ZOOM, mirror, settle, start, toPicture, turn, withShare, zoomAt, zoomShare, type Size, type View } from './crop';

const SQUARE: Size = { w: 192, h: 192 };
const CARD: Size = { w: 400, h: 600 };
const WIDE: Size = { w: 3000, h: 1200 };
const TALL: Size = { w: 900, h: 2000 };

/** Every corner of the mask has to lie on the picture. */
const covered = (view: View, picture: Size, mask: Size): boolean =>
  [-1, 1].every((sx) =>
    [-1, 1].every((sy) => {
      const p = toPicture(view, picture, mask, { x: (sx * mask.w) / 2, y: (sy * mask.h) / 2 });
      return p.x > -0.01 && p.y > -0.01 && p.x < picture.w + 0.01 && p.y < picture.h + 0.01;
    }),
  );

/** Repeatable numbers between 0 and 1. */
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

describe('crop', () => {
  it('starts as large as it can be, with the face of a tall photo in sight', () => {
    const wide = settle(start(WIDE), WIDE, SQUARE);
    expect(wide.scale).toBeCloseTo(192 / 1200);
    expect(wide.x).toBeCloseTo(0.5);
    const tall = settle(start(TALL), TALL, SQUARE);
    expect(tall.scale).toBeCloseTo(192 / 900);
    expect(tall.y).toBeLessThan(0.5);
    expect(covered(start(TALL), TALL, SQUARE)).toBe(true);
  });

  it('covers the mask whatever is done to it', () => {
    const next = dice(7);
    for (const picture of [WIDE, TALL, { w: 40, h: 40 }]) {
      for (const mask of [SQUARE, CARD]) {
        let view = start(picture);
        for (let i = 0; i < 400; i++) {
          const at = { x: (next() - 0.5) * mask.w, y: (next() - 0.5) * mask.h };
          const what = Math.floor(next() * 5);
          if (what === 0) view = drag(view, picture, mask, at.x * 2, at.y * 2);
          else if (what === 1) view = zoomAt(view, picture, mask, 0.5 + next() * 1.5, at);
          else if (what === 2) view = { ...view, tilt: next() * 90 - 45 };
          else if (what === 3) view = turn(view);
          else view = mirror(view);
          expect(covered(view, picture, mask)).toBe(true);
        }
      }
    }
  });

  it('grows only as much as a tilt needs, and comes back with it', () => {
    const view = start(WIDE);
    const level = settle(view, WIDE, SQUARE).scale;
    expect(settle({ ...view, tilt: 45 }, WIDE, SQUARE).scale).toBeCloseTo(level * Math.SQRT2);
    expect(settle({ ...view, tilt: 0 }, WIDE, SQUARE).scale).toBeCloseTo(level);
    // There is room left at this size, so the picture does not jump.
    const near = { ...view, zoom: 2 };
    expect(settle({ ...near, tilt: 45 }, WIDE, SQUARE).scale).toBeCloseTo(level * 2);
  });

  it('measures a picture lying on its side the other way round', () => {
    expect(coverScale(WIDE, CARD, 0)).toBeCloseTo(600 / 1200);
    expect(coverScale(WIDE, CARD, 90)).toBeCloseTo(400 / 1200);
  });

  it('keeps what is under the pointer there while it grows', () => {
    const view = settle({ ...start(WIDE), zoom: 2, tilt: 20, flip: true }, WIDE, SQUARE);
    const at = { x: 30, y: -22 };
    const before = toPicture(view, WIDE, SQUARE, at);
    const after = toPicture(zoomAt(view, WIDE, SQUARE, 1.4, at), WIDE, SQUARE, at);
    expect(after.x).toBeCloseTo(before.x, 3);
    expect(after.y).toBeCloseTo(before.y, 3);
  });

  it('follows the finger in every pose', () => {
    for (const pose of [{}, { quarter: 1 }, { quarter: 2, flip: true }, { tilt: 30, flip: true }]) {
      const view: View = { ...start(WIDE), zoom: 3, ...pose };
      const before = toPicture(view, WIDE, SQUARE, { x: 0, y: 0 });
      const after = toPicture(drag(view, WIDE, SQUARE, 12, -7), WIDE, SQUARE, { x: 12, y: -7 });
      expect(after.x).toBeCloseTo(before.x, 3);
      expect(after.y).toBeCloseTo(before.y, 3);
    }
  });

  it('mirrors what is seen, not the picture under it', () => {
    const view: View = { ...start(WIDE), zoom: 2, quarter: 1, tilt: 25 };
    const seen = toPicture(view, WIDE, SQUARE, { x: 40, y: 10 });
    const mirrored = toPicture(mirror(view), WIDE, SQUARE, { x: -40, y: 10 });
    expect(mirrored.x).toBeCloseTo(seen.x, 3);
    expect(mirrored.y).toBeCloseTo(seen.y, 3);
    expect(settle(mirror(mirror(view)), WIDE, SQUARE)).toEqual(settle(view, WIDE, SQUARE));
  });

  it('turns by a quarter four times and is where it was', () => {
    const view: View = { ...start(TALL), zoom: 1.5, tilt: 10 };
    expect(turn(turn(turn(turn(view))))).toEqual(view);
  });

  it('stays within its largest size', () => {
    let view = start(WIDE);
    for (let i = 0; i < 40; i++) view = zoomAt(view, WIDE, SQUARE, 1.5, { x: 0, y: 0 });
    expect(view.zoom).toBe(MAX_ZOOM);
    for (let i = 0; i < 40; i++) view = zoomAt(view, WIDE, SQUARE, 0.5, { x: 0, y: 0 });
    expect(view.zoom).toBe(1);
  });

  it('reads and sets the size as a share, also when a tilt has taken some of it', () => {
    for (const tilt of [0, 30]) {
      const view: View = { ...start(TALL), tilt };
      expect(zoomShare(view, TALL, CARD)).toBeCloseTo(0);
      for (const share of [0, 0.25, 0.5, 1]) expect(zoomShare(withShare(view, TALL, CARD, share), TALL, CARD)).toBeCloseTo(share);
    }
  });

  it('hands the same pose to a canvas', () => {
    const view = settle({ ...start(WIDE), zoom: 2, tilt: 20, quarter: 3, flip: true }, WIDE, SQUARE);
    const [a, b, c, d, e, f] = matrix(view, WIDE, SQUARE, { x: 96, y: 96 });
    const p = toPicture(view, WIDE, SQUARE, { x: 50, y: 31 });
    expect(a * p.x + c * p.y + e).toBeCloseTo(96 + 50, 3);
    expect(b * p.x + d * p.y + f).toBeCloseTo(96 + 31, 3);
  });
});
