import type { Slices } from '../../rendering/slices';
import { bedsBy, bedsOf, KERB, kerbOf, PROUD } from '../../world/beds';
import { cellAt, liftAt, wallAt } from '../../world/ground';
import { gridHeight } from '../../world/outline';
import { FLOOR, type Place } from '../../world/plan';
import { mossAt } from '../../world/soil';
import { BED } from './ground';
import { lerp, zoneOf, type Yard } from './site';
import { hew, U, V, type Cut, type Plane } from './stone';

const plane: Plane = { ox: 0, oy: 0, oz: 0, ux: 1, uy: 0, uz: 0, vx: 0, vy: 0, vz: -1 };
const cut: Cut = { out: 0, tu: 0, tv: 0, bevel: 0.03, sink: 0.3, edge: 0.88, foot: 0.3 };

/** The stones that somebody has set around the trees of a town (world/beds.ts). */
export function* kerbs(y: Yard): Slices {
  const { p } = y;
  for (const [n, b] of bedsOf(p).entries()) {
    if (b.kerb === 'none') continue;
    for (const q of kerbOf(b)) {
      const c = cellAt(p, q.x, q.z);
      if (c < 0 || p.kind[c] !== FLOOR || wallAt(p, q.x, q.z) < 0.06) continue;
      const zone = zoneOf(p, c);
      const craft = y.craft(zone);
      const m = y.masses.at(q.x, q.z, zone);
      plane.ox = q.x;
      plane.oz = q.z;
      plane.oy = gridHeight(p, c, q.x, q.z) + liftAt(p, q.x, q.z);
      // Along the bed and out of it, seen from above. A ring has shorter stones on its inside.
      const [tx, tz] = [-q.nz, q.nx];
      const inner = b.kerb === 'ring' ? (b.r - KERB / 2) / b.r : 1;
      for (const [k, [s, o]] of ([[-1, 1], [1, 1], [1, -1], [-1, -1]] as const).entries()) {
        const long = s * (q.half * (b.kerb === 'ring' ? (o < 0 ? inner : 2 - inner) : 1) - 0.008);
        U[k] = tx * long + q.nx * o * KERB * 0.5;
        V[k] = -(tz * long + q.nz * o * KERB * 0.5);
      }
      const f = (q.own * 37) % 1;
      // Roots have lifted some of them.
      const lean = q.own < 0.3 ? 0.13 : 0.02;
      cut.out = PROUD + (f - 0.5) * 0.02 + (q.own < 0.3 ? 0.03 : 0);
      cut.tu = (f - 0.5) * 2 * lean;
      cut.tv = (((f * 13) % 1) - 0.5) * 2 * lean;
      cut.bevel = craft.bevel * lerp(0.9, 1.5, f);
      cut.sink = BED + 0.2;
      cut.low = y.fine < 2;
      m.built = 1;
      m.rock = 0;
      m.wet = 0;
      m.seed = f * 0.98 + 0.01;
      m.tint = 0.5 * lerp(0.86, 1.2, (f * 7) % 1);
      m.moss = mossAt(p, q.x, q.z, c) * craft.mossy;
      hew(m, 4, plane, cut);
    }
    if (n % 3 === 2) yield;
  }
}

/** Where a slab around x, z has to end because a tree has its bed there: a line, as its way into the bed and how far away it is. null: nowhere. */
export function endsAtBed(p: Place, x: number, z: number): { nx: number; nz: number; far: number } | null {
  let best: { nx: number; nz: number; far: number } | null = null;
  for (const b of bedsBy(p, x, z)) {
    if (b.kerb === 'none') continue;
    const [dx, dz] = [x - b.x, z - b.z];
    const l = b.kerb === 'ring' ? Math.hypot(dx, dz) || 1 : Math.max(Math.abs(dx), Math.abs(dz));
    const far = l - b.r - KERB / 2 - 0.012;
    if (far > 1.6 || (best && best.far < far)) continue;
    const along = b.kerb === 'ring' ? [dx / l, dz / l] : Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)];
    best = { nx: -along[0]!, nz: -along[1]!, far };
  }
  return best;
}
