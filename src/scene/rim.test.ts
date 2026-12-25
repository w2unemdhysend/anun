import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { solveLayout } from './layout';
import { CAP, Comet, rimPath } from './rim';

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
  const { ring, at, table } = seatsOf(4);
  const strip = (c: Comet): Vector3[] => {
    const p = c.mesh.geometry.getAttribute('position');
    return Array.from({ length: p.count }, (_, i) => new Vector3(p.getX(i), p.getY(i), p.getZ(i)));
  };

  /** Middle of the strip at every step, and how far along the way each of them is said to be. */
  const line = (c: Comet) => {
    const all = strip(c);
    const uv = c.mesh.geometry.getAttribute('uv');
    return Array.from({ length: all.length / 2 }, (_, i) => ({ mid: all[i * 2]!.clone().add(all[i * 2 + 1]!).divideScalar(2), wide: all[i * 2]!.distanceTo(all[i * 2 + 1]!), s: uv.getX(i * 2) }));
  };

  it('lies along the whole way, flat on the cloth, and is as wide everywhere', () => {
    const c = new Comet();
    c.start(at[1]!, at[3]!, 1, ring, table, '#ffffff');
    const way = Array.from({ length: 400 }, (_, i) => rimPath(at[1]!, at[3]!, 1, ring, i / 399, new Vector3(), table));
    const { way: long } = c.mesh.userData as { way: number };
    for (const { mid, wide, s } of line(c)) {
      expect(wide).toBeCloseTo(line(c)[0]!.wide, 3);
      if (s >= 0 && s <= long) expect(Math.min(...way.map((p) => p.distanceTo(mid)))).toBeLessThan(0.05);
    }
  });

  it('has room for the whole light where it leaves and where it arrives, so that nothing is cut off', () => {
    const c = new Comet();
    for (const [from, to] of [[0, 1], [1, 2], [3, 0]] as const) {
      c.start(at[from]!, at[to]!, 1, ring, table, '#ffffff');
      const p = line(c);
      const { way } = c.mesh.userData as { way: number };
      expect(p[0]!.s).toBeCloseTo(-CAP, 3);
      expect(p[p.length - 1]!.s).toBeCloseTo(way + CAP, 3);
      expect(p[0]!.mid.distanceTo(rimPath(at[from]!, at[to]!, 1, ring, 0, new Vector3(), table))).toBeCloseTo(CAP, 2);
      // Real lengths, or the light would be stretched on the straight parts.
      p.slice(1).forEach((q, i) => expect(q.mid.distanceTo(p[i]!.mid)).toBeCloseTo(q.s - p[i]!.s, 1));
    }
  });

  it.each([[390, 844], [844, 390], [1600, 900], [768, 1024]])('stays on the cloth on a screen of %i by %i, the light around it too', (W, H) => {
    const l = solveLayout(new PerspectiveCamera(), W, H, 3);
    // The own hand lies in front of the table.
    const own = new Vector3(0, 0, l.table.z * 1.6);
    for (const s of l.seats) {
      for (let u = 0; u <= 1; u += 0.02) {
        for (const [a, b] of [[own, s.pos], [s.pos, own]] as const) {
          const p = rimPath(a, b, 1, l.ringR, u, new Vector3(), l.table);
          expect(Math.hypot(p.x / (l.table.x - 0.3), p.z / (l.table.z - 0.3))).toBeLessThan(1.001);
        }
      }
    }
  });

  it('is only drawn while it is on its way', () => {
    const c = new Comet();
    expect(c.mesh.visible).toBe(false);
    c.start(at[0]!, at[1]!, 1, ring, table, '#ffffff');
    c.at(0.5);
    expect(c.mesh.visible).toBe(true);
    c.at(1);
    expect(c.mesh.visible).toBe(false);
  });
});
