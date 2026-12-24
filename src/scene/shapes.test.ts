import { describe, expect, it } from 'vitest';
import { Vector3, type BufferGeometry } from 'three';
import { crystal, rock, toys, TOY_KINDS } from './shapes';

const points = (g: BufferGeometry): Vector3[] => Array.from({ length: g.getAttribute('position').count }, (_, i) => new Vector3().fromBufferAttribute(g.getAttribute('position'), i));

describe('shapes for good computers', () => {
  it.each([['toys', toys], ['rock', rock], ['crystal', crystal]] as const)('%s is a closed body whose faces look outwards', (_, make) => {
    const g = make();
    const p = points(g);
    const at = g.index ? Array.from(g.index.array, (i) => p[i]!) : p;
    // The volume of a closed body is positive exactly when its faces look outwards.
    let volume = 0;
    for (let i = 0; i < at.length; i += 3) volume += at[i]!.dot(at[i + 1]!.clone().cross(at[i + 2]!)) / 6;
    expect(volume).toBeGreaterThan(0.01);
    for (const v of g.getAttribute('normal').array) expect(Number.isFinite(v)).toBe(true);
    for (const v of p) expect(v.length()).toBeLessThan(1.1);
  });

  it('there is a toy for each colour of the game, and one draw call holds them all', () => {
    const kinds = new Set(toys().getAttribute('aToy').array);
    expect([...kinds].sort()).toEqual([0, 1, 2, 3]);
    expect(TOY_KINDS).toBe(4);
  });

  it('a stone is no ball, and a crystal no cone', () => {
    const reach = points(rock()).map((p) => p.length());
    expect(Math.max(...reach) / Math.min(...reach)).toBeGreaterThan(1.4);
    const wide = points(crystal()).filter((p) => p.y > 0.55 && p.y < 0.75).map((p) => Math.hypot(p.x, p.z));
    expect(Math.max(...wide)).toBeGreaterThan(0.25);
  });
});
