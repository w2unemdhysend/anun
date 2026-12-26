import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cut, PIECE } from '../net/files';
import { stickerId } from '../stickers/custom';
import { files } from './files';

const picture = `data:image/webp;base64,${'A'.repeat(PIECE + 20)}`;
const id = stickerId(picture);
let asked: string[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  asked = [];
  files.own = async () => null;
  files.ask = (name) => void asked.push(name);
});
afterEach(() => {
  files.clear();
  vi.useRealTimers();
});

describe('pictures by name', () => {
  it('are asked for once, however many places need them, and stay until the room is over', async () => {
    const both = Promise.all([files.get(id), files.get(id)]);
    await vi.advanceTimersByTimeAsync(5);
    expect(asked).toEqual([id]);
    for (const p of cut(id, picture)) files.take(p);
    expect(await both).toEqual([picture, picture]);
    expect(await files.get(id)).toBe(picture);
    files.clear();
    expect(await files.here(id)).toBeNull();
  });

  it('come from this browser when they are the player’s own', async () => {
    files.own = async (name) => (name === id ? picture : null);
    expect(await files.get(id)).toBe(picture);
    expect(asked).toEqual([]);
  });

  it('are asked for again when the answer does not come, and given up after a while', async () => {
    const got = files.get(id);
    await vi.advanceTimersByTimeAsync(40_000);
    expect(asked.length).toBe(3);
    expect(await got).toBeNull();
  });

  it('are given up at once when the host says that nobody has them', async () => {
    const got = files.get(id);
    await vi.advanceTimersByTimeAsync(5);
    files.take({ id, i: 0, n: 0, data: '' });
    expect(await got).toBeNull();
  });
});
