import { describe, expect, it } from 'vitest';
import { haven } from '../hideout/haven';
import { breachAt } from '../world/beyond';
import { body, step, type Bump } from '../physics/body';
import { dig } from '../world/dig';
import { BiomeRegistry } from '../world/biomes/registry';
import { cellAt, floorAt, kindAt, liftAt, openAt, pitAt, wallAt } from '../world/ground';
import { gridHeight, tight } from '../world/outline';
import { BIOMES, CELL, DX, DZ, FLOOR, PIT, RAMP, RISE, VOID, type Place } from '../world/plan';
import { FINE, reliefOf, RIM } from '../world/reliefCraft';
import { STEP_UP } from '../world/ways';
import { mouthsOf } from '../world/beyond';
import { cut } from '../stage/relief';
import { crownAt } from '../stage/relief/bays';
import { outside } from '../stage/relief/beyond';
import { craftOf, type Fineness } from '../stage/relief/site';
import { Masses } from '../stage/relief/mass';
import { PACE } from './pace';

const SEEDS = [3, 71, 409] as const;
const places = BIOMES.flatMap((biome) => SEEDS.map((seed, n) => dig({ biome, tier: 1 + n * 4, seed })));
const name = (p: Place): string => `${p.biome} ${p.tier}`;
const open = (p: Place, c: number): boolean => p.kind[c] === FLOOR || p.kind[c] === RAMP;

