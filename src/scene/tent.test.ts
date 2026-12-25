import { describe, expect, it } from 'vitest';
import { crowd } from './folk';
import { along, wallOf } from './scenery';
import { pitchOf, ROOM, TENT, tentBlocks } from './tent';
import { hearth } from './outdoors';
import { BOARD } from './boards';

/** Tables as they really are: 2, 6 and 8 players on a wide screen, a very wide one, a square one, and three phones. */
const SIZES = [[5.1, 4], [4.3, 3.1], [6.3, 3.5], [7.7, 4.4], [4, 4], [2.4, 2.8], [3.3, 3.7], [4.4, 5]].map(([x, z]) => ({ x: x!, z: z! }));

describe('the tent', () => {
  it.each(SIZES)('stands clear of the table and the fire at $x x $z', (oval) => {
    const { p } = pitchOf(oval, 1.35);
    expect(p.y).toBe(-1.35);
    const rail = BOARD.camp.rail.wide;
    // The nearest point of the table's edge is farther than the tent is wide.
    let near = Infinity;
    for (let a = 0; a < 6.283; a += 0.01) near = Math.min(near, Math.hypot(Math.cos(a) * (oval.x + rail) - p.x, Math.sin(a) * (oval.z + rail) - p.z));
    expect(near).toBeGreaterThan(ROOM + 0.4);
    const fire = hearth(oval, 0);
    expect(Math.hypot(fire.x - p.x, fire.z - p.z)).toBeGreaterThan(ROOM + 1.5);
  });
  it.each(SIZES)('has nobody of the painted people in it at $x x $z', (oval) => {
    const { p, turn } = pitchOf(oval, 0);
    const wall = wallOf(oval);
    for (const { x: s, deep } of crowd('camp')) {
      const gap = 1.7 - 0.5 * (0.14 + deep * 0.72);
      const at = along({ x: wall.x - gap, z: wall.z - gap }, s);
      const [dx, dz] = [at.x - p.x, at.z - p.z];
      const [u, v] = [dx * Math.cos(turn) - dz * Math.sin(turn), dx * Math.sin(turn) + dz * Math.cos(turn)];
      const half = TENT.w / 24;
      expect(Math.max(Math.abs(u), Math.abs(v))).toBeGreaterThan(half + 0.1);
    }
  });
  it('is a roof without holes over an open door', () => {
    const { cloth, body } = tentBlocks();
    for (let z = -TENT.d; z <= TENT.d; z++) {
      // From one hem over the ridge to the other every column is covered.
      for (let x = -TENT.w + 2; x <= TENT.w - 2; x++) expect(Array.from({ length: TENT.h + 1 }, (_, y) => cloth.has(x, y, z)).some(Boolean)).toBe(true);
    }
    for (let y = 2; y < 8; y++) expect(cloth.has(0, y, TENT.d)).toBe(false);
    expect(cloth.has(0, TENT.door + 2, TENT.d)).toBe(true);
    // Something in there shines.
    expect(body.list().some((v) => v.lamp)).toBe(true);
  });
});
