import { describe, expect, it } from 'vitest';
import { cordAt } from './cord';

const TABLE = { x: 5, z: 3 };

describe('the fuse on the rail', () => {
  const rail = { wide: 0.6, high: 0.2, form: 'oval' as const };
  it('starts behind the picture on both sides and ends in front of the viewer', () => {
    const [a, b] = [cordAt(0, -1, TABLE, rail), cordAt(0, 1, TABLE, rail)];
    expect(a.x).toBeCloseTo(0);
    expect(a.z).toBeCloseTo(b.z);
    expect(a.z).toBeLessThan(0);
    expect(cordAt(1, -1, TABLE, rail).z).toBeCloseTo(-a.z);
    expect(cordAt(1, 1, TABLE, rail).x).toBeCloseTo(0);
  });
  it('burns to the left on the left side and to the right on the right side', () => {
    expect(cordAt(0.5, -1, TABLE, rail).x).toBeLessThan(-TABLE.x);
    expect(cordAt(0.5, 1, TABLE, rail).x).toBeGreaterThan(TABLE.x);
  });
  it('lies on the rail of every shape of table', () => {
    for (const form of ['oval', 'square', 'octagon', 'stump'] as const) {
      for (let s = 0; s <= 1; s += 0.05) {
        const p = cordAt(s, 1, TABLE, { ...rail, form });
        expect(p.y).toBeGreaterThan(rail.high);
        expect(Math.hypot(p.x / TABLE.x, p.z / TABLE.z)).toBeGreaterThan(1);
      }
    }
  });
  it('moves at an even pace', () => {
    const steps = Array.from({ length: 41 }, (_, i) => cordAt(i / 40, 1, TABLE, rail));
    const far = steps.slice(1).map((p, i) => p.distanceTo(steps[i]!));
    expect(Math.max(...far) / Math.min(...far)).toBeLessThan(1.25);
  });
});
