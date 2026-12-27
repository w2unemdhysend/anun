import { describe, expect, it } from 'vitest';
import { FORGES } from '../../../profile/design';
import { FORGING } from '../driver';
import { flow, SOUND_IDS } from './kit';
import { FORGE } from './index';
import { SOUNDS } from './sounds';

describe('the time of an animation', () => {
  it('starts and ends softly, and never runs back', () => {
    expect(flow(0)).toBe(0);
    expect(flow(1)).toBe(1);
    const steps = Array.from({ length: 50 }, (_, i) => flow((i + 1) / 50) - flow(i / 50));
    expect(Math.min(...steps)).toBeGreaterThan(0);
    // No part of it is much faster than before.
    expect(Math.max(...steps) * 50).toBeLessThan(1.25);
    expect(steps[0]!).toBeLessThan(steps[25]!);
    expect(steps.at(-1)!).toBeLessThan(steps[25]!);
  });
});

describe('the ways to forge a meme', () => {
  it('are all there, none too short to be seen and none too long to wait for', () => {
    expect(Object.keys(FORGE).sort()).toEqual([...FORGES].sort());
    for (const id of FORGES) {
      const { ms, still, cues } = FORGE[id];
      expect(ms, id).toBeGreaterThanOrEqual(3800);
      expect(ms, id).toBeLessThan(FORGING);
      expect(still > 0 && still < 1, id).toBe(true);
      // Sounds are played in the order in which they are written down.
      expect(cues.map(([at]) => at), id).toEqual(cues.map(([at]) => at).sort((a, b) => a - b));
      for (const [at, sound] of cues) {
        expect(at >= 0 && at < 1, id).toBe(true);
        expect(SOUND_IDS).toContain(sound);
      }
    }
  });

  it('have a recipe for every sound, short and not too loud', () => {
    for (const id of SOUND_IDS) {
      expect(SOUNDS[id].length, id).toBeGreaterThan(0);
      for (const n of SOUNDS[id]) {
        expect(n.gain ?? 0, id).toBeLessThanOrEqual(0.6);
        expect((n.at ?? 0) + n.dur, id).toBeLessThanOrEqual(1.3);
      }
    }
  });
});
