import { describe, expect, it } from 'vitest';
import { drain, type Slices } from '../rendering/slices';
import { LAY } from '../rendering/surface';
import { SOLID_ROCK } from '../stage/glsl-relief';
import { cut } from '../stage/relief';
import { front } from '../stage/kits';
import { cutAfar } from '../stage/relief/afar';
import { broken, type Spot } from '../stage/relief/broken';
import { gates } from '../stage/relief/gates';
import { BED, ground, SKIRT, skirtAt } from '../stage/relief/ground';
import { Masses } from '../stage/relief/mass';
import { craftOf } from '../stage/relief/site';
import { CLOTH, PANEL, WINDOW } from '../stage/sheetPlan';
import { carvedPanel, cloth, glass, leaf } from '../stage/sheets';
import { BiomeRegistry } from '../world/biomes/registry';
import { hills, luck } from '../world/chance';
import { covered } from '../world/beyond';
import { dig } from '../world/dig';
import { cellAt, floorAt, wallAt } from '../world/ground';
import { BAND, BITE, biteOf, fullAt, shownAt, SLACK, stoneTo, Works } from '../world/lodStreaming';
import { BIOMES, CELL, FLOOR, PIT, type BiomeId, type Place } from '../world/plan';
import { reliefOf } from '../world/reliefCraft';
import { Sight } from '../world/sight';
import { WorldChunkStreamer } from '../world/streamer';
import { orderOf } from '../maps/passage';
import { PACE } from './pace';
import { gatewayOf, GATEWAYS, kindsFor, passingsOf, spanOf } from '../world/transitions';

describe('building beside the game', () => {
  /** A clock that goes on only when somebody works. */
  const bench = (pieces: readonly number[]) => {
    let t = 0;
    const works = new Works(() => t);
    const work = function* (): Slices<string> {
      for (const p of pieces) {
        t += p;
        yield;
      }
      return 'done';
    };
    return { works, work };
  };
  it('takes no more than its bite of a picture, and still gets on when a piece is longer than that', async () => {
    const { works, work } = bench(Array.from({ length: 400 }, (_, n) => (n % 7 === 3 ? 1.4 : 0.3)));
    const all = works.add(work());
    let turns = 0;
    while (works.busy) {
      expect(works.turn(BITE)).toBeLessThanOrEqual(BITE + 1e-9);
      turns++;
    }
    expect(await all).toBe('done');
    expect(turns).toBeGreaterThan(40);
    const long = bench([9, 9, 9]);
    void long.works.add(long.work());
    expect(long.works.turn(BITE)).toBe(9);
    expect(long.works.turn(BITE)).toBe(9);
  });
  it('does what is idle only when nothing else waits, and one that fails does not stop the others', async () => {
    const works = new Works(() => 0);
    const order: string[] = [];
    const say = function* (name: string): Slices {
      for (let i = 0; i < 3; i++) {
        order.push(name);
        yield;
      }
    };
    void works.add(say('idle'), true);
    const bad = works.add((function* (): Slices {
      yield;
      throw new Error('broken');
    })());
    void works.add(say('first'));
    bad.catch(() => order.push('failed'));
    while (works.busy) {
      works.turn(1);
      await null;
      await null;
    }
    expect(order.join(' ')).toBe('failed first first first idle idle idle');
  });
  it('leaves more of the picture to the game on a fast screen', () => {
    expect(biteOf(16.7)).toBe(BITE);
    expect(biteOf(8.33)).toBeLessThan(2.6);
    expect(biteOf(4)).toBeGreaterThan(1);
  });
});

