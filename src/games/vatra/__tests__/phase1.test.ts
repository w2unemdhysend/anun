import { describe, expect, it } from 'vitest';
import { arm } from '../camera/arm';
import { snapped, type Mark, type Ray } from '../camera/snap';
import { threats } from '../camera/radar';
import { body, bowl, shove, step, WALL_SPLAT, type Body, type Bump } from '../physics/body';
import { flight, throwAt, timeOf } from '../physics/flight';
import { CHARGE, MAX_CHARGES, moves, roll, ROLL, ROLL_SAFE, tick } from '../player/moves';
import { dig } from '../world/dig';
import { floorAt, openAt } from '../world/ground';
import { BIOMES, CELL, FLOOR, PIT, RISE, VOID, type Pad, type Place } from '../world/plan';
import { reach } from '../world/ways';
import { hall as flatHall } from './hall';

const DT = 1 / 60;
const G = 22;

const hall = (w = 8, d = 8, high = 8): Place => ({ ...flatHall(w, d, high), start: { x: 3 * CELL, y: 0, z: 3 * CELL } });
const man = (x: number, z: number, y = 0): Body => body({ x, y, z, r: 0.42, h: 1.8, mass: 80 });
/** Lets a body fly and slide, and gathers what happened to it. */
function run(p: Place, b: Body, seconds: number, g = G): Bump[] {
  const all: Bump[] = [];
  for (let t = 0; t < seconds; t += DT) step(p, b, DT, g, (e) => all.push({ ...e }));
  return all;
}

describe('dungeons from a waystone', () => {
  const many = BIOMES.flatMap((biome) => Array.from({ length: 10 }, (_, i) => ({ biome, tier: i + 1, seed: 7919 * (i + 1) + biome.length })));
  // Digging takes longest here. Whoever only looks at a place gets the one that has been dug already.
  const dug = new Map<object, Place>();
  const once = (s: (typeof many)[number]): Place => dug.get(s) ?? (dug.set(s, dig(s)), dug.get(s)!);

  it.each(BIOMES)('are the same for the same stone: %s', (biome) => {
    // As text: comparing the grids cell by cell takes longer than digging them.
    const text = (o: object) => JSON.stringify(o, (_, v) => (ArrayBuffer.isView(v) ? String(v) : typeof v === 'number' && !Number.isFinite(v) ? String(v) : v));
    for (const s of many) if (s.biome === biome) expect(text(once(s)) === text(dig(s)), `${s.biome} ${s.tier}`).toBe(true);
  });
  it('are others for another stone', () => {
    const a = dig({ biome: 'crypts', tier: 4, seed: 1 });
    const b = dig({ biome: 'crypts', tier: 4, seed: 2 });
    expect([...a.kind]).not.toEqual([...b.kind]);
  });

  it('can be walked from the entry to the boss, and to every room between them', () => {
    for (const s of many) {
      const p = once(s);
      const from = reach(p, p.start.x, p.start.z);
      expect(p.boss, `${s.biome} ${s.tier}`).not.toBeNull();
      expect(from.has(p.boss!.x, p.boss!.z), `${s.biome} ${s.tier}: the way to the boss`).toBe(true);
      for (const r of p.rooms) {
        let open = false;
        for (let k = r.z; k < r.z + r.d; k++) for (let i = r.x; i < r.x + r.w; i++) open ||= from.cell(i, k);
        expect(open, `${s.biome} ${s.tier}: room ${r.id}`).toBe(true);
      }
    }
  });

  it('have an entry, halls of more than one storey with pads and pits, and a sanctum at the end', () => {
    for (const s of many) {
      const p = once(s);
      expect(p.rooms[0]!.kind).toBe('entry');
      expect(p.rooms.filter((r) => r.kind === 'boss')).toHaveLength(1);
      const ritual = p.rooms.filter((r) => r.kind === 'ritual');
      expect(ritual.length).toBeGreaterThan(0);
      const high = ritual.some((r) => {
        for (let k = r.z; k < r.z + r.d; k++) for (let i = r.x; i < r.x + r.w; i++) if (p.kind[k * p.w + i] === FLOOR && p.level[k * p.w + i]! >= r.level + 2) return true;
        return false;
      });
      expect(high, `${s.biome} ${s.tier}: a balcony`).toBe(true);
      expect(p.pads.length).toBeGreaterThan(0);
      expect([...p.kind].includes(PIT)).toBe(true);
      for (const r of p.rooms) expect(r.high).toBeGreaterThanOrEqual(7.2);
      expect(p.packs.length).toBeGreaterThan(3);
      for (const q of [...p.packs, ...p.urns, ...p.barrels]) expect(openAt(p, q.x, q.y + 0.5, q.z), `${s.biome} ${s.tier}: ${JSON.stringify(q)} stands in a wall`).toBe(true);
    }
  });

  it('are surrounded by rock', () => {
    const p = dig({ biome: 'nave', tier: 6, seed: 99 });
    for (let i = 0; i < p.w; i++) expect(p.kind[i]! + p.kind[(p.d - 1) * p.w + i]!).toBe(VOID);
    for (let k = 0; k < p.d; k++) expect(p.kind[k * p.w]! + p.kind[k * p.w + p.w - 1]!).toBe(VOID);
  });
});