describe('the relief of a place', () => {
  it('is the same every time it is worked out', () => {
    for (const biome of BIOMES) {
      const [a, b] = [1, 1].map(() => dig({ biome, tier: 4, seed: 77 }));
      const [r, q] = [reliefOf(a!), reliefOf(b!)];
      for (const key of ['wall', 'pit', 'lift', 'edge', 'own', 'mix'] as const) expect(Buffer.compare(Buffer.from(r[key].buffer), Buffer.from(q[key].buffer)), `${biome} ${key}`).toBe(0);
      // And a copy made from the plain data has it too, without what is remembered of the first.
      const copy = { ...a!, level: a!.level.slice() };
      expect(Buffer.compare(Buffer.from(reliefOf(copy).lift.buffer), Buffer.from(r.lift.buffer))).toBe(0);
    }
  });

  it('has eight points to a cell and one more', () => {
    for (const p of places) {
      const r = reliefOf(p);
      expect([r.w, r.d]).toEqual([p.w * 8 + 1, p.d * 8 + 1]);
      for (const f of [r.wall, r.pit, r.lift, r.edge]) for (const v of f) if (!Number.isFinite(v)) throw new Error(`${name(p)}: ${v}`);
    }
  });

  it('leaves the middles of cells and the ways between them free, at least 2.2 m wide, and 1.8 m beside a pier', () => {
    for (const p of places) {
      let worst = 9;
      let where = '';
      for (let c = 0; c < p.kind.length; c++) {
        if (!open(p, c)) continue;
        const [i, k] = [c % p.w, Math.floor(c / p.w)];
        const [x, z] = [(i + 0.5) * CELL, (k + 0.5) * CELL];
        if (worst < 1.1 && !where) where = `before ${x} ${z}`;
        expect(cellAt(p, x, z), `${name(p)}: the middle of ${i} ${k}`).toBe(c);
        // Between piers it is 0.2 m less on either side.
        const pier = tight(p, c) ? 0.2 : 0;
        worst = Math.min(worst, wallAt(p, x, z) + pier, pitAt(p, x, z));
        for (let dir = 0; dir < 4; dir++) {
          const n = c + DX[dir]! + DZ[dir]! * p.w;
          if (!open(p, n)) continue;
          const [a, b] = [x + DX[dir]! * 2, z + DZ[dir]! * 2];
          if (Math.abs(gridHeight(p, c, a, b) - gridHeight(p, n, a, b)) > STEP_UP) continue;
          for (const t of [0.25, 0.5, 0.75, 1]) worst = Math.min(worst, wallAt(p, x + DX[dir]! * 2 * t, z + DZ[dir]! * 2 * t) + pier, pitAt(p, x + DX[dir]! * 2 * t, z + DZ[dir]! * 2 * t));
        }
      }
      expect(worst, `${name(p)} ${where}`).toBeGreaterThan(1.1);
    }
  });

  it('has no square of a pit on this side of its rim, and none of the ground beyond it', () => {
    for (const p of places) {
      const r = reliefOf(p);
      const sw = r.w - 1;
      const odd: string[] = [];
      for (let k = 0; k < r.d - 1; k++) for (let i = 0; i < sw; i++) {
        const c = r.own[k * sw + i]!;
        if (c < 0 || r.mix[k * sw + i]! & RIM) continue;
        const at = k * r.w + i;
        const four = [r.pit[at]!, r.pit[at + 1]!, r.pit[at + r.w]!, r.pit[at + r.w + 1]!];
        if (p.kind[c] === PIT ? Math.min(...four) > 0 : Math.max(...four) < 0) odd.push(`${i / 2} ${k / 2}`);
      }
      expect(odd.length, `${name(p)}: ${odd.slice(0, 5).join(', ')}`).toBe(0);
    }
  });

  it('is not flat, and nowhere wilder than one can walk', () => {
    for (const p of places) {
      const r = reliefOf(p);
      let [lo, hi, steep] = [9, -9, 0];
      for (let k = 0; k < r.d - 1; k++)
        for (let i = 0; i < r.w - 1; i++) {
          const at = k * r.w + i;
          if (r.wall[at]! < 0 || r.pit[at]! < 0) continue;
          lo = Math.min(lo, r.lift[at]!);
          hi = Math.max(hi, r.lift[at]!);
          if (r.wall[at + 1]! > 0 && r.pit[at + 1]! > 0) steep = Math.max(steep, Math.abs(r.lift[at + 1]! - r.lift[at]!) / FINE);
        }
      expect(hi - lo, name(p)).toBeGreaterThan(0.15);
      expect(Math.max(hi, -lo), name(p)).toBeLessThan(0.6);
      expect(steep, name(p)).toBeLessThan(0.85);
    }
  });

  it('is even at pads, at the master and at its gate, on stairs and at the edges between two heights', () => {
    for (const p of places) {
      for (const q of p.pads) {
        expect(Math.abs(floorAt(p, q.x, q.z) - q.y), name(p)).toBeLessThan(0.002);
        expect(Math.abs(floorAt(p, q.to.x, q.to.z) - q.to.y), name(p)).toBeLessThan(0.002);
      }
      for (const g of p.gates) expect(Math.abs(liftAt(p, (g.i + 0.5) * CELL, (g.k + 0.5) * CELL))).toBeLessThan(0.002);
      expect(Math.abs(liftAt(p, p.boss!.x, p.boss!.z))).toBeLessThan(0.002);
      for (let c = 0; c < p.kind.length; c++) if (p.kind[c] === RAMP) expect(Math.abs(liftAt(p, ((c % p.w) + 0.5) * CELL, (Math.floor(c / p.w) + 0.5) * CELL))).toBeLessThan(0.002);
    }
  });

  it('lets everybody walk from the start to the master', () => {
    for (const o of places) {
      // On dry ground: this is about how wide the ways are, and not about skating.
      const p = { ...o, ice: [] };
      const b = body({ x: p.start.x, y: p.start.y, z: p.start.z, r: 0.42, h: 1.8, mass: 80 });
      const way = route(p);
      const bumps: Bump[] = [];
      let time = 0;
      for (const q of way) {
        for (let n = 0; Math.hypot(q.x - b.x, q.z - b.z) > q.near; n++) {
          const d = Math.hypot(q.x - b.x, q.z - b.z);
          // Whoever does not get on tries it a little to the side.
          const aside = n > 110 && pitAt(p, b.x, b.z) > 1 ? Math.sin(n / 24) * 1.4 : 0;
          b.wx = (((q.x - b.x) * Math.cos(aside) - (q.z - b.z) * Math.sin(aside)) / d) * 6;
          b.wz = (((q.z - b.z) * Math.cos(aside) + (q.x - b.x) * Math.sin(aside)) / d) * 6;
          step(p, b, 1 / 60, 22, (e) => bumps.push(e));
          time += 1 / 60;
          if (n > 700) throw new Error(`${name(p)}: stuck at ${b.x.toFixed(1)} ${b.y.toFixed(1)} ${b.z.toFixed(1)} on the way to ${q.x} ${q.z}`);
        }
        expect(b.grounded, `${name(p)}: in the air at ${b.x} ${b.z}`).toBe(true);
      }
      expect(bumps.filter((e) => e.what === 'pit')).toEqual([]);
      expect(time).toBeGreaterThan(5);
    }
  });

  it('keeps everybody out of the walls, whichever way they run', () => {
    for (const p of places.filter((_, n) => n % 3 === 0)) {
      const b = body({ x: p.start.x, y: p.start.y, z: p.start.z, r: 0.42, h: 1.8, mass: 80 });
      let seed = 5;
      for (let n = 0; n < 4000; n++) {
        if (n % 90 === 0) {
          seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
          const a = (seed / 4294967296) * 6.28;
          [b.wx, b.wz] = [Math.cos(a) * 8, Math.sin(a) * 8];
        }
        step(p, b, 1 / 60, 22);
        if (b.grounded && kindAt(p, b.x, b.z) === PIT) {
          Object.assign(b, { x: p.start.x, y: p.start.y, z: p.start.z, vx: 0, vy: 0, vz: 0 });
          continue;
        }
        if (wallAt(p, b.x, b.z) < 0.25) throw new Error(`${name(p)}: in the wall at ${b.x} ${b.z}: ${wallAt(p, b.x, b.z)}`);
        if (!(Math.abs(floorAt(p, b.x, b.z) - b.y) < 0.02) && b.grounded) throw new Error(`${name(p)}: floats at ${b.x} ${b.z}`);
      }
    }
  });

  it('throws nobody through a wall, and says which way the wall looks', () => {
    for (const p of places.filter((_, n) => n % 3 === 1)) {
      let hits = 0;
      for (let n = 0; n < 24; n++) {
        const a = (n / 24) * Math.PI * 2;
        const b = body({ x: p.start.x, y: p.start.y + 0.5, z: p.start.z, r: 0.42, h: 1.8, mass: 60 });
        Object.assign(b, { vx: Math.cos(a) * 34, vz: Math.sin(a) * 34, vy: 5, thrown: 3, grounded: false });
        for (let t = 0; t < 160; t++)
          step(p, b, 1 / 60, 22, (e) => {
            if (e.what !== 'wall') return;
            hits++;
            expect(Math.hypot(e.nx, e.nz)).toBeCloseTo(1, 5);
            expect(b.vx * e.nx + b.vz * e.nz, 'back into the room').toBeGreaterThanOrEqual(0);
          });
        expect(cellAt(p, b.x, b.z), `${name(p)}: thrown out at ${a}`).toBeGreaterThanOrEqual(0);
      }
      expect(hits).toBeGreaterThan(3);
    }
  });
});

