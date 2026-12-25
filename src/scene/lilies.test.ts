import { describe, expect, it } from 'vitest';
import { PerspectiveCamera } from 'three';
import { above, fits, GAP, lilies, lie, type Water } from './lilies';
import { rimOf } from './outline';
import { shoreOf } from './shore';

/** Tables as they really are: 2, 4, 6 and 8 players on a wide screen, a very wide one, a square one and a phone. */
const SIZES = [[5.1, 4], [4.3, 3.1], [6.3, 3.5], [7.7, 4.4], [4, 4], [2.4, 2.8], [3.3, 3.7], [4.4, 5]] as const;
const waters = SIZES.flatMap(([x, z]): [string, Water][] =>
  [false, true].map((painted) => {
    const oval = { x, z, form: 'square' as const };
    return [`${x} x ${z}${painted ? ' among painted banks' : ''}`, { oval, wide: 0.56, shore: painted ? shoreOf(oval, []) : null, keep: [{ x: x + 2, z: -0.4, r: 0.6 }, { x: -x - 1.6, z: z * 0.5, r: 0.6 }] }];
  }),
);

describe('lily pads', () => {
  it.each(waters)('never lie on each other, on the raft or on a lantern: %s', (_, water) => {
    for (const many of [16, 34]) {
      const all = lilies(water, many);
      expect(all.length).toBeGreaterThan(many * 0.4);
      all.forEach((a, i) => {
        for (const b of all.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(a.r + b.r + GAP - 1e-9);
        for (const k of water.keep) expect(Math.hypot(a.x - k.x, a.z - k.z)).toBeGreaterThanOrEqual(a.r + k.r);
        // Every point of its rim is off the raft.
        for (let t = 0; t < 32; t++) {
          const [px, pz] = [a.x + Math.cos(t / 5.1) * a.r, a.z + Math.sin(t / 5.1) * a.r];
          expect(rimOf('square', px / (water.oval.x + water.wide), pz / (water.oval.z + water.wide))).toBeGreaterThan(1);
          // And its side does not hide any part of it.
          const [sx, sz] = above(water.oval, px, pz);
          expect(rimOf('square', sx / (water.oval.x + water.wide), sz / (water.oval.z + water.wide))).toBeGreaterThan(1);
          if (water.shore && Math.atan2(Math.abs(px), -pz) < 1.9) expect(Math.hypot(px / water.shore.x, pz / water.shore.z)).toBeLessThan(1);
        }
      });
    }
  });
  it('differ in size, in which way they are open, and only some of them flower', () => {
    const all = lilies(waters[0]![1], 34);
    expect(new Set(all.map((l) => Math.round(l.r * 20))).size).toBeGreaterThan(4);
    expect(new Set(all.map((l) => Math.round(l.turn * 4))).size).toBeGreaterThan(8);
    const blooms = all.filter((l) => l.bloom).length;
    expect(blooms).toBeGreaterThan(1);
    expect(blooms).toBeLessThan(all.length / 3);
  });
  it('lie in the same places whenever the table is built again', () => {
    expect(lilies(waters[2]![1], 34)).toEqual(lilies(waters[2]![1], 34));
  });
  it('know what is in their way', () => {
    const water: Water = { oval: { x: 5, z: 4, form: 'square' }, wide: 0.5, shore: null, keep: [{ x: 9, z: 0, r: 1 }] };
    expect(fits(water, 0, 0, 0.3)).toBe(false);
    expect(fits(water, 5.6, 0, 0.3)).toBe(false);
    expect(fits(water, 6.6, 0, 0.3)).toBe(true);
    // Behind the raft a strip of water is out of sight.
    expect(fits(water, 0, -5.4, 0.3)).toBe(false);
    expect(fits(water, 0, -6.6, 0.3)).toBe(true);
    // The corner of a raft reaches farther than an oval would.
    expect(fits(water, 4.7, 3.9, 0.3)).toBe(false);
    expect(fits(water, 8.2, 0, 0.3)).toBe(false);
  });
  it('are either wholly in the picture or not in it', () => {
    const cam = new PerspectiveCamera(40, 16 / 9, 0.1, 100);
    cam.position.set(0, 10, 11);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    expect(lie(cam, 0, -0.5, 0, 0.8)).toBe(true);
    expect(lie(cam, 60, -0.5, 0, 0.8)).toBe(false);
    // Somewhere on the way out it is cut in half.
    let edge = 0;
    while (lie(cam, edge, -0.5, 0, 0.001)) edge += 0.05;
    expect(lie(cam, edge, -0.5, 0, 0.8)).toBe(false);
    expect(lie(cam, edge - 1.2, -0.5, 0, 0.8)).toBe(true);
  });
});
