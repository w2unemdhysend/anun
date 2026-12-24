import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { solveLayout } from './layout';
import { Comet, rimPath } from './rim';

/** Seats of a table for `n`, the viewer first and then clockwise, as Arena has them. */
const seatsOf = (n: number) => {
  const l = solveLayout(new PerspectiveCamera(), 1280, 720, n - 1);
  return { ring: l.ringR, table: l.table, at: [new Vector3(0, 0, l.table.z * 0.8), ...l.seats.map((s) => s.pos.clone())] };
};
const nearest = (p: Vector3, seats: Vector3[]): number => {
  const d = seats.map((s) => Math.hypot(s.x - p.x, s.z - p.z));
  return d.indexOf(Math.min(...d));
};

describe('the spark that hands the turn over', () => {
  it.each([3, 4, 6, 9, 12])('at a table for %i it starts at one player and ends at the other', (n) => {
    const { ring, at } = seatsOf(n);
    for (const [from, to] of [[0, 1], [1, 2], [n - 1, 0]] as const) {
      const p = new Vector3();
      expect(nearest(rimPath(at[from]!, at[to]!, 1, ring, 0, p), at)).toBe(from);
      expect(nearest(rimPath(at[from]!, at[to]!, 1, ring, 1, p), at)).toBe(to);
    }
  });

  it('runs the way the game runs: past the player who is skipped, not past the others', () => {
    const { ring, at } = seatsOf(4);
    const passed = (from: number, to: number, dir: 1 | -1): number[] => {
      const list: number[] = [];
      for (let u = 0; u <= 1; u += 0.05) {
        const seat = nearest(rimPath(at[from]!, at[to]!, dir, ring, u, new Vector3()), at);
        if (list[list.length - 1] !== seat) list.push(seat);
      }
      return list;
    };
    expect(passed(1, 3, 1)).toEqual([1, 2, 3]);
    expect(passed(1, 3, -1)).toEqual([1, 0, 3]);
    expect(passed(3, 0, 1)).toEqual([3, 0]);
    expect(passed(0, 1, -1)).toEqual([0, 3, 2, 1]);
  });

  it.each([3, 4, 6, 9, 12])('at a table for %i it passes in front of the cards of others and around the arrows', (n) => {
    const l = solveLayout(new PerspectiveCamera(), 1280, 720, n - 1);
    const seats = l.seats.map((s) => s.pos.clone());
    const near = Math.min(...seats.map((s) => Math.hypot(s.x, s.z)));
    for (let u = 0; u <= 1; u += 0.05) {
      const p = rimPath(seats[0]!, seats[seats.length - 1]!, 1, l.ringR, u, new Vector3());
      expect(Math.hypot(p.x, p.z)).toBeGreaterThan(l.ringR + 0.15);
      if (u > 0.3 && u < 0.7) expect(Math.hypot(p.x, p.z)).toBeLessThan(near);
    }
  });

  it('stays on the cloth', () => {
    const { ring, table, at } = seatsOf(8);
    for (let u = 0; u <= 1; u += 0.02) {
      const p = rimPath(at[2]!, at[7]!, 1, ring, u, new Vector3());
      expect(Math.hypot(p.x / table.x, p.z / table.z)).toBeLessThan(0.98);
      expect(p.y).toBeGreaterThan(0);
    }
  });
});

describe('the comet', () => {
  const { ring, at } = seatsOf(4);
  const strip = (c: Comet): Vector3[] => {
    const p = c.mesh.geometry.getAttribute('position');
    return Array.from({ length: p.count }, (_, i) => new Vector3(p.getX(i), p.getY(i), p.getZ(i)));
  };

  it('lies along the whole way, flat on the cloth, and is as wide everywhere', () => {
    const c = new Comet();
    c.start(at[1]!, at[3]!, 1, ring, '#ffffff');
    const all = strip(c);
    for (let i = 0; i < all.length; i += 2) {
      const [a, b] = [all[i]!, all[i + 1]!];
      const mid = a.clone().add(b).divideScalar(2);
      expect(mid.distanceTo(rimPath(at[1]!, at[3]!, 1, ring, i / (all.length - 2), new Vector3()))).toBeLessThan(0.02);
      expect(a.distanceTo(b)).toBeCloseTo(all[0]!.distanceTo(all[1]!), 3);
      expect(a.y).toBeCloseTo(b.y, 5);
    }
  });

  it('is only drawn while it is on its way', () => {
    const c = new Comet();
    expect(c.mesh.visible).toBe(false);
    c.start(at[0]!, at[1]!, 1, ring, '#ffffff');
    c.at(0.5);
    expect(c.mesh.visible).toBe(true);
    c.at(1);
    expect(c.mesh.visible).toBe(false);
  });
});
