import { describe, expect, it } from 'vitest';
import type { Frame } from './geometry';
import { extentOf, keepIn, snapTo, under } from './snap';

const SHEET = { w: 640, h: 480 };
const frame = (f: Partial<Frame> = {}): Frame => ({ x: 320, y: 240, w: 200, h: 80, a: 0, ...f });
const at = (x: number, y: number) => ({ x, y, hw: 100, hh: 40 });

describe('how much room a turned frame takes', () => {
  it('swaps width and height at a right angle', () => {
    const e = extentOf(frame({ a: 90 }));
    expect(e.hw).toBeCloseTo(40);
    expect(e.hh).toBeCloseTo(100);
  });
});

describe('light snapping', () => {
  it('catches the middle of the sheet and shows a line there', () => {
    const r = snapTo(at(324, 90), SHEET, [], 6);
    expect(r.x).toBe(320);
    expect(r.guides).toContainEqual({ axis: 'x', at: 320 });
  });

  it('catches thirds', () => {
    expect(snapTo(at(200, 162), SHEET, [], 6).y).toBe(160);
    expect(snapTo(at(428, 90), SHEET, [], 6).x).toBeCloseTo(426.667, 2);
  });

  it('keeps a small margin at the edges', () => {
    const r = snapTo(at(115, 90), SHEET, [], 6);
    expect(r.x - 100).toBeCloseTo(SHEET.w * 0.02);
  });

  it('lines pieces up with each other', () => {
    const r = snapTo(at(253, 300), SHEET, [{ x: 250, y: 90, hw: 60, hh: 20 }], 6);
    expect(r.x).toBe(250);
    expect(r.guides).toEqual([{ axis: 'x', at: 250 }]);
  });

  it('leaves everything alone where nothing is near', () => {
    expect(snapTo(at(267, 210), SHEET, [], 6)).toEqual({ x: 267, y: 210, guides: [] });
  });

  it('is off without a distance', () => {
    expect(snapTo(at(320.4, 240.4), SHEET, [], 0)).toEqual({ x: 320.4, y: 240.4, guides: [] });
  });
});

describe('nothing gets lost', () => {
  it('keeps the middle of a piece on the sheet', () => {
    expect(keepIn({ x: 900, y: -50 }, SHEET)).toEqual({ x: 640, y: 0 });
    expect(keepIn({ x: 630, y: 20 }, SHEET)).toEqual({ x: 630, y: 20 });
  });
});

describe('which piece is meant', () => {
  const low = { frame: frame(), blank: false };
  const high = { frame: frame({ x: 340 }), blank: false };

  it('takes the one on top', () => {
    expect(under([low, high], { x: 330, y: 240 }, -1, false, 0)).toBe(1);
  });
  it('stays with the one that is already in hand', () => {
    expect(under([low, high], { x: 330, y: 240 }, 0, false, 0)).toBe(0);
  });
  it('goes to the one below with another tap', () => {
    expect(under([low, high], { x: 330, y: 240 }, 1, true, 0)).toBe(0);
    expect(under([low, high], { x: 330, y: 240 }, 0, true, 0)).toBe(1);
  });
  it('prefers words to an empty place that lies over them', () => {
    expect(under([low, { ...high, blank: true }], { x: 330, y: 240 }, -1, false, 0)).toBe(0);
  });
  it('never takes what belongs to somebody else', () => {
    expect(under([null, null], { x: 330, y: 240 }, -1, false, 0)).toBe(-1);
  });
  it('says so when there is nothing', () => {
    expect(under([low], { x: 10, y: 10 }, 0, false, 0)).toBe(-1);
  });
});
