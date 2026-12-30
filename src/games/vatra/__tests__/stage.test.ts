import { describe, expect, it } from 'vitest';
import { Eye, TPS } from '../camera/eye';
import { TURN } from '../camera/spring';
import { haven } from '../hideout/haven';
import { build, EACH } from '../stage/build';
import { lightField, STEP } from '../stage/field';
import { PART_NAMES, type Part } from '../stage/parts';
import { landOf, roofed } from '../stage/rims';
import { JOINTS, poseOf, solve, type Doing } from '../stage/poses';
import { Cast } from '../stage/cast';
import { CLASSES } from '../player/classes';
import { Realm } from '../realm/realm';
import { KINDS } from '../realm/kinds';
import { dig } from '../world/dig';
import { openAt } from '../world/ground';
import { BIOMES, blank, CELL, DX, DZ, FLOOR, VOID, type Place } from '../world/plan';
import { PACE } from './pace';

const hall = (): Place => {
  const [w, d] = [12, 8];
  const p: Place = { ...blank('crypts', w, d), high: new Float32Array(w * d).fill(8), room: new Int16Array(w * d), lamps: [{ kind: 'brazier', x: 10, y: 1.3, z: 14 }], start: { x: 10, y: 0, z: 10 } };
  for (let k = 1; k < d - 1; k++) for (let i = 1; i < w - 1; i++) p.kind[k * w + i] = i === 5 ? VOID : FLOOR;
  return p;
};
const at = (f: ReturnType<typeof lightField>, x: number, z: number) => {
  const i = (Math.floor(z / STEP) * f.w + Math.floor(x / STEP)) * 4;
  return { light: f.a[i]!, sure: f.a[i + 3]!, dx: f.b[i]!, y: f.b[i + 1]!, dz: f.b[i + 2]!, floor: f.b[i + 3]! };
};

describe('the light of a place', () => {
  it('fades with the distance, points at its lamp and stops at a wall', () => {
    const f = lightField(hall());
    const [near, far, behind] = [at(f, 12, 14), at(f, 18, 14), at(f, 26, 14)];
    expect(near.light).toBeGreaterThan(far.light * 1.5);
    expect(far.light).toBeGreaterThan(0.02);
    expect(behind.light).toBeLessThan(far.light * 0.1);
    expect(far.dx).toBeCloseTo(-8.5, 0);
    expect(far.y).toBeCloseTo(1.3, 1);
  });
  it('is quick even for the largest dungeon', () => {
    const p = dig({ biome: 'nave', tier: 10, seed: 4 });
    const from = performance.now();
    const f = lightField(p);
    expect(performance.now() - from).toBeLessThan(1500 * PACE);
    expect(f.a.every(Number.isFinite) && f.b.every(Number.isFinite)).toBe(true);
    expect(f.w * STEP).toBe(p.w * CELL);
  });
  it('fills the sanctuary, brightest at the hearth', () => {
    const p = haven();
    const f = lightField(p);
    expect(at(f, p.altar.x + 2.5, p.altar.z).light).toBeGreaterThan(at(f, 20, 45).light);
  });
});

describe('the poses', () => {
  const doing: Doing[] = [
    { what: 'stand' }, { what: 'walk', step: 0.3, fast: 1 }, { what: 'act', slot: 'primary', t: 0.4, hit: 0.4 }, { what: 'act', slot: 'heavy', t: 0.7, hit: 0.5 }, { what: 'act', slot: 'special', t: 0.2, hit: 0.3 },
    { what: 'roll', t: 0.5 }, { what: 'air', up: 4 }, { what: 'reel' }, { what: 'down', t: 1 }, { what: 'wind', t: 0.6, mode: 0 }, { what: 'hit', t: 0.5, mode: 0 }, { what: 'wind', t: 0.6, mode: 1 }, { what: 'hit', t: 0.5, mode: 1 }, { what: 'sleep' }, { what: 'rise', t: 0.5 },
  ];
  it('are whole for everybody in everything', () => {
    for (const kind of [...CLASSES, ...KINDS.filter((k) => k !== 'dummy')])
      for (const d of doing) {
        const m = solve(kind, poseOf(kind, d));
        for (const j of JOINTS) {
          const q = m[j];
          if (!q) continue;
          expect(q.every(Number.isFinite), `${kind} ${d.what} ${j}`).toBe(true);
          // A joint may shear, but it stays near the body.
          expect(Math.hypot(q[3]!, q[7]!, q[11]!), `${kind} ${d.what} ${j}`).toBeLessThan(7);
        }
      }
  });
  it('stand on the ground and look ahead: the head is up, the right hand on the right', () => {
    const m = solve('warrior', poseOf('warrior', { what: 'stand' }));
    expect(m.head![7]).toBeGreaterThan(1.3);
    expect(m.foot_r![7]).toBeLessThan(0.2);
    expect(m.foot_r![3]).toBeLessThan(0);
    // The nose is in front of the head: its front is +z.
    expect(m.head![10]).toBeGreaterThan(0.8);
  });
});