describe('near and far', () => {
  it('has something to show at every distance, and nothing twice for longer than it takes to go over', () => {
    const lods = [65, 150, 300] as const;
    for (let d = 0; d < 150; d += 0.5) {
      const s = shownAt(d, 0, lods);
      expect(s.full || s.plain, `${d}`).toBe(true);
      if (fullAt(d, lods) > 0) expect(s.full).toBe(true);
      if (fullAt(d, lods) < 1) expect(s.plain).toBe(true);
    }
    expect(shownAt(lods[0] - BAND - SLACK - 1, 0, lods).plain).toBe(false);
    expect(shownAt(lods[0] + SLACK + 1, 0, lods).full).toBe(false);
    // The mountain over a hall has no plain shape: it does not end where that of the ways begins.
    const open = (high: boolean, side = true): number => stoneTo({ high, open: true }, side, 66, lods);
    expect(open(false)).toBe(70);
    expect(open(true)).toBeGreaterThanOrEqual(lods[2]);
    expect(open(true, false)).toBe(70);
    expect(stoneTo({ high: true, open: false }, true, 66, lods)).toBe(70);
    // Weak machines have no plain shapes when both numbers are the same.
    expect(shownAt(40, 5, [38, 38, 0])).toEqual({ full: true, plain: false });
  });
});

/** Every land once as the one before and once as the next one. */
const pairs = BIOMES.map((b, n) => [b, BIOMES[(n + 5) % BIOMES.length]!] as const);
const made = new Map<string, Place>();
const placeOf = (biome: BiomeId, from: BiomeId): Place => {
  const key = `${from} ${biome}`;
  if (!made.has(key)) made.set(key, dig({ biome, from, tier: 5, seed: 40 + pairs.findIndex((q) => q[0] === biome) }));
  return made.get(key)!;
};

