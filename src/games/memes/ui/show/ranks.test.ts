import { describe, expect, it } from 'vitest';
import { barsOf, countOf, decimal, grouped, meanOf, orderOf, placesOf, podiumOf, sideBySide } from './ranks';

describe('places', () => {
  it('are shared by equal scores, and the next one is skipped', () => {
    expect(placesOf([300, 900, 900, 100])).toEqual([3, 1, 1, 4]);
    expect(placesOf([0, 0])).toEqual([1, 1]);
    expect(placesOf([])).toEqual([]);
  });

  it('list the seats from first to last, equal ones in the order of the seats', () => {
    expect(orderOf([300, 900, 900, 100])).toEqual([1, 2, 0, 3]);
    expect(orderOf([0, 0, 0])).toEqual([0, 1, 2]);
  });
});

describe('the podium', () => {
  const seats = (scores: number[]) => podiumOf(scores).map((s) => `${s.seat}:${s.place}`);

  it('has room for the first three', () => {
    expect(seats([100, 400, 300, 200, 50])).toEqual(['1:1', '2:2', '3:3']);
  });

  it('has two steps for two players', () => {
    expect(seats([100, 400])).toEqual(['1:1', '0:2']);
    expect(seats([400, 400])).toEqual(['0:1', '1:1']);
  });

  it('takes everybody who shares a place, or none of them', () => {
    expect(seats([500, 400, 300, 300])).toEqual(['0:1', '1:2', '2:3', '3:3']);
    // Three people on the last step would make five.
    expect(seats([500, 400, 300, 300, 300])).toEqual(['0:1', '1:2']);
    expect(seats([500, 500, 500, 500])).toHaveLength(4);
    expect(seats([500, 500, 500, 500, 500])).toEqual([]);
  });

  it('stays empty when nobody has points', () => {
    expect(seats([0, 0, 0])).toEqual([]);
    expect(seats([])).toEqual([]);
  });

  it('puts the winner in the middle, unless the first place is shared', () => {
    const row = (scores: number[]) => sideBySide(podiumOf(scores)).map((s) => s.seat);
    expect(row([500, 400, 300])).toEqual([1, 0, 2]);
    expect(row([500, 500, 300])).toEqual([0, 1, 2]);
    expect(row([500, 400])).toEqual([0, 1]);
    expect(row([500, 400, 300, 300])).toEqual([1, 0, 2, 3]);
  });
});

describe('marks', () => {
  it('make bars that are measured by the longest one', () => {
    expect(barsOf([0, 1, 4, 2, 0])).toEqual([0, 0.25, 1, 0.5, 0]);
    expect(barsOf([0, 0, 0, 0, 0])).toEqual([0, 0, 0, 0, 0]);
  });

  it('are counted while their points are not known yet', () => {
    expect(countOf([null, 5, 5, 1, null])).toEqual([1, 0, 0, 0, 2]);
    expect(meanOf([null, 5, 5, 2])).toBe(4);
    expect(meanOf([null, null])).toBeNull();
  });
});

describe('numbers', () => {
  it('have a thin space for thousands that never breaks', () => {
    expect(grouped(940)).toBe('940');
    expect(grouped(1000)).toBe('1\u202f000');
    expect(grouped(1234567)).toBe('1\u202f234\u202f567');
    expect(grouped(0)).toBe('0');
  });

  it('have one decimal, with the comma of the language', () => {
    expect(decimal(3.75, ',')).toBe('3,8');
    expect(decimal(4, '.')).toBe('4.0');
  });
});