describe('the stone parts', () => {
  const count = (p: Place) => {
    const { lists } = build(p);
    return Object.fromEntries(PART_NAMES.map((k) => [k, lists[k].length / EACH])) as Record<Part, number>;
  };
  it('cover every cell once and close every edge of a hall to the rock', () => {
    for (const biome of BIOMES)
      for (let seed = 1; seed < 6; seed++) {
        const p = dig({ biome, tier: seed * 2, seed });
        const n = count(p);
        const cells = [...p.kind].map((q, c) => ({ q, c })).filter(({ q }) => q !== VOID).map(({ c }) => c);
        /** Halls that somebody built, and the vaulted ways under open land. */
        const built = new Set(cells.filter((c) => landOf(p, c).rim === 'wall' || (landOf(p, c).open && roofed(p, c))));
        expect(n.vault, `${biome} ${seed}`).toBe(built.size);
        expect(n.vault + n.cave, `${biome} ${seed}`).toBe(cells.filter((c) => !landOf(p, c).open || roofed(p, c)).length);
        let edges = 0;
        for (const c of built) for (let dir = 0; dir < 4; dir++) {
          const [i, k] = [(c % p.w) + DX[dir]!, Math.floor(c / p.w) + DZ[dir]!];
          if (i < 0 || k < 0 || i >= p.w || k >= p.d || p.kind[k * p.w + i] === VOID) edges++;
        }
        expect(n.wall + n.plate, `${biome} ${seed}`).toBeGreaterThanOrEqual(edges);
        expect(n.pier + n.column).toBeGreaterThanOrEqual(p.decor.filter((q) => q.kind === 'column').length);
      }
  });
  it('turn to the inside: a wall in the west looks to the east', () => {
    const w = build(hall()).lists.wall;
    let seen = 0;
    for (let i = 0; i < w.length; i += EACH) {
      if (w[i + 12] !== CELL) continue;
      seen++;
      expect([w[i + 8], w[i + 10]].map((v) => Math.round(v!) + 0)).toEqual([1, 0]);
    }
    expect(seen).toBe(6);
  });
});

describe('the two cameras', () => {
  const p = hall();
  const o = { calm: false, wide: 16 / 9 };
  const h = { x: 10, y: 0, z: 14, yaw: 0, vx: 0, vz: 0, fast: false };
  const settle = (e: Eye, q = h, t = 2) => {
    for (let i = 0; i < t * 60; i++) e.update(p, q, { x: q.x + 1, y: 0, z: q.z }, 1 / 60, o);
  };
  it('look from above at 52 degrees, and the middle of the picture is near the hero', () => {
    const e = new Eye();
    settle(e);
    expect((Math.asin(-e.way.y) * 180) / Math.PI).toBeCloseTo(52, 0);
    const q = e.ray(0, 0, o.wide);
    const t = (q.y - 0.9) / -q.dy;
    expect(Math.hypot(q.x + q.dx * t - h.x, q.z + q.dz * t - h.z)).toBeLessThan(2.4);
  });
  it('up in the picture is up in the world, right is right', () => {
    const e = new Eye();
    e.toggle(0);
    settle(e);
    const c = e.ray(0, 0, o.wide);
    expect(e.ray(0, 0.5, o.wide).dy).toBeGreaterThan(c.dy);
    // Looking east, the south is on the right.
    expect(e.ray(0.5, 0, o.wide).dz).toBeGreaterThan(0.1);
  });
  it('behind the shoulder the eye never goes into stone', () => {
    const e = new Eye();
    e.toggle(0);
    for (const [x, z] of [[4.5, 14], [19.5, 5], [10, 27.5], [18, 26]] as const)
      for (let yaw = -3; yaw < 3.2; yaw += 0.4)
        for (const pitch of [-0.9, -0.2, 0.6]) {
          Object.assign(e, { yaw, pitch });
          settle(e, { ...h, x, z }, 0.5);
          expect(openAt(p, e.at.x, e.at.y, e.at.z), `${x} ${z} ${yaw} ${pitch}`).toBe(true);
        }
  });
  it('change without a jump, and the picture opens only for those who want it', () => {
    const e = new Eye();
    settle(e);
    e.toggle(0);
    const from = { ...e.at };
    let [last, most] = [from, 0];
    for (let i = 0; i < 40; i++) {
      e.update(p, h, { x: 11, y: 0, z: 14 }, 1 / 60, o);
      most = Math.max(most, Math.hypot(e.at.x - last.x, e.at.y - last.y, e.at.z - last.z));
      last = { ...e.at };
    }
    // A spring that needs TURN seconds is never faster than this, and a jump would be.
    expect(most).toBeLessThan((Math.hypot(last.x - from.x, last.y - from.y, last.z - from.z) * 6.3) / TURN / Math.E / 60 * 1.02);
    settle(e, { ...h, fast: true });
    expect(e.fov).toBeCloseTo(TPS.fov + 6, 0);
    for (let i = 0; i < 90; i++) e.update(p, { ...h, fast: true }, { x: 11, y: 0, z: 14 }, 1 / 60, { ...o, calm: true });
    expect(e.fov).toBeCloseTo(TPS.fov, 0);
  });
});

describe('the dummy', () => {
  it('stands upright at its post while nobody strikes it', () => {
    const r = new Realm({ place: haven(), mode: 'haven', seed: 1, heroes: [{ id: 0, cls: 'warrior', name: 'A', local: true }] });
    let up = 0;
    new Cast().foe(r.foes[0]!, 1, 1 / 60, (_kind, joints) => void (up = joints.root![5]!));
    expect(up).toBeCloseTo(1);
    let wide = 0;
    new Cast().foe(r.foes[0]!, 1, 1 / 60, (_kind, joints) => void (wide = joints.root![0]!));
    expect(wide).toBeCloseTo(1);
  });
});