/** The middles of cells from the start to the master, around whatever stands in the middle of one where that is possible. */
function route(p: Place): { x: number; z: number; near: number }[] {
  const at = (q: { x: number; z: number }): number => Math.floor(q.z / CELL) * p.w + Math.floor(q.x / CELL);
  for (const around of [true, false]) {
    const from = new Map<number, number>([[at(p.start), -1]]);
    const list = [at(p.start)];
    for (const c of list) {
      const [x, z] = [((c % p.w) + 0.5) * CELL, (Math.floor(c / p.w) + 0.5) * CELL];
      for (let dir = 0; dir < 4; dir++) {
        const n = c + DX[dir]! + DZ[dir]! * p.w;
        if (from.has(n) || !open(p, n) || Math.abs(gridHeight(p, c, x + DX[dir]! * 2, z + DZ[dir]! * 2) - gridHeight(p, n, x + DX[dir]! * 2, z + DZ[dir]! * 2)) > STEP_UP) continue;
        if (around && stands(p, n)) continue;
        from.set(n, c);
        list.push(n);
      }
    }
    if (!from.has(at(p.boss!))) continue;
    const way: { x: number; z: number; near: number }[] = [];
    for (let c = at(p.boss!); c >= 0; c = from.get(c)!) way.unshift({ x: ((c % p.w) + 0.5) * CELL, z: (Math.floor(c / p.w) + 0.5) * CELL, near: 0.35 + stands(p, c) });
    return way;
  }
  throw new Error(`${name(p)}: no way`);
}
/** How far around the middle of a cell somebody has to go. */
const stands = (p: Place, c: number): number => {
  const q = p.posts.find((e) => Math.hypot(e.x - ((c % p.w) + 0.5) * CELL, e.z - (Math.floor(c / p.w) + 0.5) * CELL) < e.r + 0.3);
  return q ? q.r + 0.75 : 0;
};

