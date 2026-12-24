import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { en } from '../../i18n/en';
import { uk } from '../../i18n/uk';
import { anun } from './core';
import { cardId, DRAW2, REVERSE, SKIP, WILD, WILD4, type Rules } from './engine';
import { cardNote, inForce, inspect, linger, ruleLines } from './notes';

const plain: Rules = { ...anun.defaultRules, stacking: 'off', sevenZero: false, jumpIn: false, drawToMatch: false, forcePlay: false, bluffing: false, format: 'quick', timer: 0 };
const all: Rules = { ...plain, stacking: 'progressive', sevenZero: true, jumpIn: true, drawToMatch: true, forcePlay: true, bluffing: true, format: 'classic', timer: 20 };

describe('which house rules this match has', () => {
  it('names only the ones that are on', () => {
    expect(inForce(plain)).toEqual([]);
    expect(inForce({ ...plain, jumpIn: true, stacking: 'same' })).toEqual(['stacking', 'jumpIn']);
    expect(inForce(all)).toEqual(['stacking', 'sevenZero', 'jumpIn', 'drawToMatch', 'forcePlay', 'bluffing']);
  });

  it.each([['en', en], ['uk', uk]] as const)('says in %s what each of them does, and how long a match and a turn are', (_, d) => {
    const lines = ruleLines(d.games.anun.rules, all);
    expect(lines.map((l) => l.key)).toEqual([...inForce(all), 'format', 'timer']);
    for (const l of lines) for (const text of [l.name, l.text]) expect(text.length).toBeGreaterThan(1);
    expect(lines[0]!.text).toContain(d.games.anun.rules.stacking.progressive);
    // Without house rules there is still something to say.
    expect(ruleLines(d.games.anun.rules, plain).map((l) => l.key)).toEqual(['format', 'timer']);
  });
});

describe('what a card does', () => {
  it.each([['en', en], ['uk', uk]] as const)('in %s, for every card that does something, and nothing for a plain number', (_, d) => {
    const say = (id: number, rules = plain, players = 4) => cardNote(d.games.anun, id, rules, players);
    for (const id of [cardId(0, SKIP), cardId(1, REVERSE), cardId(2, DRAW2), cardId(null, WILD), cardId(null, WILD4)]) expect(say(id)!.length).toBeGreaterThan(10);
    expect(say(cardId(0, 5))).toBeNull();
    // A reverse between two is a skip.
    expect(say(cardId(1, REVERSE), plain, 2)).not.toBe(say(cardId(1, REVERSE)));
    // An answer to +2 exists only where it may be given.
    expect(say(cardId(2, DRAW2), all)).not.toBe(say(cardId(2, DRAW2)));
    for (const rank of [0, 7]) {
      expect(say(cardId(3, rank))).toBeNull();
      expect(say(cardId(3, rank), all)!.length).toBeGreaterThan(10);
    }
    expect(say(cardId(3, 0), all)).not.toBe(say(cardId(3, 7), all));
  });
});

describe('a look at a card', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    linger(-1, 0);
    vi.useRealTimers();
  });

  it('is explained only when somebody stays on it, and every other card starts the wait anew', () => {
    linger(4, 600);
    vi.advanceTimersByTime(500);
    linger(9, 600);
    vi.advanceTimersByTime(500);
    expect(inspect.value).toBe(-1);
    vi.advanceTimersByTime(120);
    expect(inspect.value).toBe(9);
    // On to the next one: the old note goes at once.
    linger(12, 600);
    expect(inspect.value).toBe(-1);
    linger(-1, 600);
    vi.advanceTimersByTime(2000);
    expect(inspect.value).toBe(-1);
  });
});
