import type { Slices } from '../../rendering/slices';
import { AROUND, beyondOf, covered } from '../../world/beyond';
import { BiomeRegistry } from '../../world/biomes/registry';
import { hills, luck } from '../../world/chance';
import type { Run } from './run';
import { ease, Steps, zoneOf, type Yard } from './site';
import { crest, masonry, THICK, type Edge } from './walls';

/** What still stands of the walls of an old city above the cliffs and banks: broken pieces against the sky, some with a gate in them. Nobody gets there. */
export function* ruins(y: Yard, first: number): Slices {
  const { p } = y;
  const b = beyondOf(p);
  let id = first;
  const taken: [number, number][] = [];
  const most = y.fine < 2 ? 4 : 9;
  for (let n = 0; n < 900 && taken.length < most; n++) {
    const [i, k] = [Math.floor(luck(n, 1, p.seed + 51) * (b.w - 8)) + 4, Math.floor(luck(n, 2, p.seed + 51) * (b.d - 8)) + 4];
    const c = k * b.w + i;
    const far = b.far[c]!;
    const cell = b.cell[c]!;
    if (cell < 0 || far < 3 || far > 8 || b.high[c] !== b.high[c]) continue;
    const zone = zoneOf(p, cell);
    const land = BiomeRegistry[zone ? p.from! : p.biome];
    if (!land.open || covered(p, cell) || (land.rim !== 'cliff' && land.rim !== 'grove') || land.id === 'glacier') continue;
    const [x, z] = [i - AROUND, k - AROUND];
    if (taken.some(([a, o]) => Math.hypot(a - x, o - z) < 17)) continue;
    // Along the edge: across the way that leads out.
    const [gx, gz] = [b.far[c + 1]! - b.far[c - 1]!, b.far[c + b.w]! - b.far[c - b.w]!];
    const l = Math.hypot(gx, gz);
    if (l < 0.5) continue;
    const turn = Math.atan2(gx, gz) + (luck(n, 3, p.seed + 51) - 0.5) * 0.7;
    const [nx, nz] = [-Math.sin(turn), -Math.cos(turn)];
    const gate = luck(taken.length, 4, p.seed) < 0.34 || taken.length === 1;
    const long = gate ? 11 : 6 + 8 * luck(n, 5, p.seed);
    const [tx, tz] = [nz, -nx];
    let low = Infinity;
    for (let s = -long / 2; s <= long / 2; s++) {
      const q = Math.round(z + tz * s + AROUND) * b.w + Math.round(x + tx * s + AROUND);
      const h = b.high[q];
      low = Math.min(low, h === h && h !== undefined && b.far[q]! > 1.6 ? h : -Infinity);
    }
    if (low === -Infinity) continue;
    taken.push([x, z]);
    const tall = (gate ? 6.5 : 3.5) + 3.5 * luck(n, 6, p.seed);
    const craft = y.craft(zone);
    const steps = new Steps(-40, 70, craft.course[0] * 1.1, craft.course[1] * 1.25, p.seed + n);
    const mid = long * (gate ? 0.5 : luck(n, 7, p.seed));
    /** Measured from its one end, whichever side one looks from. */
    const up = (s: number): number => {
      const fall = ease(gate ? 3.4 : 1, long * 0.62, Math.abs(s - mid));
      return low + tall * (1 - 0.86 * fall) - 1.7 * Math.floor(hills(s * 0.8, n, 621) * 2.6) * 0.5 - (gate && Math.abs(s - mid) < 2.4 ? 0 : 0.5 * luck(Math.floor(s * 1.3), n, 622));
    };
    const arch = (s: number): number => {
      const e = Math.abs(s - mid);
      return gate && e < 1.9 ? low + 2.6 + 2.1 * Math.sqrt(1 - (e / 1.9) ** 2 * 0.96) : low - 0.4;
    };
    for (const side of [1, -1] as const) {
      const run: Run = { x: [], z: [], s: [], cell: [], low: [], long, rock: 0, pit: false, bend0: 0, bend1: 0, ax: nx * side, az: nz * side, bx: nx * side, bz: nz * side, closed: false, torn: false, id: id++ };
      const many = Math.ceil(long);
      for (let q = 0; q <= many; q++) {
        const s = (q / many) * long;
        run.x.push(x + (tx * (s - long / 2) + (nx * THICK) / 2) * side);
        run.z.push(z + (tz * (s - long / 2) + (nz * THICK) / 2) * side);
        run.s.push(s);
        run.cell.push(cell);
        run.low.push(-1);
      }
      const at = (s: number): number => (side > 0 ? s : long - s);
      const [lo, hi]: [Edge, Edge] = [(s) => arch(at(s)), (s) => up(at(s))];
      yield* masonry(y, run, { lo, hi, steps, long: craft.stone, craft, stands: false });
      if (side > 0) yield* crest(y, run, { top: (s) => hi(s) - 0.1, deep: THICK, over: 0.02, long: [0.5, 1.1], thick: 0.5, wild: 0.3, craft, tint: 0.8 });
    }
    yield;
  }
}