describe('bodies', () => {
  it('that are thrown against a wall splat: extra harm, a stun, and they stay in the hall', () => {
    const p = hall();
    const b = man(6, 20);
    shove(b, -14 * b.mass, 2 * b.mass, 0);
    const hits = run(p, b, 1).filter((e) => e.what === 'wall');
    expect(hits).toHaveLength(1);
    expect(hits[0]!.speed).toBeGreaterThan(WALL_SPLAT);
    expect(hits[0]!.nx).toBeCloseTo(1);
    expect(b.stun).toBeGreaterThan(0);
    expect(b.x).toBeGreaterThanOrEqual(CELL + b.r - 1e-6);
  });

  it('that only walk into a wall do not', () => {
    const p = hall();
    const b = man(6, 20);
    const all: Bump[] = [];
    for (let i = 0; i < 90; i++) {
      b.vx = -6;
      step(p, b, DT, G, (e) => all.push({ ...e }));
    }
    expect(all.filter((e) => e.what === 'wall')).toHaveLength(0);
    expect(b.x).toBeCloseTo(CELL + b.r, 3);
  });

  it('splat against pillars too', () => {
    const p = hall();
    p.posts.push({ x: 12, z: 20, r: 0.8, y: 8 });
    const b = man(18, 20);
    shove(b, -15 * b.mass, 2 * b.mass, 0);
    expect(run(p, b, 1).some((e) => e.what === 'wall')).toBe(true);
    expect(b.x).toBeGreaterThan(12.8);
  });

  it('knock over those they fly into, and the push is passed on, not made', () => {
    const p = hall();
    const [a, b] = [man(10, 20), man(11.2, 20)];
    shove(a, 12 * a.mass, 1.5 * a.mass, 0);
    const before = a.mass * a.vx;
    let met = 0;
    for (let i = 0; i < 30 && !met; i++) {
      step(p, a, DT, G);
      step(p, b, DT, G);
      met = bowl(a, b);
    }
    expect(met).toBeGreaterThan(0);
    expect(b.vx).toBeGreaterThan(4);
    expect(b.thrown).toBeGreaterThan(0);
    expect(a.mass * a.vx + b.mass * b.vx).toBeLessThanOrEqual(before + 1e-6);
  });

  it('slide much farther on ice', () => {
    const far = (ice: boolean) => {
      const p = hall(16);
      if (ice) p.ice.push({ x: 30, z: 20, r: 40 });
      const b = man(8, 20);
      b.vx = 9;
      run(p, b, 1.2);
      return b.x - 8;
    };
    expect(far(true)).toBeGreaterThan(far(false) * 2.5);
  });

  it('fall into a pit and say so', () => {
    const p = hall();
    for (let k = 4; k < 7; k++) p.kind[k * p.w + 4] = PIT;
    const b = man(4 * CELL - 0.6, 5.5 * CELL);
    shove(b, 8 * b.mass, 0, 0);
    expect(run(p, b, 1.5).some((e) => e.what === 'pit')).toBe(true);
  });

  it('come down where a pad throws them, whatever the gravity', () => {
    const p = hall(12, 12, 40);
    // A stage of two levels at the far end.
    for (let k = 1; k <= 12; k++) for (let i = 9; i <= 12; i++) p.level[k * p.w + i] = 2;
    const pad: Pad = { x: 26, y: 0, z: 24, to: { x: 40, y: 2 * RISE, z: 26 }, over: 2.5, look: 'vent' };
    for (const pull of [0.35, 1, 1.6]) {
      const b = man(pad.x, pad.z);
      Object.assign(b, throwAt(pad, pad.to, G * pull, pad.over), { grounded: false });
      let [top, t] = [0, 0];
      do {
        step(p, b, DT, G * pull);
        top = Math.max(top, b.y);
        t += DT;
      } while (!b.grounded && t < 6);
      expect(b.y, `gravity ${pull}`).toBeCloseTo(2 * RISE, 2);
      expect(Math.hypot(b.x - pad.to.x, b.z - pad.to.z), `gravity ${pull}`).toBeLessThan(0.4);
      expect(top).toBeCloseTo(pad.to.y + pad.over, 0);
    }
  });

  it('come down from every pad of a real dungeon', () => {
    for (const biome of BIOMES) {
      const p = dig({ biome, tier: 5, seed: 4242 });
      for (const pad of p.pads) {
        const b = man(pad.x, pad.z, pad.y);
        Object.assign(b, throwAt(pad, pad.to, G, pad.over), { grounded: false, sure: timeOf(pad, pad.to, G, pad.over) });
        for (let t = 0; t < 5 && !b.grounded; t += DT) step(p, b, DT, G);
        expect(Math.hypot(b.x - pad.to.x, b.y - pad.to.y, b.z - pad.to.z), `${biome} at ${pad.x} ${pad.z}`).toBeLessThan(0.8);
      }
    }
  });

  it('follow the line that is drawn before a throw', () => {
    const p = hall(12, 12, 40);
    const from = { x: 10, y: 1.4, z: 20 };
    const v = throwAt(from, { x: 24, y: 0, z: 26 }, G, 1.5);
    const line = flight(p, from, v, G);
    expect(line.land.x).toBeCloseTo(24, 0);
    expect(line.land.z).toBeCloseTo(26, 0);
    expect(line.land.y).toBeCloseTo(0, 1);
    expect(Math.max(...line.points.map((q) => q.y))).toBeCloseTo(1.4 + 1.5, 0);
  });
});

