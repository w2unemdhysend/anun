import { describe, expect, it } from 'vitest';
import { block, eyeOn, flaws, paint } from '../forge/solid';
import * as solids from './solids';
import { BODIES, ramp, sketch } from './solids';

const cube = [{ body: block(20, 20, 20, 2), of: ramp('#000000', '#808080', '#ffffff') }];
const draw = () => sketch((g) => paint(g, eyeOn({ x: 0, y: 0, u: 1 }), cube));

describe('the small pictures of MemeForge as real bodies', () => {
  it('puts only a few flat tones on a body, like a drawing', () => {
    const of = ramp('#000000', '#808080', '#ffffff');
    expect(of(0, 0)).toBe('#000000');
    expect(of(1, 0)).toBe('#ffffff');
    expect(new Set(Array.from({ length: 101 }, (_, i) => of(i / 100, 0))).size).toBe(3);
  });

  it('writes down a body as paths: the ink first, then the faces', () => {
    const lines = draw();
    expect(lines[0]).toMatchObject({ fill: 'none' });
    expect(lines.length).toBeGreaterThan(2);
    expect(lines.length).toBeLessThan(12);
    for (const l of lines) expect(l.d).toMatch(/^(M-?[\d.]+ -?[\d.]+(L-?[\d.]+ -?[\d.]+)+z)+$/);
  });

  it('gives a face and the hair of its own colour around it as one path', () => {
    expect(draw().slice(1).every((l) => l.fill !== 'none' && l.stroke === l.fill)).toBe(true);
  });

  it.each(Object.entries(BODIES))('has a closed body: %s', (_, body) => {
    expect(flaws(body)).toEqual([]);
  });

  it('draws every one of them without a hole in the numbers', () => {
    const all = Object.entries(solids.DRAWINGS);
    expect(all.length).toBeGreaterThan(15);
    for (const [name, of] of all) {
      const lines = of();
      expect(lines.length, name).toBeGreaterThan(1);
      expect(lines.map((l) => l.d).join(''), name).not.toMatch(/NaN|Infinity|undefined/);
      expect(of(), name).toBe(lines);
    }
  });
});
