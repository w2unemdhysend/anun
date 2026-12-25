import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { bedOf, LEVEL, strew } from './shallows';
import { regionOf } from './weave';
import { rimOf } from './outline';
import { place } from './yard';

const oval = { x: 6, z: 4 };
const feet = [0, 1, 4, 5].map((i) => place(oval, i, -2.6));
const bed = bedOf(oval, 0.58, feet);
/** Places the player sees: around the table and not under it. */
const seen: [number, number][] = [];
for (let x = -14; x <= 14; x += 0.25) for (let z = -9; z <= 6; z += 0.25) if (rimOf('oval', x / 6.6, z / 4.6) > 1.02) seen.push([x, z]);
const deep = (x: number, z: number): number => LEVEL - Math.max(...bed(x, z).slice(0, 2));

describe('the bed of the shallows', () => {
  it('is mostly under water, and still a good part of the stones stands out', () => {
    const share = seen.filter(([x, z]) => deep(x, z) > 0).length / seen.length;
    expect(share).toBeGreaterThan(0.5);
    expect(share).toBeLessThan(0.82);
  });
  it('never gets deep: the ground can be seen everywhere', () => {
    for (const [x, z] of seen) expect(deep(x, z)).toBeLessThan(0.4);
  });
  it('lies calm around the table: water all the way round it', () => {
    for (let a = 0; a < Math.PI * 2; a += 0.05) expect(deep(Math.cos(a) * 6.9, Math.sin(a) * 4.9)).toBeGreaterThan(0.03);
  });
  it('lets every crystal stand in the water', () => {
    for (const p of feet) for (let a = 0; a < 6.3; a += 0.4) expect(deep(p.x + Math.cos(a) * 1.2, p.z + Math.sin(a) * 1.2)).toBeGreaterThan(0.04);
  });
  it('has no steps: from one place to the next it changes little', () => {
    for (const [x, z] of seen) for (const k of [0, 1, 3]) expect(Math.abs(bed(x, z)[k]! - bed(x + 0.02, z)[k]!)).toBeLessThan(0.05);
  });
  it('reaches past the picture', () => {
    const { w, d } = regionOf(oval);
    expect(Math.min(w, d)).toBeGreaterThan(9);
  });
});

describe('what lies in the sand', () => {
  const things = strew(oval, 0.58, bed, 40);
  it('is the same on every screen, and never under the table or in a crystal', () => {
    expect(strew(oval, 0.58, bed, 40)).toEqual(things);
    expect(things.length).toBeGreaterThan(20);
    for (const { x, z } of things) {
      expect(rimOf('oval', x / 6.58, z / 4.58)).toBeGreaterThan(1.05);
      for (const p of feet) expect(new Vector3(x, p.y, z).distanceTo(p)).toBeGreaterThan(0.95);
    }
  });
  it('lies on sand and not on bare stone', () => {
    for (const { x, z } of things) {
      const [stone, sand] = bed(x, z);
      expect(sand!).toBeGreaterThan(stone! - 0.12);
    }
  });
});
