import { covered } from '../world/beyond';
import { landAt } from '../world/biomes/registry';
import { cellAt, floorAt, sees } from '../world/ground';
import { waterAt } from '../world/nature';
import type { BiomeId, Place } from '../world/plan';
import { mossAt, wholeAt } from '../world/soil';

/** What a foot can come down on. Each of them has its own recorded steps: `steps-stone` and so on, see scripts/vatra/sound. */
export const SURFACES = ['stone', 'wet', 'wood', 'metal', 'leaves', 'grass', 'earth', 'gravel', 'sand', 'snow', 'ice', 'water', 'soft', 'ash'] as const;
export type Surface = (typeof SURFACES)[number];

/** Ground on which a shoulder does not knock and rain does not ring. */
export const SOFT_GROUND: ReadonlySet<Surface> = new Set<Surface>(['leaves', 'grass', 'earth', 'sand', 'snow', 'soft', 'ash', 'water']);

/** What a land is under one's feet: where somebody has paved it, and where nobody has. The picture lays its slabs by the same rule (world/soil). */
const LIES: Record<BiomeId, readonly [paved: Surface, bare: Surface]> = {
  crypts: ['stone', 'earth'],
  catacombs: ['stone', 'gravel'],
  nave: ['stone', 'gravel'],
  foundry: ['metal', 'ash'],
  pinewood: ['stone', 'leaves'],
  jungle: ['stone', 'leaves'],
  ashwood: ['stone', 'leaves'],
  fungal: ['stone', 'soft'],
  citadel: ['stone', 'gravel'],
  canals: ['stone', 'earth'],
  astral: ['stone', 'gravel'],
  coast: ['stone', 'sand'],
  dunes: ['stone', 'sand'],
  glacier: ['stone', 'snow'],
};
/** Where moss and grass grow over what is bare. */
const GREEN: ReadonlySet<BiomeId> = new Set<BiomeId>(['pinewood', 'jungle', 'citadel', 'canals']);
/** Metres from the water in which the slabs are wet. The canals drip everywhere. */
const SPLASH = 0.5;
const DAMP = 2.6;

/** What a fight has left lying there, as far as one hears it. */
export interface Left {
  kind: string;
  x: number;
  y: number;
  z: number;
  r: number;
}
const LEAVES: Readonly<Record<string, Surface>> = { water: 'water', cold: 'ice', oil: 'wet' };

function near(p: Place, x: number, z: number, by: number): boolean {
  let y: number | null = null;
  for (const q of p.water) {
    const off = q.r ? Math.hypot(q.x - x, q.z - z) - q.r : Math.max(Math.abs(q.x - x) - q.w / 2, Math.abs(q.z - z) - q.d / 2);
    if (off < by && Math.abs((y ??= floorAt(p, x, z)) - q.y) < 1) return true;
  }
  return false;
}

/** What one steps on at a point. `y` is where the foot is: above the floor there can only be something that lies on it. */
export function surfaceAt(p: Place, x: number, z: number, zones: readonly Left[] = [], y?: number): Surface {
  const c = cellAt(p, x, z);
  if (c < 0) return LIES[p.biome][0];
  const floor = floorAt(p, x, z);
  if (y !== undefined && y > floor + 0.25)
    for (const d of p.decor) if ((d.kind === 'log' || d.kind === 'stump' || d.kind === 'trunk') && Math.hypot(d.x - x, d.z - z) < 1.6 * d.size + 0.4) return 'wood';
  // The youngest one lies on top.
  for (let i = zones.length - 1; i >= 0; i--) {
    const q = zones[i]!;
    const s = LEAVES[q.kind];
    if (s && Math.abs(q.y - (y ?? q.y)) < 1.5 && (q.x - x) ** 2 + (q.z - z) ** 2 < q.r * q.r) return s;
  }
  if (p.ice.some((q) => (q.x - x) ** 2 + (q.z - z) ** 2 < q.r * q.r)) return 'ice';
  if (waterAt(p, x, floor, z)) return 'water';
  if (p.gears.some((q) => (q.x - x) ** 2 + (q.z - z) ** 2 < q.r * q.r)) return 'metal';
  const land = landAt(p, c % p.w, Math.floor(c / p.w)).id;
  const [paved, bare] = LIES[land];
  if (wholeAt(p, x, z, c) >= 0.5) return paved === 'stone' && near(p, x, z, land === 'canals' ? DAMP : SPLASH) ? 'wet' : paved;
  return GREEN.has(land) && mossAt(p, x, z, c) > 0.6 ? 'grass' : bare;
}

/** What a boot meets that is set against a wall. */
export type Wall = 'stone' | 'wood' | 'metal' | 'ice';
const PILLARS: Readonly<Record<string, Wall>> = { trunk: 'wood', log: 'wood', stump: 'wood', shroom: 'wood', boiler: 'metal', column: 'stone', boulder: 'stone', stack: 'stone', spire: 'stone', obelisk: 'stone' };
/** `nx`, `nz` look out of the wall. Pillars and trunks count as walls as well. */
export function wallOf(p: Place, x: number, z: number, nx = 0, nz = 0): Wall {
  const c = cellAt(p, x, z);
  const land = landAt(p, c < 0 ? -1 : c % p.w, c < 0 ? -1 : Math.floor(c / p.w));
  const [ax, az] = [x - nx * 0.6, z - nz * 0.6];
  for (const d of p.decor) {
    const s = PILLARS[d.kind];
    if (s && (d.x - ax) ** 2 + (d.z - az) ** 2 < (d.size + 0.6) ** 2) return s;
  }
  if (land.id === 'foundry') return 'metal';
  if (land.id === 'glacier') return 'ice';
  // Round open woods there is no rock: what stands there has grown.
  return land.rim === 'grove' && (c < 0 || !covered(p, c)) ? 'wood' : 'stone';
}

/** Metres: farther off the air has already taken what a wall would take. */
const CORNER = 30;

/** Is there nothing between an ear and what sounds at a point? In the rock and beyond the map there is no floor: there the height of the ear is taken. */
export function hears(p: Place, ear: { x: number; y: number; z: number }, x: number, z: number): boolean {
  if (!(Math.hypot(x - ear.x, z - ear.z) < CORNER)) return true;
  const floor = floorAt(p, x, z);
  return sees(p, ear.x, ear.y, ear.z, x, Number.isFinite(floor) ? floor + 1.4 : ear.y, z);
}

/** What one will walk on in a place, for whoever fetches the steps before the first one. The rest is fetched when a foot first meets it. */
export function groundsOf(p: Place): Surface[] {
  const out = new Set<Surface>();
  for (const land of p.from ? [p.biome, p.from] : [p.biome]) LIES[land].forEach((s) => out.add(s));
  if (p.water.length) out.add('water').add('wet');
  if (p.ice.length) out.add('ice');
  if (GREEN.has(p.biome)) out.add('grass');
  return [...out];
}
