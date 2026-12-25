import { Box3, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FRESH, planOf } from '../perf/tiers';
import { BOARD } from './boards';
import { sconces, type Kit } from './furniture';
import { solveLayout, type Rect } from './layout';
import { THEMES } from './palette';
import { freeSpots, seenAt } from './yard';

const oval = { x: 6.5, z: 4.6 };
const kit = { plan: { ...planOf({ ...FRESH, preset: 'ultra' }, 'ultra'), tex: 0 }, room: null, uniforms: {} } as unknown as Kit;

describe('the lights in the rail', () => {
  const lit = THEMES.filter((t) => BOARD[t].props === 'sconces');

  it('replace the standing lamps', () => {
    expect(lit).toContain('arena');
    expect(lit).toContain('club');
  });

  it.each(lit)('lie flat on the rail of %s, far below any card', (id) => {
    const board = BOARD[id];
    const { parts, at } = sconces(board, oval, kit, 12);
    expect(at.length).toBeGreaterThan(5);
    for (const mesh of parts) {
      mesh.geometry.computeBoundingBox();
      const box = mesh.geometry.boundingBox as Box3;
      // Cards stand on the cloth, inside the rail: this never gets in front of them or behind them.
      expect(box.max.y).toBeLessThan(board.rail.high + 0.05);
      // And they stay on the table: nothing sticks out sideways.
      expect(box.max.x).toBeLessThan(oval.x + board.rail.wide + 0.06);
    }
    for (const p of at) expect(p.y).toBeLessThan(board.rail.high);
  });
});

describe('what stands around a table', () => {
  const SCREENS = [[1920, 1080], [1280, 720], [2560, 1080], [375, 812], [844, 390]] as const;
  it.each(SCREENS)('keeps clear of cards and portraits at %i x %i', (W, H) => {
    let used = 0;
    for (const kind of ['pylons', 'signs', 'crystals', 'lanterns', 'candles', 'holograms'] as const) {
      for (const rivals of [1, 2, 3, 5, 8, 11]) {
        const cam = new PerspectiveCamera();
        const l = solveLayout(cam, W, H, rivals);
        const see = (v: Vector3) => {
          const p = v.clone().project(cam);
          return { x: ((p.x + 1) / 2) * W, y: ((1 - p.y) / 2) * H };
        };
        const taken: Rect[] = l.seats.flatMap((s) => [s.hand, s.badge]);
        const free = freeSpots(kind, oval, see, taken);
        used += free.length;
        for (const i of free) {
          const r = seenAt(kind, oval, i, see)!;
          for (const t of taken) expect(Math.min(r.x + r.w - t.x, t.x + t.w - r.x, r.y + r.h - t.y, t.y + t.h - r.y)).toBeLessThanOrEqual(0);
        }
      }
    }
    expect(used).toBeGreaterThan(0);
  });
});