describe('what stands in a place', () => {
  it('stands on the ground, and not in a wall', () => {
    for (const p of places) {
      for (const [what, list, fat] of [['urn', p.urns, 0.2], ['barrel', p.barrels, 0.4], ['pack', p.packs, 0.4], ['pod', p.pods, 0.4], ['decor', p.decor, 0.2], ['keeper', p.keeper ? [p.keeper] : [], 0.4]] as const)
        for (const q of list) {
          expect(Math.abs(floorAt(p, q.x, q.z) - q.y), `${name(p)}: ${what} at ${q.x} ${q.z}`).toBeLessThan(0.02);
          expect(wallAt(p, q.x, q.z), `${name(p)}: ${what} at ${q.x} ${q.z}`).toBeGreaterThan(fat);
          expect(kindAt(p, q.x, q.z)).not.toBe(PIT);
        }
      for (const q of [...p.packs, ...p.urns, ...p.barrels]) expect(openAt(p, q.x, q.y + 0.5, q.z), `${name(p)}: ${JSON.stringify(q)}`).toBe(true);
    }
  });

  it('hangs torches on the wall, and they look away from it', () => {
    let all = 0;
    for (const p of places)
      for (const l of p.lamps) {
        if (l.kind !== 'torch') continue;
        all++;
        const w = wallAt(p, l.x, l.z);
        expect(w, `${name(p)}: ${l.x} ${l.z}`).toBeGreaterThan(-0.05);
        expect(w, `${name(p)}: ${l.x} ${l.z}`).toBeLessThan(0.3);
        const [nx, nz] = [Math.cos(l.turn!), Math.sin(l.turn!)];
        expect(wallAt(p, l.x + nx * 0.6, l.z + nz * 0.6), `${name(p)}: ${l.x} ${l.z}`).toBeGreaterThan(w + 0.35);
      }
    expect(all).toBeGreaterThan(100);
  });

  it('gives the builders faces of walls that are really there', () => {
    for (const p of places) {
      expect(p.bays.length, name(p)).toBeGreaterThan(2);
      for (const b of p.bays) {
        for (const v of [b.x, b.y, b.z, b.turn, b.top, b.high, b.wide, b.deep]) expect(Number.isFinite(v), JSON.stringify(b)).toBe(true);
        if (b.kind !== 'wall' && b.kind !== 'niche' && b.kind !== 'window' && b.kind !== 'torch' && b.kind !== 'tapestry') continue;
        const [nx, nz] = [Math.sin(b.turn), Math.cos(b.turn)];
        expect(Math.abs(wallAt(p, b.x, b.z)), `${name(p)} ${JSON.stringify(b)}`).toBeLessThan(0.16);
        expect(wallAt(p, b.x + nx * 0.8, b.z + nz * 0.8), `${name(p)} ${JSON.stringify(b)}`).toBeGreaterThan(0.45);
      }
    }
    const halls = places.filter((p) => p.biome === 'crypts' || p.biome === 'nave');
    for (const kind of ['niche', 'torch', 'opening', 'corner-in', 'stair', 'step', 'mount', 'landmark'] as const) expect(halls.some((p) => p.bays.some((b) => b.kind === kind)), kind).toBe(true);
    expect(halls.some((p) => p.breaches.length > 0)).toBe(true);
    expect(places.some((p) => p.biome === 'canals' && p.bays.some((b) => b.kind === 'drop'))).toBe(true);
  });

  it('has rooms that are not squares', () => {
    for (const p of places.filter((q) => ['crypts', 'catacombs', 'nave'].includes(q.biome))) {
      const lines = reliefOf(p).lines.filter((l) => l.kind === 'wall');
      let askew = 0;
      let all = 0;
      for (const l of lines) l.pts.forEach((a, n) => {
        const b = l.pts[(n + 1) % l.pts.length]!;
        const [dx, dz] = [Math.abs(b.x - a.x), Math.abs(b.z - a.z)];
        all += Math.hypot(dx, dz);
        if (Math.min(dx, dz) > 0.15 * Math.max(dx, dz)) askew += Math.hypot(dx, dz);
      });
      expect(askew / all, name(p)).toBeGreaterThan(0.12);
    }
  });

  it('is ready before anybody notices', () => {
    const t = performance.now();
    let n = 0;
    for (const biome of BIOMES) for (const seed of [11, 12]) if (dig({ biome, tier: 6, seed })) n++;
    // Generous: other things run on the machine as well.
    expect((performance.now() - t) / n).toBeLessThan(250 * PACE);
  });
});

