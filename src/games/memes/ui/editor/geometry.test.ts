import { describe, expect, it } from 'vitest';
import { grab, holds, homeOf, pinch, placeOf, snapTurn, stretch, turnTo, widen, type Frame } from './geometry';

const frame = (f: Partial<Frame> = {}): Frame => ({ x: 300, y: 200, w: 200, h: 80, a: 0, ...f });

describe('where the handles are', () => {
  it('puts them on the corners and sides of the frame', () => {
    expect(placeOf(frame(), 'nw', 30)).toEqual({ x: 200, y: 160 });
    expect(placeOf(frame(), 'e', 30)).toEqual({ x: 400, y: 200 });
    expect(placeOf(frame(), 'turn', 30)).toEqual({ x: 300, y: 130 });
  });

  it('turns them together with the frame', () => {
    const p = placeOf(frame({ a: 90 }), 'e', 30);
    expect(p.x).toBeCloseTo(300);
    expect(p.y).toBeCloseTo(300);
  });

  it('hangs the turning handle below when asked to', () => {
    expect(placeOf(frame(), 'turn', -30)).toEqual({ x: 300, y: 270 });
  });
});

describe('words that keep to one side of their box', () => {
  it('lead back to the middle of the box, also when it is turned', () => {
    expect(homeOf({ x: 100, y: 50 }, 0, -40, 5)).toEqual({ x: 140, y: 45 });
    const p = homeOf({ x: 100, y: 50 }, 90, -40, 0);
    expect(p.x).toBeCloseTo(100);
    expect(p.y).toBeCloseTo(90);
  });
});

describe('what a finger takes hold of', () => {
  it('knows the inside of a turned frame', () => {
    expect(holds(frame({ a: 90 }), { x: 300, y: 290 })).toBe(true);
    expect(holds(frame({ a: 90 }), { x: 390, y: 200 })).toBe(false);
  });

  it('finds a handle that was missed by a little on the outside', () => {
    expect(grab(frame(), { x: 186, y: 146 }, 24, 30)).toBe('nw');
    expect(grab(frame(), { x: 300, y: 122 }, 24, 30)).toBe('turn');
  });

  it('leaves the middle of a small piece free for dragging', () => {
    expect(grab(frame({ w: 60, h: 26 }), { x: 300, y: 200 }, 24, 30)).toBeNull();
  });

  it('takes nothing far from every handle', () => {
    expect(grab(frame(), { x: 500, y: 400 }, 24, 30)).toBeNull();
  });
});

describe('changing the size', () => {
  it('leaves the opposite corner where it is', () => {
    const r = stretch(frame(), 'se', { x: 600, y: 320 }, 0.1, 10);
    expect(r.k).toBeCloseTo(2);
    expect(r.x - (200 * r.k) / 2).toBeCloseTo(200);
    expect(r.y - (80 * r.k) / 2).toBeCloseTo(160);
  });

  it('stays between the smallest and the largest size', () => {
    expect(stretch(frame(), 'se', { x: 9000, y: 9000 }, 0.5, 3).k).toBe(3);
    expect(stretch(frame(), 'se', { x: -9000, y: -9000 }, 0.5, 3).k).toBe(0.5);
  });

  it('changes the width from one side only', () => {
    const r = widen(frame(), 'e', { x: 500, y: 250 }, 40, 900);
    expect(r.w).toBeCloseTo(300);
    expect(r.x - r.w / 2).toBeCloseTo(200);
    const l = widen(frame(), 'w', { x: 100, y: 200 }, 40, 900);
    expect(l.w).toBeCloseTo(300);
    expect(l.x + l.w / 2).toBeCloseTo(400);
  });

  it('follows the frame when it is turned', () => {
    const r = widen(frame({ a: 90 }), 'e', { x: 300, y: 400 }, 40, 900);
    expect(r.w).toBeCloseTo(300);
    expect(r.x).toBeCloseTo(300);
    expect(r.y).toBeCloseTo(250);
  });
});

describe('turning', () => {
  it('follows the handle above or below the frame', () => {
    expect(turnTo(frame(), { x: 300, y: 50 }, 30)).toBeCloseTo(0);
    expect(turnTo(frame(), { x: 450, y: 200 }, 30)).toBeCloseTo(90);
    expect(turnTo(frame(), { x: 300, y: 350 }, -30)).toBeCloseTo(0);
  });

  it('catches on straight and common angles, and nowhere else', () => {
    expect(snapTurn(2)).toBe(0);
    expect(snapTurn(-13)).toBe(-15);
    expect(snapTurn(47)).toBe(45);
    expect(snapTurn(-88)).toBe(-90);
    expect(snapTurn(178)).toBe(180);
    expect(snapTurn(-178)).toBe(180);
    expect(snapTurn(30)).toBe(30);
    expect(snapTurn(8)).toBe(8);
  });
});

describe('two fingers', () => {
  it('move, turn and scale at once', () => {
    const r = pinch(frame(), [{ x: 250, y: 200 }, { x: 350, y: 200 }], [{ x: 400, y: 100 }, { x: 400, y: 300 }], 0.1, 10);
    expect(r.k).toBeCloseTo(2);
    expect(r.a).toBeCloseTo(90);
    expect(r.x).toBeCloseTo(400);
    expect(r.y).toBeCloseTo(200);
  });

  it('do nothing while they stay where they are', () => {
    const pair = [{ x: 210, y: 180 }, { x: 390, y: 260 }] as const;
    const r = pinch(frame({ a: 20 }), pair, pair, 0.1, 10);
    expect(r).toEqual({ x: 300, y: 200, k: 1, a: 20 });
  });

  it('do not divide by nothing when both land on one spot', () => {
    const r = pinch(frame(), [{ x: 1, y: 1 }, { x: 1, y: 1 }], [{ x: 1, y: 1 }, { x: 90, y: 90 }], 0.5, 3);
    expect(Number.isFinite(r.k) && Number.isFinite(r.x) && Number.isFinite(r.a)).toBe(true);
  });
});
