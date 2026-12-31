import type { Slices } from '../../rendering/slices';
import { BiomeRegistry } from '../../world/biomes/registry';
import { hills, luck } from '../../world/chance';
import { floorAt } from '../../world/ground';
import { FLOOR } from '../../world/plan';
import { FINE } from '../../world/reliefCraft';
import { bedAt } from '../../world/beds';
import { wholeAt } from '../../world/soil';
import { footing } from './ground';
import { ease, lerp, zoneOf, type Yard } from './site';
import { hew, U, V, type Cut, type Plane } from './stone';

const plane: Plane = { ox: 0, oy: 0, oz: 0, ux: 0, uy: 0, uz: 0, vx: 0, vy: 0, vz: 0 };
const cut: Cut = { out: 0, tu: 0, tv: 0, bevel: 0, sink: 0, edge: 0.75, foot: 0.3 };
/** How stony the open lands are. */
const WILD: Readonly<Record<string, number>> = { coast: 1, dunes: 0.35, glacier: 0.5, ashwood: 0.4, pinewood: 0.25, jungle: 0.3, fungal: 0.6 };

/** Small broken stones: at the foot of walls, along rims, and where slabs are gone. */
export function* scree(y: Yard): Slices {
  const { p, r, fine } = y;
  if (fine < 2) return;
  const { w, d, own, wall, pit, edge } = r;
  const sw = w - 1;
  const much = fine > 3 ? 1 : fine > 2 ? 0.75 : 0.4;
  for (let k = 0; k < d - 1; k++) {
    for (let i = 0; i < sw; i++) {
      const c = own[k * sw + i]!;
      if (c < 0 || p.kind[c] !== FLOOR) continue;
      const at = k * w + i;
      const [far, rim] = [wall[at]!, pit[at]!];
      const land = BiomeRegistry[p.zone[c] ? p.from! : p.biome];
      const wild = land.kin === 'woods' || land.kin === 'wilds';
      const [cx, cz] = [(i + 0.5) * FINE, (k + 0.5) * FINE];
      const heap = ease(0.45, 0.8, hills(cx * 0.35, cz * 0.35, 701));
      const whole = wild ? 0.6 : Math.max(bedAt(p, cx, cz), wholeAt(p, cx, cz, c));
      let many = (ease(1.3, 0.1, far) * 1.1 + ease(1.9, 0.1, rim) * 1.9) * (0.25 + heap) + (1 - whole) * 1.5 * (0.3 + heap) + 0.05 * heap;
      many *= much * (wild ? (WILD[land.id] ?? 0.4) : land.id === 'citadel' || land.id === 'canals' || land.id === 'astral' ? 0.45 : 1);
      for (let n = 0; many > luck(i * 7 + n, k, 702); n++, many -= 1) {
        const [x, z] = [(i + luck(i * 5 + n, k, 703)) * FINE, (k + luck(i * 5 + n, k, 704)) * FINE];
        const g = luck(i * 5 + n, k, 705);
        const f = luck(i * 5 + n, k, 706);
        // Few are large.
        const size = 0.025 + 0.055 * g + 0.13 * g ** 6;
        const h = floorAt(p, x, z);
        if (!Number.isFinite(h)) continue;
        const zone = zoneOf(p, c);
        const m = y.masses.at(x, z, zone);
        const a = f * 6.283;
        [plane.ux, plane.uz] = [Math.cos(a), Math.sin(a)];
        [plane.vx, plane.vz] = [Math.sin(a), -Math.cos(a)];
        [plane.ox, plane.oy, plane.oz] = [x, h - 0.015, z];
        const corners = size > 0.07 ? 5 : 4;
        for (let q = 0; q < corners; q++) {
          const t = ((q + 0.55 * (luck(i * 9 + q, k + n, 707) - 0.5)) / corners) * 6.283;
          const l = size * lerp(0.75, 1.25, luck(i * 9 + q, k + n, 708));
          [U[q], V[q]] = [Math.cos(t) * l * 1.25, Math.sin(t) * l * 0.85];
        }
        cut.out = size * lerp(0.6, 1.05, f) * 0.95;
        cut.tu = (g - 0.5) * 0.7;
        cut.tv = (luck(i, k + n, 709) - 0.5) * 0.7;
        cut.bevel = size * 0.42;
        cut.sink = 0.03;
        cut.low = true;
        const hewn = !wild && f > 0.55;
        m.built = hewn ? 1 : 0;
        m.rock = hewn ? 0 : 1;
        m.seed = f * 0.98 + 0.01;
        m.tint = 0.5 * lerp(0.7, 1.25, luck(i + n, k, 710));
        m.moss = m.wet = 0;
        hew(m, corners, plane, cut, footing(far, edge[at]!), 4e-4);
      }
    }
    if (k % 6 === 5) yield;
  }
}
