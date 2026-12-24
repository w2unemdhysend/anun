import { PerspectiveCamera, Vector3 } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { DeckGlow } from './deckGlow';
import { solveLayout } from './layout';

const layout = solveLayout(new PerspectiveCamera(), 1280, 720, 3);
let g: DeckGlow;
beforeEach(() => {
  g = new DeckGlow();
});
/** Runs for a while and gives back how strong the light was. */
const run = (seconds: number, calm = 0, high = 0.5): number[] => {
  const power: number[] = [];
  for (let t = 0; t < seconds - 1e-6; t += 0.02) {
    g.update(0.02, layout, high, calm);
    power.push(g.power);
  }
  return power;
};

describe('the light that calls to the deck', () => {
  it('is not there until it is wanted, comes softly and leaves again', () => {
    run(0.5);
    expect(g.group.visible).toBe(false);
    g.want = true;
    const up = run(1);
    expect(g.group.visible).toBe(true);
    for (let i = 1; i < up.length; i++) expect(Math.abs(up[i]! - up[i - 1]!)).toBeLessThan(0.12);
    g.want = false;
    run(1);
    expect(g.group.visible).toBe(false);
  });

  it('lies exactly under the cards, turned the way they are, wherever the player put them', () => {
    g.want = true;
    for (const [x, z, drawTwist] of [[-0.9, 0.1, 0.05], [2.4, -1.1, -0.5]] as const) {
      g.update(0.02, { ...layout, drawPos: new Vector3(x, 0, z), drawTwist }, 0.5, 0);
      g.group.updateMatrixWorld(true);
      for (const part of g.group.children) {
        const at = part.getWorldPosition(new Vector3());
        expect(at.x).toBeCloseTo(x);
        expect(at.z).toBeCloseTo(z);
        // The long side of a card points the way the deck is turned.
        const along = new Vector3(0, 1, 0).applyQuaternion(part.getWorldQuaternion(part.quaternion.clone()));
        expect(Math.abs(along.x * Math.cos(drawTwist) + along.z * -Math.sin(drawTwist))).toBeLessThan(0.01);
      }
    }
  });

  it('follows the deck as it gets thinner', () => {
    g.want = true;
    g.update(0.02, layout, 0.8, 0);
    const tall = Math.max(...g.group.children.map((c) => c.position.y));
    g.update(0.02, layout, 0.1, 0);
    expect(Math.max(...g.group.children.map((c) => c.position.y))).toBeLessThan(tall - 0.5);
  });

  it('breathes slowly and never goes out; with Eye-Comfort it stands still', () => {
    g.want = true;
    run(1.5);
    const live = run(4);
    expect(Math.min(...live)).toBeGreaterThan(0.35);
    expect(Math.max(...live) - Math.min(...live)).toBeGreaterThan(0.25);
    // Not more than one breath in a second.
    let peaks = 0;
    for (let i = 1; i < live.length - 1; i++) if (live[i]! > live[i - 1]! && live[i]! >= live[i + 1]!) peaks++;
    expect(peaks).toBeLessThanOrEqual(4);
    run(1, 1);
    const still = run(3, 1);
    expect(Math.max(...still) - Math.min(...still)).toBeLessThan(0.01);
  });

  it('without a deck there is nothing to light', () => {
    g.want = true;
    run(1);
    g.update(0.02, layout, 0, 0);
    expect(g.group.visible).toBe(false);
  });
});
