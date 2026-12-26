import { describe, expect, it } from 'vitest';
import { FORGES } from '../../../profile/design';
import { SOUND_IDS } from './kit';
import { FORGE } from './index';
import { SOUNDS } from './sounds';

describe('the ways to forge a meme', () => {
  it('are all there, none too short to be seen and none too long to wait for', () => {
    expect(Object.keys(FORGE).sort()).toEqual([...FORGES].sort());
    for (const id of FORGES) {
      const { ms, still, cues } = FORGE[id];
      expect(ms, id).toBeGreaterThanOrEqual(1500);
      expect(ms, id).toBeLessThanOrEqual(3400);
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
