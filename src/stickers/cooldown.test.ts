import { describe, expect, it } from 'vitest';
import { Cooldown, LATE, WAITS } from './cooldown';

const S = 1000;

describe('the pause between stickers', () => {
  it('lets the first one go at once and waits longer after every next one, up to 15 seconds', () => {
    const c = new Cooldown();
    const waits: number[] = [];
    let now = 50 * S;
    for (let i = 0; i < 6; i++) {
      expect(c.left(now)).toBe(0);
      expect(c.take(now)).toBe(true);
      waits.push(c.left(now) / S);
      now += c.left(now);
    }
    expect(waits).toEqual([5, 10, 15, 15, 15, 15]);
    expect(Math.max(...WAITS)).toBe(15 * S);
  });

  it('refuses a throw that comes too early, and does not punish it', () => {
    const c = new Cooldown();
    c.take(0);
    expect(c.take(4999)).toBe(false);
    expect(c.left(4999)).toBe(1);
    expect(c.take(5000)).toBe(true);
  });

  it('starts from the short pause again after half a minute of quiet', () => {
    const c = new Cooldown();
    for (const at of [0, 5, 15]) c.take(at * S);
    expect(c.left(15 * S)).toBe(15 * S);
    expect(c.take(45 * S)).toBe(true);
    expect(c.left(45 * S)).toBe(5 * S);
  });

  it('never turns down on the host what the player was allowed to throw, however unevenly it arrives', () => {
    let seed = 7;
    const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let round = 0; round < 200; round++) {
      const [mine, host] = [new Cooldown(), new Cooldown(LATE)];
      let now = 0;
      let arrived = 0;
      for (let i = 0; i < 30; i++) {
        now += mine.left(now) + (random() < 0.5 ? 0 : random() * 40 * S);
        expect(mine.take(now)).toBe(true);
        arrived = Math.max(arrived, now + random() * LATE);
        expect(host.take(arrived)).toBe(true);
      }
    }
  });
});
