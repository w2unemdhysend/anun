import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clock } from './clock';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('the clock behind the page', () => {
  it('ticks in a thread of its own', () => {
    const made: { told: unknown[]; over: boolean; onmessage?: () => void; onerror?: () => void }[] = [];
    vi.stubGlobal('Worker', class {
      told: unknown[] = [];
      over = false;
      constructor() {
        made.push(this);
      }
      postMessage(m: unknown): void {
        this.told.push(m);
      }
      terminate(): void {
        this.over = true;
      }
    });
    const beat = vi.fn();
    const stop = clock(50, beat);
    expect(made[0]!.told).toEqual([50]);
    made[0]!.onmessage!();
    vi.advanceTimersByTime(1000);
    expect(beat).toHaveBeenCalledTimes(1);
    // The file did not load: then the page has to do it.
    made[0]!.onerror!();
    vi.advanceTimersByTime(1000);
    expect(beat).toHaveBeenCalledTimes(21);
    stop();
    vi.advanceTimersByTime(1000);
    expect([beat.mock.calls.length, made[0]!.over]).toEqual([21, true]);
  });

  it('ticks without threads as well', () => {
    vi.stubGlobal('Worker', undefined);
    const beat = vi.fn();
    const stop = clock(50, beat);
    vi.advanceTimersByTime(500);
    stop();
    vi.advanceTimersByTime(500);
    expect(beat).toHaveBeenCalledTimes(10);
  });
});
