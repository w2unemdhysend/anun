import { describe, expect, it } from 'vitest';
import { block, eyeOn, flaws, gear, lathe, loft, mul, place, prism, see, toWorld, tube, turn, type Solid } from './solid';

const BODIES: Record<string, Solid> = {
  'a block': block(20, 10, 14, 1.5),
  'a sharp block': block(20, 10, 14),
  'a turned body': lathe([[0, 0], [6, 0], [8, -3], [5, -9], [0, -10]], 10),
  'a ring': lathe([[6, 0], [8, 0], [8, -3], [6, -3]], 12, { open: true }),
  'a plate with a notch': prism([[-10, -10], [10, -10], [10, 10], [2, 10], [2, 2], [-2, 2], [-2, 10], [-10, 10]], 4, 0.6),
  'a gear': gear(20, 9, 4),
  'a pipe': tube([[0, 0, 0], [0, -10, 0], [6, -16, 2], [14, -16, 6]], 2, 7),
  'a cone': loft([[[-5, 0, -5], [5, 0, -5], [5, 0, 5], [-5, 0, 5]], [[0, -9, 0]]]),
};

describe('solid bodies', () => {
  it.each(Object.entries(BODIES))('%s is closed, turned outside, and has no empty faces', (_, body) => expect(flaws(body)).toEqual([]));

  it('says what is wrong with a broken one', () => {
    const good = block(4, 4, 4);
    expect(flaws({ ...good, faces: good.faces.slice(1) }).join()).toContain('open');
    expect(flaws({ ...good, faces: good.faces.map((f) => ({ ...f, at: [...f.at].reverse() })) }).join()).toContain('inside out');
  });
});

describe('the eye on the table', () => {
  const eye = eyeOn({ x: 400, y: 500, u: 4 });
  it('sees the middle of the stand where it is', () => expect(see(eye, [0, 0, 0]).slice(0, 2)).toEqual([400, 500]));
  it('looks down: what is nearer lies lower and is larger, and what is high stands above', () => {
    const [far, near, high] = [see(eye, [10, 0, -20]), see(eye, [10, 0, 20]), see(eye, [0, -20, 0])];
    expect(near[1]).toBeGreaterThan(far[1]);
    expect(near[0] - 400).toBeGreaterThan(far[0] - 400);
    expect(high[1]).toBeLessThan(500);
  });
});

it('turns first and moves afterwards, in the order in which it is written', () => {
  const [x, y, z] = toWorld(mul(place(10, 0, 0), turn('y', Math.PI / 2)), [0, 0, 5]);
  expect([x, y, z].map((v) => Math.round(v * 1000) / 1000 + 0)).toEqual([15, 0, 0]);
});
