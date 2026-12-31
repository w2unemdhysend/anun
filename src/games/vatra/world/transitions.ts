import { covered } from './beyond';
import { BiomeRegistry } from './biomes/registry';
import { luck } from './chance';
import { pitAt, wallAt } from './ground';
import { gridHeight } from './outline';
import { CELL, DX, DZ, VOID, type BiomeId, type Place } from './plan';

/**
 * Where one land of a place becomes the other. The way there leads through a short tunnel, and in its middle the lands meet: the ground
 * has the same height on both sides there. What stands over that border and before both ends of the tunnel depends on the two lands.
 */
export type Gateway =
  /** A broken arch with a shimmering rim, buttresses beside it, pieces of stone circling around it. */
  | 'portal'
  /** Rock that has broken open. */
  | 'cave'
  /** Hewn stone with an arch and two towers. */
  | 'gatehouse'
  /** Rock that is held together by roots, across the way and down its sides. */
  | 'roots'
  /** Arches of an old aqueduct that crosses the way and goes on to both sides. */
  | 'viaduct'
  /** The gate of a town, one of its towers has fallen. */
  | 'citygate'
  /** A house over the arch where one had to pay. */
  | 'tollhouse';
export const GATEWAYS: readonly Gateway[] = ['portal', 'cave', 'gatehouse', 'roots', 'viaduct', 'citygate', 'tollhouse'];

const TOWNS: ReadonlySet<BiomeId> = new Set<BiomeId>(['citadel', 'canals']);
/** Lands where something grows thick enough for its roots to hold a hill together. */
const WOODED: ReadonlySet<BiomeId> = new Set<BiomeId>(['pinewood', 'jungle', 'ashwood', 'fungal']);
/** Lands of bare rock, sand and ice: nobody has built at their edges. */
const BARE: ReadonlySet<BiomeId> = new Set<BiomeId>(['coast', 'dunes', 'glacier']);

/** Every kind that suits two lands, whichever of them one comes from. */
export function kindsFor(a: BiomeId, b: BiomeId): readonly Gateway[] {
  const either = (of: ReadonlySet<BiomeId>): boolean => of.has(a) || of.has(b);
  if (a === 'astral' || b === 'astral') return ['portal'];
  const [open, other] = [BiomeRegistry[a].open, BiomeRegistry[b].open];
  if (either(TOWNS)) return TOWNS.has(a) && TOWNS.has(b) ? ['citygate', 'tollhouse'] : open && other ? ['viaduct', 'citygate', 'tollhouse'] : ['gatehouse', 'citygate'];
  // Woods without a sky are no hall either.
  if (a === 'fungal' || b === 'fungal') return ['roots', 'cave'];
  if (open && other) return either(WOODED) && !either(BARE) ? ['roots', 'cave'] : ['cave', 'gatehouse'];
  if (!open && !other) return ['gatehouse'];
  return either(BARE) ? ['cave', 'gatehouse'] : ['roots', 'cave', 'gatehouse'];
}
/** Which of them it is at this one. `seed`: a number of the place. */
export function gatewayOf(a: BiomeId, b: BiomeId, seed: number): Gateway {
  const list = kindsFor(a, b);
  return list[Math.min(list.length - 1, Math.floor(luck(seed, 7, 7001) * list.length))]!;
}

/** What stands before a tunnel that has nothing to do with a border: a hill of the land itself. */
export function openingOf(p: Place, cell: number): Gateway {
  const land = p.zone[cell] && p.from ? p.from : p.biome;
  const n = luck(p.seed, cell, 7003);
  return WOODED.has(land) ? (n < 0.35 ? 'roots' : n < 0.6 ? 'cave' : 'gatehouse') : BARE.has(land) ? (n < 0.6 ? 'cave' : 'gatehouse') : 'gatehouse';
}

