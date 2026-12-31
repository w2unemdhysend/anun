import type { BufferGeometry } from 'three';
import type { Kit } from '../art/plan';
import type { BiomeId } from '../world/plan';
import * as kits from './kits';
import type { Slot } from './looks';
import * as pieces from './pieces';
import type { Fine } from './pieces';
import * as sheets from './sheets';
import type { SheetName } from './sheetPlan';

/** Everything a place is put together from. Each part is one draw call for each of the two lands that are to be seen. */
export interface PartSpec {
  /** Which picture its rough parts have, and which the hewn ones. */
  of: Slot | 'lava' | 'relief' | 'decals' | SheetName;
  trims?: Slot;
  /** Switches of the shader, see STONE in ./glsl.ts. Without `code` it is that one. */
  defines?: readonly string[];
  /** `sheet`: one of eight pictures, `gleam`: the light one of them lets through, see ./glsl-sheet.ts. */
  code?: 'leaf' | 'stain' | 'water' | 'foam' | 'eddy' | 'sheet' | 'gleam';
  both?: boolean;
  /** Throws a shadow. `twig`: with holes, as its picture has them. */
  casts?: boolean;
  /** How it glows: a multiple of the glow of the land, or a colour of its own. */
  shine?: number;
  fire?: boolean;
  /** A sculpted shape of art/models.ts by its name. Where it is not there, `make` builds one. */
  kit?: string;
  /** Nobody has sculpted it, but it has a coarser shape from afar all the same. */
  eased?: boolean;
  /** Metres from the hero at which the second and the third of its shapes begin. */
  reach?: readonly [number, number];
  make(fine: Fine, land: BiomeId): BufferGeometry;
}

