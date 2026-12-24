import { describe, expect, it } from 'vitest';
import { streetLamp } from './streetLamp';
import { Blocks } from './voxels';

/** Area of every side, as the sum of its normals: nothing is left of it when a body is closed. */
function sides(g: ReturnType<Blocks['build']>): { sum: number[]; area: number } {
  const [p, index] = [g.getAttribute('position'), g.getIndex()!];
  const sum = [0, 0, 0];
  let area = 0;
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => { const v = index.getX(i + k); return [p.getX(v), p.getY(v), p.getZ(v)]; }) as [number[], number[], number[]];
    const [u, v] = [b.map((n, k) => n - a[k]!), c.map((n, k) => n - a[k]!)] as [number[], number[]];
    const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!].map((k) => k / 2);
    n.forEach((k, j) => (sum[j] = sum[j]! + k));
    area += Math.hypot(...n);
  }
  return { sum, area };
}

describe('things built from blocks', () => {
  it('only what can be seen gets a side, and runs of one colour share it', () => {
    const b = new Blocks();
    for (let y = 0; y < 5; y++) b.set(0, y, 0, '#806040');
    const g = b.build(1, { shade: false });
    const { sum, area } = sides(g);
    expect(area).toBeCloseTo(5 * 4 + 2);
    for (const n of sum) expect(n).toBeCloseTo(0);
    // Four long sides, a lid and a floor.
    expect(g.getIndex()!.count / 6).toBe(6);
  });
  it('is dressed in a line one block wide', () => {
    const b = new Blocks();
    b.set(0, 0, 0, '#806040');
    expect(b.around().size).toBe(7);
  });
});

describe('the lamp in the street', () => {
  const b = streetLamp(90);
  it('stands on the ground in one piece: nothing floats', () => {
    expect(b.pieces()).toBe(1);
    expect(b.low).toBe(0);
  });
  it('has glass that shines on all four sides, and more iron than glass', () => {
    const lit = b.list().filter((v) => v.lamp);
    for (const [k, d] of [['x', 1], ['x', -1], ['z', 1], ['z', -1]] as const) expect(lit.some((v) => v[k] * d > 3)).toBe(true);
    expect(lit.length).toBeLessThan(b.size / 2);
  });
  it('is a closed body and cheap enough to stand there twice', () => {
    const g = b.build(1 / 24);
    for (const n of sides(g).sum) expect(n).toBeCloseTo(0, 4);
    expect(g.getIndex()!.count / 3).toBeLessThan(16000);
  });
});