/** One end of the tunnel. */
export interface Exit {
  land: BiomeId;
  zone: 0 | 1;
  /** Metres from the border. */
  long: number;
  /** Whether there is a sky over it from there on. */
  airy: boolean;
}
export interface Passing {
  kind: Gateway;
  /** The middle of the border, on the ground. */
  x: number;
  y: number;
  z: number;
  /** The way out of the land before (zone 1) into the other one (zone 0). */
  nx: number;
  nz: number;
  /** Metres from wall to wall on the grid. */
  wide: number;
  /** The end in zone 0, straight on, and the one in zone 1. */
  ends: readonly [Exit, Exit];
  /** The cell before the border, in zone 1. */
  cell: number;
}
/** How far one looks for the end of a tunnel. */
const FAR = 40;

/** All of them in a place. There is more than one when both lands have a second way to each other. */
export function passingsOf(p: Place): Passing[] {
  if (!p.from) return [];
  const out: Passing[] = [];
  const left = new Map(p.pass.map((g) => [g.k * p.w + g.i, g]));
  while (left.size) {
    const g = left.values().next().value!;
    const [ti, tk] = [Math.abs(DZ[g.dir]!), Math.abs(DX[g.dir]!)];
    const step = tk * p.w + ti;
    let first = g.k * p.w + g.i;
    while (left.get(first - step)?.dir === g.dir) first -= step;
    let many = 0;
    for (; left.get(first + step * many)?.dir === g.dir; many++) left.delete(first + step * many);
    const [i, k] = [first % p.w, Math.floor(first / p.w)];
    const [nx, nz] = [DX[g.dir]!, DZ[g.dir]!];
    const x = (i + (ti * many + (nx ? nx + 1 : 0)) / 2) * CELL;
    const z = (k + (tk * many + (nz ? nz + 1 : 0)) / 2) * CELL;
    const cell = first + step * (many >> 1);
    const end = (s: 1 | -1): Exit => {
      const zone = s > 0 ? 0 : 1;
      let long = 0;
      let airy = false;
      for (; long < FAR; long += CELL) {
        const c = Math.floor((z + nz * s * (long + 2)) / CELL) * p.w + Math.floor((x + nx * s * (long + 2)) / CELL);
        if (p.kind[c] === VOID || p.kind[c] === undefined) break;
        if (!covered(p, c)) {
          airy = true;
          break;
        }
      }
      return { land: zone ? p.from! : p.biome, zone, long, airy };
    };
    out.push({ kind: gatewayOf(p.biome, p.from, p.seed + out.length), x, z, y: gridHeight(p, cell, x - nx * 0.05, z - nz * 0.05), nx, nz, wide: many * CELL, ends: [end(1), end(-1)], cell });
  }
  return out;
}

/** From where to where the way is open at the border, along it (to the right of who comes out of the land before: below zero is left). */
export function spanOf(p: Place, q: Passing): [number, number] {
  // The narrower of both sides counts: one of the lands may open out right behind it, or have no wall at all, only the abyss on either hand.
  const open = (x: number, z: number): boolean => wallAt(p, x, z) > 0.02 && pitAt(p, x, z) > 0;
  const end = (side: -1 | 1): number => {
    for (let a = q.wide / 2 + 2.4; a > 1; a -= 0.1) if ([-0.5, 0.5].every((b) => open(q.x + q.nz * a * side + q.nx * b, q.z - q.nx * a * side + q.nz * b))) return a * side;
    return side;
  };
  return [end(-1), end(1)];
}
export interface Portal {
  /** The middle of its arch along the border, its inner half width, the height at which it begins to bend, and its crown. */
  a: number;
  half: number;
  foot: number;
  top: number;
  /** Where its stones have come loose, 0 to 1 along the arch. */
  gone: readonly [number, number];
}
/** The one shape for whoever cuts the arch and for whoever draws what is in it. */
export function portalOf(p: Place, q: Passing, left: number, right: number): Portal {
  const half = (right - left) / 2 + 0.05;
  const into = q.cell + q.nx + q.nz * p.w;
  const foot = q.y + 2.3;
  const over = covered(p, q.cell) || covered(p, into) ? Math.min(p.high[q.cell]!, p.high[into]!) + 0.4 : Infinity;
  const at = luck(p.seed, 5, 703) < 0.5 ? 0.3 : 0.53;
  return { a: (left + right) / 2, half, foot, top: Math.min(foot + half, over, q.y + 8), gone: [at, at + 0.17] };
}
