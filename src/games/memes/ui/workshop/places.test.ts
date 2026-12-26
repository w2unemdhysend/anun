import { describe, expect, it } from 'vitest';
import { cleanOwn } from '../../core';
import type { Slot } from '../../meme';
import { ARRANGEMENTS, isArranged, LEAST, MAX_PLACES, movePlace, nextPlace, shift, stretchPlace, turnPlace } from './places';

const wide = { w: 640, h: 320 };
const place = (p: Partial<Slot> = {}): Slot => ({ x: 0.5, y: 0.5, w: 0.4, h: 0.2, ...p });
/** What storage and other players make of it. */
const stored = (slots: Slot[]): readonly Slot[] => cleanOwn({ id: '~0123456789a', w: 640, h: 480, slots })!.slots;

describe('dragging a place for words', () => {
  it('keeps its middle on the picture', () => {
    expect(movePlace(place(), 0.1, -0.2)).toMatchObject({ x: 0.6, y: 0.3 });
    expect(movePlace(place(), 9, -9)).toMatchObject({ x: 1, y: 0 });
  });
  it('sticks to the middle of the picture when it is nearly there', () => {
    expect(movePlace(place({ x: 0.3 }), 0.19, 0, 0.02).x).toBe(0.5);
    expect(movePlace(place({ x: 0.3 }), 0.17, 0, 0.02).x).toBe(0.47);
  });
  it('grows to both sides, so that its middle stays', () => {
    const s = stretchPlace(place(), 0.8, 0.9, wide);
    expect([s.x, s.y]).toEqual([0.5, 0.5]);
    expect(s.w).toBeCloseTo(0.6);
    expect(s.h).toBeCloseTo(0.8);
  });
  it('grows along its own sides when it is turned', () => {
    // A quarter turn: down on the picture is to the right for the letters.
    const s = stretchPlace(place({ a: 90 }), 0.5, 1, wide);
    expect(s.w).toBeCloseTo(0.5);
    expect(s.h).toBe(LEAST.h);
  });
  it('is never too small for a finger or larger than the picture', () => {
    expect(stretchPlace(place(), 0.5, 0.5, wide)).toMatchObject({ w: LEAST.w, h: LEAST.h });
    expect(stretchPlace(place({ x: 0, y: 0 }), 1, 1, wide)).toMatchObject({ w: 1, h: 1 });
  });
  it('turns after the finger and stops at straight angles', () => {
    expect(turnPlace(place(), 0.5, 0, wide).a).toBe(0);
    expect(turnPlace(place(), 1, 0.5, wide).a).toBe(90);
    expect(turnPlace(place(), 0, 0.5, wide).a).toBe(-90);
    expect(turnPlace(place(), 0.51, 0, wide).a).toBe(0);
    // Half as high as it is wide: a corner is not at 45 degrees.
    expect(turnPlace(place(), 1, 0, wide).a).toBe(63);
  });
});

describe('ready arrangements', () => {
  it('are stored exactly as they are', () => {
    for (const { id, slots } of ARRANGEMENTS) expect([id, stored(slots)]).toEqual([id, slots]);
  });
  it('are within the picture and within the number of places', () => {
    for (const { slots } of ARRANGEMENTS) {
      expect(slots.length).toBeGreaterThan(0);
      expect(slots.length).toBeLessThanOrEqual(MAX_PLACES);
      for (const s of slots) {
        expect(s.x - s.w / 2).toBeGreaterThanOrEqual(0);
        expect(s.x + s.w / 2).toBeLessThanOrEqual(1);
        expect(s.y - s.h / 2).toBeGreaterThanOrEqual(0);
        expect(s.y + s.h / 2).toBeLessThanOrEqual(1);
      }
    }
  });
  it('are recognised', () => {
    for (const a of ARRANGEMENTS) expect(ARRANGEMENTS.filter((b) => isArranged(b, a.slots)).map((b) => b.id)).toEqual([a.id]);
    expect(isArranged(ARRANGEMENTS[0]!, [])).toBe(false);
  });
});

describe('one more place', () => {
  it('looks like the last one and lies where there is room', () => {
    const last = place({ x: 0.5, y: 0.1, w: 0.9, h: 0.18, f: 'hand', c: '#141014', k: 'plain' });
    const more = nextPlace([last]);
    expect(more).toMatchObject({ f: 'hand', c: '#141014', k: 'plain' });
    expect(Math.abs(more.y - last.y)).toBeGreaterThan(0.2);
    const third = nextPlace([last, more]);
    for (const p of [last, more]) expect(Math.abs(third.y - p.y)).toBeGreaterThan(0.1);
  });
  it('begins with the usual one', () => {
    expect(stored([nextPlace([])])).toHaveLength(1);
  });
});

describe('the order of a pack', () => {
  it('changes by one step and stops at its ends', () => {
    expect(shift(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(shift(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b']);
    expect(shift(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c']);
    expect(shift(['a', 'b', 'c'], 'c', 1)).toEqual(['a', 'b', 'c']);
    expect(shift(['a'], 'z', 1)).toEqual(['a']);
  });
});
