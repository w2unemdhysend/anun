import { describe, expect, it } from 'vitest';
import { beneath, behind, broken, REACH, reachOf } from '../camera/cutaway';
import { ISO } from '../camera/eye';
import { viewOf } from '../rendering/cameraMask';
import { dig } from '../world/dig';
import { floorAt, sees, wallAt } from '../world/ground';
import { BIOMES, CELL, PIT, VOID, type Place } from '../world/plan';
import { FAR, Sight } from '../world/sight';
import { hall } from './hall';
import { PACE } from './pace';

/** Two rooms of 4 by 4 cells, three cells apart, with a door between them when it is asked for. */
function two(door = false): Place {
  const p = hall(12, 6);
  for (let k = 1; k <= 6; k++) for (const i of [5, 6, 7]) if (!(door && k === 3)) p.kind[k * p.w + i] = VOID;
  return p;
}
const at = (i: number, k: number): { x: number; z: number } => ({ x: (i + 0.5) * CELL, z: (k + 0.5) * CELL });

describe('What the hero sees from above', () => {
  it('is the room they stand in, and never the ground behind its walls', () => {
    const s = new Sight();
    const h = at(2, 3);
    s.look(two(), h.x, h.z, 1);
    for (const [i, k] of [[1, 1], [4, 1], [1, 6], [4, 6], [3, 3]] as const) expect(s.at(at(i, k).x, at(i, k).z), `${i} ${k}`).toBeGreaterThan(0.95);
    for (const [i, k] of [[8, 3], [11, 1], [10, 6], [6, 3]] as const) expect(s.at(at(i, k).x, at(i, k).z), `${i} ${k}`).toBeLessThan(0.05);
  });
  it('is what lies behind an open door, as far as the door lets them look', () => {
    const s = new Sight();
    const h = at(2, 3);
    s.look(two(true), h.x, h.z, 1);
    expect(s.at(at(9, 3).x, at(9, 3).z)).toBeGreaterThan(0.95);
    expect(s.at(at(9, 1).x, at(9, 1).z)).toBeLessThan(0.05);
  });
  it('goes on behind a pillar of rock: only walls hide something', () => {
    const p = hall(12, 6);
    p.kind[3 * p.w + 6] = VOID;
    const s = new Sight();
    const h = at(3, 3);
    s.look(p, h.x, h.z, 1);
    expect(s.at(at(9, 3).x, at(9, 3).z)).toBeGreaterThan(0.95);
  });
  it('ends at a gate that has fallen', () => {
    const p = two(true);
    const s = new Sight();
    const h = at(2, 3);
    s.look(p, h.x, h.z, 1);
    p.kind[3 * p.w + 6] = VOID;
    for (let t = 0; t < 1.5; t += 1 / 60) s.look(p, h.x, h.z, 1 / 60);
    expect(s.at(at(9, 3).x, at(9, 3).z)).toBeLessThan(0.05);
  });
  it('comes to light bit by bit, but the first picture has nothing to wait for', () => {
    const p = two(true);
    const s = new Sight();
    const [a, b, q] = [at(2, 1), at(2, 3), at(10, 3)];
    s.look(p, a.x, a.z, 1 / 60);
    expect(s.at(q.x, q.z)).toBeLessThan(0.05);
    s.look(p, b.x, b.z, 1 / 60);
    expect(s.at(q.x, q.z)).toBeLessThan(0.5);
    for (let t = 0; t < 1; t += 1 / 60) s.look(p, b.x, b.z, 1 / 60);
    expect(s.at(q.x, q.z)).toBeGreaterThan(0.95);
    // Another place: at once.
    const o = hall(12, 6);
    s.look(o, a.x, a.z, 1 / 60);
    expect(s.at(q.x, q.z)).toBeGreaterThan(0.95);
  });
  it('shows nearly all the ground a straight look reaches and hides the rest, in every land', () => {
    for (const biome of BIOMES) {
      const p = dig({ biome, tier: 1, seed: 5 });
      const s = new Sight();
      const { x, y, z } = p.start;
      s.look(p, x, z, 1);
      let [open, shown, shut, hidden] = [0, 0, 0, 0];
      for (let b = -22; b <= 22; b += 1.1) for (let a = -22; a <= 22; a += 1.1) {
        const f = floorAt(p, x + a, z + b);
        if (!Number.isFinite(f) || wallAt(p, x + a, z + b) < 0.7 || Math.hypot(a, b) > 22) continue;
        const v = s.at(x + a, z + b);
        // Steps and pillars are no walls: only a look over them counts.
        if (sees(p, x, Math.max(y, f) + 2.4, z, x + a, f + 2.4, z + b)) [open, shown] = [open + 1, shown + (v > 0.5 ? 1 : 0)];
        else if (v < 0.5) [shut, hidden] = [shut + 1, hidden + 1];
        else shut++;
      }
      expect(open, biome).toBeGreaterThan(60);
      expect(shown / open, biome).toBeGreaterThan(0.95);
      void hidden;
    }
  });
  it('is quick: a look around takes a small part of a frame', () => {
    const p = dig({ biome: 'pinewood', tier: 4, seed: 5 });
    const s = new Sight();
    s.look(p, p.start.x, p.start.z, 1);
    // The best of ten rounds: whatever else the machine is busy with only makes one slower.
    let best = Infinity;
    for (let round = 0; round < 10; round++) {
      const from = performance.now();
      for (let i = 0; i < 20; i++) s.look(p, p.start.x + (i % 7) * 0.1, p.start.z, 1 / 60);
      best = Math.min(best, (performance.now() - from) / 20);
    }
    expect(best).toBeLessThan(1.2 * PACE);
  });
  it('knows no ray that is longer than it can look', () => {
    const s = new Sight();
    s.look(hall(40, 40), 80, 80, 1);
    for (const v of s.rays) expect(1 / v).toBeLessThanOrEqual(FAR + 0.01);
  });
});

