import { describe, expect, it } from 'vitest';
import { count, freshNight, pointsOf, reopen, standings } from './night';

const seat = (who: string, extra: Partial<{ id: string; avatar: string }> = {}) => ({ who, id: extra.id ?? `seat-${who}`, name: who.toUpperCase(), avatar: extra.avatar ?? 'p1' });

describe('points of one match', () => {
  it('are 3, 2 and 1, and the last place gets nothing', () => {
    expect(pointsOf([2, 1, 4, 3])).toEqual([2, 3, 0, 1]);
    expect(pointsOf([1, 2, 3, 4, 5])).toEqual([3, 2, 1, 0, 0]);
    expect(pointsOf([1, 2])).toEqual([3, 0]);
    expect(pointsOf([1, 3, 2])).toEqual([3, 0, 2]);
  });

  it('are shared by whoever shares a place', () => {
    expect(pointsOf([1, 1, 3, 4])).toEqual([3, 3, 1, 0]);
    // One team against another.
    expect(pointsOf([1, 2, 1, 2])).toEqual([3, 0, 3, 0]);
  });

  it('go to everybody after a common victory and to nobody after a common defeat', () => {
    expect(pointsOf([1, 1, 1])).toEqual([3, 3, 3]);
    expect(pointsOf([2, 2, 2])).toEqual([0, 0, 0]);
  });

  it('are not for somebody who was only watching', () => {
    expect(pointsOf([1, null, 2])).toEqual([3, 0, 0]);
  });
});

describe('the evening', () => {
  it('adds up over matches, people and not seats', () => {
    let night = count(freshNight(), [seat('ann'), seat('bob'), seat('cat')], [1, 2, 3]);
    // Another match: Bob has left the room and come back to another seat, Cat is not here.
    night = count(reopen(night), [seat('bob', { id: 'new' }), seat('ann')], [1, 2]);
    expect(night.matches).toBe(2);
    expect(standings(night).map((r) => [r.place, r.name, r.points, r.wins, r.played, r.last])).toEqual([
      [1, 'BOB', 5, 1, 2, 3],
      [2, 'ANN', 3, 1, 2, 0],
      [3, 'CAT', 0, 0, 1, null],
    ]);
    expect(standings(night)[0]!.id).toBe('new');
  });

  it('counts a match once', () => {
    const night = count(freshNight(), [seat('ann'), seat('bob')], [1, 2]);
    expect(night.counted).toBe(true);
    expect(count(night, [seat('ann'), seat('bob')], [1, 2])).toBe(night);
    expect(reopen(night).counted).toBe(false);
  });

  it('leaves bots and spectators out, but a bot can be better than people', () => {
    const night = count(freshNight(), [seat('ann'), null, seat('eve')], [2, 1, null]);
    expect(standings(night).map((r) => [r.name, r.points])).toEqual([['ANN', 0]]);
    expect(standings(count(freshNight(), [seat('ann'), null, seat('eve')], [2, 1, 3])).map((r) => [r.name, r.points])).toEqual([
      ['ANN', 2],
      ['EVE', 0],
    ]);
  });

  it('shares a place where points and victories are equal, and lets victories decide between equal points', () => {
    let night = count(freshNight(), [seat('ann'), seat('bob'), seat('cat'), seat('dan')], [1, 2, 3, 4]);
    night = count(reopen(night), [seat('ann'), seat('bob'), seat('cat'), seat('dan')], [4, 3, 2, 1]);
    // 3, 3, 3 and 3 points, but only Ann and Dan have won.
    expect(standings(night).map((r) => [r.place, r.name])).toEqual([
      [1, 'ANN'],
      [1, 'DAN'],
      [3, 'BOB'],
      [3, 'CAT'],
    ]);
  });

  it('starts from nothing after it has been closed', () => {
    const night = { ...count(freshNight(), [seat('ann'), seat('bob')], [1, 2]), done: true };
    expect(reopen(night)).toEqual(freshNight());
  });

  it('never grows without end', () => {
    let night = freshNight();
    for (let i = 0; i < 60; i++) night = count(reopen(night), [seat('ann'), seat(`guest${i}`)], [1, 2]);
    expect(night.rows.length).toBeLessThanOrEqual(24);
    expect(standings(night)[0]).toMatchObject({ name: 'ANN', points: 180 });
    expect(standings(night).some((r) => r.name === 'GUEST59')).toBe(true);
  });
});
