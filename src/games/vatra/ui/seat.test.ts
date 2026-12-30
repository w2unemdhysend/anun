import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const shelf = () => {
  const kept = new Map<string, string>();
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
};
/** A page that has just been loaded: whatever was in memory is gone. */
const fresh = async () => {
  vi.resetModules();
  return (await import('./seat')).seatToken;
};

describe('the token for a seat in a room', () => {
  beforeEach(() => {
    vi.stubGlobal('sessionStorage', shelf());
    vi.stubGlobal('localStorage', shelf());
    vi.stubGlobal('document', { documentElement: { lang: '' } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('is not the one that never leaves the tab', async () => {
    const seat = (await fresh())();
    const { playerToken } = await import('../../../app/settings');
    expect(seat).not.toBe('');
    expect(seat).not.toBe(playerToken());
    expect(playerToken()).not.toBe(seat);
  });

  it('stays the same within a tab, also after a reload, and is another one in another tab', async () => {
    const first = (await fresh())();
    expect((await fresh())()).toBe(first);
    vi.stubGlobal('sessionStorage', shelf());
    expect((await fresh())()).not.toBe(first);
  });

  it('is kept in memory where the browser blocks its store', async () => {
    const no = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('sessionStorage', { getItem: no, setItem: no });
    const seatToken = await fresh();
    const first = seatToken();
    expect(first).not.toBe('');
    expect(seatToken()).toBe(first);
  });
});
