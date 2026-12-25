import { describe, expect, it } from 'vitest';
import { bank, rise, shoreOf } from './shore';
import { wallOf } from './scenery';
import { SPOTS, place } from './yard';

describe('the bank between the floor and the painted place', () => {
  for (const oval of [{ x: 6, z: 4 }, { x: 8.4, z: 5 }, { x: 4, z: 6.5 }]) {
    const feet = SPOTS.map((_, i) => place(oval, i, 0));
    const shore = shoreOf(oval, feet);
    it(`leaves the table and every crystal on the flat ground at ${oval.x} by ${oval.z}`, () => {
      for (let a = 0; a < 6.3; a += 0.1) expect(rise(shore, Math.cos(a) * (oval.x + 0.6), Math.sin(a) * (oval.z + 0.6))).toBe(0);
      for (const p of feet) for (let a = 0; a < 6.3; a += 0.5) expect(rise(shore, p.x + Math.cos(a) * 0.85, p.z + Math.sin(a) * 0.85)).toBe(0);
    });
    it(`has reached its full height where the nearest picture hangs at ${oval.x} by ${oval.z}`, () => {
      const wall = wallOf(oval);
      for (let a = -1.4; a <= 1.4; a += 0.1) expect(rise(shoreOf(oval, []), Math.sin(a) * (wall.x - 1.7), -Math.cos(a) * (wall.z - 1.7))).toBeGreaterThan(0.98);
    });
  }
  it('is not seen behind the farthest picture', () => {
    const oval = { x: 6, z: 4 };
    const wall = wallOf(oval);
    for (let a = -1.4; a <= 1.4; a += 0.1) expect(rise(shoreOf(oval, []), Math.sin(a) * wall.x * 1.5, -Math.cos(a) * wall.z * 1.5)).toBe(0);
  });
  it('is not there towards the player, where nothing is painted', () => {
    expect(rise(shoreOf({ x: 6, z: 4 }, []), 0, 9)).toBe(0);
  });
  it('is a smooth sheet without holes', () => {
    const g = bank(shoreOf({ x: 6, z: 4 }, [{ x: -2, z: -5.6 }]), 0.8);
    const [p, r] = [g.getAttribute('position'), g.getAttribute('aRise')];
    for (let i = 0; i < p.count; i++) {
      expect(p.getY(i)).toBeCloseTo(r.getX(i) * 0.8, 5);
      expect(g.getAttribute('normal').getY(i)).toBeGreaterThan(0.3);
    }
    // Every face looks up.
    const at = (n: number): number[] => [p.getX(n), p.getY(n), p.getZ(n)];
    const faces = g.index!.array;
    for (let i = 0; i < faces.length; i += 3) {
      const [a, b, c] = [at(faces[i]!), at(faces[i + 1]!), at(faces[i + 2]!)] as [number[], number[], number[]];
      expect((b[2]! - a[2]!) * (c[0]! - a[0]!) - (b[0]! - a[0]!) * (c[2]! - a[2]!)).toBeGreaterThan(-1e-6);
    }
  });
});
