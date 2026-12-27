import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const painted: [string, number][] = [];
vi.mock('.', () => ({ paintForge: (_canvas: unknown, id: string, _meme: unknown, p: number) => void painted.push([id, p]) }));
const { FIRST, warmForge } = await import('./warm');

const pen = new Proxy({}, { get: () => () => undefined, set: () => true });
const made: { remove: ReturnType<typeof vi.fn> }[] = [];
const host = { append: vi.fn() } as unknown as HTMLElement & { append: ReturnType<typeof vi.fn> };

beforeEach(() => {
  painted.length = made.length = 0;
  vi.stubGlobal('requestAnimationFrame', (go: () => void) => setTimeout(go));
  vi.stubGlobal('document', {
    createElement: () => {
      const canvas = { style: {}, getContext: () => pen, remove: vi.fn() };
      made.push(canvas);
      return canvas;
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('trying the forge out while the game loads', () => {
  it('paints every moment that is new to a graphics card once, tells how far it is, and leaves nothing behind', async () => {
    const told: number[] = [];
    await warmForge(host, (share) => void told.push(share));
    expect(painted).toEqual(FIRST);
    expect(told).toEqual([...told].sort((a, b) => a - b));
    expect(told.at(-1)).toBe(1);
    expect(made[0]!.remove).toHaveBeenCalled();
  });

  it('stops when somebody has gone in without waiting', async () => {
    await warmForge(host, () => undefined, () => painted.length >= 2);
    expect(painted).toHaveLength(2);
    expect(made[0]!.remove).toHaveBeenCalled();
  });
});