describe('where two lands meet', () => {
  it('knows for every pair what stands there, the same from both sides', () => {
    for (const a of BIOMES) for (const b of BIOMES) {
      if (a === b) continue;
      const kinds = kindsFor(a, b);
      expect(kinds.length, `${a} ${b}`).toBeGreaterThan(0);
      expect(kindsFor(b, a)).toEqual(kinds);
      for (let seed = 0; seed < 12; seed++) {
        expect(kinds).toContain(gatewayOf(a, b, seed));
        expect(gatewayOf(b, a, seed)).toBe(gatewayOf(a, b, seed));
      }
      const [open, other] = [BiomeRegistry[a].open, BiomeRegistry[b].open];
      if (a === 'astral' || b === 'astral') expect(kinds).toEqual(['portal']);
      else expect(kinds).not.toContain('portal');
      // A viaduct needs a sky on both sides.
      if (!open || !other) expect(kinds).not.toContain('viaduct');
    }
    const all = new Set(BIOMES.flatMap((a) => BIOMES.flatMap((b) => (a === b ? [] : [...kindsFor(a, b)]))));
    expect([...all].sort()).toEqual([...GATEWAYS].sort());
  });
  it('has a border no wider than a way, at one height on both sides, with a wall on either hand', () => {
    for (const [biome, from] of pairs) {
      const p = placeOf(biome, from);
      const list = passingsOf(p);
      expect(list.length, `${from} ${biome}`).toBeGreaterThan(0);
      for (const q of list) {
        const name = `${from} ${biome} at ${q.x} ${q.z}`;
        expect(q.wide, name).toBeLessThanOrEqual(16);
        const into = q.cell + q.nx + q.nz * p.w;
        expect([p.zone[q.cell], p.zone[into]], name).toEqual([1, 0]);
        for (let a = -q.wide / 2 + 1; a < q.wide / 2; a++) {
          const [x, z] = [q.x + q.nz * a, q.z - q.nx * a];
          const [h0, h1] = [floorAt(p, x + q.nx * 0.02, z + q.nz * 0.02), floorAt(p, x - q.nx * 0.02, z - q.nz * 0.02)];
          if (Number.isFinite(h0) && Number.isFinite(h1)) expect(Math.abs(h0 - h1), name).toBeLessThan(0.05);
        }
        const [left, right] = spanOf(p, q);
        expect(right - left, name).toBeGreaterThan(2.2);
        expect(right - left, name).toBeLessThan(q.wide + 3);
      }
    }
  });
  it('keeps the land beyond out of every way: nothing of it stands in a gate or in a street', () => {
    // The first one is where somebody met a wall of stretched earth in the gate of the foundry.
    const road = (seed: number, land: BiomeId, leg: number): Place => dig(orderOf(new WorldChunkStreamer(seed, land).leg(leg), 1));
    const places = [road(77, 'foundry', 0), road(77, 'crypts', 1), road(77, 'coast', 1), ...pairs.map(([biome, from]) => placeOf(biome, from))];
    for (const p of places) {
      const m = drain(cutAfar(p, 60, true))?.mass;
      if (!m) continue;
      let [many, where] = [0, ''];
      for (let t = 0; t < m.m; t += 3) {
        const [a, b, c] = [m.idx[t]! * 3, m.idx[t + 1]! * 3, m.idx[t + 2]! * 3];
        for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8 - i; j++) {
          const [x, y, z] = [0, 1, 2].map((e) => (m.pos[a + e]! * i + m.pos[b + e]! * j + m.pos[c + e]! * (8 - i - j)) / 8) as [number, number, number];
          const cell = cellAt(p, x, z);
          if (cell < 0 || p.kind[cell] === PIT || !(wallAt(p, x, z) > 0.4)) continue;
          if (y < floorAt(p, x, z) + 0.1 || (covered(p, cell) && y > p.high[cell]!)) continue;
          many++;
          where ||= `${x.toFixed(1)} ${y.toFixed(1)} ${z.toFixed(1)}`;
        }
      }
      expect(many, `${p.from} ${p.biome} ${p.seed}: at ${where}`).toBe(0);
    }
  });
  it('breaks the slope over a hall into pieces of rock: none is drawn out over it, and nothing gapes between them', () => {
    // A box whose edges are broken wherever they are long: every edge still has a piece on both sides.
    const box: Spot[] = [[0, 0, 0], [6, 0, 0], [6, 0, 5], [0, 0, 5], [0, 9, 0], [6, 9, 0], [6, 9, 5], [0, 9, 5]];
    const sides = new Map<string, number>();
    const at = (s: Spot): string => s.map((v) => v.toFixed(4)).join(' ');
    let pieces = 0;
    for (const [a, b, c, d] of [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]] as const) for (const t of [[a, b, c], [a, c, d]] as const)
      broken(box[t[0]]!, box[t[1]]!, box[t[2]]!, (p, q) => (Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1.3 + 2 * hills(p[0] + q[0], p[1] + q[2], 3) ? [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2] : null), (...s) => {
        pieces++;
        for (let e = 0; e < 3; e++) {
          const key = [at(s[e]!), at(s[(e + 1) % 3]!)].sort().join('|');
          sides.set(key, (sides.get(key) ?? 0) + 1);
        }
      });
    expect(pieces).toBeGreaterThan(100);
    expect([...sides.values()].filter((n) => n !== 2).length).toBe(0);
    for (const [land, seed] of [['foundry', 77], ['nave', 77]] as const) {
      const p = dig(orderOf(new WorldChunkStreamer(seed, land).leg(0), 1));
      const { mass: m, far } = drain(cutAfar(p, 60, true))!;
      let [steep, long, off, most] = [0, 0, 0, 0];
      for (let t = 0; t < m.m; t += 3) {
        const [a, b, c] = [m.idx[t]! * 3, m.idx[t + 1]! * 3, m.idx[t + 2]! * 3];
        const q = m.pos;
        const [x, z] = [(q[a]! + q[b]! + q[c]!) / 3, (q[a + 2]! + q[b + 2]! + q[c + 2]!) / 3];
        if (x < far.box.x0 + 1 || x > far.box.x1 - 1 || z < far.box.z0 + 1 || z > far.box.z1 - 1 || m.mix[(a / 3) * 4 + 3]! > 0 || m.mix[(a / 3) * 4 + 1]! > 0) continue;
        const [ux, uy, uz, vx, vy, vz] = [q[b]! - q[a]!, q[b + 1]! - q[a + 1]!, q[b + 2]! - q[a + 2]!, q[c]! - q[a]!, q[c + 1]! - q[a + 1]!, q[c + 2]! - q[a + 2]!];
        const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
        const l = Math.hypot(nx, ny, nz);
        if (l < 1e-4 || Math.abs(ny) / l > 0.6) continue;
        steep++;
        // What stands far from every street may be made of larger ones.
        const near = [0, 1, 2, 3, 4, 5, 6, 7].some((g) => [4, 9].some((r) => far.least(x + Math.cos(g * 0.785) * r, z + Math.sin(g * 0.785) * r) === Infinity));
        const edge = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz));
        if (near) most = Math.max(most, edge);
        if (edge > (near ? 7 : 16)) long++;
        for (const e of [a, b, c]) if ((m.nor[(e / 3) * 4]! * nx + m.nor[(e / 3) * 4 + 1]! * ny + m.nor[(e / 3) * 4 + 2]! * nz) / 127 / l < 0.9) {
          off++;
          break;
        }
      }
      expect(steep, land).toBeGreaterThan(300);
      expect(long, `${land}: ${long} of ${steep} are long, up to ${most.toFixed(1)}`).toBe(0);
      expect(off, `${land}: ${off} of ${steep} do not lie as their picture does`).toBe(0);
    }
  });
  it('lets the ground of each land go on into the other one by 0.8 m and more, and ends it below what is there', () => {
    expect(SKIRT).toBeGreaterThanOrEqual(0.8);
    let up = 0;
    for (let n = 0; n < 4000; n++) {
      const [x, z] = [luck(n, 1, 1) * 300, luck(n, 2, 1) * 300];
      expect(skirtAt(x, z, 0)).toBe(0);
      // It never stands out of the paving, and its end is always hidden.
      for (const far of [0.5, 1, 1.5, 2]) expect(skirtAt(x, z, far)).toBeLessThan(BED);
      expect(skirtAt(x, z, SKIRT)).toBeLessThan(-0.02);
      if (skirtAt(x, z, 1) > 0) up++;
    }
    // Here it is over the other ground and there under it: that is what makes the border ragged.
    expect(up / 4000).toBeGreaterThan(0.12);
    expect(up / 4000).toBeLessThan(0.7);
    for (const [biome, from] of pairs) {
      const p = placeOf(biome, from);
      const masses = new Masses();
      drain(ground({ p, r: reliefOf(p), masses, fine: 2, craft: craftOf(p) }));
      for (const q of passingsOf(p)) for (const zone of [0, 1] as const) {
        const side = zone ? 1 : -1;
        let most = -9;
        for (const m of masses.all.values()) {
          if (m.zone !== zone) continue;
          for (let i = 0; i < m.n; i++) {
            const [dx, dz] = [m.pos[i * 3]! - q.x, m.pos[i * 3 + 2]! - q.z];
            if (Math.abs(dx * q.nz - dz * q.nx) < 1.1) most = Math.max(most, (dx * q.nx + dz * q.nz) * side > SKIRT + 0.1 ? -9 : (dx * q.nx + dz * q.nz) * side);
          }
        }
        expect(most, `${from} ${biome}: the ground of zone ${zone}`).toBeGreaterThanOrEqual(0.8);
      }
    }
  });
});