describe('the sanctuary', () => {
  it('has its altar, stands and portals on even ground', () => {
    const p = haven();
    for (const q of [p.altar, ...p.pedestals, ...p.portals, ...p.dummies]) expect(floorAt(p, q.x, q.z)).toBeCloseTo(q.y, 3);
    expect(p.kind.includes(VOID)).toBe(true);
    expect(RISE).toBe(1.9);
  });
});

describe('what is drawn of it', () => {
  const built = (p: Place, fine: Fineness): Masses => {
    const work = cut(p, fine);
    for (;;) {
      const n = work.next();
      if (n.done) return n.value;
    }
  };
  it('breaks the vault along a crooked line where light falls in, and shows how thick it is there', () => {
    const p = haven();
    const b = p.breaches[0]!;
    let [rim, over, up] = [0, 0, 0];
    for (const m of built(p, 4).all.values()) {
      if (!m.high) continue;
      for (let i = 0; i < m.m; i += 3) {
        const at = [0, 1, 2].map((n) => m.idx[i + n]! * 3);
        const [x, y, z] = [0, 1, 2].map((a) => at.reduce((t, o) => t + m.pos[o + a]!, 0) / 3) as [number, number, number];
        // The shaft above it and the roots that hang down out of it (made of earth) are something else.
        if (Math.hypot(x - b.x, z - b.z) > b.r * 1.7 || y < 9 || at.some((o) => m.pos[o + 1]! > crownAt(p, b) + 0.75) || at.every((o) => m.mix[(o / 3) * 4 + 1]! + m.mix[(o / 3) * 4 + 2]! < 9)) continue;
        const edge = at.map((o) => breachAt(p, m.pos[o]!, m.pos[o + 2]!));
        // Nothing hangs in the hole, whatever the grid is.
        if (edge.some((e) => e < -0.09)) over++;
        if (edge.filter((e) => Math.abs(e) < 0.09).length === 3) up++;
        else if (edge.some((e) => Math.abs(e) < 0.09)) rim++;
      }
    }
    expect(over).toBe(0);
    expect(rim).toBeGreaterThan(30);
    expect(up).toBeGreaterThan(30);
  });
  it('has a wall over every pit, down to its bottom, whatever stands above', () => {
    let seen = 0;
    for (const biome of BIOMES) {
      for (const seed of [5, 77]) {
        const p = dig({ biome, tier: 3, seed });
        // Where the sea or the sky begins there is nothing on purpose.
        const free = (c: number): boolean => {
          const land = BiomeRegistry[p.zone[c] ? p.from! : p.biome];
          return land.open && (land.rim === 'abyss' || (land.nature?.shore === true && p.room[c]! < 0));
        };
        // Looked at from beside the middle of its cells, or one would look exactly into a joint.
        const rays: { o: [number, number, number]; d: [number, number]; hit: boolean; at: string }[] = [];
        for (let c = 0; c < p.kind.length; c++) {
          if (p.kind[c] !== PIT || free(c)) continue;
          const [i, k] = [c % p.w, Math.floor(c / p.w)];
          for (let dir = 0; dir < 4; dir++) {
            const [a, b] = [i + DX[dir]!, k + DZ[dir]!];
            const n = b * p.w + a;
            if (a < 0 || b < 0 || a >= p.w || b >= p.d || p.kind[n] !== VOID) continue;
            const [x, z] = [(i + 0.5) * CELL, (k + 0.5) * CELL];
            for (const t of [0.3, 0.6, 0.9]) rays.push({ o: [x + DZ[dir]! * 0.37, gridHeight(p, c, x, z) + p.deep * t, z + DX[dir]! * 0.37], d: [DX[dir]!, DZ[dir]!], hit: false, at: `${x} ${z} at ${t} of the way up` });
          }
        }
        if (!rays.length) continue;
        seen++;
        for (const m of built(p, 2).all.values()) {
          for (let i = 0; i < m.m; i += 3) {
            const [a, b, c] = [m.idx[i]! * 3, m.idx[i + 1]! * 3, m.idx[i + 2]! * 3];
            const q = m.pos;
            for (const r of rays) {
              if (r.hit) continue;
              // Across the way it looks, and up.
              const u = (o: number): [number, number] => [(q[o]! - r.o[0]) * -r.d[1] + (q[o + 2]! - r.o[2]) * r.d[0], q[o + 1]! - r.o[1]];
              const far = (q[a]! - r.o[0]) * r.d[0] + (q[a + 2]! - r.o[2]) * r.d[1];
              if (far < 0 || far > 7) continue;
              const [A, B, C] = [u(a), u(b), u(c)];
              const side = (s: [number, number], e: [number, number]): number => s[0] * e[1] - s[1] * e[0];
              const [f, g, h] = [side(A, B), side(B, C), side(C, A)];
              if ((f > 0 && g > 0 && h > 0) || (f < 0 && g < 0 && h < 0)) r.hit = true;
            }
          }
        }
        const open = rays.filter((r) => !r.hit);
        expect(open.length / rays.length, `${biome} ${seed}: ${open.length} of ${rays.length}, first ${open[0]?.at}`).toBeLessThan(0.06);
      }
    }
    expect(seen).toBeGreaterThan(8);
  });
  it('is made of sound triangles in every land and on every tier', () => {
    for (const [n, biome] of BIOMES.entries()) {
      const p = dig({ biome, tier: 3, seed: 20 + n });
      for (const fine of [0, 2, 4] as const) {
        let [all, thin] = [0, 0];
        for (const m of built(p, fine).all.values()) {
          for (let i = 0; i < m.n; i++) {
            const long = Math.hypot(m.nor[i * 4]!, m.nor[i * 4 + 1]!, m.nor[i * 4 + 2]!) / 127;
            if (!(Math.abs(long - 1) < 0.08)) throw new Error(`${biome} ${fine}: a normal ${long} long at ${m.pos.slice(i * 3, i * 3 + 3).join(' ')}`);
          }
          for (let i = 0; i < m.m; i += 3) {
            const [a, b, c] = [m.idx[i]! * 3, m.idx[i + 1]! * 3, m.idx[i + 2]! * 3];
            const q = m.pos;
            const [ux, uy, uz, vx, vy, vz] = [q[b]! - q[a]!, q[b + 1]! - q[a + 1]!, q[b + 2]! - q[a + 2]!, q[c]! - q[a]!, q[c + 1]! - q[a + 1]!, q[c + 2]! - q[a + 2]!];
            const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
            if (area !== area) throw new Error(`${biome} ${fine}: a corner that is nowhere`);
            all++;
            if (area < 1e-7) thin++;
          }
        }
        expect(thin / all, `${biome} ${fine}`).toBeLessThan(0.0005);
        // The closed backs, sides and soles (phase6-whole*.test.ts) take their part of it: 904 000 in the dunes.
        expect(all, `${biome} ${fine}`).toBeLessThan(fine > 2 ? 1_500_000 : fine ? 910_000 : 220_000);
      }
    }
  });

  it('lies where the rules say that one walks', () => {
    for (const [n, biome] of BIOMES.entries()) {
      const p = dig({ biome, tier: 3, seed: 60 + n });
      // The highest and the lowest of what looks up, on every spot where somebody may stand.
      const spots = new Map<number, [number, number]>();
      for (const m of built(p, 4).all.values()) {
        if (m.high) continue;
        for (let i = 0; i < m.m; i += 3) {
          const [a, b, c] = [m.idx[i]! * 3, m.idx[i + 1]! * 3, m.idx[i + 2]! * 3];
          const q = m.pos;
          const [ax, az, bx, bz, cx, cz] = [q[a]!, q[a + 2]!, q[b]!, q[b + 2]!, q[c]!, q[c + 2]!];
          const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
          if (area > -1e-6) continue;
          for (let k = Math.ceil((Math.min(az, bz, cz) - 0.3) / 1.1); k * 1.1 + 0.3 <= Math.max(az, bz, cz); k++) {
            for (let j = Math.ceil((Math.min(ax, bx, cx) - 0.3) / 1.1); j * 1.1 + 0.3 <= Math.max(ax, bx, cx); j++) {
              const [x, z] = [j * 1.1 + 0.3, k * 1.1 + 0.3];
              const u = ((x - ax) * (cz - az) - (z - az) * (cx - ax)) / area;
              const v = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) / area;
              if (u < 0 || v < 0 || u + v > 1) continue;
              const h = q[a + 1]! + (q[b + 1]! - q[a + 1]!) * u + (q[c + 1]! - q[a + 1]!) * v;
              const f = floorAt(p, x, z);
              if (!Number.isFinite(f) || h > f + 1.2) continue;
              const key = k * 4096 + j;
              const had = spots.get(key);
              if (!had) spots.set(key, [h, h]);
              else if (h > had[1]) had[1] = h;
            }
          }
        }
      }
      let [all, off, worst, where] = [0, 0, 0, ''];
      for (const [key, [, top]] of spots) {
        const [x, z] = [(key % 4096) * 1.1 + 0.3, Math.floor(key / 4096) * 1.1 + 0.3];
        const c = cellAt(p, x, z);
        if (c < 0 || p.kind[c] !== FLOOR || wallAt(p, x, z) < 0.5 || pitAt(p, x, z) < 0.9 || Math.abs(reliefOf(p).edge[Math.round(z / FINE) * reliefOf(p).w + Math.round(x / FINE)]!) < 0.7) continue;
        all++;
        // Where a slab is missing one looks into its bed, which is a little deeper.
        const d = top - floorAt(p, x, z);
        if (d > 0.045 || d < -0.09) off++;
        if (Math.abs(d) > worst) [worst, where] = [Math.abs(d), `${x.toFixed(1)} ${z.toFixed(1)}`];
      }
      expect(all, biome).toBeGreaterThan(2000);
      // Small stones lie on it here and there.
      expect(off / all, `${biome}: ${off} of ${all}, worst ${worst.toFixed(2)} at ${where}`).toBeLessThan(0.02);
    }
  });

  it('lets no hill hang before the mouth of its tunnel', () => {
    for (const p of places) for (const fine of [1, 4] as const) {
      const masses = new Masses();
      const work = outside({ p, r: reliefOf(p), masses, fine, craft: craftOf(p) });
      while (!work.next().done);
      let [all, over, where] = [0, 0, ''];
      for (const m of masses.all.values()) {
        for (let t = 0; t < m.m; t += 3) {
          const [a, b, c] = [m.idx[t]! * 3, m.idx[t + 1]! * 3, m.idx[t + 2]! * 3];
          const [x, y, z] = [0, 1, 2].map((n) => (m.pos[a + n]! + m.pos[b + n]! + m.pos[c + n]!) / 3) as [number, number, number];
          all++;
          if (wallAt(p, x, z) < 0.5) continue;
          const up = y - floorAt(p, x, z);
          if (up > 0.3 && up < 3) [over, where] = [over + 1, `${x.toFixed(1)} ${z.toFixed(1)}`];
        }
      }
      expect(over, `${name(p)} ${fine}: ${over} of ${all}, ${where}`).toBeLessThan(3);
    }
  });

  it('has a gatehouse where a tunnel comes out under the sky', () => {
    const p = dig({ biome: 'jungle', tier: 4, seed: 7 });
    const list = mouthsOf(p);
    expect(list.length).toBeGreaterThan(0);
    for (const g of list) {
      expect(cellAt(p, g.x - g.nx, g.z - g.nz)).toBeGreaterThanOrEqual(0);
      expect(cellAt(p, g.x + g.nx, g.z + g.nz)).toBeGreaterThanOrEqual(0);
    }
  });
});