describe('aiming from above', () => {
  /** The camera looks down at 52°, from the south. */
  const pitch = (52 * Math.PI) / 180;
  const eye = { x: 20, y: 16, z: 20 + 16 / Math.tan(pitch) };
  const at = (x: number, y: number, z: number): Ray => {
    const d = { x: x - eye.x, y: y - eye.y, z: z - eye.z };
    const n = Math.hypot(d.x, d.y, d.z);
    return { x: eye.x, y: eye.y, z: eye.z, dx: d.x / n, dy: d.y / n, dz: d.z / n };
  };

  it('takes the body on a balcony, not the floor far behind it', () => {
    const p = hall(12, 12, 9);
    for (let i = 1; i <= 12; i++) for (let k = 1; k <= 3; k++) p.level[k * p.w + i] = 2;
    const foe: Mark = { id: 5, x: 24, y: 3, z: 14, r: 0.45, h: 1.8 };
    const a = snapped(p, at(foe.x, foe.y + 1.2, foe.z), [foe])!;
    expect(a.id).toBe(5);
    expect(a.y).toBeCloseTo(3 + 1.8 * 0.6, 1);
    expect(a.x).toBeCloseTo(foe.x, 1);
    expect(a.z).toBeCloseTo(foe.z, 1);
    // From the ground the shot has to climb.
    expect(a.y - 1.3).toBeGreaterThan(1.5);
  });

  it('takes somebody in the air, and the one nearest to the pointer', () => {
    const p = hall(12, 12, 12);
    const up: Mark = { id: 1, x: 22, y: 3.4, z: 22, r: 0.45, h: 1.8 };
    const down: Mark = { id: 2, x: 23.6, y: 0, z: 22, r: 0.45, h: 1.8 };
    expect(snapped(p, at(22.1, 4.5, 22), [up, down])!.id).toBe(1);
    expect(snapped(p, at(23.5, 1, 22), [up, down])!.id).toBe(2);
  });

  it('gives the floor under the pointer when nobody is there, on every storey', () => {
    const p = hall(12, 12, 9);
    for (let i = 1; i <= 12; i++) for (let k = 1; k <= 3; k++) p.level[k * p.w + i] = 2;
    const low = snapped(p, at(20, 0, 24), [])!;
    expect(low.id).toBe(-1);
    expect([low.x, low.y, low.z].map((v) => Math.round(v * 10) / 10 || 0)).toEqual([20, 0, 24]);
    const high = snapped(p, at(20, 2 * RISE, 12), [])!;
    expect(high.y).toBeCloseTo(2 * RISE, 1);
    expect(high.z).toBeCloseTo(12, 0);
  });
});

