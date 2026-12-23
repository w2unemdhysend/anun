import { expect, it } from 'vitest';
import { nextFocus, type Box } from './spatial';

const at = (x: number, y: number, w = 100, h = 40): Box => ({ x, y, w, h });
/** A menu column on the left, two tiles on the right, a wide bar below. */
const page = [at(0, 0), at(0, 50), at(0, 100), at(200, 0, 100, 60), at(320, 0, 100, 60), at(0, 200, 420, 40)];

it('walks a column up and down and wraps from the last item to the first', () => {
  expect(nextFocus(page, 0, 'down')).toBe(1);
  expect(nextFocus(page, 1, 'down')).toBe(2);
  expect(nextFocus(page, 2, 'down')).toBe(5);
  expect(nextFocus(page, 5, 'down')).toBe(0);
  expect(nextFocus(page, 1, 'up')).toBe(0);
});

it('goes sideways to the neighbour on the same line', () => {
  expect(nextFocus(page, 0, 'right')).toBe(3);
  expect(nextFocus(page, 3, 'right')).toBe(4);
  expect(nextFocus(page, 4, 'left')).toBe(3);
  expect(nextFocus(page, 3, 'left')).toBe(0);
});

it('stays put when there is nothing on that side', () => {
  expect(nextFocus(page, 0, 'left')).toBe(0);
  expect(nextFocus(page, 4, 'right')).toBe(4);
});

it('starts at the first item when nothing is focused yet', () => {
  expect(nextFocus(page, -1, 'down')).toBe(0);
  expect(nextFocus([], -1, 'down')).toBe(-1);
});
