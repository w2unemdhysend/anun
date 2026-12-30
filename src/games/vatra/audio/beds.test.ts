import { describe, expect, it } from 'vitest';
import { BEDS, Rarely, share, swell, type BedId } from './beds';
import { dice } from './dice';
import { BEAM_ELEMENTS, beamVoices, type Beam } from './effects';
import { RECIPES } from './recipes';

const ids = Object.keys(BEDS) as BedId[];

describe('which beds are heard', () => {
  it('is only the first at 0 and only the second at 1', () => {
    expect([...share('crypt', 'pines', 0)]).toEqual([['crypt', 1]]);
    expect([...share('crypt', 'pines', 1)]).toEqual([['pines', 1]]);
  });

  it('keeps the same power on the whole way from one to the other', () => {
    for (let mix = 0; mix <= 1; mix += 0.05) {
      const all = share('surf', 'desert', mix);
      expect([...all.values()].reduce((n, v) => n + v * v, 0)).toBeCloseTo(1, 2);
    }
    expect(share('surf', 'desert', 0.7).get('desert')!).toBeGreaterThan(share('surf', 'desert', 0.7).get('surf')!);
  });

  it('is one bed when both are the same, and none for nothing', () => {
    expect([...share('ice', 'ice', 0.4)]).toEqual([['ice', 1]]);
    expect(share(null).size).toBe(0);
    expect(share(null, null, 0.5).size).toBe(0);
  });

  it('is the first alone when there is no second, and fades into silence when the second is silence', () => {
    expect([...share('nave', undefined, 0.8)]).toEqual([['nave', 1]]);
    expect(share('nave', null, 0.8).get('nave')!).toBeLessThan(0.4);
    expect(share('nave', null, 1).size).toBe(0);
  });

  it('is not thrown off by a mix from outside of 0 to 1, or by none at all', () => {
    expect([...share('nave', 'void', -3)]).toEqual([['nave', 1]]);
    expect([...share('nave', 'void', 7)]).toEqual([['void', 1]]);
    expect([...share('nave', 'void', Number.NaN)]).toEqual([['nave', 1]]);
  });
});

describe('the wind', () => {
  it('swells in the desert, the leaves and the pines, and nowhere else', () => {
    const windy = ids.filter((id) => BEDS[id].layers.some((l) => swell(l, 1) > swell(l, 0)));
    expect(windy.sort()).toEqual(['desert', 'leaves', 'pines']);
  });

  it('only ever grows with the gust and stays between silence and full', () => {
    for (const id of ids)
      for (const l of BEDS[id].layers) {
        const steps = [-1, 0, 0.25, 0.5, 0.75, 1, 4].map((v) => swell(l, v));
        expect(steps).toEqual([...steps].sort((a, b) => a - b));
        expect(steps[0]).toBe(steps[1]);
        expect(steps[0]).toBeGreaterThan(0);
        expect(steps.at(-1)).toBe(1);
      }
  });
});

describe('sounds that fall now and then', () => {
  const run = (every: readonly [number, number], seconds: number, seed = 3, tick = 0.25): number[] => {
    const rare = new Rarely(dice(seed), every);
    const out: number[] = [];
    for (let i = 0; i * tick < seconds; i++) if (rare.due(i * tick)) out.push(i * tick);
    return out;
  };

  it('keeps between the shortest and the longest pause', () => {
    for (const seed of [1, 2, 3]) {
      const times = run([7, 11], 600, seed);
      const gaps = times.slice(1).map((t, i) => t - times[i]!);
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(7);
      expect(Math.max(...gaps)).toBeLessThanOrEqual(11.25);
      // And they are not all the same, or one would count along.
      expect(new Set(gaps).size).toBeGreaterThan(5);
    }
  });

  it('does not begin with one the moment the place is entered', () => {
    for (const seed of [1, 2, 3, 4]) expect(run([4, 9], 30, seed)[0]).toBeGreaterThan(0.9);
  });

  it('is the same for the same seed and another one for another', () => {
    expect(run([4, 9], 200, 5)).toEqual(run([4, 9], 200, 5));
    expect(run([4, 9], 200, 5)).not.toEqual(run([4, 9], 200, 6));
  });

  it('does not make up for a pause', () => {
    const rare = new Rarely(dice(1), [2, 3]);
    for (let t = 0; t < 4; t += 0.25) rare.due(t);
    // The page slept for a minute.
    expect([64, 64.25, 64.5, 64.75, 65].filter((t) => rare.due(t)).length).toBeLessThanOrEqual(1);
  });
});

