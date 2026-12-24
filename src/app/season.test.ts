import { expect, it } from 'vitest';
import { winter } from './season';

it.each([
  ['2026-11-30T23:00', false],
  ['2026-12-01T00:30', true],
  ['2026-12-31T23:59', true],
  ['2027-01-14T12:00', true],
  ['2027-01-15T00:30', false],
  ['2027-07-01T12:00', false],
])('on %s it snows: %s', (day, snow) => expect(winter(new Date(day))).toBe(snow));
