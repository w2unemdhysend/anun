import { describe, expect, it } from 'vitest';
import { FEEL, feelOf } from '../maps/feel';
import { satchel } from '../maps/satchel';

describe('How it feels', () => {
  it('has something to begin with, keeps what was chosen and mends what is broken', () => {
    expect(satchel({}).feel).toEqual(FEEL);
    expect(satchel({ feel: { smooth: 0.2, steps: 0 } }).feel).toEqual({ ...FEEL, smooth: 0.2, steps: 0 });
    expect(feelOf({ smooth: 7, sway: -1, bob: 'x', lag: NaN })).toEqual({ ...FEEL, smooth: 1, sway: 0 });
  });
});
