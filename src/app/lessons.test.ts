import { describe, expect, it } from 'vitest';
import { cleanKept, finish, isOpen, learn, nextOf, restart, type Kept } from './lessons';
import { freshStats } from '../profile/stats';

const NOBODY = freshStats();
const fresh: Kept = cleanKept(null);
const veteran = { ...NOBODY, rounds: 12 };

describe('advice at the table', () => {
  it('comes one at a time, and never twice', () => {
    expect(nextOf(fresh, 'adun', ['play', 'keys'])).toBe('play');
    const later = learn(fresh, 'adun', 'play');
    expect(nextOf(later, 'adun', ['play', 'keys'])).toBe('keys');
    expect(nextOf(learn(later, 'adun', 'keys'), 'adun', ['play', 'keys'])).toBeNull();
    // Another game has advice of its own.
    expect(nextOf(later, 'memes', ['play'])).toBe('play');
    expect(learn(later, 'adun', 'play')).toBe(later);
  });

  it('is over with the first match of a game, and only of that game', () => {
    const kept = finish(fresh, 'adun');
    expect(isOpen(kept, 'adun', NOBODY)).toBe(false);
    expect(isOpen(kept, 'spygrid', NOBODY)).toBe(true);
    expect(finish(kept, 'adun')).toBe(kept);
  });

  it('is not for people who have been playing for a while', () => {
    expect(isOpen(fresh, 'adun', NOBODY)).toBe(true);
    expect(isOpen(fresh, 'adun', veteran)).toBe(false);
    expect(isOpen(fresh, 'memes', veteran)).toBe(true);
    expect(isOpen(fresh, 'spygrid', { ...NOBODY, gridWords: 1 })).toBe(false);
    expect(isOpen(fresh, 'memes', { ...NOBODY, memes: 1 })).toBe(false);
  });

  it('goes on in the first match although that match already counts', () => {
    // The first round of a long match is in the records, and the advice for the second one is still to come.
    const kept = learn(fresh, 'adun', 'play');
    expect(isOpen(kept, 'adun', { ...NOBODY, rounds: 1 })).toBe(true);
  });

  it('starts all over when somebody asks for it', () => {
    const again = restart();
    expect(isOpen(again, 'adun', veteran)).toBe(true);
    expect(nextOf(again, 'adun', ['play'])).toBe('play');
  });

  it('survives whatever has been saved', () => {
    expect(cleanKept({ seen: { adun: ['play', 3], memes: 'x' }, done: ['adun', 7], again: 'yes' })).toEqual({ seen: { adun: ['play'] }, done: ['adun'], again: false });
    expect(cleanKept(JSON.parse(JSON.stringify(learn(restart(), 'memes', 'write'))))).toEqual({ seen: { memes: ['write'] }, done: [], again: true });
  });
});
