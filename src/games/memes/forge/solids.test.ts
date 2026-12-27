import { describe, expect, it, vi } from 'vitest';
import { FORGE } from '.';
import { FORGES } from '../../../profile/design';
import { flaws, type Part } from './solid';

/** Every body that anybody paints comes by here. */
const seen = new Set<Part['body']>();
vi.mock('./solid', async (original) => {
  const real = await original<typeof import('./solid')>();
  return { ...real, paint: (...all: Parameters<typeof real.paint>) => (all[2].forEach((part) => seen.add(part.body)), real.paint(...all)) };
});

/** A pen that draws nowhere, but notices numbers that are none, and whether everything that was put away is taken out again. */
function pen() {
  let depth = 0;
  const wrong: string[] = [];
  const gradient = { addColorStop: (at: number) => void (at >= 0 && at <= 1 ? 0 : wrong.push(`a colour stop at ${at}`)) };
  const g = new Proxy({ globalAlpha: 1, canvas: { width: 1, height: 1 } } as Record<string, unknown>, {
    get: (own, name: string) =>
      name in own
        ? own[name]
        : (...args: unknown[]) => {
            if (name === 'save') depth++;
            if (name === 'restore' && --depth < 0) wrong.push('restored too often');
            if (args.some((v) => typeof v === 'number' && !Number.isFinite(v))) wrong.push(`${name}(${args.join()})`);
            if (name === 'arc' && (args[2] as number) < 0) wrong.push('a circle with a negative radius');
            return name.startsWith('create') ? gradient : name === 'measureText' ? { width: 10 } : undefined;
          },
  });
  return { g, wrong, left: () => depth };
}

describe.each(FORGES)('%s', (id) => {
  it.each([[1200, 1200, 1085, 820, 0.45], [1200, 560, 1085, 762, 0.41], [700, 1200, 390, 430, 0.5], [900, 900, 300, 220, 0.8]])('draws a picture of %i by %i on a stage of %i by %i', (mw, mh, w, h, fill) => {
    seen.clear();
    const { g, wrong, left } = pen();
    const [ratio, k] = [mw / mh, Math.min((w * fill) / (mw / mh), h * fill)];
    const rest = { x: (w - k * ratio) / 2, y: (h - k) / 2, w: k * ratio, h: k };
    for (let i = 0; i <= 60; i++) for (const calm of i % 6 ? [false] : [false, true]) FORGE[id].draw({ g: g as never, w, h, p: i / 60, meme: { width: mw, height: mh } as HTMLCanvasElement, rest, calm, table: fill < 0.7 });
    expect([...new Set(wrong)].slice(0, 5)).toEqual([]);
    expect(left()).toBe(0);
    expect([...seen].flatMap((body) => flaws(body)).slice(0, 5)).toEqual([]);
  });
});
