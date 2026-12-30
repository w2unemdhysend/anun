import { describe, expect, it } from 'vitest';
import { blend, NONE, padOf, stickOf, walkOf } from './input';

const pad = (axes: number[], down: number[] = []): Pick<Gamepad, 'axes' | 'buttons'> => ({
  axes,
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), touched: false, value: down.includes(i) ? 1 : 0 })),
});

describe('the keys', () => {
  it('walk by their place on the keyboard, letters and arrows alike', () => {
    expect(walkOf(new Set(['KeyW']))).toEqual({ x: 0, z: -1 });
    expect(walkOf(new Set(['ArrowDown']))).toEqual({ x: 0, z: 1 });
    expect(walkOf(new Set(['KeyA']))).toEqual({ x: -1, z: 0 });
    expect(walkOf(new Set(['ArrowRight', 'KeyQ']))).toEqual({ x: 1, z: 0 });
  });

  it('are not faster across, and stand still when they pull both ways', () => {
    const { x, z } = walkOf(new Set(['KeyD', 'KeyS']));
    expect(Math.hypot(x, z)).toBeCloseTo(1);
    expect(x).toBeCloseTo(z);
    expect(walkOf(new Set(['KeyA', 'KeyD']))).toEqual({ x: 0, z: 0 });
    // The same direction twice is no more than once.
    expect(walkOf(new Set(['KeyD', 'ArrowRight']))).toEqual({ x: 1, z: 0 });
  });
});

describe('the stick under a thumb', () => {
  it('rests in the middle and is never longer than one', () => {
    expect(stickOf(3, -2, 56)).toEqual({ x: 0, z: 0 });
    const far = stickOf(0, 200, 56);
    expect(far.x).toBeCloseTo(0);
    expect(far.z).toBeCloseTo(1);
    const near = stickOf(28, 0, 56);
    expect(near.x).toBeGreaterThan(0.2);
    expect(near.x).toBeLessThan(0.8);
  });
});

describe('a gamepad', () => {
  it('walks with the left stick, aims with the right one, and A or a trigger is the skill', () => {
    expect(padOf(pad([0.05, -0.08, 0, 0]))).toEqual(NONE);
    const one = padOf(pad([1, 0, 0, -0.9], [0]));
    expect(one.x).toBeCloseTo(1);
    expect(one.aim).toBeCloseTo(-Math.PI / 2);
    expect(one.act).toBe(true);
    expect(padOf(pad([0, 0, 0, 0], [7])).act).toBe(true);
    // The cross walks, too.
    expect(padOf(pad([0, 0, 0, 0], [14]))).toMatchObject({ x: -1, z: 0 });
  });

  it('may have fewer axes and buttons than the usual one', () => {
    expect(padOf({ axes: [], buttons: [] })).toEqual(NONE);
  });
});

describe('several at once', () => {
  it('takes the first one that walks and the first one that aims, and any of them can use the skill', () => {
    const a = { x: 0, z: 0, aim: null, act: false };
    const b = { x: 0.5, z: 0, aim: 1, act: false };
    const c = { x: -1, z: 0, aim: 2, act: true };
    expect(blend(a, b, c)).toEqual({ x: 0.5, z: 0, aim: 1, act: true });
    expect(blend(a, a)).toEqual(NONE);
  });
});
