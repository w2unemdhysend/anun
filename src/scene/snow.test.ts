import { describe, expect, it } from 'vitest';
import { coverOf } from './snow';
import { gust } from './storm';
import { rimOf } from './outline';
import { place } from './yard';

const oval = { x: 6, z: 4 };
const feet = [0, 1, 4, 5].map((i) => place(oval, i, -2.6));
const cover = coverOf(oval, 0.56, feet);
const seen: [number, number][] = [];
for (let x = -14; x <= 14; x += 0.25) for (let z = -9; z <= 6; z += 0.25) if (rimOf('oval', x / 6.6, z / 4.6) > 1.1) seen.push([x, z]);

describe('how the snow lies', () => {
  it('leaves some of the dark stones to be seen, but not many', () => {
    const bare = seen.filter(([x, z]) => cover(x, z)[0] < 0.27).length / seen.length;
    expect(bare).toBeGreaterThan(0.1);
    expect(bare).toBeLessThan(0.4);
  });
  it('is heaped against the table and against every crystal', () => {
    for (let a = 0; a < 6.3; a += 0.1) expect(cover(Math.cos(a) * 6.8, Math.sin(a) * 4.8)[0]).toBeGreaterThan(0.5);
    for (const p of feet) for (let a = 0; a < 6.3; a += 0.4) expect(cover(p.x + Math.cos(a) * 1.3, p.z + Math.sin(a) * 1.3)[0]).toBeGreaterThan(0.5);
  });
  it('has soft drifts: nowhere a step', () => {
    for (const [x, z] of seen) expect(Math.abs(cover(x, z)[0] - cover(x + 0.1, z)[0])).toBeLessThan(0.15);
  });
});

describe('the wind', () => {
  const minute = Array.from({ length: 1200 }, (_, i) => gust(i / 20));
  it('comes in gusts, with rest between them', () => {
    expect(Math.max(...minute)).toBeGreaterThan(0.8);
    expect(minute.filter((g) => g < 0.25).length / minute.length).toBeGreaterThan(0.3);
    expect(Math.min(...minute)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...minute)).toBeLessThanOrEqual(1);
  });
  it('never jumps', () => {
    for (let i = 1; i < minute.length; i++) expect(Math.abs(minute[i]! - minute[i - 1]!)).toBeLessThan(0.06);
  });
});
