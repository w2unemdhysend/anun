import { Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Burst, Particles } from './effects';
import { Vfx, type Moment } from './vfx';

const RING = 2.4;

describe('sparks of the plain style', () => {
  it.each<Moment>(['play', 'color', 'stack', 'reverse', 'call'])('start around the piles at a %s, never on top of the card just played', (moment) => {
    const bursts: Burst[] = [];
    const vfx = new Vfx(new Scene(), { emit: (b: Burst) => bursts.push(b) } as unknown as Particles);
    vfx.play(moment, new Vector3(1, 0, 0), ['#ff8800'], 20, 1, RING);
    expect(bursts.length).toBeGreaterThan(0);
    for (const b of bursts) {
      expect(b.rim).toBe(true);
      expect(b.radius).toBeGreaterThanOrEqual(RING * 0.9);
      expect(Math.hypot(b.at.x, b.at.z)).toBe(0);
      // Light that fades out softly: no solid splinters.
      expect(b.sprite).not.toBe('shard');
      expect(b.light ?? 1).toBe(1);
    }
  });

  it('stay around the seat that is skipped', () => {
    const bursts: Burst[] = [];
    const vfx = new Vfx(new Scene(), { emit: (b: Burst) => bursts.push(b) } as unknown as Particles);
    vfx.play('skip', new Vector3(4, 0, 1), ['#ff6a4d'], 20, 1, RING);
    for (const b of bursts) {
      expect([b.at.x, b.at.z]).toEqual([4, 1]);
      expect(b.radius ?? 0).toBeLessThan(RING / 2);
      expect(b.sprite).not.toBe('shard');
    }
  });
});
