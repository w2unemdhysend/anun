import { beforeEach, describe, expect, it } from 'vitest';
import { Awake, Nudge, tabTitle } from './attention';

describe('the title of the tab', () => {
  it('calls the player back only when they are away and the table waits for them', () => {
    expect(tabTitle(true, true, 'Your turn')).toMatch(/^Your turn/);
    expect(tabTitle(true, false, 'Your turn')).toBe('ADUN.io');
    expect(tabTitle(false, true, 'Your turn')).toBe('ADUN.io');
  });
});

describe('the screen of a phone during a match', () => {
  let held: number;
  let refuse: boolean;
  const api = {
    request: async () => {
      if (refuse) throw new Error('battery');
      held++;
      let mine = true;
      return {
        release: async () => {
          if (mine) held--;
          mine = false;
        },
      };
    },
  };
  const later = () => new Promise((r) => setTimeout(r));
  beforeEach(() => {
    held = 0;
    refuse = false;
  });

  it('stays on as long as it is wanted, with one lock at a time', async () => {
    const awake = new Awake(api);
    awake.set(true);
    awake.set(true);
    await later();
    expect(held).toBe(1);
    awake.set(false);
    await later();
    expect(held).toBe(0);
  });

  it('is let go even when it was asked for a moment too late', async () => {
    const awake = new Awake(api);
    awake.set(true);
    awake.set(false);
    await later();
    expect(held).toBe(0);
    awake.set(true);
    awake.set(false);
    awake.set(true);
    await later();
    expect(held).toBe(1);
  });

  it('a refusal or a browser without it changes nothing, and the next time it is tried again', async () => {
    refuse = true;
    const awake = new Awake(api);
    awake.set(true);
    await later();
    awake.set(false);
    refuse = false;
    awake.set(true);
    await later();
    expect(held).toBe(1);
    expect(() => new Awake(undefined).set(true)).not.toThrow();
  });
});

describe('the phone in the hand', () => {
  const setUp = () => {
    let now = 100_000;
    const felt: number[] = [];
    const nudge = new Nudge(() => felt.push(now), () => now);
    return { felt, at: (seconds: number, waited: boolean, on = true) => ((now = 100_000 + seconds * 1000), nudge.set(waited, on)) };
  };

  it('is nudged once when the table starts to wait', () => {
    const { felt, at } = setUp();
    at(0, false);
    at(1, true);
    at(2, true);
    at(20, false);
    at(40, true);
    expect(felt).toHaveLength(2);
  });

  it('is left alone while a move is only being shown in the middle of a turn', () => {
    const { felt, at } = setUp();
    at(0, true);
    // A card is drawn: for a moment nothing can be done, and it is still the same turn.
    at(5, false);
    at(6, true);
    expect(felt).toHaveLength(1);
  });

  it('is left alone when it is not wanted', () => {
    const { felt, at } = setUp();
    at(0, true, false);
    at(9, false);
    at(20, true);
    expect(felt).toHaveLength(1);
  });
});
