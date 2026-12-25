import { describe, expect, it } from 'vitest';
import { laid, regionOf, SIDE, weave, whole } from './weave';

const { px, high } = weave();
const at = (x: number, y: number, part: number): number => px[(((y + SIDE) % SIDE) * SIDE + ((x + SIDE) % SIDE)) * 4 + part]!;

describe('the endless noise under water and snow', () => {
  it('has no seam: across its edge it changes no more than anywhere else', () => {
    for (const part of [0, 1, 2, 3]) {
      const step = (x: number, y: number): number => Math.abs(at(x, y, part) - at(x + 1, y, part)) + Math.abs(at(x, y, part) - at(x, y + 1, part));
      let most = 0;
      for (let y = 0; y < SIDE - 1; y += 3) for (let x = 0; x < SIDE - 1; x += 3) most = Math.max(most, step(x, y));
      for (let i = 0; i < SIDE; i++) expect(Math.max(step(SIDE - 1, i), step(i, SIDE - 1))).toBeLessThanOrEqual(most * 1.6 + 2);
    }
  });
  it('uses its whole range, and its slopes lean to no side', () => {
    const mean = [0, 0, 0, 0];
    for (let i = 0; i < px.length; i++) mean[i % 4]! += px[i]! / (SIDE * SIDE);
    for (const part of [0, 1]) expect(Math.abs(mean[part]! - 127.5)).toBeLessThan(2);
    expect(mean[2]).toBeGreaterThan(95);
    expect(mean[2]).toBeLessThan(160);
    // A net of light is thin: most of it is dark.
    expect(mean[3]).toBeLessThan(80);
  });
  it('reads the same here as on the graphics card, between two pixels too', () => {
    expect(high(5.5 / SIDE, 9.5 / SIDE)).toBeCloseTo(at(5, 9, 2) / 255, 5);
    expect(high(6 / SIDE, 9.5 / SIDE)).toBeCloseTo((at(5, 9, 2) + at(6, 9, 2)) / 510, 5);
    expect(high(-3.2, 7.7)).toBeCloseTo(high(0.8, 0.7), 5);
  });
});

describe('a map of the ground around a table', () => {
  it('reaches past everything the player can see and is asked for every place once', () => {
    const { x, z, w, d } = regionOf({ x: 6, z: 4 });
    expect(x).toBe(0);
    expect(w).toBeGreaterThan(14);
    expect(z - d).toBeLessThan(-12);
    expect(z + d).toBeGreaterThan(8);
  });
  it('holds what it was told, first row nearest to the back', () => {
    const area = { x: 0, z: 0, w: 2, d: 1 };
    const map = whole(laid(area, 4, 2, (x, z) => [x < 0 ? 0 : 1, z < 0 ? 0 : 1, 0.5, 2]));
    expect([...(map.image.data as unknown as Uint8ClampedArray)].slice(0, 4)).toEqual([0, 0, 128, 255]);
    expect([...(map.image.data as unknown as Uint8ClampedArray)].slice(-4)).toEqual([255, 255, 128, 255]);
  });
});
