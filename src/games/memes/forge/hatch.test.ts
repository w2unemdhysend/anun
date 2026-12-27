import { describe, expect, it, vi } from 'vitest';
import { pit, rectOn, trapdoor } from './props';
import { eyeOn, place, STILL, turn, mul } from './solid';

const eye = eyeOn({ x: 400, y: 500, u: 2 });
const pen = (): { g: never; said: string[] } => {
  const said: string[] = [];
  return { said, g: new Proxy({}, { get: (_, name: string) => () => void said.push(name), set: () => true }) as never };
};

describe('a machine that comes up through the table', () => {
  const at = (p: number): ReturnType<typeof trapdoor> => trapdoor(p, 0.1, 0.74, 0.86);
  it('is below it at first, stands on a closed table while it works, and is gone before the opening closes', () => {
    expect(at(0).sunk).toBe(1);
    expect(at(0.05).open).toBe(1);
    for (const p of [0.14, 0.4, 0.71]) expect(at(p)).toEqual({ sunk: 0, open: 0 });
    expect(at(0.75).open).toBe(1);
    expect(at(0.86)).toMatchObject({ sunk: 1 });
    expect(at(0.86).open).toBeGreaterThan(0.5);
    expect(at(0.9)).toEqual({ sunk: 1, open: 0 });
  });

  it('is drawn while any of it is above the table, and only the opening is drawn when it is gone', () => {
    const rim = rectOn(STILL, 40, 30);
    for (const [open, sunk, times] of [[0, 0, 1], [1, 0.4, 1], [1, 1, 0], [0, 1, 0]] as const) {
      const draw = vi.fn();
      const { g, said } = pen();
      pit(g, eye, rim, open, sunk, draw);
      expect(draw).toHaveBeenCalledTimes(times);
      expect(said.includes('fill')).toBe(open > 0);
    }
  });

  it('has an opening that lies on the table the way the machine stands', () => {
    const rim = rectOn(mul(place(9, 0, -20), turn('y', 0.3)), 40, 30);
    expect(rim.every(([, y]) => y === 0)).toBe(true);
    expect(rim.reduce((sum, [x]) => sum + x, 0) / rim.length).toBeCloseTo(9);
    expect(Math.hypot(rim[1]![0] - rim[0]![0], rim[1]![2] - rim[0]![2])).toBeCloseTo(80);
  });
});