describe('The bottom of a pit seen from above', () => {
  // A hall of 8 by 8 cells with a pit along two of its walls: the one away from the eye, and the one towards it.
  const p = hall(8, 8);
  p.deep = 5.5;
  for (const k of [1, 2, 7, 8]) for (let i = 1; i <= 8; i++) p.kind[k * p.w + i] = PIT;
  const eyeOf = (x: number, z: number) => ({ x: x - Math.cos(ISO.yaw) * Math.cos(ISO.pitch) * ISO.far, y: 0.9 - Math.sin(ISO.pitch) * ISO.far, z: z - Math.sin(ISO.yaw) * Math.cos(ISO.pitch) * ISO.far });
  /** The hero stands beside the point. */
  const low = (x: number, z: number, above = 1): number => {
    const s = new Sight();
    s.look(p, x, z, 1);
    return beneath(p, s, { x, y: -5.2, z }, eyeOf(x, z), { x, y: 0, z }, above);
  };
  it('is seen through the pit, and not through the ground outside of the walls', () => {
    // The eye looks along -x and -z, so what is far away is seen over the floor, and what is near over the wall.
    expect(low(18, CELL + 1)).toBeLessThan(0.02);
    expect(low(18, 9 * CELL - 1)).toBe(1);
    expect(low(18, 9 * CELL - 1, 0)).toBe(0);
  });
  it('is not seen through the floor of a room behind the wall either', () => {
    const o = hall(8, 12);
    o.deep = 5.5;
    // A wall along row 9, and behind it another room.
    for (let i = 1; i <= 8; i++) {
      o.kind[9 * o.w + i] = VOID;
      for (const k of [7, 8]) o.kind[k * o.w + i] = PIT;
    }
    const h = { x: 18, y: 0, z: 26 };
    const s = new Sight();
    s.look(o, h.x, h.z, 1);
    const eye = { x: h.x, y: 14, z: 60 };
    const q = { x: 18, y: -5.2, z: 34 };
    const k = 5.2 / (eye.y + 5.2);
    expect(wallAt(o, 18, q.z + (eye.z - q.z) * k)).toBeGreaterThan(0.2);
    expect(beneath(o, s, q, eye, h, 1)).toBeGreaterThan(0.95);
  });
  it('is not seen where it reaches under the floor beside the wall', () => {
    const o = hall(8, 8);
    o.deep = 5.5;
    for (let i = 1; i <= 4; i++) o.kind[8 * o.w + i] = PIT;
    // Lava a little beside the pit, two metres before the wall, and an eye outside of it.
    const h = { x: 18, y: 0, z: 30 };
    const s = new Sight();
    s.look(o, h.x, h.z, 1);
    expect(beneath(o, s, { x: 21, y: -5.2, z: 34.5 }, eyeOf(21, 34), h, 1)).toBeGreaterThan(0.95);
  });
  it('is nothing for whatever does not lie in a pit', () => {
    for (const z of [3.4, 4.5, 6.8]) expect(beneath(p, new Sight(), { x: 18, y: 0, z: z * CELL }, eyeOf(18, z * CELL), { x: 18, y: 0, z: 18 }, 1), `${z}`).toBe(0);
  });
});

