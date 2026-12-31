import { describe, expect, it } from 'vitest';
import { drain } from '../rendering/slices';
import { cut } from '../stage/relief';
import { outside } from '../stage/relief/beyond';
import { archOf, face, frameOf, SPRING } from '../stage/relief/fronts';
import { gates } from '../stage/relief/gates';
import { pits } from '../stage/relief/crags';
import { ground } from '../stage/relief/ground';
import { Masses } from '../stage/relief/mass';
import { ruins } from '../stage/relief/ruins';
import { along, runsOf, spot } from '../stage/relief/run';
import { ledges } from '../stage/relief/steps';
import { vaults } from '../stage/relief/vault';
import { bare, masonry, NICHE, rimOf, walls } from '../stage/relief/walls';
import { LAVA, ABYSS } from '../stage/glsl-lava';
import { WATER } from '../stage/glsl-water';
import { brimOf, liquidOf } from '../stage/liquid';
import { build, EACH } from '../stage/build';
import { cutAfar } from '../stage/relief/afar';
import { HOUSE, Rims } from '../stage/rims';
import { orderOf } from '../maps/passage';
import { AROUND, bankAt, beyondAt, beyondOf, breachAt, covered, mouthsOf } from '../world/beyond';
import { BiomeRegistry } from '../world/biomes/registry';
import { dig } from '../world/dig';
import { cellAt, floorAt, kindAt, liftAt, pitAt, wallAt } from '../world/ground';
import { gridHeight } from '../world/outline';
import { BIOMES, CELL, DX, DZ, FLOOR, PIT, RAMP, RISE, type Place } from '../world/plan';
import { CAP, laid, reliefOf } from '../world/reliefCraft';
import { planted } from '../world/thicket';
import { WorldChunkStreamer } from '../world/streamer';
import { openingOf, passingsOf } from '../world/transitions';
import { craftOf, ease, Steps } from '../stage/relief/site';
import { hills, luck } from '../world/chance';

type V3 = [number, number, number];
/** All stones of a place, and whether a look from one point to another meets one of them, from whichever side. */
class Stones {
  private readonly cells = new Map<number, number[]>();
  private readonly tris: number[] = [];
  constructor(all: Masses) {
    for (const m of all.all.values()) for (let t = 0; t < m.m; t += 3) {
      const [a, b, c] = [m.idx[t]! * 3, m.idx[t + 1]! * 3, m.idx[t + 2]! * 3];
      const n = this.tris.length;
      for (const o of [a, b, c]) this.tris.push(m.pos[o]!, m.pos[o + 1]!, m.pos[o + 2]!);
      const q = this.tris;
      const [x0, x1] = [Math.min(q[n]!, q[n + 3]!, q[n + 6]!), Math.max(q[n]!, q[n + 3]!, q[n + 6]!)];
      const [z0, z1] = [Math.min(q[n + 2]!, q[n + 5]!, q[n + 8]!), Math.max(q[n + 2]!, q[n + 5]!, q[n + 8]!)];
      for (let k = Math.floor(z0); k <= Math.floor(z1); k++) for (let i = Math.floor(x0); i <= Math.floor(x1); i++) {
        const key = (i + 512) * 4096 + k + 512;
        const l = this.cells.get(key);
        if (l) l.push(n);
        else this.cells.set(key, [n]);
      }
    }
  }
  meets(a: V3, b: V3): boolean {
    return this.first(a, b, true) < 1;
  }
  /** Where on the way from one point to another the first stone is, 0 to 1, and 1 where there is none. `any`: one of them will do. */
  first(a: V3, b: V3, any = false): number {
    let least = 1;
    const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const steps = Math.ceil(Math.hypot(d[0], d[2]) / 0.3) + 1;
    const seen = new Set<number>();
    const look = (i: number, k: number): boolean => {
      const key = (i + 512) * 4096 + k + 512;
      if (seen.has(key)) return false;
      seen.add(key);
      for (const n of this.cells.get(key) ?? []) {
        const t = this.hit(n, a, d);
        if (t < least) least = t;
        if (any && t < 1) return true;
      }
      return false;
    };
    let [i, k] = [Math.floor(a[0]), Math.floor(a[2])];
    for (let s = 0; s <= steps; s++) {
      const [e, f] = [Math.floor(a[0] + (d[0] * s) / steps), Math.floor(a[2] + (d[2] * s) / steps)];
      // From one square into the one aslant of it a look goes through one of the two between them.
      if (look(e, f) || (e !== i && f !== k && (look(e, k) || look(i, f)))) return least;
      [i, k] = [e, f];
    }
    return least;
  }
  private hit(n: number, a: V3, d: V3): number {
    const q = this.tris;
    const [ux, uy, uz] = [q[n + 3]! - q[n]!, q[n + 4]! - q[n + 1]!, q[n + 5]! - q[n + 2]!];
    const [vx, vy, vz] = [q[n + 6]! - q[n]!, q[n + 7]! - q[n + 1]!, q[n + 8]! - q[n + 2]!];
    const [px, py, pz] = [d[1] * vz - d[2] * vy, d[2] * vx - d[0] * vz, d[0] * vy - d[1] * vx];
    const det = ux * px + uy * py + uz * pz;
    if (Math.abs(det) < 1e-12) return 1;
    const [tx, ty, tz] = [a[0] - q[n]!, a[1] - q[n + 1]!, a[2] - q[n + 2]!];
    const u = (tx * px + ty * py + tz * pz) / det;
    if (u < -1e-4 || u > 1.0001) return 1;
    const [rx, ry, rz] = [ty * uz - tz * uy, tz * ux - tx * uz, tx * uy - ty * ux];
    const v = (d[0] * rx + d[1] * ry + d[2] * rz) / det;
    if (v < -1e-4 || u + v > 1.0001) return 1;
    const t = (vx * rx + vy * ry + vz * rz) / det;
    return t > 0 && t < 1 ? t : 1;
  }
}

const lands = BIOMES.map((biome, n) => dig({ biome, tier: 3, seed: 40 + n }));
const made = new Map<Place, Stones>();
const stonesOf = (p: Place): Stones => {
  let s = made.get(p);
  if (!s) made.set(p, (s = new Stones(drain(cut(p, 2)))));
  return s;
};
const landOf = (p: Place, c: number) => BiomeRegistry[p.zone[c] && p.from ? p.from : p.biome];

