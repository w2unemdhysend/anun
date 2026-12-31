import { describe, expect, it } from 'vitest';
import { drain } from '../rendering/slices';
import { cut } from '../stage/relief';
import { pits } from '../stage/relief/crags';
import { Masses } from '../stage/relief/mass';
import { NICHE, walls } from '../stage/relief/walls';
import { brimOf } from '../stage/liquid';
import { build, EACH } from '../stage/build';
import { HOUSE } from '../stage/rims';
import { orderOf } from '../maps/passage';
import { covered } from '../world/beyond';
import { dig } from '../world/dig';
import { floorAt, pitAt, wallAt } from '../world/ground';
import { BIOMES, CELL, DX, DZ, PIT } from '../world/plan';
import { laid, reliefOf } from '../world/reliefCraft';
import { WorldChunkStreamer } from '../world/streamer';
import { craftOf } from '../stage/relief/site';
import { landOf, Stones } from './stones';

describe('walls without holes', () => {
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
});