describe('the camera behind the shoulder', () => {
  const p = hall(8, 8, 8);
  it('has its full length in the open', () => {
    expect(arm(p, { x: 20, y: 1.8, z: 20 }, { x: 1, y: 0.2, z: 0 }, 3.6)).toBeCloseTo(3.6, 2);
  });
  it('stays in front of a wall, a pillar, the floor and the vault', () => {
    const wall = arm(p, { x: CELL + 1.2, y: 1.8, z: 20 }, { x: -1, y: 0, z: 0 }, 3.6);
    expect(wall).toBeLessThan(1.2);
    expect(wall).toBeGreaterThan(0.6);
    const q = hall(8, 8, 8);
    q.posts.push({ x: 22, z: 20, r: 0.7, y: 8 });
    expect(arm(q, { x: 20, y: 1.8, z: 20 }, { x: 1, y: 0, z: 0 }, 3.6)).toBeLessThan(1.3);
    expect(arm(p, { x: 20, y: 1.8, z: 20 }, { x: 0.3, y: -1, z: 0 }, 6)).toBeLessThan(1.9);
    expect(arm(p, { x: 20, y: 6.5, z: 20 }, { x: 0.1, y: 1, z: 0 }, 6)).toBeLessThan(1.5);
  });
  it('never ends in rock, wherever one stands and looks', () => {
    const d = dig({ biome: 'catacombs', tier: 3, seed: 5 });
    const seen = reach(d, d.start.x, d.start.z);
    let looked = 0;
    for (let k = 1; k < d.d; k++)
      for (let i = 1; i < d.w; i++) {
        if (!seen.cell(i, k)) continue;
        const from = { x: (i + 0.5) * CELL, z: (k + 0.5) * CELL, y: 0 };
        from.y = floorAt(d, from.x, from.z) + 1.8;
        if (!openAt(d, from.x, from.y, from.z)) continue;
        for (let a = 0; a < 6.28; a += 0.7) {
          const way = { x: Math.cos(a) * 0.97, y: 0.24, z: Math.sin(a) * 0.97 };
          const n = arm(d, from, way, 3.8);
          expect(openAt(d, from.x + way.x * n, from.y + way.y * n, from.z + way.z * n)).toBe(true);
          looked++;
        }
      }
    expect(looked).toBeGreaterThan(500);
  });
});

describe('the ring that warns of what cannot be seen', () => {
  // Looks along +x. Up on the ring is ahead, and it goes round to the right.
  const view = { x: 0, z: 0, yaw: 0, half: Math.PI / 4 };
  const from = (x: number, z: number, wind = 0) => threats(view, [{ id: 1, x, z, wind, r: 0.5 }]);
  it('shows where a blow comes from', () => {
    expect(from(-3, 0, 0.5)[0]!.angle).toBeCloseTo(Math.PI, 5);
    expect(from(0, 3, 0.5)[0]!.angle).toBeCloseTo(Math.PI / 2, 5);
    expect(from(0, -3, 0.5)[0]!.angle).toBeCloseTo(-Math.PI / 2, 5);
  });
  it('keeps quiet about what is in front, far away, or does nothing yet', () => {
    expect(from(4, 0, 0.9)).toEqual([]);
    expect(from(-40, 0, 0.9)).toEqual([]);
    expect(from(-14, 0)).toEqual([]);
  });
  it('tells a blow from somebody who only creeps up', () => {
    const [near] = from(-3, 0);
    const [blow] = from(-3, 0, 0.8);
    expect(near!.strike).toBe(false);
    expect(blow!.strike).toBe(true);
    expect(blow!.heat).toBeGreaterThan(near!.heat);
  });
});

describe('the dodge roll', () => {
  it('protects for 0.28 seconds and not longer', () => {
    const m = moves();
    expect(roll(m, 1, 0)).toBe(true);
    expect(ROLL_SAFE).toBe(0.28);
    expect(ROLL).toBeGreaterThan(ROLL_SAFE);
    let safe = 0;
    for (let i = 0; i < 60; i++) {
      if (m.safe > 0) safe += DT;
      tick(m, DT);
    }
    expect(safe).toBeCloseTo(ROLL_SAFE, 1);
  });

  it('takes one of three charges, which come back one after the other', () => {
    const m = moves();
    expect(m.charges).toBe(MAX_CHARGES);
    for (let i = 0; i < 3; i++) {
      expect(roll(m, 1, 0)).toBe(true);
      for (let t = 0; t < ROLL + 0.05; t += DT) tick(m, DT);
    }
    expect(Math.floor(m.charges)).toBe(0);
    expect(roll(m, 1, 0)).toBe(false);
    for (let t = 0; t < CHARGE; t += DT) tick(m, DT);
    expect(Math.floor(m.charges)).toBe(1);
    for (let t = 0; t < CHARGE * 5; t += DT) tick(m, DT);
    expect(m.charges).toBe(MAX_CHARGES);
  });

  it('breaks off a blow, but does not begin while another roll lasts', () => {
    const m = moves();
    m.act = { slot: 'heavy', t: 0.1, long: 0.8, done: false };
    expect(roll(m, 0, 1)).toBe(true);
    expect(m.act).toBeNull();
    expect(roll(m, 0, 1)).toBe(false);
  });
});
