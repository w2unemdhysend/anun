import { describe, expect, it } from 'vitest';
import { spanOf } from '../view/frames';
import { clockOf, wayTo } from './hud';

const [W, H] = [1920, 1080];
const middle = { x: 20, z: -5 };

describe('the arrows at the edge', () => {
  it('there is none for what can be seen', () => {
    const { w, h } = spanOf(W, H);
    expect(wayTo(middle, middle, W, H)).toBeNull();
    expect(wayTo({ x: 20 + w - 1, z: -5 }, middle, W, H)).toBeNull();
    expect(wayTo({ x: 20, z: -5 + h }, middle, W, H)).toBeNull();
  });
  it('they stand on the side where it is', () => {
    const right = wayTo({ x: 60, z: -5 }, middle, W, H)!;
    expect(right.x).toBeGreaterThan(W * 0.9);
    expect(right.y).toBeCloseTo(H / 2);
    const up = wayTo({ x: 20, z: -60 }, middle, W, H)!;
    expect(up.y).toBeLessThan(H * 0.1);
    expect(up.x).toBeCloseTo(W / 2);
    // An arrow that is not turned points up.
    expect(up.turn).toBeCloseTo(0);
  });
  it('a phone sees less to the sides', () => {
    expect(wayTo({ x: 27, z: -5 }, middle, W, H)).toBeNull();
    expect(wayTo({ x: 27, z: -5 }, middle, 390, 844)).not.toBeNull();
  });
});

it('the clock has two digits for the seconds', () => {
  expect(clockOf(0)).toBe('0:00');
  expect(clockOf(605.9)).toBe('10:05');
});
