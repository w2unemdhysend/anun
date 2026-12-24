import { beforeEach, describe, expect, it } from 'vitest';
import { Backstop } from './backstop';

/** A browser's history as far as it matters here: going back happens later, and it is always reported. */
let entries: number;
let at: number;
let left: boolean;
let deep: number;
let stop: Backstop;
const page = {
  push: () => {
    entries = at + 1;
    at = entries;
  },
  pop: () => void (pending = true),
};
let pending = false;
const settle = (): void => {
  while (pending) {
    pending = false;
    at--;
    stop.popped();
  }
};
/** The Back button of a phone. */
const press = (): void => {
  if (at === 0) {
    left = true;
    return;
  }
  at--;
  stop.popped();
  settle();
};
const goTo = (depth: number): void => {
  deep = depth;
  stop.sync();
  settle();
};

beforeEach(() => {
  entries = at = deep = 0;
  left = pending = false;
  stop = new Backstop(page, () => deep > 0, () => void (deep = Math.max(0, deep - 1)));
});

describe('the Back button', () => {
  it('goes one step back inside the game instead of leaving the page', () => {
    goTo(3);
    press();
    expect([deep, left]).toEqual([2, false]);
    press();
    press();
    expect([deep, left]).toEqual([0, false]);
  });

  it('leaves from the first screen at the first press, however one got there', () => {
    goTo(2);
    goTo(0);
    expect(at).toBe(0);
    press();
    expect(left).toBe(true);
  });

  it('can be answered with a question: the match is still there after any number of presses', () => {
    stop = new Backstop(page, () => true, () => {});
    stop.sync();
    for (let i = 0; i < 5; i++) press();
    expect(left).toBe(false);
  });

  it('does not pile up entries', () => {
    for (let i = 0; i < 20; i++) goTo(i % 3);
    goTo(1);
    expect(at).toBe(1);
  });

  it('keeps up when a screen opens while the browser is still on its way back', () => {
    goTo(1);
    deep = 0;
    stop.sync();
    deep = 1;
    stop.sync();
    settle();
    press();
    expect([deep, left]).toEqual([0, false]);
  });

  it('knows after a reload that its entry is already there', () => {
    at = 1;
    stop = new Backstop(page, () => deep > 0, () => void deep--, true);
    goTo(1);
    expect(at).toBe(1);
  });
});