describe('the stone of the gateways', () => {
  it('looks the way it is wound, in every pair and on every tier', () => {
    for (const [biome, from] of pairs) for (const fine of [0, 1, 3] as const) {
      const p = placeOf(biome, from);
      const masses = new Masses();
      drain(gates({ p, r: reliefOf(p), masses, fine, craft: craftOf(p) }, 1e6));
      let [all, wrong, thin, where, wide] = [0, 0, 0, '', 0];
      for (const m of masses.all.values()) for (let t = 0; t < m.m; t += 3) {
        const [a, b, c] = [m.idx[t]! * 3, m.idx[t + 1]! * 3, m.idx[t + 2]! * 3];
        const q = m.pos;
        const [ux, uy, uz, vx, vy, vz] = [q[b]! - q[a]!, q[b + 1]! - q[a + 1]!, q[b + 2]! - q[a + 2]!, q[c]! - q[a]!, q[c + 1]! - q[a + 1]!, q[c + 2]! - q[a + 2]!];
        const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
        const area = Math.hypot(nx, ny, nz);
        if (area !== area) throw new Error(`${from} ${biome} ${fine}: a corner that is nowhere`);
        all++;
        wide += area;
        if (area < 1e-7) {
          thin++;
          continue;
        }
        let dot = 0;
        for (const i of [a, b, c]) dot += (m.nor[(i / 3) * 4]! * nx + m.nor[(i / 3) * 4 + 1]! * ny + m.nor[(i / 3) * 4 + 2]! * nz) / 127 / area;
        if (dot < -0.3) [wrong, where] = [wrong + area, `${q[a]!.toFixed(1)} ${q[a + 1]!.toFixed(1)} ${q[a + 2]!.toFixed(1)}, ${dot.toFixed(2)}`];
      }
      expect(all, `${from} ${biome} ${fine}`).toBeGreaterThan(20);
      // By how much one sees of it: a stone may well have a bevel that is turned in.
      expect(wrong / wide, `${from} ${biome} ${fine}: ${(wrong / 2).toFixed(1)} of ${(wide / 2).toFixed(0)} m2, the last at ${where}`).toBeLessThan(0.012);
      // The upper half of a square whose one side ends lower: nobody sees it, and it costs nothing.
      expect(thin / all, `${from} ${biome} ${fine}`).toBeLessThan(0.02);
    }
  });
});

