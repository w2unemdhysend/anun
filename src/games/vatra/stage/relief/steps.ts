import type { Slices } from '../../rendering/slices';
import { BiomeRegistry } from '../../world/biomes/registry';
import { luck } from '../../world/chance';
import { liftAt, wallAt } from '../../world/ground';
import { gridHeight } from '../../world/outline';
import { CELL, DX, DZ, RAMP, RISE } from '../../world/plan';
import { mossAt } from '../../world/soil';
import { crag } from './crags';
import { COPING } from './paving';
import { along, runsOf } from './run';
import { clamp, lerp, Steps, zoneOf, type Yard } from './site';
import { hew, U, V, type Cut, type Plane } from './stone';
import { crest, masonry, type Edge } from './walls';

/** The walls that hold up terraces, from the lower ground to the higher one, with a row of flat stones along their edge. */
export function* ledges(y: Yard, first: number): Slices {
  const { p, r } = y;
  let id = first;
  let work = 0;
  const steps = new Map<number, Steps>();
  for (const l of r.lines) {
    if (l.kind !== 'step') continue;
    for (const run of runsOf(p, l, true, id)) {
      id = run.id + 1;
      const zone = zoneOf(p, run.cell[0]!);
      const craft = y.craft(zone);
      const hi: Edge = (s) => {
        const q = along(run, s);
        return gridHeight(p, run.cell[q.j]!, q.x - q.nx * 0.05, q.z - q.nz * 0.05) + liftAt(p, q.x - q.nx * 0.1, q.z - q.nz * 0.1);
      };
      const lo: Edge = (s) => {
        const q = along(run, s);
        const c = run.low[q.j]!;
        return c < 0 ? hi(s) : gridHeight(p, c, q.x + q.nx * 0.05, q.z + q.nz * 0.05) + liftAt(p, q.x + q.nx * 0.1, q.z + q.nz * 0.1);
      };
      if (run.rock) {
        yield* crag(y, run, { lo, hi: (s) => hi(s) + 0.03, out: (yy, s) => -0.1 + 0.14 * clamp(hi(s) - yy, 0, 1.5), ao: (yy, s) => lerp(0.55, 1, clamp((yy - lo(s)) / 0.8, 0, 1)), size: 0.72, deep: 0.8, flush: true });
      } else {
        let cs = steps.get(zone);
        if (!cs) steps.set(zone, (cs = new Steps(-40, 60, craft.course[0], craft.course[1], p.seed + 3)));
        yield* masonry(y, run, { lo, hi: (s) => hi(s) - 0.17, steps: cs, long: craft.stone, craft });
        yield* crest(y, run, { top: (s) => hi(s) + 0.012, deep: COPING, over: 0.07, long: [0.7, 1.5], thick: 0.2, wild: 0.02, craft, tint: 1.05 });
      }
      if (++work % 4 === 0) yield;
    }
  }
}

const plane: Plane = { ox: 0, oy: 0, oz: 0, ux: 0, uy: 0, uz: 0, vx: 0, vy: 0, vz: 0 };
const cut: Cut = { out: 0, tu: 0, tv: 0, bevel: 0.03, sink: 0.2, edge: 0.8, foot: 0.3 };
/** Steps of a flight that climbs one level: 19 cm each, 20 of them for a gallery. */
export const MANY = 10;