describe('a place without holes', () => {
  it('has stone between the last step of a flight and the floor above it', () => {
    for (const p of lands) {
      const s = stonesOf(p);
      let [all, open, where] = [0, 0, ''];
      for (let c = 0; c < p.kind.length; c++) {
        if (p.kind[c] !== RAMP) continue;
        const dir = p.dir[c]!;
        const [i, k, ux, uz] = [c % p.w, Math.floor(c / p.w), DX[dir]!, DZ[dir]!];
        const n = (k + uz) * p.w + i + ux;
        if (p.kind[n] !== FLOOR) continue;
        for (let t = -1.7; t <= 1.7; t += 0.31) {
          // A point on the edge between the two.
          const [x, z] = [(i + 0.5) * CELL + (ux * CELL) / 2 + uz * t, (k + 0.5) * CELL + (uz * CELL) / 2 + ux * t];
          if (wallAt(p, x, z) < 0.5 || cellAt(p, x + ux * 0.1, z + uz * 0.1) !== n) continue;
          const y = gridHeight(p, n, x + ux * 0.05, z + uz * 0.05) + liftAt(p, x, z);
          for (const down of [0.012, 0.024, 0.036, 0.048, 0.06]) {
            all++;
            // From the flight nearly level at the edge, and on below the floor.
            const [A, B] = [[x - ux * 1.5, y - down + 0.07, z - uz * 1.5], [x + ux * 3.4, y - down - 0.159, z + uz * 3.4]] as [V3, V3];
            if (s.meets(A, B)) continue;
            open++;
            where ||= `${x.toFixed(1)} ${y.toFixed(1)} ${z.toFixed(1)}`;
          }
        }
      }
      expect(open, `${p.biome} ${p.seed}: ${open} of ${all}, first at ${where}`).toBe(0);
    }
  });
  it('lets nobody look into the void at the foot of a rock', () => {
    for (const p of lands) {
      const s = stonesOf(p);
      const y = { p, r: reliefOf(p), masses: undefined as never, fine: 2 as const, craft: craftOf(p) };
      let [all, open, where] = [0, 0, ''];
      for (const l of y.r.lines) {
        if (l.kind === 'pit') continue;
        for (const run of runsOf(p, l, l.kind === 'step', 1)) {
          if (l.kind === 'wall' ? run.pit || !bare(p, run) || rimOf(p, run) === 'none' : !run.rock) continue;
          for (let e = 0.3; e < run.long - 0.3; e += 0.47) {
            const q = { ...along(run, e) };
            const c = l.kind === 'wall' ? run.cell[q.j]! : run.low[q.j]!;
            if (c < 0 || p.kind[c] === PIT) continue;
            const [x, z] = [q.x + q.nx * 0.2, q.z + q.nz * 0.2];
            const f = gridHeight(p, c, x, z) + liftAt(p, x, z);
            if (!Number.isFinite(f)) continue;
            for (const back of [0.5, 0.7, 0.9]) {
              all++;
              const [A, B] = [[q.x + q.nx * 0.8, f + 1.9, q.z + q.nz * 0.8], [q.x - q.nx * back, f - 0.05, q.z - q.nz * back]] as [V3, V3];
              // On to a metre and a half below the ground.
              const on = 1 + 1.5 / 1.95;
              if (s.meets(A, [A[0] + (B[0] - A[0]) * on, A[1] + (B[1] - A[1]) * on, A[2] + (B[2] - A[2]) * on])) continue;
              open++;
              where ||= `${q.x.toFixed(1)} ${f.toFixed(1)} ${q.z.toFixed(1)} (${l.kind})`;
            }
          }
        }
      }
      spot.j = 0;
      expect(open, `${p.biome} ${p.seed}: ${open} of ${all}, first at ${where}`).toBe(0);
    }
  });
  /** Every so many metres along the walls or terraces of a place: the point, the way out of the stone, and the cell in front of it. */
  function* spots(p: Place, kind: 'wall' | 'step', step: number) {
    for (const l of reliefOf(p).lines) {
      if (l.kind !== kind) continue;
      for (const run of runsOf(p, l, kind === 'step', 1)) for (let e = 0.3; e < run.long - 0.3; e += step) {
        const { x, z, nx, nz, j } = along(run, e);
        yield { x, z, nx, nz, run, cell: run.cell[j]!, low: run.low[j]! };
      }
    }
    spot.j = 0;
  }
  it('has the walls go on down where the rim of a pit comes close to them', () => {
    let [all, open, where] = [0, 0, ''];
    for (const p of lands) {
      const s = stonesOf(p);
      for (const q of spots(p, 'wall', 0.43)) {
        if (q.run.pit || rimOf(p, q.run) === 'none') continue;
        const [x, z] = [q.x + q.nx * 0.15, q.z + q.nz * 0.15];
        if (!(pitAt(p, x, z) < -0.05)) continue;
        const y = gridHeight(p, q.cell, x, z);
        for (const down of [0.6, 1.4]) {
          all++;
          if (s.meets([x, y - down, z], [q.x - q.nx * 1.4, y - down, q.z - q.nz * 1.4])) continue;
          open++;
          where ||= `${p.biome} ${x.toFixed(1)} ${y.toFixed(1)} ${z.toFixed(1)}`;
        }
      }
    }
    expect(all).toBeGreaterThan(0);
    // One look may go right through the joint of a corner.
    expect(open / all, `${open} of ${all}, first at ${where}`).toBeLessThan(0.01);
  });
  it('has a plinth under every house, down below the ground before it', () => {
    let [all, open, where] = [0, 0, ''];
    for (const p of lands) {
      const s = stonesOf(p);
      for (const q of spots(p, 'wall', 0.9)) {
        if (q.run.pit || rimOf(p, q.run) !== 'none' || landOf(p, q.cell).rim !== 'houses') continue;
        const g = gridHeight(p, q.cell, q.x + q.nx * 0.1, q.z + q.nz * 0.1) + liftAt(p, q.x + q.nx * 0.1, q.z + q.nz * 0.1);
        if (!Number.isFinite(g)) continue;
        for (const y of [g - 0.12, Math.max(g - 0.12, p.level[q.cell]! * RISE - 0.01)]) {
          all++;
          if (s.meets([q.x + q.nx * 0.2, y, q.z + q.nz * 0.2], [q.x - q.nx * 0.3, y, q.z - q.nz * 0.3])) continue;
          open++;
          where ||= `${p.biome} ${q.x.toFixed(1)} ${g.toFixed(1)} ${q.z.toFixed(1)}`;
        }
      }
    }
    expect(all).toBeGreaterThan(200);
    expect(open, `${open} of ${all}, first at ${where}`).toBe(0);
  });
  it('lets the rock beside a flight climb with it, and tears no holes into its edge', () => {
    let [all, open, high, where, stuck] = [0, 0, 0, '', ''];
    for (const p of lands) {
      const s = stonesOf(p);
      for (const q of spots(p, 'step', 0.37)) {
        if (!q.run.rock || p.kind[q.cell] !== RAMP) continue;
        for (const back of [0.15, 0.35, 0.6]) {
          const [x, z] = [q.x - q.nx * back, q.z - q.nz * back];
          if (cellAt(p, x, z) !== q.cell || wallAt(p, x, z) < 0.7) continue;
          const y = gridHeight(p, q.cell, x, z) + liftAt(p, x, z);
          all++;
          if (!s.meets([x, y + 0.6, z], [x + 0.001, y - 0.24, z])) {
            open++;
            where ||= `${p.biome} ${x.toFixed(1)} ${y.toFixed(1)} ${z.toFixed(1)}`;
          }
          if (s.meets([x, y + 0.6, z], [x + 0.001, y + 0.26, z])) {
            high++;
            stuck ||= `${p.biome} ${x.toFixed(1)} ${y.toFixed(1)} ${z.toFixed(1)}`;
          }
        }
      }
    }
    expect(all).toBeGreaterThan(100);
    expect(open / all, `${open} of ${all}, first at ${where}`).toBeLessThan(0.005);
    expect(high / all, `${high} of ${all} stick out, first at ${stuck}`).toBeLessThan(0.02);
  });
  it('has ground behind the bank beside a way, and no ditch', () => {
    let [all, open, where] = [0, 0, ''];
    for (const p of lands) {
      const s = stonesOf(p);
      for (const q of spots(p, 'wall', 0.61)) {
        if (q.run.pit || rimOf(p, q.run) !== 'bank') continue;
        const top = gridHeight(p, q.cell, q.x + q.nx * 0.1, q.z + q.nz * 0.1) + liftAt(p, q.x + q.nx * 0.3, q.z + q.nz * 0.3) + bankAt(q.x - q.nx * 0.6, q.z - q.nz * 0.6);
        if (!Number.isFinite(top)) continue;
        for (const back of [0.5, 0.8, 1.1, 1.4, 1.7]) {
          const [x, z] = [q.x - q.nx * back, q.z - q.nz * back];
          if (cellAt(p, x, z) >= 0 || wallAt(p, x, z) > -0.5) continue;
          all++;
          // The land may fall away behind it: then the bank does so as well.
          const land = beyondAt(p, x, z);
          if (s.meets([x, top + 2.5, z], [x + 0.001, Math.min(top, land === land ? land : top) - 0.6, z])) continue;
          open++;
          where ||= `${p.biome} ${x.toFixed(1)} ${top.toFixed(1)} ${z.toFixed(1)}`;
        }
      }
    }
    expect(all).toBeGreaterThan(200);
    expect(open / all, `${open} of ${all}, first at ${where}`).toBeLessThan(0.005);
  });
  it('lets nothing hang into the arch of a gate: no stone and nothing of what is behind the stones', () => {
    let [gates_, all, shut, where] = [0, 0, 0, ''];
    const roads = (['foundry', 'nave', 'citadel', 'canals', 'coast'] as const).map((b) => dig(orderOf(new WorldChunkStreamer(77, b).leg(0), 1)));
    for (const p of [...roads, ...lands]) {
      const y = { p, r: reliefOf(p), masses: new Masses(), fine: 2 as const, craft: craftOf(p) };
      drain(gates(y, 1));
      const s = new Stones(y.masses);
      const ends = passingsOf(p).flatMap((q) => q.ends.filter((e) => e.airy).map((e) => ({ x: q.x + q.nx * (e.zone ? -1 : 1) * e.long, z: q.z + q.nz * (e.zone ? -1 : 1) * e.long, kind: q.kind === 'portal' ? (BiomeRegistry[e.land].kin === 'city' ? 'gatehouse' : 'cave') : q.kind })));
      for (const g of mouthsOf(p)) {
        const kind = ends.find((e) => Math.abs(e.x - g.x) + Math.abs(e.z - g.z) < g.wide / 2 + 3)?.kind ?? openingOf(p, g.cell);
        if (kind === 'cave' || kind === 'roots') continue;
        gates_++;
        const f = frameOf(y, g, () => 1);
        const arch = archOf(f.mid, f.half, g.y + SPRING, g.top + 0.75 - g.y - SPRING);
        for (let a = f.left + 0.15; a < f.right - 0.1; a += 0.13) for (let h = g.y + SPRING + 0.5; h < arch(a) - 0.55; h += 0.17) {
          all++;
          if (!s.meets([f.X(a, 1.2), h, f.Z(a, 1.2)], [f.X(a, -0.75) + 0.001, h + 0.001, f.Z(a, -0.75) + 0.001])) continue;
          shut++;
          where ||= `${p.biome} ${p.from} ${kind} ${f.X(a, 0.4).toFixed(1)} ${h.toFixed(1)} ${f.Z(a, 0.4).toFixed(1)}, ${(a - f.mid).toFixed(2)} of ${f.half.toFixed(2)}`;
        }
      }
    }
    expect(gates_).toBeGreaterThan(4);
    expect(all).toBeGreaterThan(1000);
    expect(shut, `${shut} of ${all} in ${gates_} gates, first at ${where}`).toBe(0);
  });
  it('cuts masonry along an arch, with all that is behind it', () => {
    const p = lands.find((q) => q.biome === 'foundry')!;
    const g = mouthsOf(lands.find((q) => mouthsOf(q).length)!)[0] ?? { x: 40, z: 40, nx: 1, nz: 0, wide: 8, y: 0, top: 6, cell: 0 };
    for (const fine of [1, 2] as const) for (const half of [2.4, 4.3]) {
      const y = { p, r: reliefOf(p), masses: new Masses(), fine, craft: craftOf(p) };
      const f = { ...frameOf(y, { ...g, x: 40, z: 40, nx: 1, nz: 0 }, () => 1), X: (_: number, b: number) => 40 + b, Z: (a: number) => 40 - a };
      const arch = archOf(0, half, 3, half + 0.4);
      const lo = (s: number): number => (Math.abs(s - half - 1) < half ? arch(s - half - 1) : 0);
      drain(masonry(y, face(f, 0, -half - 1, 0, half + 1, 0), { lo, hi: () => half + 6, steps: f.steps, long: f.craft.stone, craft: f.craft, stands: false }));
      let [deepest, where] = [0, ''];
      for (const m of y.masses.all.values()) for (let t = 0; t < m.m; t += 3) {
        const [a, b, c] = [m.idx[t]! * 3, m.idx[t + 1]! * 3, m.idx[t + 2]! * 3];
        for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8 - i; j++) {
          const [q, h] = [2, 1].map((e) => (m.pos[a + e]! * i + m.pos[b + e]! * j + m.pos[c + e]! * (8 - i - j)) / 8) as [number, number];
          // Metres to the arch, from inside of it.
          let over = Math.abs(40 - q) < half ? arch(40 - q) - h : 0;
          for (let n = -60; over > 0.2 && n <= 60; n++) over = Math.min(over, Math.hypot(40 - q - (n / 60) * half, h - arch((n / 60) * half)), half - Math.abs(40 - q));
          if (over > deepest) [deepest, where] = [over, `${(40 - q).toFixed(2)} ${h.toFixed(2)}`];
        }
      }
      expect(deepest, `an arch of ${half}, ${fine}: at ${where}`).toBeLessThan(0.24);
    }
  });
  it('closes every hall and tunnel above its walls, in the corners between them too', () => {
    const road = BIOMES.filter((b) => !BiomeRegistry[b].open).map((b) => dig(orderOf(new WorldChunkStreamer(77, b).leg(0), 1)));
    const lost: string[] = [];
    for (const place of [...lands, ...road]) {
      const s = stonesOf(place);
      // With what lies behind the secret walls.
      const p = laid(place);
      let [all, out, where] = [0, 0, ''];
      for (const l of reliefOf(p).lines) {
        if (l.kind !== 'wall') continue;
        for (const run of runsOf(p, l, false, 1)) for (let e = 0.1; e < run.long; e += 0.3) {
          const m = { ...along(run, e) };
          const c = run.cell[m.j]!;
          if (!covered(p, c)) continue;
          for (const [away, over] of [[0.4, 0.001], [1.1, -1.2], [2.4, -2.2]] as const) {
            const [x, z] = [m.x + m.nx * away, m.z + m.nz * away];
            const o = cellAt(p, x, z);
            // Nor through the holes that are meant to be there.
            if (o < 0 || !covered(p, o) || (p.breaches.length && breachAt(p, x, z) < 3)) continue;
            const y = gridHeight(p, o, x, z) + 1.6;
            for (const side of over < 0 ? [-1.6, -0.8, 0, 0.8, 1.6] : [0]) {
              const [dx, dz] = [m.nx * over - m.nz * side, m.nz * over + m.nx * side];
              // Out through the mouth of a tunnel everybody may look.
              let free = false;
              for (let t = 0; t < p.high[c]! + 2 - y && !free; t += 0.5) for (const [a, b] of [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]] as const) {
                const n = cellAt(p, x + (dx * t) / 3 + a, z + (dz * t) / 3 + b);
                free ||= n >= 0 && !covered(p, n);
              }
              if (free) continue;
              all++;
              if (s.meets([x, y, z], [x + dx * 8, y + 24, z + dz * 8])) continue;
              out++;
              where ||= `${x.toFixed(1)} ${y.toFixed(1)} ${z.toFixed(1)} to ${dx.toFixed(2)} ${dz.toFixed(2)}`;
            }
          }
        }
      }
      spot.j = 0;
      if (out) lost.push(`${p.biome} ${p.seed}: ${out} of ${all}, first at ${where}`);
    }
    expect(lost).toEqual([]);
  });
  it('shows stones and not what is behind them where the upper edge of a wall is broken', () => {
    const p = lands[0]!;
    let [seen, dark] = [0, 0];
    // The stones of a wall, and the long ones over it in a hall.
    for (const [stretch, deep] of [[1, 0], [1.7, 0.05]] as const) for (let seed = 0; seed < 12; seed++) {
      const masses = new Masses();
      const craft = craftOf(p)(0);
      const long = [craft.stone[stretch > 1 ? 1 : 0] * (stretch > 1 ? 0.9 : 1), craft.stone[1] * stretch] as const;
      const top = (s: number): number => 3 + 0.52 * Math.round(ease(0.28, 0.72, hills(s * 0.55 + seed * 7, 3, 651) * 0.7 + luck(Math.floor(s * 1.15 + 40), seed, 652) * 0.3) * 5);
      spot.j = 0;
      const run = face({ X: (a) => a, Z: (_, b) => b, next: () => seed + 1 }, 0, 0, 0, 7, 0);
      drain(masonry({ p, r: reliefOf(p), masses, fine: 2, craft: craftOf(p) }, run, { lo: () => 0, hi: top, steps: new Steps(-4, 12, craft.course[0], craft.course[1], seed), long, craft, back: deep, stands: false }));
      // From straight ahead: what comes first at every few centimetres.
      const [w, h, by] = [140, 130, 0.05];
      const near = new Float32Array(w * h).fill(-Infinity);
      const back = new Uint8Array(w * h);
      for (const m of masses.all.values()) for (let t = 0; t < m.m; t += 3) {
        const [a, b, c] = [m.idx[t]! * 3, m.idx[t + 1]! * 3, m.idx[t + 2]! * 3];
        const q = m.pos;
        const area = (q[b]! - q[a]!) * (q[c + 1]! - q[a + 1]!) - (q[c]! - q[a]!) * (q[b + 1]! - q[a + 1]!);
        if (Math.abs(area) < 1e-7) continue;
        const [x0, x1] = [Math.min(q[a]!, q[b]!, q[c]!), Math.max(q[a]!, q[b]!, q[c]!)];
        const [y0, y1] = [Math.min(q[a + 1]!, q[b + 1]!, q[c + 1]!), Math.max(q[a + 1]!, q[b + 1]!, q[c + 1]!)];
        for (let k = Math.max(0, Math.ceil(y0 / by)); k < h && k * by <= y1; k++) for (let i = Math.max(0, Math.ceil(x0 / by)); i < w && i * by <= x1; i++) {
          const [x, y] = [i * by, k * by];
          const v = ((x - q[a]!) * (q[c + 1]! - q[a + 1]!) - (q[c]! - q[a]!) * (y - q[a + 1]!)) / area;
          const u = ((q[b]! - q[a]!) * (y - q[a + 1]!) - (x - q[a]!) * (q[b + 1]! - q[a + 1]!)) / area;
          if (v < 0 || u < 0 || v + u > 1) continue;
          const z = q[a + 2]! + v * (q[b + 2]! - q[a + 2]!) + u * (q[c + 2]! - q[a + 2]!);
          if (z <= near[k * w + i]!) continue;
          near[k * w + i] = z;
          back[k * w + i] = m.mix[(a / 3) * 4]! < 128 ? 1 : 0;
        }
      }
      // A joint is narrow. A patch a quarter of a metre wide and high is not one.
      for (let k = 2; k < h - 2; k++) for (let i = 2; i < w - 2; i++) {
        if (near[k * w + i] === -Infinity) continue;
        seen++;
        let all = true;
        for (let e = -2; e <= 2; e++) for (let o = -2; o <= 2; o++) all &&= !!back[(k + e) * w + i + o];
        if (all) dark++;
      }
    }
    expect(seen).toBeGreaterThan(1e5);
    expect(dark).toBe(0);
  });
  it('turns no stone inside out: every open face looks where its light comes from', () => {
    for (const land of ['canals', 'jungle', 'dunes', 'crypts'] as const) {
      const p = laid(dig(orderOf(new WorldChunkStreamer(77, land).leg(0), 1)));
      for (const [name, make] of [['ground', ground], ['walls', walls], ['ledges', ledges], ['vaults', vaults], ['ruins', ruins], ['gates', gates], ['outside', outside]] as const) {
        const masses = new Masses();
        drain(make({ p, r: reliefOf(p), masses, fine: 2, craft: craftOf(p) }, 1));
        let [all, turned, most, first] = [0, 0, 0, ''];
        for (const { idx, m, mix, nor, pos } of masses.all.values()) for (let t = 0; t < m; t += 3) {
          const [a, b, c] = [idx[t]!, idx[t + 1]!, idx[t + 2]!];
          // Deep in a crack it is dark either way.
          if (Math.max(mix[a * 4]!, mix[b * 4]!, mix[c * 4]!) < 90) continue;
          const [e, f, g] = [0, 1, 2].map((n) => pos[b * 3 + n]! - pos[a * 3 + n]!) as [number, number, number];
          const [h, i, j] = [0, 1, 2].map((n) => pos[c * 3 + n]! - pos[a * 3 + n]!) as [number, number, number];
          const way = [f * j - g * i, g * h - e * j, e * i - f * h];
          const [area, long] = [Math.hypot(...way), Math.hypot(...[0, 1, 2].map((n) => nor[a * 4 + n]! + nor[b * 4 + n]! + nor[c * 4 + n]!))];
          all += area;
          if (way.reduce((q, w, n) => q + w * (nor[a * 4 + n]! + nor[b * 4 + n]! + nor[c * 4 + n]!), 0) > -0.3 * area * long) continue;
          turned += area;
          if (area > most) [most, first] = [area, [a, b, c].map((n) => [...pos.subarray(n * 3, n * 3 + 3)].map((w) => w.toFixed(1)).join(' ')).join(', ')];
        }
        expect(turned / Math.max(1, all), `${land} ${name}: ${turned.toFixed(1)} of ${all.toFixed(0)}, the largest at ${first}`).toBeLessThan(0.0004);
      }
    }
  });
  it('leaves no slit and no open side on the old walls above the way', () => {
    let walls = 0;
    const bad: string[] = [];
    for (const land of ['dunes', 'jungle', 'coast', 'pinewood'] as const) for (const fine of [2, 1] as const) {
      const p = laid(dig(orderOf(new WorldChunkStreamer(77, land).leg(0), 1)));
      const masses = new Masses();
      drain(ruins({ p, r: reliefOf(p), masses, fine, craft: craftOf(p) }, 1));
      // One wall after the other: what lies in neighbouring square metres belongs together.
      const at = new Map<string, number[][]>();
      for (const m of masses.all.values()) for (let t = 0; t < m.m; t += 3) {
        const q = [0, 1, 2].flatMap((n) => [...m.pos.subarray(m.idx[t + n]! * 3, m.idx[t + n]! * 3 + 3)]);
        const key = `${Math.floor((q[0]! + q[3]! + q[6]!) / 3)} ${Math.floor((q[2]! + q[5]! + q[8]!) / 3)}`;
        at.set(key, [...(at.get(key) ?? []), q]);
      }
      while (at.size) {
        const tris: number[][] = [];
        for (const todo = [at.keys().next().value!]; todo.length; ) {
          const key = todo.pop()!;
          const [i, k] = key.split(' ').map(Number) as [number, number];
          tris.push(...(at.get(key) ?? []));
          if (at.delete(key)) for (let o = -2; o <= 2; o++) for (let e = -2; e <= 2; e++) if (at.has(`${i + e} ${k + o}`)) todo.push(`${i + e} ${k + o}`);
        }
        walls++;
        // Turned so that it is looked at from straight ahead: aslant even its gate would be a slit.
        const mid = [0, 2].map((n) => tris.reduce((q, t) => q + t[n]! + t[n + 3]! + t[n + 6]!, 0) / tris.length / 3) as [number, number];
        let [xx, xz, zz] = [0, 0, 0];
        for (const t of tris) for (const n of [0, 3, 6]) [xx, xz, zz] = [xx + (t[n]! - mid[0]) ** 2, xz + (t[n]! - mid[0]) * (t[n + 2]! - mid[1]), zz + (t[n + 2]! - mid[1]) ** 2];
        const turn = Math.atan2(2 * xz, xx - zz) / 2;
        const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
        for (const t of tris) for (const n of [0, 3, 6]) [t[n], t[n + 2]] = [(t[n]! - mid[0]) * cos + (t[n + 2]! - mid[1]) * sin, (t[n + 2]! - mid[1]) * cos - (t[n]! - mid[0]) * sin];
        const foot = Math.min(...tris.flatMap((t) => [t[1]!, t[4]!, t[7]!])) + 0.5;
        for (const [look, a, b, c, to] of [['its face', 0, 1, 2, 1], ['its back', 0, 1, 2, -1], ['one end', 2, 1, 0, 1], ['the other end', 2, 1, 0, -1], ['above', 0, 2, 1, 1]] as const) {
          const by = 0.03;
          const [a0, a1, b0, b1] = [Math.min(...tris.map((t) => t[a]!)), Math.max(...tris.map((t) => t[a]!)) + 1.5, look === 'above' ? Math.min(...tris.map((t) => t[b]!)) : foot, Math.max(...tris.map((t) => t[b]!)) + 1.5];
          const [w, h] = [Math.ceil((a1 - a0) / by), Math.ceil((b1 - b0) / by)];
          const near = new Float32Array(w * h).fill(-Infinity);
          const back = new Uint8Array(w * h);
          for (const t of tris) {
            const [ua, ub, va, vb] = [t[3 + a]! - t[a]!, t[3 + b]! - t[b]!, t[6 + a]! - t[a]!, t[6 + b]! - t[b]!];
            const area = ua * vb - va * ub;
            if (Math.abs(area) < 1e-7) continue;
            // Which way it looks along the third axis.
            const [e, g] = [[t[3]! - t[0]!, t[4]! - t[1]!, t[5]! - t[2]!], [t[6]! - t[0]!, t[7]! - t[1]!, t[8]! - t[2]!]] as [number[], number[]];
            const n = e[(c + 1) % 3]! * g[(c + 2) % 3]! - e[(c + 2) % 3]! * g[(c + 1) % 3]!;
            const [x0, x1] = [Math.min(t[a]!, t[3 + a]!, t[6 + a]!), Math.max(t[a]!, t[3 + a]!, t[6 + a]!)];
            const [y0, y1] = [Math.min(t[b]!, t[3 + b]!, t[6 + b]!), Math.max(t[b]!, t[3 + b]!, t[6 + b]!)];
            for (let k = Math.max(0, Math.ceil((y0 - b0) / by)); k < h && b0 + k * by <= y1; k++) for (let i = Math.max(0, Math.ceil((x0 - a0) / by)); i < w && a0 + i * by <= x1; i++) {
              const [x, q] = [a0 + i * by - t[a]!, b0 + k * by - t[b]!];
              const [u, v] = [(x * vb - va * q) / area, (ua * q - x * ub) / area];
              if (u < 0 || v < 0 || u + v > 1) continue;
              const z = (t[c]! + u * (t[3 + c]! - t[c]!) + v * (t[6 + c]! - t[c]!)) * to;
              if (z <= near[k * w + i]!) continue;
              near[k * w + i] = z;
              back[k * w + i] = n * to < 0 ? 1 : 0;
            }
          }
          let [all, slits, inside] = [0, 0, 0];
          const full = (o: number): boolean => near[o]! > -Infinity;
          for (let k = 3; k < h - 3; k++) for (let i = 3; i < w - 3; i++) {
            const o = k * w + i;
            if (full(o)) {
              all++;
              if (back[o] && back[o - 1] && back[o + 1] && back[o - w] && back[o + w]) inside++;
            } else if (((full(o - 1) || full(o - 2)) && (full(o + 1) || full(o + 2))) || ((full(o - w) || full(o - 2 * w)) && (full(o + w) || full(o + 2 * w)))) {
              // Between two stones at the very edge there is a notch. A slit has stone all around it.
              const some = (step: number, most: number): boolean => {
                for (let n = 1; n <= most; n++) if (full(o + n * step)) return true;
                return false;
              };
              if (some(1, Math.min(35, w - 1 - i)) && some(-1, Math.min(35, i)) && some(w, Math.min(35, h - 1 - k)) && some(-w, Math.min(35, k))) slits++;
            }
          }
          if (slits > all * 0.0002 + 2 || inside > all * 0.0002 + 2) bad.push(`${land} ${fine} wall ${walls} from ${look}: ${slits} of slits, ${inside} of insides, ${all}`);
        }
      }
    }
    expect(walls).toBeGreaterThan(12);
    expect(bad.slice(0, 12), `${bad.length}`).toEqual([]);
  });
  it('has the hill over a tunnel go on to the gate before it', () => {
    let all = 0;
    for (const land of ['dunes', 'glacier', 'coast', 'pinewood', 'jungle', 'citadel'] as const) {
      const p = laid(dig(orderOf(new WorldChunkStreamer(77, land).leg(0), 1)));
      const s = stonesOf(p);
      const net = beyondOf(p);
      const open: string[] = [];
      for (const g of mouthsOf(p)) for (let a = -g.wide / 2 - 2; a <= g.wide / 2 + 2; a += 0.37) for (let b = -0.9; b > -5; b -= 0.37) {
        const [x, z] = [g.x + g.nz * a + g.nx * b, g.z - g.nx * a + g.nz * b];
        const h = beyondAt(p, x, z);
        const [n, m] = [(Math.floor(z) + AROUND) * net.w + Math.floor(x) + AROUND, net.w];
        // Where the hill has ended already there is a street of the town, or the open way.
        if ([n, n + 1, n + m, n + m + 1].some((e) => net.high[e] !== net.high[e])) continue;
        all++;
        // Straight down from the sky into the rock beside the tunnel, and into the tunnel itself.
        if (!s.meets([x, h + 9, z], [x + 0.01, g.y - 0.2, z + 0.01])) open.push(`${x.toFixed(1)} ${h.toFixed(1)} ${z.toFixed(1)}`);
        // And over the edge of the gate down under the hill.
        const [u, v] = [x + g.nx * 3 + g.nz * 1.3, z + g.nz * 3 - g.nx * 1.3];
        if (!s.meets([u, h + 2.6, v], [x - (u - x) * 0.35, h - 0.91, z - (v - z) * 0.35])) open.push(`${x.toFixed(1)} ${h.toFixed(1)} ${z.toFixed(1)} aslant`);
      }
      expect(open, `${land}: ${open.length}`).toEqual([]);
    }
    expect(all).toBeGreaterThan(400);
  });
  it('lets nobody look in under the edge of the land beside a way', () => {
    for (const land of ['pinewood', 'jungle', 'ashwood', 'fungal', 'glacier'] as const) {
      const p = laid(dig(orderOf(new WorldChunkStreamer(77, land).leg(0), 1)));
      const s = new Stones(drain(cut(p, 2)));
      const masses = new Masses();
      drain(outside({ p, r: reliefOf(p), masses, fine: 2, craft: craftOf(p) }));
      const hill = new Stones(masses);
      const b = beyondOf(p);
      let [all, open, where] = [0, 0, ''];
      for (let k = 2; k < b.d - 2; k++) for (let i = 2; i < b.w - 2; i++) {
        const q = k * b.w + i;
        const [x, z] = [i - AROUND, k - AROUND];
        if (!(b.high[q]! > -99) || b.far[q]! > 1 || covered(p, b.cell[q]!)) continue;
        for (let dir = 0; dir < 4; dir++) {
          const n = q + DX[dir]! + DZ[dir]! * b.w;
          const c = b.cell[n + DX[dir]! + DZ[dir]! * b.w]!;
          // Next to the way, which lies lower there.
          if (b.high[n] === b.high[n] || b.far[n]! > 0.01 || c < 0 || covered(p, c) || p.kind[c] !== FLOOR || !BiomeRegistry[p.zone[c] && p.from ? p.from : p.biome].open) continue;
          const low = gridHeight(p, c, x + DX[dir]! * 2, z + DZ[dir]! * 2);
          for (let h = low + 0.7; h < b.high[q]! - 1; h += 0.45) for (const t of [-0.4, 0.05, 0.45]) {
            const [a, o] = [x + DZ[dir]! * t, z + DX[dir]! * t];
            const to: V3 = [a - DX[dir]! * 1.6, h - 0.08, o - DZ[dir]! * 1.6];
            // Over a low wall, where no land lies above the end of the look, there is air.
            if (!hill.meets(to, [to[0] + 0.01, to[1] + 14, to[2]])) continue;
            all++;
            if (s.meets([a + DX[dir]! * 2, h + 0.1, o + DZ[dir]! * 2], to)) continue;
            open++;
            where ||= `${a.toFixed(1)} ${h.toFixed(1)} ${o.toFixed(1)}`;
          }
        }
      }
      expect(open, `${land}: ${open} of ${all}, first at ${where}`).toBe(0);
    }
  });
  it('has firm ground wherever no pit is, though there is one behind the wall', () => {
    for (const land of BIOMES) for (const seed of [77, 5, 21]) {
      const p = laid(dig(orderOf(new WorldChunkStreamer(seed, land).leg(0), 1)));
      const pits = [...p.kind.keys()].filter((c) => p.kind[c] === PIT).map((c) => [(c % p.w) * CELL, Math.floor(c / p.w) * CELL] as const);
      if (!pits.length) continue;
      const bad: string[] = [];
      for (let c = 0; c < p.kind.length; c++) if (p.kind[c] === FLOOR) for (const u of [0.5, 1.5, 2.5, 3.5]) for (const v of [0.5, 1.5, 2.5, 3.5]) {
        const [x, z] = [(c % p.w) * CELL + u, Math.floor(c / p.w) * CELL + v];
        if (pitAt(p, x, z) >= 0 || wallAt(p, x, z) < 0) continue;
        // The rim wanders, though never as far as this.
        if (pits.every(([a, b]) => Math.hypot(Math.max(a - x, x - a - CELL, 0), Math.max(b - z, z - b - CELL, 0)) > 2.4)) bad.push(`${x} ${z}: ${pitAt(p, x, z).toFixed(2)}`);
      }
      expect(bad, `${land} ${seed}`).toEqual([]);
    }
  });
  it('has no step in the ground but where a terrace, a pit or a wall is', () => {
    const bad: string[] = [];
    for (const land of BIOMES) for (const seed of [77, 5, 21]) {
      const p = laid(dig(orderOf(new WorldChunkStreamer(seed, land).leg(0), 1)));
      const r = reliefOf(p);
      const w = r.w - 1;
      let [wrong, where] = [0, ''];
      for (let s = 0; s < r.own.length - w; s++) for (const o of [1, w]) {
        const [c, e] = [r.own[s]!, r.own[s + o]!];
        if (c === e || c < 0 || e < 0 || r.mix[s] || r.mix[s + o] || p.kind[c] === PIT || p.kind[e] === PIT) continue;
        const [x, z] = [((s % w) + (o === 1 ? 1 : 0.5)) * 0.5, (Math.floor(s / w) + (o === 1 ? 0.5 : 1)) * 0.5];
        const [a, b] = [gridHeight(p, c, x, z), gridHeight(p, e, x, z)];
        if (Math.abs(a - b) < 0.7) continue;
        wrong++;
        where ||= `${x} ${z}: ${a.toFixed(1)} beside ${b.toFixed(1)}`;
      }
      if (wrong) bad.push(`${land} ${seed}: ${wrong}, first at ${where}`);
    }
    expect(bad).toEqual([]);
  });
  it('has no notch in the ground where three terraces meet', () => {
    const bad: string[] = [];
    let all = 0;
    for (const land of BIOMES) for (const seed of [77, 5, 21]) {
      const p = laid(dig(orderOf(new WorldChunkStreamer(seed, land).leg(0), 1)));
      const { lines } = reliefOf(p);
      const steps = lines.filter((l) => l.kind !== 'wall');
      // The beds of two pits have a sill of their own.
      const firm = (x: number, z: number): number => (kindAt(p, x, z) === PIT ? NaN : floorAt(p, x, z));
      let [wrong, where] = [0, ''];
      for (const l of steps) for (const end of l.closed ? [] : [l.pts[0]!, l.pts[l.pts.length - 1]!]) {
        if (!steps.some((o) => o !== l && o.pts.some((q) => Math.hypot(q.x - end.x, q.z - end.z) < 0.02))) continue;
        for (let a = -2; a <= 2; a += 0.2) for (let b = -2; b <= 2; b += 0.2) {
          const [x, z] = [end.x + a, end.z + b];
          // Metres to the nearest edge.
          let near = Infinity;
          for (const o of steps) for (let n = 0; n < o.pts.length - (o.closed ? 0 : 1); n++) {
            const [e, f] = [o.pts[n]!, o.pts[(n + 1) % o.pts.length]!];
            if (Math.abs(e.x - x) > 4 || Math.abs(e.z - z) > 4) continue;
            const [ux, uz] = [f.x - e.x, f.z - e.z];
            const t = Math.max(0, Math.min(1, ((x - e.x) * ux + (z - e.z) * uz) / (ux * ux + uz * uz || 1)));
            near = Math.min(near, Math.hypot(x - e.x - ux * t, z - e.z - uz * t));
          }
          if (near < 0.4) continue;
          const y = firm(x, z);
          if (!Number.isFinite(y)) continue;
          all++;
          for (const [c, d] of [[0.2, 0], [0, 0.2], [-0.2, 0], [0, -0.2]] as const) {
            const o = firm(x + c, z + d);
            if (!Number.isFinite(o) || Math.abs(o - y) < 0.7) continue;
            wrong++;
            where ||= `${x.toFixed(1)} ${z.toFixed(1)}: ${y.toFixed(1)} beside ${o.toFixed(1)}`;
          }
        }
      }
      if (wrong) bad.push(`${land} ${seed}: ${wrong}, first at ${where}`);
    }
    expect(all).toBeGreaterThan(5000);
    expect(bad).toEqual([]);
  });
  it('walls up a hall where a low ceiling meets a high one', () => {
    let [all, open, where] = [0, 0, ''];
    for (const land of ['crypts', 'catacombs', 'nave', 'foundry', 'citadel', 'canals', 'coast', 'dunes'] as const) for (const seed of [77, 5]) {
      const p = laid(dig(orderOf(new WorldChunkStreamer(seed, land).leg(0), 1)));
      // Between the stones there are joints: what lies behind them has to close the wall by itself. And without the hill over it, which is above every ceiling.
      const [s, behind] = ([1, 2] as const).map((fine) => {
        const masses = new Masses();
        const y = { p, r: reliefOf(p), masses, fine, craft: craftOf(p) };
        drain(walls(y));
        drain(vaults(y, 13000));
        if (fine === 2) for (const m of masses.all.values()) {
          let n = 0;
          for (let t = 0; t < m.m; t += 3) if (!m.hue[m.idx[t]! * 4 + 1] && m.hue[m.idx[t]! * 4] === Math.floor(0.24 * 255)) for (const o of [0, 1, 2]) m.idx[n++] = m.idx[t + o]!;
          m.m = n;
        }
        return new Stones(masses);
      }) as [Stones, Stones];
      for (const l of reliefOf(p).lines) if (l.kind === 'wall') for (const run of runsOf(p, l, false, 0)) {
        if (bare(p, run) || !covered(p, run.cell[0]!)) continue;
        for (let q = 1; q < run.x.length - 1; q++) {
          if (Math.abs(p.high[run.cell[q]!]! - p.high[run.cell[q - 1]!]!) < 1) continue;
          for (const by of [-3.4, -2.3, -1.2, -0.4, 0.4, 1.2, 2.3, 3.4]) {
            const e = { ...along(run, Math.min(run.long - 0.1, Math.max(0.1, run.s[q]! + by))) };
            const [x, z] = [e.x + e.nx * 0.7, e.z + e.nz * 0.7];
            const c = cellAt(p, x, z);
            if (c < 0 || !covered(p, c) || (p.breaches.length && breachAt(p, x, z) < 3)) continue;
            // Above the row of flat stones along the lower part, which has nothing behind it.
            for (let h = gridHeight(p, run.cell[e.j]!, x, z) + 3.6; h < 40; h += 0.7) {
              // As far up as there is still a ceiling above.
              if (!s.meets([x, h + 0.15, z], [x + 0.01, h + 30, z + 0.01])) break;
              all++;
              if (behind.meets([x, h, z], [x - e.nx * 1.6, h, z - e.nz * 1.6])) continue;
              open++;
              where ||= `${land} ${seed} ${x.toFixed(1)} ${h.toFixed(1)} ${z.toFixed(1)}`;
            }
          }
        }
        spot.j = 0;
      }
    }
    expect(all).toBeGreaterThan(300);
    expect(open, `of ${all}, first at ${where}`).toBe(0);
  });
  it('has trees grow over an edge only where that goes straight on, or their roots would hang in the air', () => {
    const bad: string[] = [];
    let all = 0;
    for (const land of ['jungle', 'pinewood', 'ashwood'] as const) for (const seed of [77, 5, 21, 9]) {
      const p = laid(dig(orderOf(new WorldChunkStreamer(seed, land).leg(0), 1)));
      for (const q of planted(p)) {
        if (!/roots$|ledge$/.test(q.sort)) continue;
        all++;
        const [nx, nz] = [Math.sin(q.turn), Math.cos(q.turn)];
        // Behind the stem the ground it stands on, before it the one below, and farther out the shader leaves the roots out (stage/grove/plant-code.ts).
        for (const r of [1.5, 2.3, 3.1]) for (let n = 0; n < 24; n++) {
          const [u, v] = [Math.cos(n * 0.2618) * r, Math.sin(n * 0.2618) * r];
          if (Math.abs(v - 0.35) < 0.8) continue;
          const [x, z] = [q.x + nz * u + nx * v, q.z - nx * u + nz * v];
          if (wallAt(p, x, z) < 0) continue;
          const [is, should] = [pitAt(p, x, z) < 0 ? -99 : floorAt(p, x, z), v < 0 ? q.y : q.y - 1.9 * q.size];
          if (is > should - 0.45) continue;
          bad.push(`${land} ${seed} ${q.sort} at ${q.x.toFixed(1)} ${q.z.toFixed(1)}: ${(should - is).toFixed(1)} m under a root ${r} m out`);
          break;
        }
      }
    }
    expect(all).toBeGreaterThan(3);
    expect(bad).toEqual([]);
  });
  it('lets the stones of an edge go down into the ground behind it, so that nobody sees their dark ends from above', () => {
    const bad: string[] = [];
    let all = 0;
    for (const land of BIOMES) for (const seed of [77, 5]) {
      const p = laid(dig(orderOf(new WorldChunkStreamer(seed, land).leg(0), 1)));
      const masses = new Masses();
      drain(ledges({ p, r: reliefOf(p), masses, fine: 2, craft: craftOf(p) }, 9000));
      let [out, where] = [0, ''];
      for (const m of masses.all.values()) for (let t = 0; t < m.m; t += 3) {
        const at = [m.idx[t]!, m.idx[t + 1]!, m.idx[t + 2]!];
        const P = at.map((e) => [m.pos[e * 3]!, m.pos[e * 3 + 1]!, m.pos[e * 3 + 2]!] as V3);
        const flat = (P[1]![2] - P[0]![2]) * (P[2]![0] - P[0]![0]) - (P[1]![0] - P[0]![0]) * (P[2]![2] - P[0]![2]);
        // What looks upwards and is wide enough to be seen.
        if (flat < 0.05 || !m.hue[at[0]! * 4 + 1]) continue;
        for (const w of [[1, 1, 1], [4, 1, 1], [1, 4, 1], [1, 1, 4]]) {
          const n = w[0]! + w[1]! + w[2]!;
          const mean = (f: (i: number) => number): number => (f(0) * w[0]! + f(1) * w[1]! + f(2) * w[2]!) / n;
          const [x, h, z] = [0, 1, 2].map((e) => mean((i) => P[i]![e]!)) as V3;
          const g = floorAt(p, x, z);
          if (!Number.isFinite(g) || h < g - 0.3 || h > g + 0.3 || pitAt(p, x, z) < 0.3 || wallAt(p, x, z) < 0.3) continue;
          all++;
          if (mean((i) => m.mix[at[i]! * 4]!) > 58 || h < g + 0.02) continue;
          out++;
          where ||= `${x.toFixed(2)} ${h.toFixed(2)} ${z.toFixed(2)} over ${g.toFixed(2)}`;
        }
      }
      // Beside a flight the ground goes up and down by whole steps, and a hand's breadth of one stone or another is seen there.
      if (out > 30) bad.push(`${land} ${seed}: ${out}, first at ${where}`);
    }
    expect(all).toBeGreaterThan(5000);
    expect(bad).toEqual([]);
  });
  it('shows rock on the side of a high cliff beside a lower one, and not the dark behind its cracks', () => {
    const bad: string[] = [];
    let all = 0;
    for (const land of BIOMES) for (const seed of [77, 5]) {
      const p = laid(dig(orderOf(new WorldChunkStreamer(seed, land).leg(0), 1)));
      const spots: { x: number; z: number; ux: number; uz: number; nx: number; nz: number; y: number; ex: number; ez: number }[] = [];
      let id = 1;
      for (const l of reliefOf(p).lines) {
        if (l.kind !== 'wall') continue;
        const runs = [...runsOf(p, l, false, id)];
        id += runs.length;
        if (runs.length < 2) continue;
        runs.forEach((run, n) => {
          for (const end of [0, 1]) {
            const o = runs[(n + (end ? 1 : -1) + runs.length) % runs.length]!;
            const kind = rimOf(p, run);
            if (!bare(p, run) || (kind !== 'wall' && kind !== 'bank') || covered(p, run.cell[0]!) || run.pit || o.pit || (end ? run.bend1 : run.bend0) > 0.5 || !bare(p, o) || rimOf(p, o) !== kind) continue;
            const q = { ...along(run, end ? run.long : 0) };
            const w = { ...along(o, end ? 0.3 : o.long - 0.3) };
            // One stands before the lower one.
            const far = along(o, end ? Math.min(2, o.long) : Math.max(0, o.long - 2));
            const [ex, ez] = [far.x + far.nx * 0.8, far.z + far.nz * 0.8];
            if (wallAt(p, ex, ez) < 0.3) continue;
            const [high, low] = [gridHeight(p, run.cell[end ? run.cell.length - 1 : 0]!, q.x + q.nx * 0.1, q.z + q.nz * 0.1), gridHeight(p, o.cell[end ? 0 : o.cell.length - 1]!, q.x + q.nx * 0.1, q.z + q.nz * 0.1)];
            if (high - low < 1.2) continue;
            // Away from the high one, along the low one.
            const [ux, uz] = end ? [w.nz, -w.nx] : [-w.nz, w.nx];
            const over = kind === 'wall' ? CAP : bankAt(q.x - q.nx * 0.6, q.z - q.nz * 0.6);
            for (let h = low + over + 0.5; h < high + over - 0.3; h += 0.5) spots.push({ x: q.x, z: q.z, ux, uz, nx: q.nx, nz: q.nz, y: h, ex, ez });
          }
        });
      }
      if (!spots.length) continue;
      const masses = new Masses();
      drain(walls({ p, r: reliefOf(p), masses, fine: 2, craft: craftOf(p) }));
      let [out, where, before] = [0, '', false];
      // Into its side, and past that into the air above the lower one.
      for (const [deep, past] of [[0.7, -0.5], [1, -0.5], [1.4, 0.35]] as const) for (const [n, e] of spots.entries()) {
        if (!n || spots[n - 1]!.x !== e.x || spots[n - 1]!.z !== e.z) before = false;
        const a: V3 = [e.ex, e.y + 0.1, e.ez];
        const b: V3 = [e.x + e.ux * past - e.nx * deep, e.y, e.z + e.uz * past - e.nz * deep];
        // At a pointed corner that is before the lower one already.
        if (wallAt(p, b[0], b[2]) > -0.25) continue;
        const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        let [near, ao] = [1, 255];
        for (const m of masses.all.values()) for (let t = 0; t < m.m; t += 3) {
          const at = [m.idx[t]!, m.idx[t + 1]!, m.idx[t + 2]!];
          const P = at.map((v) => [m.pos[v * 3]! - a[0], m.pos[v * 3 + 1]! - a[1], m.pos[v * 3 + 2]! - a[2]] as V3);
          if (Math.min(P[0]![0], P[1]![0], P[2]![0]) > 4 || Math.max(P[0]![0], P[1]![0], P[2]![0]) < -4 || Math.min(P[0]![2], P[1]![2], P[2]![2]) > 4 || Math.max(P[0]![2], P[1]![2], P[2]![2]) < -4) continue;
          const [f, g] = [1, 2].map((k) => [0, 1, 2].map((c) => P[k]![c]! - P[0]![c]!) as V3) as [V3, V3];
          const n: V3 = [f[1] * g[2] - f[2] * g[1], f[2] * g[0] - f[0] * g[2], f[0] * g[1] - f[1] * g[0]];
          const way = n[0] * d[0] + n[1] * d[1] + n[2] * d[2];
          // Its back shows nothing.
          if (way > -1e-9) continue;
          const k = (n[0] * P[0]![0] + n[1] * P[0]![1] + n[2] * P[0]![2]) / way;
          if (k < 0 || k > near) continue;
          const c: V3 = [d[0] * k - P[0]![0], d[1] * k - P[0]![1], d[2] * k - P[0]![2]];
          const all2 = n[0] * n[0] + n[1] * n[1] + n[2] * n[2];
          const part = (u: V3, v: V3): number => ((u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2]) / all2;
          const [s1, s2] = [part(c, g), part(f, c)];
          if (s1 < 0 || s2 < 0 || s1 + s2 > 1) continue;
          near = k;
          ao = (m.mix[at[0]! * 4]! * (1 - s1 - s2) + m.mix[at[1]! * 4]! * s1 + m.mix[at[2]! * 4]! * s2);
        }
        all++;
        // Half a metre farther down it was the same: that is no crack.
        const dark = past > 0 ? near < 1 && ao < 45 : near === 1 || ao < 60;
        const twice = dark && before;
        before = dark;
        if (!twice) continue;
        out++;
        where ||= `${e.x.toFixed(2)} ${e.y.toFixed(2)} ${e.z.toFixed(2)}, ${near < 1 ? `light ${ao.toFixed(0)}` : 'nothing'}`;
      }
      if (out > 2) bad.push(`${land} ${seed}: ${out} of ${spots.length * 3}, first at ${where}`);
    }
    expect(all).toBeGreaterThan(20);
    expect(bad).toEqual([]);
  });
  it('keeps the land outside behind the rock beside the way, where that is a high cliff', () => {
    const bad: string[] = [];
    let all = 0;
    for (const land of BIOMES) for (const seed of [77, 5]) {
      const p = laid(dig(orderOf(new WorldChunkStreamer(seed, land).leg(0), 1)));
      const looks: [V3, V3][] = [];
      let id = 1;
      for (const l of reliefOf(p).lines) {
        if (l.kind !== 'wall') continue;
        const runs = [...runsOf(p, l, false, id)];
        id += runs.length;
        for (const run of runs) {
          if (!bare(p, run) || rimOf(p, run) !== 'wall' || covered(p, run.cell[0]!) || run.pit) continue;
          for (let s = 0.6; s < run.long - 0.5; s += 0.7) {
            const { x, z, nx, nz, j } = along(run, s);
            const g = gridHeight(p, run.cell[j]!, x + nx * 0.1, z + nz * 0.1);
            const h = beyondAt(p, x - nx * 1.2, z - nz * 1.2);
            for (let y = g + 0.4; y < Math.max(g + CAP, h) - 0.3; y += 0.7) looks.push([[x + nx * 1.5, y, z + nz * 1.5], [x - nx * 1.4, y, z - nz * 1.4]]);
          }
        }
      }
      if (!looks.length) continue;
      const [rock, land2] = [new Masses(), new Masses()];
      drain(walls({ p, r: reliefOf(p), masses: rock, fine: 2, craft: craftOf(p) }));
      drain(outside({ p, r: reliefOf(p), masses: land2, fine: 2, craft: craftOf(p) }));
      const [front, back] = [new Stones(rock), new Stones(land2)];
      let [out, where] = [0, ''];
      for (const [a, b] of looks) {
        all++;
        const t = back.first(a, b);
        if (t >= front.first(a, b)) continue;
        out++;
        where ||= [0, 1, 2].map((c) => (a[c]! + (b[c]! - a[c]!) * t).toFixed(2)).join(' ');
      }
      // Over the mouth of a tunnel the wall under its hill is seen, and that is rock too.
      if (out > looks.length * 0.015) bad.push(`${land} ${seed}: ${out} of ${looks.length}, first at ${where}`);
    }
    expect(all).toBeGreaterThan(5000);
    expect(bad).toEqual([]);
  });
  it('has no column of rock that reaches around a corner over its lower neighbour', () => {
    const bad: string[] = [];
    let all = 0;
    for (const land of BIOMES) for (const seed of [77, 5]) {
      const p = laid(dig(orderOf(new WorldChunkStreamer(seed, land).leg(0), 1)));
      const r = reliefOf(p);
      const masses = new Masses();
      const y = { p, r, masses, fine: 2 as const, craft: craftOf(p) };
      drain(ledges(y, 9000));
      drain(pits(y, 5000));
      const ends = r.lines.filter((l) => l.kind !== 'wall').flatMap((l) => l.pts);
      let [out, where] = [0, ''];
      for (const m of masses.all.values()) for (let t = 0; t < m.m; t += 3) {
        const [a, b, c] = [m.idx[t]!, m.idx[t + 1]!, m.idx[t + 2]!];
        // The sides and backs of the columns are in the dark.
        if (m.mix[a * 4 + 2] !== 255 || m.mix[a * 4]! > 50 || !m.hue[a * 4 + 1] || Math.abs(m.nor[a * 4 + 1]!) > 60) continue;
        const [x, h, z] = [0, 1, 2].map((e) => (m.pos[a * 3 + e]! + m.pos[b * 3 + e]! + m.pos[c * 3 + e]!) / 3) as V3;
        // Not the face itself: it is over the lower ground, and right before the edge.
        const far = Math.min(...ends.filter((q) => Math.abs(q.x - x) < 2 && Math.abs(q.z - z) < 2).map((q) => Math.hypot(q.x - x, q.z - z)));
        const g = Math.max(...[[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].map(([u, v]) => floorAt(p, x + u!, z + v!)));
        if (!(far < 2) || !Number.isFinite(g) || pitAt(p, x, z) < 0.4 || wallAt(p, x, z) < 0.4) continue;
        all++;
        // Two columns share the point of a corner, and the seam between them runs there.
        if (h < g + 0.4 || far < 0.2) continue;
        out++;
        where ||= `${x.toFixed(2)} ${h.toFixed(2)} ${z.toFixed(2)} over ${g.toFixed(1)}`;
      }
      if (out) bad.push(`${land} ${seed}: ${out}, first at ${where}`);
    }
    expect(all).toBeGreaterThan(5000);
    expect(bad).toEqual([]);
  });
  it('lets nothing of what is behind a rock stick out of the ground above it', () => {
    const bad: string[] = [];
    for (const land of BIOMES) for (const seed of [77, 5]) {
      const p = laid(dig(orderOf(new WorldChunkStreamer(seed, land).leg(0), 1)));
      const masses = new Masses();
      const y = { p, r: reliefOf(p), masses, fine: 2 as const, craft: craftOf(p) };
      drain(ledges(y, 9000));
      drain(pits(y, 5000));
      let [all, out, worst, where] = [0, 0, 0, ''];
      for (const m of masses.all.values()) for (let t = 0; t < m.m; t += 3) {
        const [a, b, c] = [m.idx[t]!, m.idx[t + 1]!, m.idx[t + 2]!];
        // The sheet behind the columns, and the cheek at its end.
        if (![0.17, 0.44].some((e) => m.hue[a * 4] === Math.floor(e * 255)) || m.hue[a * 4 + 1] || Math.abs(m.nor[a * 4 + 1]!) > 60) continue;
        for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8 - i; j++) {
          const [x, h, z] = [0, 1, 2].map((e) => (m.pos[a * 3 + e]! * i + m.pos[b * 3 + e]! * j + m.pos[c * 3 + e]! * (8 - i - j)) / 8) as V3;
          // The ground is a grid of half metres, and cuts the corners of a terrace a little: there the stones before it stand over it.
          const g = Math.max(...[[0, 0], [0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12], [0.12, 0.12], [-0.12, 0.12], [0.12, -0.12], [-0.12, -0.12]].map(([u, v]) => floorAt(p, x + u!, z + v!)).filter((e) => Number.isFinite(e)));
          if (!Number.isFinite(floorAt(p, x, z)) || pitAt(p, x, z) < 0.2 || wallAt(p, x, z) < 0.16) continue;
          all++;
          if (h < g + 0.03) continue;
          out++;
          if (h - g > worst) [worst, where] = [h - g, `${x.toFixed(2)} ${h.toFixed(2)} ${z.toFixed(2)}`];
        }
      }
      if (out) bad.push(`${land} ${seed}: ${out} of ${all}, ${worst.toFixed(2)} m at ${where}`);
    }
    expect(bad).toEqual([]);
  });
  it('has rock up to the ceiling where one part of a cave is higher than the next', () => {
    let [all, open, where] = [0, 0, ''];
    for (const land of ['fungal', 'glacier', 'pinewood', 'jungle', 'ashwood', 'coast'] as const) for (const seed of [77, 5]) {
      const p = laid(dig(orderOf(new WorldChunkStreamer(seed, land).leg(0), 1)));
      const s = new Stones(drain(cut(p, 2)));
      for (const l of reliefOf(p).lines) if (l.kind === 'wall') for (const run of runsOf(p, l, false, 0)) {
        if (!bare(p, run) || !covered(p, run.cell[0]!)) continue;
        for (let q = 1; q < run.x.length - 1; q++) {
          if (Math.abs(p.high[run.cell[q]!]! - p.high[run.cell[q - 1]!]!) < 0.3) continue;
          for (const by of [-1.5, -0.9, -0.3, 0.3, 0.9, 1.5]) {
            const e = along(run, run.s[q]! + by);
            const [x, z] = [e.x + e.nx * 1.4, e.z + e.nz * 1.4];
            const floor = gridHeight(p, run.cell[e.j]!, x, z) + 1.2;
            if (pitAt(p, x, z) < 0.3) continue;
            for (let h = floor; h < floor + 14; h += 0.3) {
              if (s.meets([x, floor, z], [x + 0.01, h, z])) break;
              for (const a of [-0.7, 0, 0.7]) {
                // Not into the mouth of a passage beside it.
                if ([0.6, 0.75, 0.9, 1].some((t) => wallAt(p, x - (e.nx - e.nz * a) * 4.5 * t, z - (e.nz + e.nx * a) * 4.5 * t) > -0.4)) continue;
                all++;
                if (s.meets([x, h, z], [x - (e.nx - e.nz * a) * 4.5, h - 0.4, z - (e.nz + e.nx * a) * 4.5])) continue;
                open++;
                where ||= `${land} ${seed} at ${e.x.toFixed(1)} ${h.toFixed(1)} ${e.z.toFixed(1)}`;
              }
            }
          }
        }
      }
    }
    expect(all).toBeGreaterThan(2000);
    expect(open, `${open} of ${all}, first ${where}`).toBe(0);
  });
  it('closes the step from a low ceiling up to a high one, also for whoever looks up steeply', () => {
    let [all, open, where] = [0, 0, ''];
    for (const land of BIOMES) for (const seed of [77, 5]) {
      const p = laid(dig(orderOf(new WorldChunkStreamer(seed, land).leg(0), 1)));
      const s = new Stones(drain(cut(p, 2)));
      const lie = (c: number): boolean => p.kind[c] !== undefined && p.kind[c] !== 0 && covered(p, c);
      for (let c = 0; c < p.kind.length; c++) for (let dir = 0; dir < 4; dir++) {
        const n = c + DX[dir]! + DZ[dir]! * p.w;
        // From n, the higher one, one sees the step over c.
        if (!lie(c) || !lie(n) || p.high[n]! - p.high[c]! < 2) continue;
        const [ex, ez] = [((c % p.w) + 0.5 + DX[dir]! / 2) * CELL, (Math.floor(c / p.w) + 0.5 + DZ[dir]! / 2) * CELL];
        for (const by of [-1.7, -0.9, 0, 0.9, 1.7]) for (const from of [2.2, 4.5, 8]) for (const aside of [-3, -0.5, 0, 0.5, 3]) {
          const [x, z] = [ex + DZ[dir]! * by, ez + DX[dir]! * by];
          const [a, b] = [x + DX[dir]! * from + DZ[dir]! * aside * from, z + DZ[dir]! * from + DX[dir]! * aside * from];
          const e = cellAt(p, a, b);
          if (e < 0 || wallAt(p, a, b) < 0.5 || p.high[e] !== p.high[n]) continue;
          const eye = floorAt(p, a, b) + 1.7;
          for (let h = p.high[c]! + 3.6; h < p.high[n]! + 4; h += 0.4) {
            const t = 1 + 2.6 / from;
            all++;
            if (s.meets([a, eye, b], [a + (x - a) * t, eye + (h - eye) * t, b + (z - b) * t])) continue;
            open++;
            where += `\n${land} ${seed} at ${x.toFixed(1)} ${h.toFixed(1)} ${z.toFixed(1)} from ${a.toFixed(1)} ${eye.toFixed(1)} ${b.toFixed(1)}`;
          }
        }
      }
    }
    expect(all).toBeGreaterThan(5000);
    expect(open, `${open} of ${all}:${where.slice(0, 2400)}`).toBe(0);
  });
  it('meets stone on every way from the air into the ground where several terraces come together', () => {
    let [all, open, where] = [0, 0, ''];
    for (const land of BIOMES) for (const seed of [77, 5]) {
      const p = laid(dig(orderOf(new WorldChunkStreamer(seed, land).leg(0), 1)));
      const s = new Stones(drain(cut(p, 2)));
      for (const l of reliefOf(p).lines) if (l.kind === 'step' && !l.closed) for (const e of [l.pts[0]!, l.pts[l.pts.length - 1]!]) {
        if (wallAt(p, e.x, e.z) < 1.2) continue;
        for (let n = 0; n < 24; n++) {
          const [ux, uz] = [Math.cos((n * Math.PI) / 12), Math.sin((n * Math.PI) / 12)];
          for (const aside of [-0.25, -0.12, 0, 0.12, 0.25]) {
            const [x, z] = [e.x + ux * 1.5 - uz * aside, e.z + uz * 1.5 + ux * aside];
            // The dark behind the cracks lies a metre and more deep, and further still where one looks aslant.
            const [a, o] = [e.x - ux * 3.2 - uz * aside, e.z - uz * 3.2 + ux * aside];
            if (pitAt(p, x, z) < 0.4 || pitAt(p, a, o) < 0.4) continue;
            const [low, high] = [floorAt(p, x, z), Math.min(floorAt(p, a, o), floorAt(p, e.x - ux * 1.3, e.z - uz * 1.3), floorAt(p, e.x - ux * 0.7, e.z - uz * 0.7))];
            for (let h = low + 0.5; h < high - 0.5; h += 0.35) {
              all++;
              if (s.meets([x, h + 0.2, z], [a, h - 0.1, o])) continue;
              open++;
              where += `\n${land} ${seed} at ${e.x.toFixed(1)} ${h.toFixed(1)} ${e.z.toFixed(1)} from ${n * 15}`;
            }
          }
        }
      }
    }
    expect(all).toBeGreaterThan(2000);
    expect(open, `${open} of ${all}:${where.slice(0, 900)}`).toBe(0);
  });
  it('lets nobody look in under the edge of the far land', () => {
    let [all, open, where] = [0, 0, ''];
    for (const land of BIOMES) for (const seed of [77, 5]) {
      const p = laid(dig(orderOf(new WorldChunkStreamer(seed, land).leg(0), 1)));
      const far = drain(cutAfar(p, 60, true));
      if (!far || land === 'astral') continue;
      const all0 = new Masses();
      far.mass.m = far.soil;
      all0.all.set('far' as never, far.mass);
      const s = new Stones(all0);
      const [w, d] = [p.w * CELL + 2 * AROUND, p.d * CELL + 2 * AROUND];
      /** How high the far land lies over the near one, 0 where it does not. */
      const lids = new Float32Array(w * d);
      const near = new Float32Array(w * d).fill(NaN);
      for (let k = 1; k < d - 1; k++) for (let i = 1; i < w - 1; i++) {
        const [x, z] = [i - AROUND + 0.37, k - AROUND + 0.41];
        const h = beyondAt(p, x, z);
        near[k * w + i] = h;
        // Over a hall nobody sees it.
        if (h !== h || far.far.behind(x, z) < 1.6 || far.far.least(x, z) !== -Infinity) continue;
        if (!s.meets([x, h + 0.1, z], [x, h + 90, z])) continue;
        lids[k * w + i] = 99;
        for (let u = 0.25; u < 6; u += 0.25) if (s.meets([x, h + 0.1, z], [x, h + u, z])) {
          lids[k * w + i] = u;
          break;
        }
      }
      for (let k = 1; k < d - 1; k++) for (let i = 1; i < w - 1; i++) {
        const c = k * w + i;
        if (lids[c]! < 0.5 || lids[c] === 99) continue;
        for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const n = c + v * w + u;
          // One looks at it from the ways: from inside of the box.
          const [bx, bz] = [i + u - AROUND + 0.37, k + v - AROUND + 0.41];
          if (bx < far.far.box.x0 || bz < far.far.box.z0 || bx > far.far.box.x1 || bz > far.far.box.z1) continue;
          if (lids[n] || near[n] !== near[n] || far.far.behind(bx, bz) < 1.6) continue;
          const [x, z] = [i - AROUND + 0.37, k - AROUND + 0.41];
          for (let y = Math.max(near[c]!, near[n]!) + 0.15; y < near[c]! + lids[c]! - 0.3; y += 0.3) {
            all++;
            // Rock may lean over a little: it stands behind that.
            if (s.meets([x + u, y, z + v], [x - u * 1.2, y, z - v * 1.2])) continue;
            open++;
            where += `\n${land} ${seed} at ${x.toFixed(1)} ${y.toFixed(1)} ${z.toFixed(1)} from ${u} ${v}, ${lids[c]!.toFixed(1)} over ${near[c]!.toFixed(1)}`;
          }
        }
      }
    }
    expect(all).toBeGreaterThan(5000);
    expect(open, `${open} of ${all}:${where.slice(0, 900)}`).toBe(0);
  });
  it('has every wall stand on the ground right before it, also where a terrace ends at it', () => {
    let [all, open, where] = [0, 0, ''];
    for (const land of BIOMES) for (const seed of [77, 5]) {
      const p = laid(dig(orderOf(new WorldChunkStreamer(seed, land).leg(0), 1)));
      const s = new Stones(drain(cut(p, 2)));
      for (const l of reliefOf(p).lines) if (l.kind === 'wall') for (let j = 0; j < l.pts.length - (l.closed ? 0 : 1); j++) {
        const [a, b] = [l.pts[j]!, l.pts[(j + 1) % l.pts.length]!];
        const long = Math.hypot(b.x - a.x, b.z - a.z);
        // Banks are as low as they like, and the other two have no such wall.
        if (long < 0.5 || (!covered(p, a.cell) && landOf(p, a.cell).rim !== 'cliff')) continue;
        const [nx, nz] = [-(b.z - a.z) / long, (b.x - a.x) / long];
        for (let t = 0.2; t < long - 0.15; t += 0.45) {
          const [x, z] = [a.x + ((b.x - a.x) * t) / long, a.z + ((b.z - a.z) * t) / long];
          const front = floorAt(p, x + nx * 0.7, z + nz * 0.7);
          if (!(front < 1e6) || pitAt(p, x + nx * 0.7, z + nz * 0.7) < 0.6 || pitAt(p, x, z) < 0.6) continue;
          for (const h of [0.35, 0.9, 1.5]) {
            all++;
            if (s.meets([x + nx * 0.7, front + h, z + nz * 0.7], [x - nx * 1.4, front + h - 0.1, z - nz * 1.4])) continue;
            open++;
            where += `\n${land} ${seed} at ${x.toFixed(1)} ${(front + h).toFixed(1)} ${z.toFixed(1)} n ${nx.toFixed(1)} ${nz.toFixed(1)}`;
          }
        }
      }
    }
    expect(all).toBeGreaterThan(20000);
    expect(open, `${open} of ${all}:${where.slice(0, 900)}`).toBe(0);
  });
  it('has a wall on every side of a house, also where the land beside the town begins', () => {
    let [all, open, where] = [0, 0, ''];
    for (const land of ['citadel', 'canals', 'dunes', 'coast'] as const) for (const seed of [77, 5]) {
      const p = laid(dig(orderOf(new WorldChunkStreamer(seed, land).leg(0), 1)));
      const { rims, lists } = build(p);
      const fronts = new Set<string>();
      for (let n = 0; n < lists.front.length; n += EACH) fronts.add(`${Math.round(lists.front[n + 12]! / 2)} ${Math.round(lists.front[n + 14]! / 2)}`);
      for (let k = -3; k < p.d + 3; k++) for (let i = -3; i < p.w + 3; i++) {
        const c = rims.at(i, k);
        if (!rims.ring[c] || rims.style[c] !== HOUSE) continue;
        for (let dir = 0; dir < 4; dir++) {
          const [a, b] = [i + DX[dir]!, k + DZ[dir]!];
          const n = rims.at(a, b);
          if (n < 0 || (rims.ring[n] && rims.style[n] === HOUSE && rims.top[n]! > rims.top[c]! - 0.4)) continue;
          all++;
          if (fronts.has(`${2 * i + 1 + DX[dir]!} ${2 * k + 1 + DZ[dir]!}`)) continue;
          open++;
          where += `\n${land} ${seed} at ${(i + 0.5) * CELL} ${(k + 0.5) * CELL} to ${DX[dir]} ${DZ[dir]}, style ${rims.style[n]} ring ${rims.ring[c]} ${rims.ring[n]} open ${a >= 0 && b >= 0 && a < p.w && b < p.d ? p.kind[b * p.w + a] : '-'}`;
        }
      }
    }
    expect(all).toBeGreaterThan(300);
    expect(open, `${open} of ${all}:${where.slice(0, 1800)}`).toBe(0);
  });

  it('has a back, sides and a floor in every niche', () => {
    let many = 0;
    for (const land of ['crypts', 'catacombs', 'nave', 'foundry', 'pinewood'] as const) {
      const p = laid(dig(orderOf(new WorldChunkStreamer(77, land).leg(0), 1)));
      const masses = new Masses();
      drain(walls({ p, r: reliefOf(p), masses, fine: 2, craft: craftOf(p) }));
      const s = new Stones(masses);
      for (const b of p.bays) {
        if (b.kind !== 'niche') continue;
        const [nx, nz] = [Math.sin(b.turn), Math.cos(b.turn)];
        /** From a point in its opening, so far to the side and up, along a way into it. */
        const into = (u: number, v: number, side: number, up: number, far: number): boolean => {
          const [x, y, z] = [b.x + nz * u + nx * 0.02, b.y + NICHE.from + v, b.z - nx * u + nz * 0.02];
          return s.meets([x, y, z], [x + (nz * side - nx) * far, y + up * far, z + (-nx * side - nz) * far]);
        };
        if (into(0, NICHE.high / 2, 0, 0, 0.45)) continue;
        many++;
        for (const u of [-0.7, -0.3, 0.1, 0.5, 0.7]) for (const v of [0.05, 0.6, 1.4, 2.2, 2.7]) for (const [side, up] of [[0, 0], [1, 0], [-1, 0], [0, 1.2], [0, -1.2], [0.8, -0.8]] as const)
          expect(into(u, v, side, up, 1), `${land} at ${b.x.toFixed(1)} ${b.y.toFixed(1)} ${b.z.toFixed(1)}: ${u} ${v} to ${side} ${up}`).toBe(true);
      }
    }
    expect(many).toBeGreaterThan(20);
  });
  it('has rock between two pits of which one lies higher', () => {
    let many = 0;
    for (const [land, seed] of [['catacombs', 77], ['catacombs', 5], ['foundry', 77], ['foundry', 2], ['canals', 77], ['canals', 5], ['glacier', 5]] as const) {
      const p = laid(dig(orderOf(new WorldChunkStreamer(seed, land).leg(0), 1)));
      const masses = new Masses();
      drain(pits({ p, r: reliefOf(p), masses, fine: 2, craft: craftOf(p) }, 5000));
      const s = new Stones(masses);
      for (let c = 0; c < p.kind.length; c++) for (let dir = 0; dir < 4; dir++) {
        const n = c + DX[dir]! + DZ[dir]! * p.w;
        // n is the higher one.
        if (p.kind[c] !== PIT || p.kind[n] !== PIT || p.level[n]! <= p.level[c]! || landOf(p, c).pit === 'abyss') continue;
        many++;
        const [lo, hi] = [brimOf(p, c), brimOf(p, n)];
        const [x, z] = [((c % p.w) + 0.5 + DX[dir]! / 2) * CELL, (Math.floor(c / p.w) + 0.5 + DZ[dir]! / 2) * CELL];
        for (let t = -1.9; t < 2; t += 0.38) for (let h = lo + 0.02; h < hi; h += 0.2) {
          const [a, b] = [x + DZ[dir]! * t, z + DX[dir]! * t];
          expect(s.meets([a - DX[dir]! * 1.8, h + 0.3, b - DZ[dir]! * 1.8], [a + DX[dir]! * 1.2, h - 0.2, b + DZ[dir]! * 1.2]), `${land} ${seed} at ${a.toFixed(1)} ${h.toFixed(1)} ${b.toFixed(1)}`).toBe(true);
        }
      }
    }
    expect(many).toBeGreaterThan(8);
  });
  it('has its fog, lava and water reach under the rock around a pit', () => {
    for (const p of lands) {
      const q = drain(liquidOf(p, new Rims(p), {}));
      const at = new Map<string, number[]>();
      for (const list of Object.values(q.tiles)) for (let o = 0; o < list.length; o += 5) {
        const key = `${Math.floor(list[o]! / CELL)} ${Math.floor(list[o + 1]! / CELL)}`;
        at.set(key, [...(at.get(key) ?? []), list[o + 2]!]);
      }
      let [all, dry, where] = [0, 0, ''];
      for (const l of reliefOf(p).lines) {
        if (l.kind === 'step') continue;
        for (const run of runsOf(p, l, l.kind === 'pit', 1)) for (let e = 0.2; e < run.long; e += 0.7) {
          const m: { x: number; z: number; nx: number; nz: number; j: number } = { ...along(run, e) };
          const c = l.kind === 'pit' ? run.low[m.j]! : run.cell[m.j]!;
          if (c < 0 || p.kind[c] !== PIT || landOf(p, c).pit === 'abyss' || (l.kind === 'wall' && rimOf(p, run) === 'none')) continue;
          const [x, z]: [number, number] = [m.x - m.nx * 0.9, m.z - m.nz * 0.9];
          const [i, k]: [number, number] = [Math.floor(x / CELL), Math.floor(z / CELL)];
          const n = k * p.w + i;
          const floor = p.level[c]! * RISE;
          // A lower floor beside it would lie under it.
          if (i >= 0 && k >= 0 && i < p.w && k < p.d && p.kind[n] && p.level[n]! < p.level[c]!) continue;
          all++;
          if ((at.get(`${i} ${k}`) ?? []).some((h) => Math.abs(h - floor) < p.deep + 1 + RISE)) continue;
          dry++;
          where ||= `${x.toFixed(1)} ${z.toFixed(1)}`;
        }
      }
      spot.j = 0;
      expect(dry, `${p.biome} ${p.seed}: ${dry} of ${all}, first at ${where}`).toBe(0);
    }
    // And their shaders do not cut them off before the back of the cracks.
    for (const s of [LAVA, ABYSS, WATER]) {
      const cuts = [...s.fragment.matchAll(/(?:relief\(vPos\.xz\)|R)\.g < -([\d.]+)\) discard/g)].map((m) => +m[1]!);
      expect(cuts.length).toBeGreaterThan(0);
      for (const c of cuts) expect(c).toBeGreaterThanOrEqual(1.1);
    }
  });
});