describe('the pictures on walls', () => {
  it('are laid by the rule that is tested here', () => {
    // The sums below are those of the shader. Whoever changes them there has to look here.
    expect(LAY).toContain('n = abs(G) * vec3(1.0, 1.12, 1.0)');
    expect(LAY).toContain('return abs(most) < 0.3 ? F : G;');
    expect(SOLID_ROCK.fragment).toContain('faces(vLie, facing(vLie, G), a, b)');
  });
  /** How many times longer a picture is drawn in one way than across it. `at`: three corners in metres, `on`: where they lie in the picture, in metres as well. */
  const pull = (at: readonly (readonly number[])[], on: readonly (readonly [number, number])[]): number => {
    const [e, f] = [1, 2].map((n) => at[n]!.map((v, k) => v - at[0]![k]!)) as [number[], number[]];
    const l = Math.hypot(...e);
    const x = f.reduce((s, v, k) => s + (v * e[k]!) / l, 0);
    const y = Math.sqrt(Math.max(0, f.reduce((s, v) => s + v * v, 0) - x * x));
    const [u1, v1, u2, v2] = [on[1]![0] - on[0]![0], on[1]![1] - on[0]![1], on[2]![0] - on[0]![0], on[2]![1] - on[0]![1]];
    const [a, b, c, d] = [u1 / l, (u2 - (u1 / l) * x) / y, v1 / l, (v2 - (v1 / l) * x) / y];
    const [s, t] = [a * a + b * b + c * c + d * d, Math.abs(a * d - b * c)];
    const long = Math.sqrt((s + Math.sqrt(Math.max(0, s * s - 4 * t * t))) / 2);
    return (long * long) / Math.max(t, 1e-9);
  };
  it('are nowhere drawn out to stripes on stone, in all lands (without fine stone the shader asks the face itself how it lies)', () => {
    for (const [n, biome] of BIOMES.entries()) for (const fine of [2, 4] as const) {
      const p = dig({ biome, tier: 4, seed: 90 + n });
      let [wide, bad, worst, where] = [0, 0, 0, ''];
      for (const m of drain(cut(p, fine)).all.values()) for (let t = 0; t < m.m; t += 3) {
        const ids = [m.idx[t]!, m.idx[t + 1]!, m.idx[t + 2]!];
        const at = ids.map((i) => [m.pos[i * 3]!, m.pos[i * 3 + 1]!, m.pos[i * 3 + 2]!] as const);
        const [u, v] = [1, 2].map((q) => [0, 1, 2].map((k) => at[q]![k]! - at[0]![k]!)) as [number[], number[]];
        const real = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
        const area = Math.hypot(...real) / 2;
        if (area < 0.004) continue;
        // As `faces` in rendering/surface.ts: the picture lies on the side of the world that the corners look to.
        const look = [0, 1, 2].map((k) => Math.abs(ids.reduce((s, i) => s + m.nor[i * 4 + k]!, 0)) * (k === 1 ? 1.12 : 1));
        const side = look[0]! > look[1]! && look[0]! > look[2]! ? 0 : look[1]! > look[2]! ? 1 : 2;
        // As `facing` there: a face that lies quite differently from what its corners say is asked itself.
        const most = Math.abs(real[side]!) / 2 / area;
        const own = Math.max(...real.map(Math.abs)) / 2 / area;
        const far = 1 / (most < 0.3 ? own : most);
        wide += area;
        if (far > 6) bad += area;
        if (far > worst && area > 0.05) [worst, where] = [far, at[0]!.map((q) => q.toFixed(1)).join(' ')];
      }
      expect(wide, biome).toBeGreaterThan(5000);
      expect(bad, `${biome} ${fine}: ${bad.toFixed(1)} of ${wide.toFixed(0)} m2, worst ${worst.toFixed(0)} at ${where}`).toBe(0);
    }
  });
  it('are nowhere drawn out to stripes on what carries a picture of its own: carved slabs, doors, glass, cloth', () => {
    const shapes = [['panel', carvedPanel, PANEL.wide, PANEL.high], ['leaf', leaf, 1, 1], ['glass', glass, WINDOW.wide, WINDOW.high], ['cloth', cloth, CLOTH.wide, CLOTH.high]] as const;
    for (const [name, make, wide, high] of shapes) for (const fine of [0, 1, 2] as const) {
      const g = make(fine);
      const [p, uv, x] = [g.getAttribute('position').array, g.getAttribute('uv').array, g.index!.array];
      for (let t = 0; t < x.length; t += 3) {
        const ids = [x[t]!, x[t + 1]!, x[t + 2]!];
        const [e, f] = [1, 2].map((n) => [0, 1, 2].map((k) => p[ids[n]! * 3 + k]! - p[ids[0]! * 3 + k]!)) as [number[], number[]];
        // The two corners of a window at its very point are one.
        if (Math.hypot(e[1]! * f[2]! - e[2]! * f[1]!, e[2]! * f[0]! - e[0]! * f[2]!, e[0]! * f[1]! - e[1]! * f[0]!) < 1e-6) continue;
        const got = pull(ids.map((i) => [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!]), ids.map((i) => [uv[i * 2]! * wide, uv[i * 2 + 1]! * high]));
        expect(got, `${name} ${fine} at ${p[ids[0]! * 3]} ${p[ids[0]! * 3 + 1]} ${p[ids[0]! * 3 + 2]}`).toBeLessThan(6);
      }
    }
  });
});

