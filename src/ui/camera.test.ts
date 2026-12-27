import { describe, expect, it } from 'vitest';
import { aimAt, project, type Lens } from './camera';

const lens: Lens = { x: 720, y: 300, far: 2100 };

describe('the camera over the table', () => {
  it('puts a point of the room where it is wanted, as large as it is wanted', () => {
    for (const [tilt, zoom] of [[-17, 1.4], [0, 0.6], [-25, 1]] as const) {
      const pose = aimAt(lens, [40, 1300, -210], tilt, [700, 512], zoom);
      const [x, y, scale] = project(lens, pose, [40, 1300, -210]);
      expect(x).toBeCloseTo(700, 6);
      expect(y).toBeCloseTo(512, 6);
      expect(scale).toBeCloseTo(zoom, 6);
    }
  });

  it('ends exactly in front of the screen: its picture is then the window itself', () => {
    const [w, h, share] = [1440, 810, 0.5];
    const corner = [-360, 900, -300] as const;
    const pose = aimAt(lens, corner, 0, [0, 0], 1 / share);
    const [x, y] = project(lens, pose, [corner[0] + w * share, corner[1] + h * share, corner[2]]);
    expect(x).toBeCloseTo(w, 6);
    expect(y).toBeCloseTo(h, 6);
  });

  it('looks down when it is tilted: what is farther away is higher in the picture', () => {
    const pose = aimAt(lens, [0, 0, 0], -20, [720, 400], 1);
    expect(project(lens, pose, [0, 0, -300])[1]).toBeLessThan(400);
    expect(project(lens, pose, [0, 0, 300])[1]).toBeGreaterThan(400);
  });
});
