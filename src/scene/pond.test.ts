import { describe, expect, it } from 'vitest';
import { BOARD } from './boards';
import { crowd } from './folk';
import { lanternBlocks, lotusBlocks, puntBlocks, reedBlocks } from './pond';
import { liftOf } from './scenery';
import { PUNTS, VISTAS } from './vistas';

describe('what floats on the lake of the pixel world', () => {
  it('hangs together: no block is left alone in the air', () => {
    for (const make of [puntBlocks, lotusBlocks, lanternBlocks]) expect([make.name, make().pieces()]).toEqual([make.name, 1]);
    // Every stalk of the reeds goes down into the water.
    const reeds = reedBlocks();
    for (const v of reeds.list()) expect(v.y === 0 || [-1, 0, 1].some((u) => [-1, 0, 1].some((w) => reeds.has(v.x + u, v.y - 1, v.z + w)))).toBe(true);
  });
  it('people stand on the floor of a boat, inside its sides', () => {
    const floor = 3 / 24;
    const water = -BOARD.raft.floor!.drop;
    const boat = puntBlocks();
    for (const { x, y } of crowd('raft')) {
      expect(Math.abs(y + liftOf('raft', VISTAS.raft.ground) - water - floor)).toBeLessThan(0.02);
      const off = Math.min(...PUNTS.map((at) => Math.abs(at - x)));
      expect(boat.has(Math.round((off + 0.2) * 24), 2, -4)).toBe(true);
    }
  });
});