describe('the ground on weak machines', () => {
  it('has large squares where it is level and small ones elsewhere, and no crack where they meet', () => {
    for (const [n, biome] of BIOMES.entries()) {
      const p = dig({ biome, tier: 3, seed: 20 + n });
      const masses = new Masses();
      drain(ground({ p, r: reliefOf(p), masses, fine: 0, craft: craftOf(p) }));
      const key = (x: number, y: number, z: number): string => `${Math.round(x * 100)} ${Math.round(y * 100)} ${Math.round(z * 100)}`;
      const corners = new Set<string>();
      const sides = new Map<string, { n: number; mid: readonly [number, number, number] }>();
      let large = 0;
      for (const m of masses.all.values()) {
        for (let t = 0; t < m.m; t += 3) for (let e = 0; e < 3; e++) {
          const [a, b] = [m.idx[t + e]! * 3, m.idx[t + ((e + 1) % 3)]! * 3];
          const [ka, kb] = [key(m.pos[a]!, m.pos[a + 1]!, m.pos[a + 2]!), key(m.pos[b]!, m.pos[b + 1]!, m.pos[b + 2]!)];
          corners.add(ka);
          const [dx, dz] = [Math.abs(m.pos[a]! - m.pos[b]!), Math.abs(m.pos[a + 2]! - m.pos[b + 2]!)];
          // Only the outer sides of large squares can have a corner of a small one on them.
          if (Math.min(dx, dz) > 1e-4 || Math.abs(Math.max(dx, dz) - 1) > 1e-4) continue;
          large++;
          const id = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
          const had = sides.get(id);
          if (had) had.n++;
          else sides.set(id, { n: 1, mid: [0, 1, 2].map((q) => (m.pos[a + q]! + m.pos[b + q]!) / 2) as [number, number, number] });
        }
      }
      expect(large, biome).toBeGreaterThan(1000);
      let bad = 0;
      for (const { n: used, mid } of sides.values()) if (used === 1) for (const up of [-0.01, 0, 0.01]) if (corners.has(key(mid[0], mid[1] + up, mid[2]))) {
        bad++;
        break;
      }
      expect(bad, biome).toBe(0);
    }
  });
});

