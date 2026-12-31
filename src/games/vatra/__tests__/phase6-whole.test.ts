import { describe, expect, it } from 'vitest';
import { drain } from '../rendering/slices';
import { outside } from '../stage/relief/beyond';
import { archOf, face, frameOf, SPRING } from '../stage/relief/fronts';
import { gates } from '../stage/relief/gates';
import { ground } from '../stage/relief/ground';
import { Masses } from '../stage/relief/mass';
import { ruins } from '../stage/relief/ruins';
import { along, runsOf, spot } from '../stage/relief/run';
import { ledges } from '../stage/relief/steps';
import { vaults } from '../stage/relief/vault';
import { bare, masonry, rimOf, walls } from '../stage/relief/walls';
import { LAVA, ABYSS } from '../stage/glsl-lava';
import { WATER } from '../stage/glsl-water';
import { liquidOf } from '../stage/liquid';
import { Rims } from '../stage/rims';
import { orderOf } from '../maps/passage';
import { AROUND, bankAt, beyondAt, beyondOf, breachAt, covered, mouthsOf } from '../world/beyond';
import { BiomeRegistry } from '../world/biomes/registry';
import { dig } from '../world/dig';
import { cellAt, liftAt, pitAt, wallAt } from '../world/ground';
import { gridHeight } from '../world/outline';
import { BIOMES, CELL, DX, DZ, FLOOR, PIT, RAMP, RISE, type Place } from '../world/plan';
import { laid, reliefOf } from '../world/reliefCraft';
import { WorldChunkStreamer } from '../world/streamer';
import { openingOf, passingsOf } from '../world/transitions';
import { craftOf, ease, Steps } from '../stage/relief/site';
import { hills, luck } from '../world/chance';
import { lands, landOf, Stones, stonesOf, type V3 } from './stones';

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
