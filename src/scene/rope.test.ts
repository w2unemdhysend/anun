import { describe, expect, it } from 'vitest';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { laid, LAY, wound } from './rope';

const swept = (uv: number[]): BufferGeometry => new BufferGeometry().setAttribute('uv', new Float32BufferAttribute(uv, 2));

describe('rope', () => {
  it('meets itself without a seam: a whole number of strands goes round the table', () => {
    // 23 pictures around, and a cross-section 0.14 long.
    const uv = laid(swept([0, 0, 0, 0.07, 0, 0.14, 23, 0, 23, 0.07, 23, 0.14]), 7).getAttribute('uv');
    expect([0, 1, 2].map((i) => uv.getY(i))).toEqual([-1, expect.closeTo(0, 6), expect.closeTo(1, 6)]);
    expect((uv.getX(5) - uv.getX(2)) % 1).toBe(0);
  });
  it('lies round a log in turns of the same thickness, with strands as long as in any other rope', () => {
    const uv = wound(swept([0, 0, 0.26, 0, 0, 0.6, 0.26, 0.6]), 0.26, 4).getAttribute('uv');
    // Every turn is 2 wide in the units of the shader.
    expect(uv.getY(1) - uv.getY(0)).toBeCloseTo(8);
    expect(uv.getX(2) - uv.getX(0)).toBeCloseTo(0.6 / ((0.26 / 8) * LAY));
  });
});