/** Sculpted, see scripts/vatra/kits_*.py. `up`: it stands or hangs high above the ground. */
const carved = (kit: Kit, casts = false, up = false, reach?: readonly [number, number]): PartSpec => ({
  of: 'wall', trims: 'dressed', kit: `k-${kit}`, casts, ...(up ? { defines: ['CAPPED', 'TOPS'] } : {}), ...(reach ? { reach } : {}), make: (f) => kits.plain(kit, f),
});
/** Higher than a wall. */
const tall = (kit: Kit, more: Partial<PartSpec> = {}): PartSpec => ({ ...carved(kit, true), defines: ['CAPPED'], both: true, reach: [14, 34], ...more });
/** The upper half of another one. */
const above = (kit: Kit, like: Kit): PartSpec => ({ ...carved(kit, false, true, [9, 20]), kit: `k-${like}` });
const CARVED = {
  'k-column': carved('column', true),
  'k-corner': carved('corner', true),
  'k-pillar': carved('pillar', true),
  'k-shaft': carved('shaft', false, true, [9, 20]),
  'k-halfshaft': carved('halfshaft', false, true, [9, 20]),
  'k-crown': carved('crown', false, true, [14, 30]),
  'k-halfcrown': carved('halfcrown', false, true, [14, 30]),
  'k-arch': carved('arch', true),
  'k-archbroken': carved('archbroken', true),
  'k-niche': carved('niche'),
  'k-keeper': carved('keeper', false, true),
  'k-mourner': carved('mourner', false, true),
  'k-warden': carved('warden', false, true),
  'k-balustrade': carved('balustrade', true, false, [10, 24]),
  'k-balustrade-broken': carved('balustrade-broken', true, false, [10, 24]),
  'k-post': carved('post', true, false, [10, 24]),
  'k-stairrail': carved('stairrail', true, false, [10, 24]),
  'k-tomb': carved('tomb', true),
  'k-tomb-open': carved('tomb-open', true),
  'k-brazier': { ...carved('brazier', true), shine: 2.4, fire: true },
  'k-tripod': { ...carved('tripod', true), shine: 2.4, fire: true },
  'k-sconce': carved('sconce', false, false, [8, 18]),
  'k-rubble': carved('rubble', true),
  'k-heap': carved('heap', true),
  'k-debris': carved('debris', false, false, [8, 17]),
  'k-block': carved('block', true, false, [8, 17]),
  'k-stump': carved('stump', true),
  'k-drums': carved('drums', true),
  'k-window': carved('window', false, false, [9, 20]),
  // The carved window that was drawn by hand: its own pictures on ribs that really stand out (scripts/vatra/kits_carving.py).
  'k-carving': { ...carved('carving', true, false, [11, 26]), of: 'relief', defines: ['PANEL'] },
  'k-carvingup': { ...carved('carving', false, true, [14, 30]), of: 'relief', defines: ['PANEL', 'CAPPED'] },
  'k-tracery': carved('tracery', false, true, [16, 34]),
  'k-dado': carved('dado', false, false, [8, 18]),
  'k-swag': carved('swag', false, false, [8, 16]),
  'k-links': { ...carved('links', false, false, [8, 16]), defines: ['CEILING'] },
  'k-chandelier': { ...carved('chandelier', false, false, [10, 22]), defines: ['CEILING'] },
  'k-gate': carved('gate', true),
  'k-gatehead': carved('gatehead', false, true, [16, 34]),
  /* cities */
  'k-fluted': carved('fluted', true),
  'k-fluted-broken': carved('fluted-broken', true),
  'k-flutedup': above('flutedup', 'fluted'),
  'k-roundarch': carved('roundarch', true),
  'k-roundarch-broken': carved('roundarch-broken', true),
  'k-alcove': carved('alcove'),
  'k-fountain': carved('fountain', true),
  'k-obelisk': carved('obelisk', true, false, [14, 34]),
  'k-span': tall('span', { reach: [16, 40] }),
  'k-span-broken': tall('span-broken', { reach: [16, 40] }),
  'k-gable': { ...carved('gable', true, false, [18, 34]), of: 'roof', defines: ['HOUSE', 'CAPPED'] },
  'k-gable-broken': { ...carved('gable-broken', true, false, [18, 34]), of: 'roof', defines: ['HOUSE', 'CAPPED'] },
  'k-tower': tall('tower', { defines: ['CAPPED', 'HOUSE'], reach: [22, 48] }),
  /* the desert */
  'k-lotus': carved('lotus', true),
  'k-lotus-broken': carved('lotus-broken', true),
  'k-lintel': carved('lintel', true),
  'k-lintel-broken': carved('lintel-broken', true),
  'k-signs': carved('signs'),
  'k-pylon': carved('pylon', true, false, [14, 34]),
  'k-colossus': { ...carved('colossus', true), of: 'floor' },
  'k-sandheap': { ...carved('sandheap', false, false, [10, 22]), of: 'floor' },
  /* the jungle, and what is left of walls elsewhere */
  'k-mask': carved('mask'),
  'k-grille': carved('grille'),
  'k-temple': carved('temple', true, false, [14, 34]),
  'k-drumcolumn': carved('drumcolumn', true),
  'k-ruin': carved('ruin', true, false, [14, 34]),
  'k-ruin-corner': carved('ruin-corner', true, false, [14, 34]),
  'k-portal': carved('portal', true, false, [14, 34]),
  /* iron works */
  'k-ironpost': carved('ironpost', true),
  'k-ironup': above('ironup', 'ironpost'),
  'k-ironarch': carved('ironarch', true),
  'k-pipes': carved('pipes', false, false, [9, 20]),
  'k-boiler': { ...carved('boiler', true), shine: 3, fire: true },
  'k-cogs': carved('cogs', false, false, [9, 20]),
  /* what makes high halls look built, see art/orders.ts and scripts/vatra/kits_works.py */
  'k-cornice': carved('cornice', false, true, [11, 24]),
  'k-triforium': carved('triforium', false, true, [17, 34]),
  'k-blind': carved('blind', false, true, [14, 30]),
  'k-roundel': carved('roundel', false, true, [11, 24]),
  'k-bench': carved('bench', true, false, [9, 20]),
  'k-stonedoor': carved('stonedoor', false, false, [11, 24]),
  'k-ossuary': { ...carved('ossuary', false, false, [9, 20]), defines: ['PALE'] },
  'k-bones': { ...carved('bones', false, false, [7, 15]), defines: ['PALE'] },
  'k-pierfoot': carved('pierfoot', false, false, [7, 16]),
  'k-pierhead': carved('pierhead', false, true, [7, 16]),
  'k-balcony': carved('balcony', true, true, [12, 28]),
  'k-lantern': { ...carved('lantern', false, false, [9, 20]), shine: 3, fire: true },
  'k-spout': carved('spout'),
  'k-furnace': { ...carved('furnace', false, true, [14, 32]), shine: 0.75, fire: true },
  'k-hooks': carved('hooks', false, true, [10, 22]),
  'k-irons': carved('irons', false, true, [9, 20]),
  'k-roots': carved('roots', false, true, [12, 26]),
  'k-rockdoor': carved('rockdoor', false, false, [14, 34]),
  'k-altar': carved('altar', true, false, [14, 32]),
  'k-throne': carved('throne', true, false, [14, 32]),
  'k-well': carved('well', true, false, [14, 32]),
  'k-bell': carved('bell', true, false, [14, 32]),
  'k-fallen': carved('fallen', true, false, [14, 32]),
  'k-ladle': { ...carved('ladle', true, false, [14, 32]), shine: 3, fire: true },
  'k-hammer': carved('hammer', true, false, [14, 32]),
  'k-orrery': { ...carved('orrery', true, false, [14, 32]), shine: 1.8 },
  'k-crystals': { ...carved('crystals', true, false, [14, 32]), defines: ['GEM'], shine: 1.1 },
  /* what hangs and moves, see ./rigging.ts */
  'k-bowl': { ...carved('bowl', true, true, [12, 26]), shine: 3, fire: true },
  'k-bowl-torn': carved('bowl-torn', true, false, [9, 20]),
  'k-coil': carved('coil', false, false, [8, 18]),
  'k-weight': carved('weight', true, true, [9, 20]),
  'k-crane': carved('crane', true, false, [10, 22]),
  'k-chain': { ...carved('chain', false, true, [9, 20]), kit: 'k-links' },
  'k-shutpanel': { of: 'panels', code: 'sheet', defines: ['CARVED'], eased: true, reach: [9, 20], make: (f) => sheets.carvedPanel(f) },
  'k-remains': { ...carved('remains', false, false, [9, 20]), kit: 'k-heap' },
  'k-shutdoor': { ...carved('shutdoor', false, false, [11, 24]), kit: 'k-stonedoor' },
  /** The wall over a door, one metre each way. */
  'k-tympan': { of: 'wall', trims: 'dressed', defines: ['CAPPED', 'TOPS'], make: (f) => kits.plain('tympan', f) },
  /** What the mouth of a hidden room is walled up with. */
  'k-slab': { of: 'wall', trims: 'dressed', defines: ['CAPPED'], make: (f) => kits.plain('slab', f) },
  'k-nook': { of: 'wall', trims: 'dressed', make: (f) => kits.plain('nook', f) },
  'k-crag': { of: 'rock', trims: 'rock', defines: ['CAPPED'], make: (f) => kits.plain('crag', f) },
  'k-brow': { of: 'rock', trims: 'rock', defines: ['CAPPED', 'TOPS'], make: (f) => kits.plain('brow', f) },
  /** Where hands and boots have broken an edge. */
  'k-chips': { ...carved('chips', false, false, [12, 26]), defines: ['PALE'] },
  /** The back of a hollow in a wall. The code builds it, there is no file. */
  'k-recess': carved('recess'),
  /* what has a picture of its own, see ./sheets.ts. The code builds what it hangs on */
  'k-glass': { of: 'glass', code: 'sheet', defines: ['PANES'], shine: 1.45, make: () => sheets.glass() },
  'k-lancet': { ...carved('lancet', false, false, [10, 24]), eased: true, make: (f) => sheets.lancetFrame(f) },
  'k-gleam': { of: 'glass', code: 'gleam', shine: 0.8, make: () => pieces.stain() },
  'k-banner': { of: 'banners', code: 'sheet', defines: ['CLOTH'], both: true, eased: true, reach: [12, 26], make: (f) => sheets.cloth(f) },
  'k-rod': { ...carved('rod', false, false, [10, 22]), eased: true, make: (f) => sheets.rod(f) },
  'k-gothic': { of: 'panels', code: 'sheet', defines: ['CARVED'], eased: true, reach: [9, 20], make: (f) => sheets.carvedPanel(f) },
  /* what sells or gives something */
  'k-chest-iron': carved('chest-iron', true, false, [8, 18]),
  'k-chest-silver': carved('chest-silver', true, false, [8, 18]),
  'k-chest-gold': carved('chest-gold', true, false, [9, 20]),
  'k-printer': { ...carved('printer', true, false, [9, 20]), shine: 3, fire: true },
  'k-scrapper': carved('scrapper', true, false, [9, 20]),
  'k-stall': carved('stall', true, false, [8, 18]),
  /** Weapons against a wall, only in the sanctuary. The code builds it. */
  'k-rack': carved('rack', true, false, [12, 26]),
} satisfies Record<`k-${Kit}`, PartSpec>;
export const PARTS = {
  ...CARVED,
  /* what halls are built of, and what is built everywhere */
  floor: { of: 'floor', trims: 'dressed', defines: ['GROUND'], make: () => pieces.floor() },
  /** Roofs one can stand on, and the terraces of temples. */
  deck: { of: 'roof', trims: 'dressed', defines: ['HOUSE', 'GROUND'], make: () => pieces.floor() },
  stair: { of: 'floor', trims: 'dressed', make: () => pieces.stair() },
  wall: { of: 'wall', trims: 'dressed', defines: ['HOUSE', 'TALL'], make: (f) => pieces.wall(f) },
  plate: { of: 'wall', trims: 'dressed', defines: ['TALL'], shine: 2, fire: true, make: (f) => kits.plate(f) },
  ledge: { of: 'wall', trims: 'dressed', make: (f) => pieces.ledge(f) },
  arch: { of: 'wall', trims: 'dressed', defines: ['TALL', 'CAPPED'], both: true, casts: true, make: (f) => pieces.arch(f) },
  vault: { of: 'wall', trims: 'dressed', defines: ['CEILING'], both: true, make: (f) => pieces.vault(f) },
  pier: { of: 'wall', trims: 'dressed', defines: ['TALL', 'CAPPED'], both: true, casts: true, make: (f) => pieces.pier(f) },
  curb: { of: 'wall', trims: 'dressed', make: () => pieces.curb() },
  lintel: { of: 'wall', trims: 'dressed', defines: ['CAPPED'], both: true, make: () => pieces.lintel() },
  lava: { of: 'lava', defines: ['GROUND', 'LAVA'], make: () => pieces.floor() },
  /** The bottom of a deep pit: only fog. */
  chasm: { of: 'floor', defines: ['CHASM'], make: () => pieces.floor() },
  panel: { of: 'relief', trims: 'dressed', defines: ['PANEL'], make: () => pieces.panel() },
  stain: { of: 'decals', code: 'stain', make: () => pieces.stain() },
  sconce: { of: 'wall', trims: 'dressed', make: () => pieces.sconce() },
  bars: { of: 'wall', trims: 'dressed', defines: ['CAPPED'], both: true, make: () => pieces.bars() },
  /* under the sky */
  column: { of: 'wall', trims: 'dressed', defines: ['CAPPED', 'SHAPES'], both: true, casts: true, make: (f) => kits.shaft(f) },
  bow: { of: 'wall', trims: 'dressed', defines: ['CAPPED', 'SHAPES'], both: true, casts: true, make: (f) => kits.bow(f) },
  bank: { of: 'floor', trims: 'rock', defines: ['HOUSE', 'BANK'], make: (f) => kits.bank(f) },
  skirt: { of: 'rock', trims: 'rock', defines: ['HOUSE', 'SKIRT'], make: (f) => kits.skirt(f) },
  /** The ceiling of a cave. */
  lid: { of: 'wall', make: () => kits.lid() },
  cave: { of: 'rock', trims: 'rock', defines: ['BANK', 'CAVE'], make: (f) => kits.cave(f) },
  brink: { of: 'rock', trims: 'dressed', make: (f) => kits.brink(f) },
  front: { of: 'front', trims: 'dressed', defines: ['HOUSE', 'SHAPES'], make: (f) => kits.front(f) },
  /** Doors and shutters. */
  leaf: { of: 'doors', code: 'sheet', defines: ['PLANKS'], make: () => sheets.leaf() },
  roof: { of: 'roof', trims: 'dressed', defines: ['HOUSE', 'SHAPES', 'FLAGS'], make: (f) => kits.roof(f) },
  parapet: { of: 'wall', trims: 'dressed', defines: ['HOUSE'], make: (f) => kits.parapet(f) },
  trunk: { of: 'bark', trims: 'bark', defines: ['CAPPED'], both: true, casts: true, make: (f, l) => kits.trunk(f, l) },
  log: { of: 'bark', trims: 'bark', casts: true, make: (f) => kits.log(f) },
  crown: { of: 'leaves', code: 'leaf', casts: true, make: (f, l) => kits.crown(f, l) },
  sprig: { of: 'leaves', code: 'leaf', defines: ['SHAPES'], make: (f) => kits.sprig(f) },
  boulder: { of: 'rock', trims: 'rock', casts: true, make: (f) => kits.rock(f) },
  stack: { of: 'growth', trims: 'growth', defines: ['CAPPED'], both: true, casts: true, make: (f) => kits.stack(f) },
  spire: { of: 'growth', trims: 'growth', defines: ['CAPPED', 'GLASS'], both: true, casts: true, make: (f) => kits.spire(f) },
  obelisk: { of: 'growth', trims: 'dressed', defines: ['CAPPED'], both: true, casts: true, make: (f) => kits.obelisk(f) },
  shroom: { of: 'growth', trims: 'bark', defines: ['GILLS', 'CAPPED'], both: true, casts: true, shine: 0.55, make: (f) => kits.shroom(f) },
  pad: { of: 'growth', trims: 'bark', defines: ['SQUASH'], both: true, shine: 0.9, make: (f) => kits.pad(f) },
  glowcap: { of: 'growth', trims: 'bark', defines: ['STAYS'], both: true, shine: 1.9, make: (f) => kits.glowcap(f) },
  pod: { of: 'growth', trims: 'bark', defines: ['STAYS'], shine: 0.8, make: (f) => kits.pod(f) },
  crystal: { of: 'rock', trims: 'rock', defines: ['STAYS'], shine: 1.7, make: (f) => kits.crystal(f) },
  boiler: { of: 'growth', trims: 'dressed', defines: ['CAPPED'], both: true, casts: true, shine: 3, fire: true, make: (f) => kits.boiler(f) },
  gear: { of: 'floor', trims: 'dressed', defines: ['SPIN'], make: (f) => kits.gear(f) },
  grate: { of: 'floor', trims: 'dressed', make: (f) => kits.grate(f) },
  lantern: { of: 'wall', trims: 'dressed', defines: ['STAYS'], casts: true, make: (f) => kits.lantern(f) },
  shrine: { of: 'wall', trims: 'dressed', casts: true, shine: 1.6, make: (f) => kits.shrine(f) },
  /* water and air */
  water: { of: 'floor', code: 'water', make: () => pieces.floor() },
  foam: { of: 'floor', code: 'foam', make: () => pieces.stain() },
  eddy: { of: 'floor', code: 'eddy', make: (f) => kits.eddy(f) },
} as const satisfies Record<string, PartSpec>;
export type Part = keyof typeof PARTS;
export const PART_NAMES = Object.keys(PARTS) as Part[];

/** Decor the stage makes itself. Everything else is a baked figure in public/vatra/3d. */
export const OWN: ReadonlySet<string> = new Set(['column', 'trunk', 'boulder', 'stack', 'spire', 'obelisk', 'shroom', 'log', 'boiler', 'lantern', 'glowcap', 'crystal', 'shrine']);
