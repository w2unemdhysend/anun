import { describe, expect, it, vi } from 'vitest';
import { later, loadLater } from './later';

describe('a part of the game that comes after the start', () => {
  it('is asked for once, however many places need it', async () => {
    const get = vi.fn(async () => () => null);
    const Part = later(get);
    await Promise.all([Part.load(), Part.load()]);
    await Part.load();
    expect(get).toHaveBeenCalledTimes(1);
    expect(Part.here()).toBe(true);
  });

  it('is asked for again after the connection was lost', async () => {
    const get = vi.fn(async () => () => null).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const Part = later(get);
    await Part.load();
    expect(Part.here()).toBe(false);
    await Part.load();
    expect(Part.here()).toBe(true);
  });

  it('comes by itself once the game has started', async () => {
    const Part = later(async () => () => null);
    await loadLater();
    expect(Part.here()).toBe(true);
  });
});
