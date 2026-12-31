import { describe, expect, it } from 'vitest';
import { drain } from '../rendering/slices';
import { cut } from '../stage/relief';
import { outside } from '../stage/relief/beyond';
import { pits } from '../stage/relief/crags';
import { Masses } from '../stage/relief/mass';
import { ledges } from '../stage/relief/steps';
import { cutAfar } from '../stage/relief/afar';
import { orderOf } from '../maps/passage';
import { AROUND, beyondAt, beyondOf, covered } from '../world/beyond';
import { BiomeRegistry } from '../world/biomes/registry';
import { dig } from '../world/dig';
import { floorAt, kindAt, pitAt, wallAt } from '../world/ground';
import { gridHeight } from '../world/outline';
import { BIOMES, CELL, DX, DZ, FLOOR, PIT } from '../world/plan';
import { laid, reliefOf } from '../world/reliefCraft';
import { planted } from '../world/thicket';
import { WorldChunkStreamer } from '../world/streamer';
import { craftOf } from '../stage/relief/site';
import { Stones, type V3 } from './stones';

describe('ground without holes', () => {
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
});
