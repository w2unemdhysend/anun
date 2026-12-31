import { describe, expect, it, vi } from 'vitest';
import { half, loadLater } from './later';

const here = async () => ({ Screen: () => null });

describe('a half of the game that comes after the start', () => {
  it('is asked for once, however many places need it', async () => {
    const get = vi.fn(here);
    const parts = half(get);
    await Promise.all([parts.load(), parts.load()]);
    await parts.load();
    expect(get).toHaveBeenCalledTimes(1);
    expect(parts.here()).not.toBeNull();
  });

  it('is asked for again after the connection was lost', async () => {
    const parts = half(vi.fn(here).mockRejectedValueOnce(new TypeError('Failed to fetch')));
    await parts.load();
    expect(parts.here()).toBeNull();
    await parts.load();
    expect(parts.here()).not.toBeNull();
  });

  it('comes by itself once the game has started, unless it is left until somebody opens it', async () => {
    const parts = half(here);
    const get = vi.fn(here);
    const rare = half(get, { quiet: false });
    await loadLater();
    expect(parts.here()).not.toBeNull();
    expect(get).not.toHaveBeenCalled();
    await rare.load();
    expect(rare.here()).not.toBeNull();
  });
});
