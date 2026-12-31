import { describe, expect, it } from 'vitest';
import { drain } from '../rendering/slices';
import { outside } from '../stage/relief/beyond';
import { pits } from '../stage/relief/crags';
import { Masses } from '../stage/relief/mass';
import { along, runsOf } from '../stage/relief/run';
import { ledges } from '../stage/relief/steps';
import { bare, rimOf, walls } from '../stage/relief/walls';
import { orderOf } from '../maps/passage';
import { bankAt, beyondAt, covered } from '../world/beyond';
import { dig } from '../world/dig';
import { floorAt, pitAt, wallAt } from '../world/ground';
import { gridHeight } from '../world/outline';
import { BIOMES } from '../world/plan';
import { CAP, laid, reliefOf } from '../world/reliefCraft';
import { WorldChunkStreamer } from '../world/streamer';
import { craftOf } from '../stage/relief/site';
import { Stones, type V3 } from './stones';

describe('cliffs without holes', () => {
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
});
