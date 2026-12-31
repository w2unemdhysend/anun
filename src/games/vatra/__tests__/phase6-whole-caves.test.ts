import { describe, expect, it } from 'vitest';
import { drain } from '../rendering/slices';
import { cut } from '../stage/relief';
import { Masses } from '../stage/relief/mass';
import { along, runsOf, spot } from '../stage/relief/run';
import { vaults } from '../stage/relief/vault';
import { bare, walls } from '../stage/relief/walls';
import { orderOf } from '../maps/passage';
import { breachAt, covered } from '../world/beyond';
import { dig } from '../world/dig';
import { cellAt, floorAt, pitAt, wallAt } from '../world/ground';
import { gridHeight } from '../world/outline';
import { BIOMES, CELL, DX, DZ } from '../world/plan';
import { laid, reliefOf } from '../world/reliefCraft';
import { WorldChunkStreamer } from '../world/streamer';
import { craftOf } from '../stage/relief/site';
import { Stones } from './stones';

describe('caves without holes', () => {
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
});