describe('the mouth of a cave', () => {
  const caves = [['dunes', 'nave', 71], ['dunes', 'catacombs', 75]] as const;
  it('shows stone and never the open back of a stone to who looks out of it', () => {
    for (const [biome, from, seed] of caves) {
      const p = dig({ biome, from, tier: 6, seed });
      const q = passingsOf(p).find((e) => e.kind === 'cave')!;
      expect(q, biome).toBeDefined();
      const masses = drain(cut(p, 2));
      const o = [q.x - q.nx * 6, 0, q.z - q.nz * 6] as [number, number, number];
      o[1] = floorAt(p, o[0], o[2]) + 1.7;
      // How far it is to stone that is seen, and to the nearest back of one: that is not drawn, one looks through it.
      const rays: { d: [number, number, number]; far: number; back: number }[] = [];
      for (let a = -0.6; a <= 0.6; a += 0.03) for (let up = 0.12; up < 0.7; up += 0.03) rays.push({ d: [q.nx - q.nz * a, up, q.nz + q.nx * a], far: Infinity, back: Infinity });
      for (const m of masses.all.values()) for (let t = 0; t < m.m; t += 3) {
        const [i, j, k] = [m.idx[t]! * 3, m.idx[t + 1]! * 3, m.idx[t + 2]! * 3];
        const P = m.pos;
        if (Math.abs(P[i]! - q.x) + Math.abs(P[i + 2]! - q.z) > 24) continue;
        const e1 = [P[j]! - P[i]!, P[j + 1]! - P[i + 1]!, P[j + 2]! - P[i + 2]!] as const;
        const e2 = [P[k]! - P[i]!, P[k + 1]! - P[i + 1]!, P[k + 2]! - P[i + 2]!] as const;
        const s = [o[0] - P[i]!, o[1] - P[i + 1]!, o[2] - P[i + 2]!] as const;
        const Q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]] as const;
        for (const r of rays) {
          const { d } = r;
          const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]] as const;
          const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
          if (Math.abs(det) < 1e-9) continue;
          const u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det;
          const v = (d[0] * Q[0] + d[1] * Q[1] + d[2] * Q[2]) / det;
          const far = (e2[0] * Q[0] + e2[1] * Q[1] + e2[2] * Q[2]) / det;
          if (u < 0 || v < 0 || u + v > 1 || far < 0.05) continue;
          if (det < 0) r.back = Math.min(r.back, far);
          else r.far = Math.min(r.far, far);
        }
      }
      const seen = rays.filter((r) => Math.min(r.far, r.back) < 14);
      expect(seen.length, biome).toBeGreaterThan(100);
      expect(seen.filter((r) => r.far > r.back + 1.5).length / seen.length, `${biome} ${from}`).toBeLessThan(0.004);
    }
  });
  it('has no step in the ground where the two lands meet', () => {
    for (const [biome, from, seed] of caves) {
      const p = dig({ biome, from, tier: 6, seed });
      const q = passingsOf(p).find((e) => e.kind === 'cave')!;
      const masses = new Masses();
      drain(ground({ p, r: reliefOf(p), masses, fine: 2, craft: craftOf(p) }));
      for (const zone of [0, 1]) {
        const at = new Map<string, number[]>();
        for (const m of masses.all.values()) if (m.zone === zone) for (let i = 0; i < m.n * 3; i += 3) {
          const [x, y, z] = [m.pos[i]!, m.pos[i + 1]!, m.pos[i + 2]!];
          if (Math.abs((x - q.x) * q.nx + (z - q.z) * q.nz) > 0.01 || Math.abs((x - q.x) * q.nz - (z - q.z) * q.nx) > q.wide / 2 - 1.5) continue;
          const key = `${x.toFixed(2)} ${z.toFixed(2)}`;
          at.set(key, [...(at.get(key) ?? []), y]);
        }
        const steps = [...at.values()].filter((l) => l.length > 1).map((l) => Math.max(...l) - Math.min(...l));
        expect(steps.length, `${biome} ${zone}`).toBeGreaterThan(5);
        expect(Math.max(...steps), `${biome} ${zone}`).toBeLessThan(0.02);
      }
    }
  });
});

