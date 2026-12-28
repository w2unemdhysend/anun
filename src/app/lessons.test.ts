import { describe, expect, it } from 'vitest';
import { cleanKept, finish, isOpen, learn, nextOf, restart, type Kept } from './lessons';
import { freshStats } from '../profile/stats';

const NOBODY = freshStats();
const fresh: Kept = cleanKept(null);
const veteran = { ...NOBODY, rounds: 12 };

describe('advice at the table', () => {
  it('comes one at a time, and never twice', () => {
    expect(nextOf(fresh, 'anun', ['play', 'keys'])).toBe('play');
    const later = learn(fresh, 'anun', 'play');
    expect(nextOf(later, 'anun', ['play', 'keys'])).toBe('keys');
    expect(nextOf(learn(later, 'anun', 'keys'), 'anun', ['play', 'keys'])).toBeNull();
    // Another game has advice of its own.
    expect(nextOf(later, 'memes', ['play'])).toBe('play');
    expect(learn(later, 'anun', 'play')).toBe(later);
  });

  it('is over with the first match of a game, and only of that game', () => {
    const kept = finish(fresh, 'anun');
    expect(isOpen(kept, 'anun', NOBODY)).toBe(false);
    expect(isOpen(kept, 'spygrid', NOBODY)).toBe(true);
    expect(finish(kept, 'anun')).toBe(kept);
  });

  it('is not for people who have been playing for a while', () => {
    expect(isOpen(fresh, 'anun', NOBODY)).toBe(true);
    expect(isOpen(fresh, 'anun', veteran)).toBe(false);
    expect(isOpen(fresh, 'memes', veteran)).toBe(true);
    expect(isOpen(fresh, 'spygrid', { ...NOBODY, gridWords: 1 })).toBe(false);
    expect(isOpen(fresh, 'memes', { ...NOBODY, memes: 1 })).toBe(false);
  });

  it('goes on in the first match although that match already counts', () => {
    // The first round of a long match is in the records, and the advice for the second one is still to come.
    const kept = learn(fresh, 'anun', 'play');
    expect(isOpen(kept, 'anun', { ...NOBODY, rounds: 1 })).toBe(true);
  });

  it('starts all over when somebody asks for it', () => {
    const again = restart();
    expect(isOpen(again, 'anun', veteran)).toBe(true);
    expect(nextOf(again, 'anun', ['play'])).toBe('play');
  });

  it('survives whatever has been saved', () => {
    expect(cleanKept({ seen: { anun: ['play', 3], memes: 'x' }, done: ['anun', 7], again: 'yes' })).toEqual({ seen: { anun: ['play'] }, done: ['anun'], again: false });
    expect(cleanKept(JSON.parse(JSON.stringify(learn(restart(), 'memes', 'write'))))).toEqual({ seen: { memes: ['write'] }, done: [], again: true });
  });
});
