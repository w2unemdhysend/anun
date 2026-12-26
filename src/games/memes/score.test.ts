import { describe, expect, it } from 'vitest';
import { judge } from './score';

const _ = null;

describe('what five steps are worth', () => {
  it('goes from nothing to a thousand', () => {
    expect(judge([[_, 5, 5, 5]])[0]).toMatchObject({ points: 1000, mean: 5, n: 3, bins: [0, 0, 0, 0, 3] });
    expect(judge([[_, 1, 1, 1]])[0]).toMatchObject({ points: 0, mean: 1 });
    expect(judge([[_, 3, 3, 3]])[0]!.points).toBe(500);
  });

  it('gives a meme nobody rated nothing', () => {
    expect(judge([[_, _, _]])[0]).toEqual({ points: 0, mean: null, n: 0, bins: [0, 0, 0, 0, 0], shift: [] });
  });

  it('takes a table of two as it is', () => {
    expect(judge([[_, 4], [2, _]]).map((v) => v.points)).toEqual([750, 250]);
  });

  it('puts points in tens', () => {
    for (const v of judge([[_, 4, 5, 2], [3, _, 5, 1], [2, 4, _, 2], [5, 4, 5, _]])) expect(v.points % 10).toBe(0);
  });

  it('never ranks a meme lower because somebody liked it more', () => {
    let seed = 5;
    const roll = (n: number): number => (seed = (seed * 48271) % 2147483647) % n;
    for (let round = 0; round < 200; round++) {
      const n = 2 + roll(9);
      const votes = Array.from({ length: n }, (_m, i) => Array.from({ length: n }, (_v, j) => (i === j || roll(9) === 0 ? null : 1 + roll(5))));
      const [m, v] = [roll(n), roll(n)];
      const old = votes[m]![v];
      if (typeof old !== 'number' || old === 5) continue;
      const before = judge(votes)[m]!.points;
      votes[m]![v] = old + 1;
      expect(judge(votes)[m]!.points).toBeGreaterThanOrEqual(before);
    }
  });
});

describe('people who judge differently', () => {
  // Seat 3 gives everybody a one. The others agree with each other.
  const mean = [
    [_, 4, 4, 1],
    [4, _, 4, 1],
    [4, 4, _, 1],
    [4, 4, 4, _],
  ];

  it('softens somebody who finds nothing funny', () => {
    const [a] = judge(mean);
    // Plainly averaged it would be 500.
    expect(a!.points).toBeGreaterThan(560);
    // The harsh one still counts for something.
    expect(a!.points).toBeLessThan(750);
  });

  it('leaves less to win from rating everybody down', () => {
    const honest = judge([[_, 4, 4, 4], [4, _, 4, 4], [4, 4, _, 4], [4, 4, 4, _]]);
    const plain = (4 + 4 + 1) / 3;
    const [a, , , cheat] = judge(mean);
    expect(cheat!.points - a!.points).toBeLessThan(((4 - plain) / 4) * 1000);
    expect(cheat!.points).toBeLessThanOrEqual(honest[3]!.points);
  });

  it('keeps the order that everybody saw', () => {
    const order = judge([[_, 5, 5, 3], [2, _, 2, 1], [4, 4, _, 2], [1, 2, 1, _]]).map((v) => v.points);
    expect([...order].sort((a, b) => b - a)).toEqual([order[0], order[2], order[1], order[3]]);
  });

  it('does not touch the mean that is shown', () => {
    expect(judge(mean)[0]!.mean).toBe(3);
  });

  it('trusts one single vote and corrects nothing', () => {
    // With one meme rated there is no telling a harsh judge from a bad meme.
    expect(Math.abs(judge([[_, 1, 5]])[0]!.points - 500)).toBeLessThan(10);
  });
});
