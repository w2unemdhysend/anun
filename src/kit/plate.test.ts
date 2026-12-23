import { expect, test } from 'vitest';
import { corners, plates, plain } from './plate';

test('a cut corner is measured in pixels', () => {
  expect(corners('polygon(9px 0px, 100% 0px, 100% calc(100% - 9px), calc(100% - 9px) 100%, 0px 100%, 0px 9px)', 100, 50)).toEqual([[9, 0], [100, 0], [100, 41], [91, 50], [0, 50], [0, 9]]);
  expect(corners('polygon(0% 0%, calc(50% + 4px) 25%, 10px 100%)', 200, 40)).toEqual([[0, 0], [104, 10], [10, 40]]);
});

test('other shapes are left to the browser', () => {
  expect(corners('none', 10, 10)).toBeNull();
  expect(corners('circle(50% at 50% 50%)', 10, 10)).toBeNull();
  expect(corners('polygon(min(3px, 4%) 0px, 1px 2px, 3px 4px)', 10, 10)).toBeNull();
});

test('a plate falls apart into its face and the edge below it', () => {
  const image = 'linear-gradient(rgb(1, 2, 3) 0px, rgb(1, 2, 3) calc(100% - 5px), rgb(4, 5, 6) 0px)';
  expect(plates([[0, 0], [100, 0], [100, 40], [90, 50], [0, 50]], image, 'rgba(0, 0, 0, 0)', 50)).toEqual([
    { fill: 'rgb(4, 5, 6)', points: [[0, 0], [100, 0], [100, 40], [90, 50], [0, 50]] },
    { fill: 'rgb(1, 2, 3)', points: [[0, 0], [100, 0], [100, 40], [95, 45], [0, 45]] },
  ]);
});

test('a plate of one colour is one shape, and a real gradient is not a plate', () => {
  const shape: [number, number][] = [[0, 0], [10, 0], [10, 10]];
  expect(plates(shape, 'none', 'rgb(9, 9, 9)', 10)).toEqual([{ fill: 'rgb(9, 9, 9)', points: shape }]);
  expect(plates(shape, 'none', 'rgba(0, 0, 0, 0)', 10)).toEqual([]);
  expect(plates(shape, 'linear-gradient(90deg, rgb(1, 1, 1), rgb(2, 2, 2))', 'rgba(0, 0, 0, 0)', 10)).toBeNull();
});

test('mixed colours are written the way every program can read', () => {
  expect(plain('color(srgb 1 0.5 0 / 0.25)')).toBe('rgba(255, 128, 0, 0.25)');
  expect(plain('linear-gradient(color(srgb 0 0 0) 0px, red 1px)')).toBe('linear-gradient(rgb(0, 0, 0) 0px, red 1px)');
});