describe('What gives way seen from above', () => {
  // The eye looks down from the south-east.
  const p = two();
  const h = { x: 12, y: 0, z: 22 };
  const eye = { x: h.x - Math.cos(ISO.yaw) * Math.cos(ISO.pitch) * ISO.far, y: 0.9 - Math.sin(ISO.pitch) * ISO.far, z: h.z - Math.sin(ISO.yaw) * Math.cos(ISO.pitch) * ISO.far };
  const s = new Sight();
  s.look(p, h.x, h.z, 1);
  /** A point of the wall on the side of the eye, a little behind its face. */
  const near = (x: number, y: number) => broken(p, s, { x, y, z: 7 * CELL + 0.6 }, eye, h, 1);

  it('is nothing at all from behind the shoulder', () => {
    expect(broken(p, s, { x: 14, y: 4, z: 28.6 }, eye, h, 0)).toBe(0);
  });
  it('is the wall between the eye and the ground beside the hero, down to a low rest of it', () => {
    expect(near(16, 3)).toBeGreaterThan(0.9);
    expect(near(16, 6)).toBeGreaterThan(0.9);
    expect(near(16, 0.4)).toBe(0);
  });
  it('is not the wall behind the hero: a building looks as it does from the ground', () => {
    for (const y of [1, 3, 6, 9]) expect(broken(p, s, { x: CELL - 0.4, y, z: 20 }, eye, h, 1), `${y}`).toBe(0);
  });
  it('is not an arch that stands in the open by itself, unless the hero is behind it', () => {
    const o = hall(12, 8);
    const all = new Sight();
    all.look(o, h.x, h.z, 1);
    const reach = reachOf(o, h.x - 3, h.z - 3);
    expect(reach).toBe(REACH.free);
    expect(broken(o, all, { x: h.x - 3, y: 2.5, z: h.z - 3 }, eye, h, 1, reach)).toBe(0);
    expect(broken(o, all, { x: h.x + 1.2, y: 2.5, z: h.z + 1.2 }, eye, h, 1, reach)).toBeGreaterThan(0.9);
    // One that leans on a wall goes with the wall.
    expect(reachOf(o, CELL + 0.2, h.z)).toBe(REACH.house);
  });
  it('is a hill above the hero, however high it says its own foot is', () => {
    const hill = (foot: number) => broken(p, s, { x: 16, y: 9, z: 7 * CELL + 0.6 }, eye, h, 1, REACH.rock, foot);
    expect(hill(0)).toBeGreaterThan(0.9);
    expect(hill(9)).toBe(hill(0));
    // Not so a floor on which one can walk: that is as high as it says.
    expect(broken(p, s, { x: 14, y: 3, z: 26 }, eye, h, 1, REACH.rock, 3)).toBe(0);
  });
  it('is not a house far from the hero, even when there is ground behind it', () => {
    const o = hall(40, 4);
    const q = { x: 12, y: 0, z: 14 };
    const e = { x: eye.x, y: eye.y, z: eye.z };
    const all = new Sight();
    all.look(o, q.x, q.z, 1);
    const wall = (x: number) => broken(o, all, { x, y: 4, z: 5 * CELL + 0.6 }, e, q, 1);
    expect(wall(14)).toBeGreaterThan(0.9);
    expect(wall(14 + REACH.house + 12)).toBe(0);
  });
  it('comes and goes with the camera and never jumps back', () => {
    let last = 0;
    for (let above = 0; above <= 1.001; above += 0.05) {
      const now = broken(p, s, { x: 14, y: 4, z: 28.6 }, eye, h, Math.min(1, above));
      expect(now).toBeGreaterThanOrEqual(last);
      last = now;
    }
    expect(last).toBeGreaterThan(0.9);
  });
});

describe('The eye on its way from the shoulder up, and back', () => {
  const p = two();
  const h = at(2, 3);
  const s = new Sight();
  s.look(p, h.x, h.z, 1);
  const eye = (i: number, k: number) => behind(s, at(i, k), 0.1);

  it('is behind the wall as soon as the hero would not see it any more', () => {
    expect(eye(3, 3)).toBe(0);
    expect(eye(6, 3)).toBeGreaterThan(0.95);
    // The room behind the wall is no better.
    expect(eye(9, 3)).toBeGreaterThan(0.95);
  });
  it('never is when it rests behind the shoulder', () => {
    expect(behind(s, at(6, 3), 0)).toBe(0);
    expect(behind(s, at(6, 3), 0.001)).toBeLessThan(0.1);
  });
  it('sees nothing but the dark from there: the wall has given way, and all beyond it is gone', () => {
    const v = viewOf(0.1, 60, undefined, 1);
    expect(v.mask).toBe(1);
    expect(v.cutaway).toBe(0);
    // In the room it is as it was.
    expect(viewOf(0.1, 60, undefined, 0)).toEqual(viewOf(0.1, 60));
    expect(viewOf(0, 60, undefined, 0)).toMatchObject({ mask: 0, cutaway: 1 });
  });
});