describe('the dark behind walls, with galleries', () => {
  it('lies on no gallery of the hall one stands in, and from up there not on the ground below', () => {
    let seen = 0;
    for (const biome of ['crypts', 'nave', 'foundry', 'catacombs', 'citadel'] as const) {
      const p = dig({ biome, tier: 6, seed: 77 });
      const s = new Sight();
      for (let c = p.w; c < p.kind.length - p.w; c++) for (const n of [c + 1, c + p.w]) {
        if (p.kind[c] !== FLOOR || p.kind[n] !== FLOOR || p.room[c]! < 0 || p.room[c] !== p.room[n] || Math.abs(p.level[c]! - p.level[n]!) < 2) continue;
        const at = (q: number): [number, number] => [((q % p.w) + 0.5) * CELL, (Math.floor(q / p.w) + 0.5) * CELL];
        for (const [from, to] of [[c, n], [n, c]] as const) {
          const [x, z] = at(from);
          s.look(p, x, z, 9);
          expect(s.at(...at(to)), `${biome} ${at(from).join(' ')} to ${at(to).join(' ')}`).toBeGreaterThan(0.9);
        }
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(20);
  });
});

describe('cutting the stone', () => {
  it('stops often enough: nearly every piece of the work is far shorter than a bite', () => {
    const pieces: number[] = [];
    for (const [biome, from] of [['crypts', 'citadel'], ['citadel', 'pinewood']] as const) {
      const work = cut(dig({ biome, from, tier: 6, seed: 5 }), 3);
      for (;;) {
        const t = performance.now();
        const n = work.next();
        pieces.push(performance.now() - t);
        if (n.done) break;
      }
    }
    pieces.sort((a, b) => a - b);
    expect(pieces.length).toBeGreaterThan(400);
    // One in a hundred may be caught by whatever else the machine does.
    expect(pieces[Math.floor(pieces.length * 0.98)]!).toBeLessThan(BITE * PACE);
  });
});

describe('the front of a house', () => {
  it('has sides to every window and door on every machine: nobody looks past them into the sky', () => {
    let least = 0;
    for (const fine of [0, 1, 2] as const) {
      const g = front(fine);
      const [P, I] = [g.getAttribute('position'), g.index];
      const count = I ? I.count : P.count;
      const at = (n: number): number => (I ? I.getX(n) : n);
      // What lies as deep as the back of a hole, and what goes from the face of the wall down to there.
      let [backs, sides] = [0, 0];
      for (let t = 0; t < count; t += 3) {
        const z = [0, 1, 2].map((e) => P.getZ(at(t + e)));
        const y = [0, 1, 2].map((e) => P.getY(at(t + e)));
        const [lo, hi] = [Math.min(...z), Math.max(...z)];
        if (Math.max(...y) > 5.5) continue;
        if (hi < -0.19 && hi - lo < 1e-4) backs++;
        else if (lo < -0.19 && Math.abs(hi) < 1e-4) sides++;
      }
      expect(backs, `${fine}`).toBeGreaterThan(20);
      // Two at the left, two at the right, two above, for two of the back. Finer ones have hinges and shutters back there as well.
      if (!fine) least = backs * 3;
      expect(sides, `${fine}`).toBeGreaterThanOrEqual(least);
      g.dispose();
    }
  });
});