/** Flights of single steps, worn in the middle. In open country they are flat stones in a slope. */
export function* stairs(y: Yard): Slices {
  const { p } = y;
  const seen = new Uint8Array(p.kind.length);
  for (let c = 0; c < p.kind.length; c++) {
    if (p.kind[c] !== RAMP || seen[c]) continue;
    const zone = zoneOf(p, c);
    const land = BiomeRegistry[zone ? p.from! : p.biome];
    const craft = y.craft(zone);
    const wild = land.kin === 'woods' || land.kin === 'wilds';
    const dir = p.dir[c]!;
    const side = dir & 1 ? 1 : p.w;
    let wide = 0;
    for (let q = c; p.kind[q] === RAMP && p.dir[q] === dir && p.level[q] === p.level[c] && !seen[q]; q += side) {
      seen[q] = 1;
      wide++;
    }
    const [i, k] = [c % p.w, Math.floor(c / p.w)];
    // Up the flight goes (ux, uz), across it (sx, sz).
    const [ux, uz] = [DX[dir]!, DZ[dir]!];
    const [sx, sz] = dir & 1 ? [1, 0] : [0, 1];
    const [x0, z0] = [(i + (dir === 2 ? 1 : 0)) * CELL, (k + (dir === 3 ? 1 : 0)) * CELL];
    const base = p.level[c]! * RISE;
    const long = wide * CELL;
    for (let n = 0; n < MANY; n++) {
      const [a, b] = [(n * CELL) / MANY, ((n + 1) * CELL) / MANY];
      const high = base + ((n + 0.62) * RISE) / MANY;
      let t = 0;
      for (let q = 0; t < long - 0.02; q++) {
        const g = luck(q, n, p.seed + c);
        let e = t + (y.fine < 2 ? 4 : wild ? lerp(0.5, 1.3, g) : lerp(0.9, 2.2, g));
        if (long - e < 0.6) e = long;
        const f = luck(q, n + 50, p.seed + c);
        const [mu, mt] = [(a + b) / 2, (t + e) / 2];
        const [cx, cz] = [x0 + ux * mu + sx * mt, z0 + uz * mu + sz * mt];
        const wall = wallAt(p, cx, cz);
        if (wall > -0.6 && !(wild && f < 0.16)) {
          const m = y.masses.at(cx, cz, zone);
          // u goes across and v up the flight, or the other way round, so that it looks upwards.
          const right = sz * ux - sx * uz > 0;
          plane.ox = cx;
          plane.oz = cz;
          plane.oy = high + (wild ? (y.fine < 2 ? 0.07 : -0.02) : 0);
          [plane.ux, plane.uz, plane.vx, plane.vz] = right ? [sx, sz, ux, uz] : [-sx, -sz, ux, uz];
          const [hw, hd] = [(e - t) / 2 - 0.01, (b - a) / 2];
          const slip = wild ? 0.12 : 0.012;
          [U[0], V[0], U[1], V[1], U[2], V[2], U[3], V[3]] = [-hw + slip * g, -hd - 0.035 + slip * f, hw - slip * f, -hd - 0.035 + slip * g, hw - slip * g, hd + 0.05, -hw + slip * f, hd + 0.05];
          let corners = 4;
          if (f > 0.7) {
            // The lip has broken at one end.
            const cutAt = 0.06 + 0.16 * luck(q, n + 90, p.seed);
            [U[4], V[4]] = [U[0]!, V[0]! + cutAt * 0.6];
            [U[0], V[0]] = [U[0]! + cutAt, V[0]!];
            [U[3], V[3]] = [U[3]!, V[3]!];
            corners = 5;
          }
          cut.out = (g - 0.5) * 0.022 + (wild ? (f - 0.5) * 0.05 : 0);
          // Long slabs may tilt but little, or their ends are under the ground.
          cut.tu = (f - 0.5) * (wild ? (y.fine < 2 ? 0.012 : 0.08) : 0.018);
          cut.tv = (g - 0.6) * (wild ? 0.1 : 0.03);
          cut.bevel = craft.bevel * lerp(0.8, 1.7, f);
          cut.sink = wild ? 0.25 : 0.24;
          cut.low = y.fine < 2;
          cut.edge = 0.9;
          cut.foot = 0.24;
          m.built = wild ? 0.35 : 1;
          m.rock = wild ? 0.65 : 0;
          m.seed = f * 0.98 + 0.01;
          m.wet = 0;
          m.tint = 0.5 * lerp(0.82, 1.22, luck(q, n + 130, p.seed + c));
          m.moss = mossAt(p, cx, cz) * craft.mossy * (wall < 1 ? 1 : 0.6);
          hew(m, corners, plane, cut, lerp(0.75, 1, clamp(wall, 0, 1)));
        }
        t = e;
      }
    }
    yield;
  }
}
