import { describe, expect, it } from 'vitest';
import { CELL } from './folk';
import { THEMES } from './palette';
import { drawWindow, H, paintWindow, W } from './window';

describe('the small window onto a pixel world', () => {
  it.each(THEMES)('%s has something behind everything: no pixel is left empty', (id) => {
    const px = drawWindow(paintWindow(id), 0, { data: new Uint8ClampedArray(W * H * 4) } as unknown as ImageData).data;
    let holes = 0;
    for (let i = 3; i < px.length; i += 4) if (px[i] !== 255) holes++;
    expect(holes).toBe(0);
  });

  it('nobody hangs in the trees of the glade', () => {
    const { people } = paintWindow('glade');
    expect(people.length).toBeGreaterThan(1);
    // Feet in the grass at the lower edge.
    for (const { y } of people) expect(y + CELL).toBeGreaterThan(H - 14);
  });
});