describe('the beds', () => {
  it('fit into the memory of a phone: no layer over 12 s, and never more than 7 MB for a place', () => {
    for (const id of ids) {
      const { layers, drops } = BEDS[id];
      expect(layers.length).toBeGreaterThan(0);
      for (const l of layers) expect(l.seconds - l.loop).toBeLessThanOrEqual(12);
      const bytes = layers.reduce((n, l) => n + (l.seconds - l.loop) * 24000 * 8, 0) + drops.reduce((n, d) => n + d.seconds * (d.takes ?? 1) * 24000 * (d.wide ? 8 : 4), 0);
      expect(bytes / 1e6).toBeLessThan(7);
    }
  });

  it('have layers of different length, so that they never fall into step', () => {
    for (const id of ids) {
      const long = BEDS[id].layers.map((l) => l.seconds - l.loop);
      expect(new Set(long.map((s) => s.toFixed(2))).size).toBe(long.length);
    }
  });

  it('lets the waves come every 7 to 11 seconds', () => {
    expect(BEDS.surf.drops[0]!.every).toEqual([7, 11]);
  });

  it('stay well below the softest blow', () => {
    for (const id of ids) for (const s of [...BEDS[id].layers, ...BEDS[id].drops]) expect(s.loud).toBeLessThanOrEqual(RECIPES.hit.loud - 6);
  });
});

describe('beams', () => {
  const me = { x: 0, z: 0 };
  /** With a yaw of 0 the picture looks along x, so z is to the right. */
  const beam = (el: Beam['el'], z: number, own = false): Beam => ({ el, x: 0, z, own });

  it('are at most two voices, the own one always among them', () => {
    const list = [beam('fire', 1), beam('water', 2), beam('oil', 3), beam('storm', 12, true)];
    const voices = beamVoices(list, me, 0, []);
    expect(voices.map((v) => v.el)).toEqual(['storm', 'fire']);
  });

  it('are one voice for each element, heard from the nearest', () => {
    const voices = beamVoices([beam('fire', -9), beam('fire', 2), beam('fire', 14)], me, 0, []);
    expect(voices).toHaveLength(1);
    expect(voices[0]!.pan).toBeGreaterThan(0);
  });

  it('are louder the nearer, and the own one is the loudest', () => {
    const [near, far] = [2, 12].map((z) => beamVoices([beam('frost', z)], me, 0, [])[0]!.gain);
    expect(near).toBeGreaterThan(far!);
    expect(beamVoices([beam('frost', 0, true)], me, 0, [])[0]!.gain).toBeGreaterThan(near!);
  });

  it('do not jump back and forth between two that are equally far', () => {
    const list = (k: number): Beam[] => [beam('light', 0, true), beam('fire', 6 + k), beam('oil', -6)];
    const first = beamVoices(list(-0.2), me, 0, []).map((v) => v.el);
    expect(first).toEqual(['light', 'fire']);
    expect(beamVoices(list(0.2), me, 0, first).map((v) => v.el)).toEqual(first);
    // But one that comes much nearer does take over.
    expect(beamVoices(list(9), me, 0, first).map((v) => v.el)).toEqual(['light', 'oil']);
  });

  it('are on the side where they are on the screen, also when the view is turned', () => {
    const pan = (yaw: number): number => beamVoices([{ el: 'force', x: 0, z: 8, own: false }], me, yaw, [])[0]!.pan;
    expect(pan(0)).toBeGreaterThan(0.3);
    expect(Math.abs(pan(Math.PI / 2))).toBeLessThan(0.01);
    expect(pan(Math.PI)).toBeLessThan(-0.3);
  });

  it('leave out what is too far to be heard, and there is a sound for every element', () => {
    expect(beamVoices([beam('fire', 90)], me, 0, [])).toEqual([]);
    expect(beamVoices([], me, 0, ['fire'])).toEqual([]);
    expect([...BEAM_ELEMENTS].sort()).toEqual(['fire', 'force', 'frost', 'light', 'oil', 'storm', 'water']);
  });
});

it('gives every new sound of the fight its takes and keeps it dull', () => {
  const takes = { splash: 3, crate: 3, scythe: 3 } as const;
  for (const [id, n] of Object.entries(takes)) expect(RECIPES[id as keyof typeof takes].takes).toBe(n);
  // Nothing new is louder than the slam of a warrior.
  for (const r of Object.values(RECIPES)) expect(r.loud).toBeLessThanOrEqual(-14);
  // A warning is heard over the blows, that of a master over that of the common dead.
  expect(RECIPES.windup.loud).toBeGreaterThan(RECIPES.hit.loud);
  expect(RECIPES.windupBig.loud).toBeGreaterThan(RECIPES.windup.loud);
});
