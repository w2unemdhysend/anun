import { describe, expect, it } from 'vitest';
import { BRAZIERS, CLASSES } from '../types';
import { night } from './balance';
import { pilot, wish } from './pilot';
import { World } from './world';

const vault = (): World => new World({ seed: 5, heroes: [{ id: 0, cls: 'ranger', name: '' }], limits: { foes: 420, souls: 260 }, waves: false });

describe('the pilot', () => {
  it('walks away from the dead', () => {
    const w = vault();
    const foe = w.add('bones', w.heroes[0]!.x + 1.5, w.heroes[0]!.z);
    for (let i = -2; i < 3; i++) w.add('bones', foe.x + 0.3, foe.z + i * 0.8);
    const { x, z } = pilot(w, 0);
    const [h, far] = [w.heroes[0]!, (px: number, pz: number): number => Math.hypot(foe.x - px, foe.z - pz)];
    expect(Math.hypot(x, z)).toBeLessThanOrEqual(1.0001);
    expect(far(h.x + x, h.z + z)).toBeGreaterThan(far(h.x, h.z));
  });

  it('kindles a brazier when nobody is near', () => {
    const w = vault();
    for (let i = 0; i < 60 * 40 && !w.choice; i++) w.step(1 / 60, { 0: pilot(w, 0) });
    expect(w.choice?.why).toBe('brazier');
    expect(w.braziers.filter((b) => b.lit >= 1)).toHaveLength(1);
    expect(BRAZIERS).toHaveLength(4);
  });

  it('stands still while there is something to choose, and chooses what there is', () => {
    const w = vault();
    w.gain(w.need, 0);
    w.step(1 / 60, {});
    expect(pilot(w, 0)).toEqual({ x: 0, z: 0, aim: null, act: false });
    expect(w.choice!.offers[0]![wish(w, 0)]).toBeDefined();
    expect(wish(w, 3)).toBe(0);
    expect(pilot(w, 3)).toEqual({ x: 0, z: 0, aim: null, act: false });
  });

  it('gets every class through the first minutes', () => {
    for (const cls of CLASSES) expect(night({ seed: 3, classes: [cls], until: 120 }).time, cls).toBeGreaterThan(110);
  });
});
