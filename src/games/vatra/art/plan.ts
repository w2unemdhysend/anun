import { CLOTH, PANEL, TORN, WINDOW } from '../stage/sheetPlan';
import { BiomeRegistry } from '../world/biomes/registry';
import { luck } from '../world/chance';
import { covered } from '../world/beyond';
import { cellAt, floorAt, liftAt, pitAt, wallAt } from '../world/ground';
import { grainAt } from '../world/outline';
import { inFlight } from '../world/site';
import { CELL, FLOOR, RAMP, RISE, type Bay, type BiomeId, type Place, type Post } from '../world/plan';
import { dressRims, dressWalls } from './orders';

/**
 * Which carved things stand where. Decided once for each place, at the end of `dig()`, because what is in the way has to be in the rules too.
 * Pure numbers and no pictures: art/dress.ts sets them up.
 */
export type Kit =
  | 'column' | 'corner' | 'pillar' | 'shaft' | 'halfshaft' | 'crown' | 'halfcrown'
  | 'arch' | 'archbroken' | 'niche' | 'keeper' | 'mourner' | 'warden'
  | 'balustrade' | 'balustrade-broken' | 'post' | 'stairrail' | 'tomb' | 'tomb-open'
  | 'brazier' | 'tripod' | 'sconce' | 'rubble' | 'heap' | 'debris' | 'block' | 'stump' | 'drums'
  | 'window' | 'carving' | 'carvingup' | 'tracery' | 'dado' | 'swag' | 'links' | 'chandelier' | 'gate' | 'gatehead'
  | 'fluted' | 'fluted-broken' | 'flutedup' | 'roundarch' | 'roundarch-broken' | 'alcove' | 'fountain' | 'obelisk' | 'span' | 'span-broken' | 'gable' | 'gable-broken' | 'tower'
  | 'lotus' | 'lotus-broken' | 'lintel' | 'lintel-broken' | 'signs' | 'pylon' | 'colossus' | 'sandheap'
  | 'mask' | 'grille' | 'temple' | 'drumcolumn' | 'ruin' | 'ruin-corner' | 'portal'
  | 'ironpost' | 'ironup' | 'ironarch' | 'pipes' | 'boiler' | 'cogs'
  | 'cornice' | 'triforium' | 'blind' | 'roundel' | 'bench' | 'stonedoor' | 'ossuary' | 'bones' | 'pierfoot' | 'pierhead' | 'balcony' | 'lantern'
  | 'altar' | 'throne' | 'well' | 'bell' | 'fallen' | 'ladle' | 'hammer' | 'orrery'
  | 'furnace' | 'hooks' | 'spout' | 'rockdoor' | 'irons' | 'roots' | 'crystals'
  | 'bowl' | 'bowl-torn' | 'coil' | 'weight' | 'crane' | 'chain' | 'shutpanel' | 'shutdoor' | 'remains' | 'chips' | 'tympan' | 'slab' | 'crag' | 'brow' | 'nook'
  | 'recess' | 'glass' | 'lancet' | 'gleam' | 'banner' | 'rod' | 'gothic' | 'chest-iron' | 'chest-silver' | 'chest-gold' | 'printer' | 'scrapper' | 'stall' | 'rack';

export interface Piece {
  kit: Kit;
  x: number;
  y: number;
  z: number;
  /** Its front looks where (sin turn, cos turn) points. */
  turn: number;
  zone: 0 | 1;
  /** It belongs to the upper part of a wall and does not follow the ground below it. 2: from above it goes together with the vault. */
  up?: 1 | 2;
  sx?: number;
  sy?: number;
  sz?: number;
  /** How much it climbs for each metre along itself. */
  slant?: number;
  /** The ground below it, if it does not stand on it. */
  foot?: number;
  /** Which picture of its sheet it has, see stage/sheets.ts. */
  cell?: number;
  /** Half of its length, if it is long: then the lower end says how deep the other goes into the ground. */
  wide?: number;
}

/** What a land is built with. By its outlines alone each is told from the others. */
interface Order {
  /** Across an opening: whole, and what is left of one. */
  arch: Kit;
  torn: Kit;
  /** Half in the wall, in a corner, free in the room, and broken off. */
  half: Kit;
  corner: Kit;
  free: Kit;
  stump: Kit;
  /** A free one is so much thicker than its file. */
  stout: number;
  /** What goes on from there up to the vault, behind which it ends, and how long one piece of it is. */
  up: readonly [free: Kit, half: Kit, long: number] | null;
  crown: readonly [free: Kit, half: Kit] | null;
  /** What stands where RELIEF has left a hollow in the wall, who stands in it, and what is on a wall that is only a wall. */
  hollow: readonly Kit[];
  figures: readonly Kit[];
  face: readonly Kit[];
}
const GOTHIC: Order = {
  arch: 'arch', torn: 'archbroken', half: 'column', corner: 'corner', free: 'pillar', stump: 'stump', stout: 1, up: ['shaft', 'halfshaft', 3], crown: ['crown', 'halfcrown'],
  hollow: ['niche'], figures: ['keeper', 'mourner', 'warden'], face: ['window'],
};
const IRON: Order = { ...GOTHIC, arch: 'ironarch', torn: 'ironarch', half: 'ironpost', corner: 'ironpost', free: 'ironpost', up: ['ironup', 'ironup', 3.56], crown: null, hollow: ['cogs', 'pipes'], figures: [], face: ['pipes'] };
const TOWN: Order = { ...GOTHIC, arch: 'roundarch', torn: 'roundarch-broken', half: 'fluted', corner: 'fluted', free: 'fluted', stump: 'fluted-broken', stout: 1.5, up: ['flutedup', 'flutedup', 3.56], crown: null, hollow: ['alcove'], figures: ['keeper', 'warden'], face: [] };
const SAND: Order = { ...TOWN, arch: 'lintel', torn: 'lintel-broken', half: 'lotus', corner: 'lotus', free: 'lotus', stump: 'lotus-broken', stout: 1.2, up: null, hollow: ['signs'], figures: [], face: ['signs'] };
const TEMPLE: Order = { ...TOWN, half: 'drumcolumn', corner: 'drumcolumn', free: 'drumcolumn', up: null, hollow: ['mask', 'grille'], figures: [], face: ['mask'] };
const RUIN: Order = { ...TOWN, half: 'drumcolumn', corner: 'drumcolumn', free: 'drumcolumn', up: null, hollow: [], figures: [] };
const ORDERS: Record<BiomeId, Order> = {
  crypts: GOTHIC, catacombs: GOTHIC, nave: GOTHIC, foundry: IRON, citadel: TOWN, canals: TOWN, astral: TOWN, dunes: SAND, jungle: TEMPLE, fungal: TEMPLE, pinewood: RUIN, ashwood: RUIN, coast: RUIN, glacier: RUIN,
};
/** How far something stands out of the wall it leans on, for whoever walks along there, and how wide it is. */
const STICKS: Partial<Record<Kit, readonly [out: number, wide: number]>> = { signs: [0.36, 2.3], mask: [0.6, 2.3], grille: [0.34, 2.1], pipes: [0.48, 2.6], cogs: [0.41, 2.6], alcove: [0.38, 2.2] };

/** Nothing that stands in the open leaves less than this beside it. */
export const WAY = 2.2;
/** Where the lower order of columns ends, and how high the capital under the vault is. */
export const ORDER = 3.56;
const CROWN = 0.86;
/** An arch of ours is so wide from the middle of one pier to the next, and so wide is the way through it. */
export const ARCH = 4;
const CLEAR = 2.68;
/** Two metres of a balustrade, and how high it is. */
const RAIL = 2;
const RAIL_HIGH = 0.94;

const zoneOf = (p: Place, x: number, z: number): 0 | 1 => (p.from && p.zone[cellAt(p, x, z)] ? 1 : 0);
const landOf = (p: Place, zone: 0 | 1): BiomeId => (zone ? p.from! : p.biome);
const orderOf = (p: Place, zone: 0 | 1): Order => ORDERS[landOf(p, zone)];

const WHOLE = [0, 1, 3, 4, 6, 7] as const;

/** Chance that belongs to a spot. In the tunnel between two places it is the same in both of them. */
function chance(p: Place, x: number, z: number, n: number): number {
  const g = grainAt(p, Math.floor(x / CELL), Math.floor(z / CELL));
  return luck(Math.round((x - g.x) * 4), Math.round((z - g.z) * 4), g.seed + n);
}

export class Mason {
  readonly pieces: Piece[] = [];
  readonly posts: Post[] = [];
  private readonly columns: { x: number; z: number }[] = [];
  private readonly carvings: { x: number; z: number }[] = [];

  constructor(private readonly p: Place) {}

  /** Whether one gets past something of this size. `front`: only the way it looks matters, behind it is a wall. */
  roomy(x: number, z: number, r: number, front?: number): boolean {
    const { p } = this;
    const old = p.posts.filter((q) => Math.hypot(q.x - x, q.z - z) < r + q.r + WAY);
    const mine = this.posts.filter((q) => Math.hypot(q.x - x, q.z - z) < r + q.r + WAY);
    for (let n = 0; n < 16; n++) {
      const a = (n * Math.PI) / 8;
      const [dx, dz] = [Math.sin(a), Math.cos(a)];
      if (front !== undefined && dx * Math.sin(front) + dz * Math.cos(front) < 0.55) continue;
      for (let t = 0.1; t < WAY; t += 0.3) {
        const [u, v] = [x + dx * (r + t), z + dz * (r + t)];
        if (wallAt(p, u, v) > 0 && ![...old, ...mine].some((q) => Math.hypot(q.x - u, q.z - v) < q.r)) continue;
        // Close enough to touch: nobody wants to pass there.
        if (t > 0.2) return false;
        break;
      }
    }
    return true;
  }
  add(q: Piece): void {
    this.pieces.push(q);
  }
  post(x: number, z: number, r: number, y: number): void {
    this.posts.push({ x, z, r, y });
  }

  /** What a column carries up to the vault. */
  private upwards(b: { x: number; y: number; z: number; turn: number; zone: 0 | 1 }, high: number): void {
    const { up, crown } = orderOf(this.p, b.zone);
    if (up) for (const q of rising(b, high, up[1], up[2], crown?.[1])) this.add(q);
  }

  columnsAt(b: Bay): void {
    const [nx, nz] = [Math.sin(b.turn), Math.cos(b.turn)];
    const order = orderOf(this.p, b.zone);
    const gothic = order.half === 'column';
    const pilaster = b.wide > 0;
    // The ring of a round room bends a little at every corner: there half a column stands against the wall. Three quarters of one fill a real corner.
    const round = !pilaster && this.p.rooms[b.room]?.rounds?.some((r) => Math.abs(Math.hypot(b.x - r.x, b.z - r.z) - r.r) < 1.2);
    const flat = pilaster || round;
    // A pilaster stands out of the wall already, and most of the column is in it.
    const off = pilaster ? -0.24 : round ? 0.02 : b.kind === 'corner-in' ? (gothic ? 0.42 : 0.62) : -0.06;
    const [x, z] = [b.x + nx * off, b.z + nz * off];
    if (this.columns.some((q) => Math.hypot(q.x - x, q.z - z) < (round ? 3.6 : 1.9))) return;
    const y = floorAt(this.p, b.x + nx * 0.5, b.z + nz * 0.5);
    if (!(Math.abs(y - b.y) < 0.6) || pitAt(this.p, b.x + nx * 0.6, b.z + nz * 0.6) < 0.4 || !this.roomy(b.x + nx * 0.1, b.z + nz * 0.1, 0.55, b.turn)) return;
    this.columns.push({ x, z });
    // In a square corner it is square with its walls.
    const half = Math.PI / 2;
    const square = Math.abs(b.turn / half - Math.floor(b.turn / half) - 0.5) < 0.13;
    const at = { x, y: b.y - 0.02, z, turn: !flat && square ? Math.floor(b.turn / half) * half : b.turn, zone: b.zone };
    this.add({ ...at, kit: flat ? order.half : order.corner });
    this.post(x + (flat ? nx * 0.12 : 0), z + (flat ? nz * 0.12 : 0), 0.5, b.y + 9);
    const up = !gothic ? off : pilaster ? -0.04 : round ? 0.02 : 0.3;
    this.upwards({ ...at, x: b.x + nx * up, z: b.z + nz * up, turn: gothic ? b.turn : at.turn }, b.high);
  }

  /** Whether no column stands so near to a spot. */
  free(x: number, z: number, d: number): boolean {
    return !this.columns.some((q) => Math.hypot(q.x - x, q.z - z) < d);
  }
  /** Thin shafts from somewhere on a wall up to the vault. `y`: where they begin. */
  shafts(b: Pick<Piece, 'x' | 'y' | 'z' | 'turn' | 'zone'> & { foot: number }, high: number, kit: Kit, each: number, crown?: Kit): void {
    for (const q of rising({ ...b, y: b.y - ORDER + 0.02 }, high, kit, each, crown)) this.add({ ...q, foot: b.foot, up: 2 });
  }

  /** Something flat on a wall, and what keeps people from walking through what stands out of it. */
  hangOn(b: Bay, kit: Kit, up = 0, foot?: number): void {
    const [nx, nz] = [Math.sin(b.turn), Math.cos(b.turn)];
    this.add({ kit, x: b.x - nx * 0.02, y: b.y + up - 0.02, z: b.z - nz * 0.02, turn: b.turn, zone: b.zone, ...(foot === undefined ? {} : { foot }) });
    const [out, wide] = STICKS[kit] ?? [0, 0];
    if (out < 0.35) return;
    const n = Math.ceil(wide / 0.7);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5 - n / 2) * (wide / n);
      this.post(b.x + nx * (out - 0.34) + nz * t, b.z + nz * (out - 0.34) - nx * t, 0.34, b.y + 2.6);
    }
  }
  niche(b: Bay): void {
    const [nx, nz] = [Math.sin(b.turn), Math.cos(b.turn)];
    const { hollow, figures } = orderOf(this.p, b.zone);
    if (!hollow.length) return;
    const kit = hollow[Math.floor(chance(this.p, b.x, b.z, 13) * hollow.length)]!;
    this.hangOn(b, kit, kit === 'niche' ? 0.02 : 0);
    // Between the stones around it one would look through the wall.
    this.add({ kit: 'recess', x: b.x, y: b.y, z: b.z, turn: b.turn, zone: b.zone });
    // Some have been empty for a long time.
    const g = chance(this.p, b.x, b.z, 11);
    if (g < 0.12 || !figures.length) return;
    const who = figures[Math.floor(((g - 0.12) / 0.88) * figures.length)]!;
    this.add({ kit: who, x: b.x - nx * 0.13, y: b.y + 0.71, z: b.z - nz * 0.13, turn: b.turn + (chance(this.p, b.x, b.z, 12) - 0.5) * 0.2, zone: b.zone, foot: b.y });
  }

  /** Whether there is room on a wall for something this wide: columns and torches come first. */
  bare(b: Bay, wide: number): boolean {
    return b.wide > wide && !this.columns.some((q) => Math.hypot(q.x - b.x, q.z - b.z) < wide / 2 + 0.45);
  }
  /** What a wall is made worth looking at with: little arches along its foot, windows long closed, tracery under the vault. */
  wall(b: Bay, halls: boolean): void {
    const [nx, nz] = [Math.sin(b.turn), Math.cos(b.turn)];
    const [tx, tz] = [nz, -nx];
    const g = chance(this.p, b.x, b.z, 51);
    const at = (kit: Kit, t: number, up: number, more: Partial<Piece> = {}): void => this.add({ kit, x: b.x + tx * t, y: b.y + up, z: b.z + tz * t, turn: b.turn, zone: b.zone, foot: b.y, ...more });
    const { face } = orderOf(this.p, b.zone);
    // The great carved window: seldom enough that one stops in front of it, and best where no torch hides it.
    const hall = halls && face[0] === 'window' && b.wide < 40;
    const alone = (d: number): boolean => !this.carvings.some((q) => Math.hypot(q.x - b.x, q.z - b.z) < d);
    if (hall && (b.kind === 'wall' || b.kind === 'window' || b.kind === 'tapestry') && this.bare(b, 3.3) && alone(11) && chance(this.p, b.x, b.z, 54) < (b.kind === 'wall' ? 0.4 : 0.85)) {
      this.carvings.push({ x: b.x, z: b.z });
      at('carving', 0, 0.1);
      return;
    }
    if (hall && b.high - b.y > 7.1 && this.bare(b, 3.3) && alone(7) && chance(this.p, b.x, b.z, 57) < 0.4) {
      this.carvings.push({ x: b.x, z: b.z });
      at('carvingup', 0, 3.66);
      halls = false;
    } else if (hall && this.painted(b)) return;
    if (face[0] === 'window') {
      if (b.kind === 'window' && this.bare(b, 1.5)) at('window', 0, 0);
    } else if (face.length && b.wide < 40 && this.bare(b, STICKS[face[0]!]![1]) && (b.kind === 'window' || b.kind === 'tapestry' || (b.kind === 'wall' && g < 0.22))) this.hangOn(b, face[Math.floor(g * 977) % face.length]!);
    if (landOf(this.p, b.zone) === 'dunes' && b.wide < 40 && chance(this.p, b.x, b.z, 53) < 0.6) {
      // The wind has carried the sand to the foot of the wall.
      const size = Math.min(1.25, b.wide / 3.2) * (0.8 + g * 0.4);
      at('sandheap', (g - 0.5) * 0.6, -0.03, { sx: size, sy: 0.7 + g * 0.7, sz: 0.62 + g * 0.3 });
    }
    if (!halls || face[0] !== 'window') return;
    if (b.high - b.y > 8 && this.bare(b, 3.2) && g < 0.7) at('tracery', 0, 3.72, { sy: Math.min(1, (b.high - b.y - 3.9) / 3.9) });
    if ((b.kind === 'wall' || b.kind === 'torch') && b.wide < 40) {
      const n = Math.floor((b.wide - 0.5) / RAIL);
      if (n && this.bare(b, n * RAIL) && chance(this.p, b.x, b.z, 52) < (landOf(this.p, b.zone) === 'nave' ? 0.8 : 0.3)) for (let i = 0; i < n; i++) at('dado', (i + 0.5 - n / 2) * RAIL, -0.02);
    }
  }
  /**
   * What has a picture of its own: windows of coloured glass, cloths, and walls lined with carved slabs. Says whether nothing else has room there.
   * `want`: which of them it has to be, otherwise that is left to chance. `most`: metres above the floor where something else begins.
   */
  painted(b: Bay, want?: 'glass' | 'cloth' | 'panels', most = Infinity): boolean {
    const { p } = this;
    const [nx, nz] = [Math.sin(b.turn), Math.cos(b.turn)];
    const [tx, tz] = [nz, -nx];
    const room = Math.min(b.high - b.y, most);
    // Where a wall has its order, everything on it comes from the room and not from the spot.
    const g = want ? luck(b.room * 7 + 3, p.seed % 9973, 82) * 0.9 : chance(p, b.x, b.z, 81);
    const land = landOf(p, b.zone);
    const at = (kit: Kit, t: number, up: number, cell: number, s = 1): void => this.add({ kit, x: b.x + tx * t, y: b.y + up, z: b.z + tz * t, turn: b.turn, zone: b.zone, foot: b.y, cell, ...(s === 1 ? {} : { sx: s, sy: s, sz: s }) });
    // Everything in one room belongs together.
    const own = luck(b.room * 13 + 5, p.seed % 9973, 83);
    // Where a wall is only a wall there is one now and then, too.
    if ((want ? want === 'glass' : b.kind === 'window' ? g < (land === 'nave' ? 0.85 : 0.75) : b.kind === 'wall' && g > (land === 'nave' ? 0.72 : 0.8)) && this.bare(b, WINDOW.wide + 2 * WINDOW.frame + 0.1)) {
      const s = Math.min(1, (room - 0.45) / (WINDOW.sill + WINDOW.high + 0.3));
      if (s < 0.7) return false;
      const cell = Math.floor((own * 2 + g) * 97) % 8;
      at('glass', 0, WINDOW.sill * s, cell, s);
      at('lancet', 0, WINDOW.sill * s, 0, s);
      // Its colours lie on the floor before it, if there is one.
      const long = WINDOW.high * s;
      const flat = [0.5, 0.5 + long / 2, 0.5 + long].every((d) => [-0.6, 0, 0.6].every((t) => Math.abs(floorAt(p, b.x + nx * d + tx * t, b.z + nz * d + tz * t) - b.y) < 0.3));
      if (flat) this.add({ kit: 'gleam', x: b.x + nx * (0.4 + long / 2), y: b.y + 0.02, z: b.z + nz * (0.4 + long / 2), turn: b.turn, zone: b.zone, foot: b.y, cell, sx: WINDOW.wide * s * 1.2, sz: long });
      return true;
    }
    if (want ? want === 'cloth' : b.kind === 'tapestry' && room > 4.3) {
      const top = most < 9 ? most - 0.12 : Math.min(4.7, room - 0.55);
      const s = Math.min(1.12, (top - 0.55) / CLOTH.high);
      const pair = this.bare(b, 3.5 * s);
      if (!pair && !this.bare(b, (CLOTH.wide + 0.6) * s)) return false;
      // Of eight cloths a room has one, and seldom another one beside it.
      const cell = Math.floor(own * 8 + (g < 0.2 ? 3 : 0)) % 8;
      for (const t of pair ? [-1, 1] : [0]) for (const kit of ['rod', 'banner'] as const) at(kit, t * s, top, cell, s);
      return true;
    }
    const n = Math.min(4, Math.floor((b.wide - 0.4) / PANEL.wide));
    if ((want ? want === 'panels' : b.kind === 'wall' && g < (land === 'nave' ? 0.5 : 0.36)) && n && room > PANEL.high + (n > 1 ? 0.4 : most < 9 ? 0.6 : 1.1) && this.bare(b, n * PANEL.wide)) {
      // One alone on the floor would look like a door.
      const up = n > 1 ? -0.03 : 0.62;
      for (let i = 0; i < n; i++) {
        const q = chance(p, b.x + i * CELL, b.z, 84);
        at('gothic', (i + 0.5 - n / 2) * PANEL.wide, up, q < 0.12 ? TORN[q < 0.06 ? 0 : 1] : WHOLE[Math.floor(q * 89) % WHOLE.length]!);
      }
      return true;
    }
    return false;
  }
  /** Small stones, and now and then a bigger one, where something has lost them. Nobody runs into them. */
  strew(x: number, z: number, y: number, zone: 0 | 1, n: number, big = 0.3): void {
    const g = chance(this.p, x, z, n);
    const s = 0.7 + g * 0.55;
    this.add({ kit: 'debris', x, y: y - 0.01, z, turn: chance(this.p, x, z, n + 1) * 6.283, zone, sx: s, sy: 0.8 + g * 0.5, sz: s });
    if (chance(this.p, x, z, n + 2) < big) this.add({ kit: 'block', x: x + (g - 0.5) * 0.5, y: y - 0.03, z: z + (chance(this.p, x, z, n + 3) - 0.5) * 0.5, turn: g * 40, zone, sx: 0.6 + g * 0.5, sy: 0.6 + g * 0.5, sz: 0.6 + g * 0.5 });
  }

  /** A row of arches across an opening. Each of them is wide enough for whoever wants to pass, and between two of them is a pier. */
  /** Doors whose arches are all still there: the wall goes on over them. */
  readonly whole = new Set<Bay>();
  arcade(b: Bay): void {
    const n = Math.max(1, Math.floor(b.wide / ((ARCH * WAY) / CLEAR + 0.02)));
    const each = b.wide / n;
    if (each > 5.2 || each * (CLEAR / ARCH) < WAY) return;
    const [nx, nz] = [Math.sin(b.turn), Math.cos(b.turn)];
    const [tx, tz] = [nz, -nx];
    const ground = [-0.5, 0, 0.5].map((t) => floorAt(this.p, b.x + tx * t * b.wide * 0.8, b.z + tz * t * b.wide * 0.8));
    if (ground.some((y) => !(Math.abs(y - b.y) < 0.5))) return;
    const order = orderOf(this.p, b.zone);
    if (order === GOTHIC && b.wide > 6 && b.wide < 9 && this.gate(b)) return;
    const fallen = n > 1 && order.torn !== order.arch && chance(this.p, b.x, b.z, 21) < 0.42 ? Math.floor(chance(this.p, b.x, b.z, 22) * n) : -1;
    if (fallen < 0) this.whole.add(b);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5 - n / 2) * each;
      // What is left of a broken one leans on its neighbour.
      const turn = i === fallen && i === 0 ? b.turn + Math.PI : b.turn;
      this.add({ kit: i === fallen ? order.torn : order.arch, x: b.x + tx * t, y: b.y - 0.03, z: b.z + tz * t, turn, zone: b.zone, sx: each / ARCH, wide: (ARCH / 2 - 0.35) * (each / ARCH) });
      if (i) this.post(b.x + tx * (t - each / 2), b.z + tz * (t - each / 2), ((ARCH - CLEAR) / 2) * (each / ARCH), b.y + ORDER);
      if (i === fallen) for (const o of [-1.3, 1.2]) this.strew(b.x + tx * (t + 0.3) + nx * o, b.z + tz * (t + 0.3) + nz * o, b.y, b.zone, 61, 0.5);
      else if (order === GOTHIC && chance(this.p, b.x + i, b.z, 25) < 0.18) this.add({ kit: 'swag', x: b.x + tx * t, y: b.y + 2.72, z: b.z + tz * t, turn: b.turn, zone: b.zone, sx: (each / ARCH) * 0.97, sy: 0.75, foot: b.y });
    }
  }

  /** The way to the master of a place: one great arch into the room, as high as its vault allows. */
  private gate(b: Bay): boolean {
    const { p } = this;
    const [nx, nz] = [Math.sin(b.turn), Math.cos(b.turn)];
    if (!p.gates.some((g) => Math.hypot((g.i + 0.5) * CELL - b.x, (g.k + 0.5) * CELL - b.z) < 5)) return false;
    // It looks into the room, and so does everything on its front.
    const [x, z] = [b.x - nx * 0.3, b.z - nz * 0.3];
    const wide = b.wide / 8;
    const at = { x, y: b.y - 0.03, z, turn: b.turn + Math.PI, zone: b.zone, sx: wide };
    this.add({ ...at, kit: 'gate', wide: 3.4 * wide });
    const high = (p.rooms.find((r) => r.kind === 'boss')?.high ?? 0) + 0.1;
    if (high > 6.4) this.add({ ...at, kit: 'gatehead', y: b.y + 3.5, sy: Math.min(1, (high - 3.6) / 5.06), foot: b.y });
    for (const s of [-1, 1]) for (const o of [-0.45, 0.45]) this.post(x + nz * s * 3.15 * wide + nx * o, z - nx * s * 3.15 * wide + nz * o, 0.8 * wide, b.y + ORDER);
    return true;
  }

  /** Sets up a group of things that belong together, if there is room for each of them. Nobody has to squeeze past. */
  relic(q: Relic, x: number, z: number, turn: number, r: { id: number; level: number }, zone: 0 | 1): boolean {
    const { p } = this;
    const [ux, uz, vx, vz] = [Math.cos(turn), -Math.sin(turn), Math.sin(turn), Math.cos(turn)];
    const y = r.level * RISE;
    const free = (u: number, v: number): boolean => {
      const c = cellAt(p, u, v);
      return c >= 0 && p.kind[c] === FLOOR && p.level[c] === r.level && p.room[c] === r.id;
    };
    const posts = q.posts.map(([a, o, w, h]) => ({ x: x + ux * a + vx * o, z: z + uz * a + vz * o, r: w, y: y + h }));
    for (const e of posts) {
      // Distances are known up to three metres: what is thicker asks around itself, too.
      if (!free(e.x, e.z) || wallAt(p, e.x, e.z) < Math.min(e.r + WAY, 2.9) || pitAt(p, e.x, e.z) < Math.min(e.r + 1.2, 2.9)) return false;
      for (let n = 0; n < 8; n++) {
        const [u, v] = [e.x + Math.sin(n * 0.785) * (e.r + 1.6), e.z + Math.cos(n * 0.785) * (e.r + 1.6)];
        if (!free(u, v) || (e.r > 0.7 && wallAt(p, u, v) < 0.65)) return false;
      }
    }
    for (const e of posts) {
      // Whoever is thrown by a pad must not hit it on the way.
      if (e.y > y + 1 && inFlight(p, e.x, e.z, e.r)) return false;
      const off = (list: readonly { x: number; z: number; r?: number }[], more: number): boolean => list.every((w) => Math.hypot(w.x - e.x, w.z - e.z) > e.r + (w.r ?? 0) + more);
      if (!off(p.posts, WAY) || !off(this.posts, WAY) || !off(p.pads, 2.2) || !off(p.gears, 0.8) || !off(p.urns, 0.5) || !off(p.barrels, 1) || !off(p.steams, 1.6) || !off(p.pods, 1.4) || !off(p.spikes, 1.5) || !off([p.start], 6)) return false;
      // Nor whoever comes down a chain, and the stones that lie under a hole in the vault were there first.
      if (p.lifts.some((w) => Math.hypot(w.x - e.x, w.z - e.z) < e.r + 2.4) || p.bays.some((b) => b.kind === 'mount' && Math.hypot(b.x - e.x, b.z - e.z) < e.r + 1.7)) return false;
      if (p.pads.some((w) => Math.hypot(w.to.x - e.x, w.to.z - e.z) < e.r + 2.2) || p.bays.some((b) => (b.kind === 'opening' || b.kind === 'stair') && Math.hypot(b.x - e.x, b.z - e.z) < e.r + b.wide / 2 + 1.6)) return false;
    }
    for (const [kit, a, o, t, wide] of q.parts) this.add({ kit, x: x + ux * a + vx * o, y: y - 0.04, z: z + uz * a + vz * o, turn: turn + t, zone, ...(wide ? { wide } : {}) });
    this.posts.push(...posts);
    return true;
  }

  /** A balustrade from one point to another. Gives back whether anything of it is left. */
  rail(ax: number, az: number, bx: number, bz: number, y: number, y2: number, nx: number, nz: number, zone: 0 | 1, broken: number): boolean {
    const before = this.pieces.length;
    const long = Math.hypot(bx - ax, bz - az);
    const [dx, dz] = [(bx - ax) / long, (bz - az) / long];
    // The front of a piece looks to the side its own z points to.
    const turn = Math.atan2(nx, nz);
    const along = Math.sign(Math.cos(turn) * dx - Math.sin(turn) * dz) || 1;
    const n = Math.max(1, Math.round(long / RAIL));
    const each = long / n;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) * each;
      const [x, z] = [ax + dx * t, az + dz * t];
      const g = chance(this.p, x, z, 31);
      const torn = g < broken;
      if (g < broken * 0.3) continue;
      const other = torn && g < broken * 0.6;
      const h = y + ((y2 - y) * t) / long;
      this.add({ kit: torn ? 'balustrade-broken' : 'balustrade', x, y: h - 0.02, z, turn: other ? turn + Math.PI : turn, zone, sx: each / RAIL, slant: ((y2 - y) / long) * along * (other ? -1 : 1) });
      for (const q of torn ? [-0.3] : [-0.36, 0, 0.36]) {
        const side = (other ? -q : q) * each * along;
        this.post(x + dx * side, z + dz * side, 0.24, h + (torn ? 0.8 : RAIL_HIGH));
      }
    }
    return this.pieces.length > before;
  }
  /** At the edge of a terrace it stands only at the corners of the grid: over the middles of its cells one jumps down, and so do the dead. */
  stubs(b: Bay, broken: number): void {
    const [nx, nz] = [Math.sin(b.turn), Math.cos(b.turn)];
    const long = Math.hypot(b.x2! - b.x, b.z2! - b.z);
    const [dx, dz] = [(b.x2! - b.x) / long, (b.z2! - b.z) / long];
    const alongX = Math.abs(dx) > Math.abs(dz);
    const [from, step] = alongX ? [b.x, dx] : [b.z, dz];
    if (Math.abs(step) < 0.97) return;
    let was = -Infinity;
    for (let g = Math.ceil(Math.min(from, from + step * long) / CELL) * CELL; g <= Math.max(from, from + step * long); g += CELL) {
      const t = (g - from) / step;
      // At every second one: between them is the width of a way, and more.
      if (t < 0.92 || t > long - 0.92 || g - was < 1.5 * CELL) continue;
      was = g;
      const [x, z] = [b.x + dx * t + nx * 0.36, b.z + dz * t + nz * 0.36];
      if (!this.rail(x - dx * 0.62, z - dz * 0.62, x + dx * 0.62, z + dz * 0.62, b.y, b.y, nx, nz, b.zone, broken)) continue;
      for (const e of [-0.8, 0.8]) this.end(x + dx * e, z + dz * e, b.y, b.zone, b.turn, true);
    }
  }
  /** The stone it ends in. */
  end(x: number, z: number, y: number, zone: 0 | 1, turn: number, close = false): void {
    if (!close && this.posts.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 0.2)) return;
    this.add({ kit: 'post', x, y: y - 0.02, z, turn, zone });
    this.post(x, z, 0.3, y + 1.15);
  }
}

/** Things in the open that belong together: where each part stands and how it is turned (along, out, turn, half its length), and what is in the way (along, out, radius, height). */
interface Relic {
  parts: readonly (readonly [kit: Kit, along: number, out: number, turn: number, wide?: number])[];
  posts: readonly (readonly [along: number, out: number, r: number, high: number])[];
}
const [HALF, QUARTER] = [Math.PI, Math.PI / 2];
const both = (list: readonly (readonly [number, number, number, number])[]): (readonly [number, number, number, number])[] => list.flatMap(([a, o, r, h]) => [[a, o, r, h], [-a, o, r, h]] as const);
const row = (kits: readonly Kit[], step: number, r: number): Relic => {
  const at = kits.map((_, i) => (i + 0.5 - kits.length / 2) * step);
  return { parts: kits.map((k, i) => [k, at[i]!, 0, i * QUARTER] as const), posts: at.map((a) => [a, 0, r, 3.5] as const) };
};
const FALLEN = [[-1, 0, 0.5, 0.9], [0, 0, 0.55, 0.9], [1, 0, 0.55, 0.9], [2.05, 0, 0.6, 1.1]] as const;
const RELIC = {
  ruin: { parts: [['ruin', 0, 0, 0, 1.6]], posts: [[-1.6, 0, 0.48, 4], [-0.8, 0, 0.48, 4], [0, 0, 0.48, 4], [0.8, 0, 0.48, 4], [1.6, 0, 0.48, 3]] },
  corner: { parts: [['ruin-corner', 0, 0, 0, 1.5]], posts: [[0.05, 0, 0.5, 4], [0.9, 0, 0.5, 4], [1.75, 0, 0.5, 4], [2.55, 0, 0.5, 3], [0.05, -0.95, 0.5, 4], [0.05, -1.95, 0.52, 3]] },
  portal: { parts: [['portal', 0, 0, 0, 2.6]], posts: both([[1.86, 0, 0.56, 6], [2.62, 0.5, 0.55, 3], [2.62, -0.5, 0.55, 3], [3.0, 0, 0.45, 3]]) },
  pylon: { parts: [['pylon', 0, 0, 0, 3.2]], posts: both([[2.12, 0.36, 0.74, 6], [2.12, -0.36, 0.74, 6], [3.2, 0.32, 0.78, 6], [3.2, -0.32, 0.78, 6]]) },
  colossus: { parts: [['colossus', 0, 0, 0]], posts: [[0, 0, 1.7, 1.9]] },
  fountain: { parts: [['fountain', 0, 0, 0]], posts: [[0, 0, 1.84, 1]] },
  temple: { parts: [['temple', 0, 0, 0, 1.7]], posts: both([[1.6, 0.34, 0.62, 5], [0.55, 0.34, 0.62, 5]]) },
  obelisk: { parts: [['obelisk', 0, 0, 0]], posts: [[0, 0, 0.92, 5]] },
  aqueduct: { parts: [['span', -5.6, 0, 0, 2.4], ['span', 0, 0, 0, 2.4], ['span-broken', 5.6, 0, 0, 2.4]], posts: both([[2.8, 0.36, 0.64, 9], [2.8, -0.36, 0.64, 9], [8.05, 0.36, 0.6, 3], [8.05, -0.36, 0.6, 3]]) },
  stub: { parts: [['span-broken', 0, 0, 0, 2.4]], posts: both([[2.4, 0.36, 0.6, 9], [2.4, -0.36, 0.6, 9]]) },
  door: { parts: [['lotus', -4.95, 0, 0], ['lintel', 0, 0, 0, 1.6], ['lotus-broken', 4.95, 0, QUARTER]], posts: both([[1.68, 0.3, 0.42, 3.5], [1.68, -0.3, 0.42, 3.5], [4.95, 0, 0.62, 3.5]]) },
  torn: { parts: [['lintel-broken', 0, 0, 0, 1.6]], posts: both([[1.68, 0.3, 0.42, 3.5], [1.68, -0.3, 0.42, 3.5]]) },
  lotuses: row(['lotus', 'lotus', 'lotus-broken'], 3.6, 0.62),
  flutes: row(['fluted', 'fluted', 'fluted-broken', 'fluted'], 3.4, 0.5),
  stones: row(['drumcolumn', 'drumcolumn', 'fluted-broken'], 3.4, 0.53),
  drums: { parts: [['drums', 0, 0, 0, 1.2]], posts: FALLEN },
  // Two slabs back to back: something to read from both sides.
  stele: { parts: [['signs', 0, 0.15, 0, 0.9], ['signs', 0, -0.15, HALF, 0.9]], posts: both([[0.72, 0, 0.46, 3]]) },
  idol: { parts: [['mask', 0, 0.16, 0, 0.9], ['grille', 0, -0.16, HALF, 0.9]], posts: [[-0.74, 0, 0.48, 2.6], [0, 0.2, 0.6, 2.6], [0.74, 0, 0.48, 2.6]] },
  bow: { parts: [['roundarch', 0, 0, 0, 1.6]], posts: both([[1.68, 0.16, 0.44, 3.5], [1.68, -0.16, 0.44, 3.5]]) },
  bows: { parts: [['roundarch', -2, 0, 0, 1.6], ['roundarch-broken', 2, 0, 0, 1.6]], posts: [...both([[3.68, 0.16, 0.44, 3.5], [3.68, -0.16, 0.44, 3.5]]), [0, 0.1, 0.66, 3.5]] },
  /* what a hall is remembered by */
  altar: { parts: [['altar', 0, 0, 0]], posts: both([[0.95, 0.12, 0.72, 2.9], [0.32, 0.12, 0.74, 3.1]]) },
  throne: { parts: [['throne', 0, 0, 0]], posts: [[0, -0.4, 0.62, 3.8], [0, 0.35, 1, 1.2], [0, 1.02, 0.36, 0.4], ...both([[0.62, -0.32, 0.6, 3.7], [0.58, 0.55, 0.66, 0.5]])] },
  well: { parts: [['well', 0, 0, 0]], posts: [[0, 0, 1.24, 1], ...both([[1.05, 0, 0.2, 2.8]])] },
  bell: { parts: [['bell', 0, 0, 0]], posts: [[0, 0, 1.36, 2.2], [-1.35, -1.1, 0.4, 0.4]] },
  fallen: { parts: [['fallen', 0, 0, 0]], posts: [[-2.3, 0, 0.98, 2], [-1.35, 0, 0.98, 1.8], [-0.4, 0, 0.92, 1.5], [0.55, 0, 0.86, 1.4], [1.45, 0, 0.72, 1.2], [2.35, 0, 0.6, 0.9]] },
  ladle: { parts: [['ladle', 0, 0, 0]], posts: [[0, 0, 1.08, 2.1], ...both([[1.24, 0.42, 0.34, 1.6], [1.24, -0.42, 0.34, 1.6], [1.24, 0, 0.3, 2.4]])] },
  hammer: { parts: [['hammer', 0, 0, 0]], posts: [[-1.32, 0, 0.56, 2], [-0.4, 0, 0.42, 1.8], [0.42, 0, 0.64, 2.8], [1.2, 0, 0.42, 1.8]] },
  orrery: { parts: [['orrery', 0, 0, 0]], posts: [[0, 0, 1.26, 3.5]] },
  crystals: { parts: [['crystals', 0, 0, 0.4], ['crystals', 0.5, -1.3, 2.9]], posts: [[0, 0, 1.1, 2], [0.5, -1.3, 1.1, 2]] },
} as const satisfies Record<string, Relic>;
type RelicId = keyof typeof RELIC;
/** What may stand in the middle of a room, and what stands around it. Halls have walls of their own, and only one great thing each. */
export const RELICS: Partial<Record<BiomeId, readonly [middle: readonly RelicId[], around: readonly RelicId[]]>> = {
  crypts: [['altar', 'well', 'fallen', 'throne', 'bell'], []],
  catacombs: [['well', 'fallen', 'altar', 'bell', 'throne'], []],
  nave: [['altar', 'bell', 'fallen', 'throne', 'well'], []],
  foundry: [['ladle', 'hammer', 'bell'], []],
  citadel: [['fountain', 'well', 'bell'], ['aqueduct', 'flutes', 'drums', 'bows']],
  canals: [['fountain', 'well', 'bell'], ['bows', 'drums', 'stub']],
  astral: [['orrery', 'obelisk', 'fallen'], ['bow', 'flutes', 'drums']],
  dunes: [['colossus', 'pylon', 'obelisk'], ['pylon', 'stele', 'door', 'lotuses', 'stele', 'torn', 'colossus']],
  jungle: [['temple', 'well', 'idol'], ['temple', 'idol', 'stones', 'idol', 'drums']],
  fungal: [['crystals', 'idol', 'well'], ['stones', 'idol', 'drums']],
  pinewood: [['portal', 'well', 'bell'], ['corner', 'ruin', 'drums']],
  ashwood: [['portal', 'bell', 'fallen'], ['ruin', 'corner', 'portal', 'stones']],
  coast: [['portal', 'bell', 'well'], ['stub', 'portal', 'ruin', 'corner']],
  glacier: [['portal', 'fallen', 'crystals'], ['corner', 'ruin', 'stones']],
};
/** These have a front and a back: they stand at the far end of a room and look at whoever comes in. */
const FACING: ReadonlySet<RelicId> = new Set<RelicId>(['altar', 'throne', 'fallen']);
/** What a room is remembered by. No two rooms after each other have the same, for they take turns. */
function* landmarks(p: Place, m: Mason): Generator<void, Map<number, RelicId>> {
  const out = new Map<number, RelicId>();
  const turns = new Map<BiomeId, number>();
  for (const r of p.rooms) {
    if (r.kind === 'entry') continue;
    const mark = p.bays.find((b) => b.kind === 'landmark' && b.room === r.id);
    const [cx, cz] = mark ? [mark.x, mark.z] : [(r.x + r.w / 2) * CELL, (r.z + r.d / 2) * CELL];
    const zone = zoneOf(p, cx, cz);
    const land = landOf(p, zone);
    const sets = RELICS[land];
    if (!sets?.[0].length) continue;
    const [middle, around] = sets;
    const g = (n: number): number => luck(r.id * 37 + n, r.x * 7 + r.z, p.seed + 811);
    // In the middle of the master's ground there is room to run. Under the sky enough stands around it.
    if (around.length && (r.kind === 'boss' || r.kind === 'side')) continue;
    const door = p.bays.find((b) => b.kind === 'opening' && b.room === r.id);
    const back = door ? Math.atan2(cx - door.x, cz - door.z) : g(2) * 2 * HALF;
    yield;
    const next = turns.get(land) ?? Math.floor(luck(p.seed % 9973, 5, 811) * middle.length);
    const half = (Math.min(r.w, r.d) * CELL) / 2;
    /** Somewhere on the line from the door through the middle, or on the nearest free spot around the middle. */
    const set = (great: RelicId): boolean => {
      const end = FACING.has(great) || r.kind === 'boss';
      for (let go = 0; go < 64; go++) {
        const [far, a] = end && go < 24 ? [half * (0.72 - Math.floor(go / 4) * 0.09), back + [0, 0.3, -0.3, 0.6][go % 4]!] : [Math.sqrt(go) * 1.8, go * 2.4 + g(2) * 6.28];
        if (r.kind === 'boss' && far < half * 0.34) continue;
        const [x, z] = [cx + Math.sin(a) * far, cz + Math.cos(a) * far];
        const looks = end && door ? Math.atan2(door.x - x, door.z - z) : g(4) * 2 * HALF;
        if (m.relic(RELIC[great], x, z, Math.round(looks / (HALF / 4)) * (HALF / 4) + (great === 'fallen' ? 0.35 : 0), r, zone)) return true;
      }
      return false;
    };
    for (let n = 0; n < middle.length; n++) {
      const great = middle[(next + n) % middle.length]!;
      if (!set(great)) continue;
      out.set(r.id, great);
      turns.set(land, next + n + 1);
      break;
    }
  }
  return out;
}
/** What is left in the open of what people once built. */
function* relics(p: Place, m: Mason): Generator<void, void> {
  const great = yield* landmarks(p, m);
  for (const r of p.rooms) {
    if (r.kind === 'entry') continue;
    const [cx, cz] = [(r.x + r.w / 2) * CELL, (r.z + r.d / 2) * CELL];
    const zone = zoneOf(p, cx, cz);
    const around = RELICS[landOf(p, zone)]?.[1] ?? [];
    if (!around.length) continue;
    const g = (n: number): number => luck(r.id * 37 + n, r.x * 7 + r.z, p.seed + 811);
    let last: string = great.get(r.id) ?? '';
    const many = r.kind === 'side' ? 1 : r.kind === 'boss' ? 3 : 2;
    for (let n = 0, go = 0; n < many && go < 26; go++) {
      const kind = around[Math.floor(g(5 + go * 5) * around.length)]!;
      if (kind === last && go < 16) continue;
      const [a, far] = [g(6 + go * 5) * 2 * HALF, 0.42 + 0.42 * g(7 + go * 5)];
      if (r.kind === 'boss' && far < 0.55) continue;
      const [x, z] = [cx + (Math.sin(a) * far * r.w * CELL) / 2, cz + (Math.cos(a) * far * r.d * CELL) / 2];
      // It looks to the middle, more or less.
      if (!m.relic(RELIC[kind], x, z, Math.atan2(cx - x, cz - z) + (g(8 + go * 5) - 0.5) * 0.9, r, zone)) continue;
      last = kind;
      n++;
      m.strew(x + (g(9 + go * 5) - 0.5) * 4, z + 1.6, r.level * RISE, zone, 63, 0.6);
    }
  }
}

/** Rims and terraces come in short lines: those that go on into each other are one. */
function runs(list: readonly Bay[]): Bay[][] {
  const out: Bay[][] = [];
  const key = (x: number, z: number): string => `${x.toFixed(2)} ${z.toFixed(2)}`;
  const from = new Map(list.map((b) => [key(b.x, b.z), b]));
  const to = new Set(list.map((b) => key(b.x2!, b.z2!)));
  const seen = new Set<Bay>();
  for (const first of [...list.filter((b) => !to.has(key(b.x, b.z))), ...list]) {
    const run: Bay[] = [];
    for (let b: Bay | undefined = first; b && !seen.has(b); b = from.get(key(b.x2!, b.z2!))) {
      seen.add(b);
      run.push(b);
    }
    if (run.length) out.push(run);
  }
  return out;
}

/** Whether somebody has laid the stones of this wall: halls, and ways under the ground. */
const built = (p: Place, b: Bay): boolean => {
  const { kin } = BiomeRegistry[landOf(p, b.zone)];
  if (kin === 'halls') return true;
  const c = cellAt(p, b.x + Math.sin(b.turn) * 0.4, b.z + Math.cos(b.turn) * 0.4);
  return c >= 0 && BiomeRegistry[landOf(p, b.zone)].open && covered(p, c);
};
/** Lines that go straight on are one: only a long one has room for something. */
function straight(run: readonly Bay[]): Bay[] {
  const out: Bay[] = [];
  for (const b of run) {
    const a = out.at(-1);
    if (a && Math.cos(a.turn - b.turn) > 0.998 && Math.abs((a.y2 ?? a.y) - b.y) < 0.05 && Math.hypot(a.x2! - b.x, a.z2! - b.z) < 0.02) {
      a.x2 = b.x2!;
      a.z2 = b.z2!;
      if (b.y2 !== undefined) a.y2 = b.y2;
      a.wide += b.wide;
    } else out.push({ ...b });
  }
  return out;
}

/** Decides it and puts what is in the way into the rules. It is called once, when the ground and everything else stands. */
export function settle(p: Place): void {
  for (const _ of settling(p));
}
/** The same in parts, for whoever digs a place while somebody is playing in another one. */
export function* settling(p: Place): Generator<void, void> {
  if (p.pieces) return;
  const m = new Mason(p);
  const near = (x: number, z: number, d: number): boolean => p.pads.some((q) => Math.hypot(q.x - x, q.z - z) < d) || p.posts.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + d - 0.6);
  for (const b of p.bays) if (b.kind === 'opening' && (built(p, b) || BiomeRegistry[landOf(p, b.zone)].rim === 'houses')) m.arcade(b);
  for (const b of p.bays) if (b.kind === 'corner-out' && b.wide > 0 && built(p, b)) m.columnsAt(b);
  for (const b of p.bays) if ((b.kind === 'corner-in' || b.kind === 'corner-out') && !b.wide && built(p, b)) m.columnsAt(b);
  // In the desert pictures are cut into the living rock too.
  const cut = (b: Bay): boolean => built(p, b) || landOf(p, b.zone) === 'dunes';
  for (const b of p.bays) if (b.kind === 'niche' && cut(b)) m.niche(b);
  // The sanctuary keeps its bays free: what stands there is earned.
  const done = 'altar' in p ? new Set<Bay>() : yield* dressWalls(p, m, (zone) => orderOf(p, zone));
  dressRims(p, m);
  yield;
  for (const b of p.bays) {
    if (!cut(b)) continue;
    // A pier has a foot, and a head under the vault. Neither stands out as far as somebody who kicks off it would notice.
    if (b.kind === 'pier') for (const [kit, y] of [['pierfoot', b.y - 0.02], ['pierhead', b.high]] as const) m.add({ kit, x: b.x, y, z: b.z, turn: b.turn, zone: b.zone, sx: b.wide / 0.9, foot: b.y });
    const halls = BiomeRegistry[landOf(p, b.zone)].kin === 'halls';
    if (!done.has(b) && (b.kind === 'wall' || b.kind === 'torch' || b.kind === 'window' || b.kind === 'tapestry')) m.wall(b, halls && b.room >= 0);
    const [nx, nz] = [Math.sin(b.turn), Math.cos(b.turn)];
    // Along the foot of every third wall and in every other corner.
    if ((b.kind === 'wall' || b.kind === 'niche' || b.kind === 'torch') && b.wide < 40 && chance(p, b.x, b.z, 55) < 0.34) {
      const t = (chance(p, b.x, b.z, 56) - 0.5) * b.wide * 0.6;
      m.strew(b.x + nx * 0.55 + nz * t, b.z + nz * 0.55 - nx * t, b.y, b.zone, 57);
    } else if ((b.kind === 'corner-in' || b.kind === 'corner-out') && chance(p, b.x, b.z, 58) < 0.5) m.strew(b.x + nx * 1.15, b.z + nz * 1.15, b.y, b.zone, 59);
    if (b.kind === 'mount') m.add({ kit: 'heap', x: b.x, y: b.y - 0.02, z: b.z, turn: b.turn, zone: b.zone, sx: 0.8, sy: 0.75, sz: 0.8 });
  }
  yield;
  hang(p, m);
  yield* relics(p, m);
  yield;

  const stairs = p.bays.filter((b) => b.kind === 'stair');
  for (const kind of ['drop', 'step'] as const)
    for (const run of runs(p.bays.filter((b) => b.kind === kind && b.x2 !== undefined && b.z2 !== undefined && BiomeRegistry[landOf(p, b.zone)].kin !== 'woods' && BiomeRegistry[landOf(p, b.zone)].kin !== 'wilds'))) {
      const first = run[0]!;
      // Half of the rims are bare: a good place to push somebody over.
      if (chance(p, first.x, first.z, 41) < 0.4) continue;
      const broken = 0.2 + chance(p, first.x, first.z, 42) * 0.35;
      const list = straight(run);
      for (const [n, b] of list.entries()) {
        const [nx, nz] = [Math.sin(b.turn), Math.cos(b.turn)];
        const [ax, az, bx, bz] = [b.x + nx * 0.34, b.z + nz * 0.34, b.x2! + nx * 0.34, b.z2! + nz * 0.34];
        const [mx, mz] = [(ax + bx) / 2, (az + bz) / 2];
        const y2 = b.y2 ?? b.y;
        if (b.wide < 1.6 || Math.abs(y2 - b.y) > 0.5 || near(mx, mz, kind === 'step' ? 1 : 1.8) || wallAt(p, mx + nx * 1.2, mz + nz * 1.2) < 1) continue;
        // Never across a flight of stairs, nor beside its foot.
        if (stairs.some((s) => Math.hypot(s.x + Math.sin(s.turn) * 2 - mx, s.z + Math.cos(s.turn) * 2 - mz) < s.wide / 2 + 2.6)) continue;
        if (kind === 'step') {
          m.stubs(b, broken);
          continue;
        }
        m.rail(ax, az, bx, bz, b.y, y2, nx, nz, b.zone, broken);
        m.end(ax, az, b.y, b.zone, b.turn);
        if (n === list.length - 1) m.end(bx, bz, y2, b.zone, b.turn);
      }
    }
  for (const s of stairs) flight(p, m, s);

  p.pieces = m.pieces;
  p.posts.push(...m.posts);
}

/** The ground has found its shape: everything goes up and down with what it stands on. */
export function lifted(p: Place): void {
  for (const q of p.pieces ?? []) {
    if (q.up) continue;
    const [nx, nz] = [Math.sin(q.turn), Math.cos(q.turn)];
    let up: number;
    if (q.wide) {
      up = Math.min(liftAt(p, q.x, q.z), liftAt(p, q.x + nz * q.wide, q.z - nx * q.wide), liftAt(p, q.x - nz * q.wide, q.z + nx * q.wide));
    } else if (q.kit === 'balustrade' || q.kit === 'balustrade-broken') {
      const half = (RAIL / 2) * (q.sx ?? 1);
      const [a, b] = [liftAt(p, q.x - nz * half, q.z + nx * half), liftAt(p, q.x + nz * half, q.z - nx * half)];
      up = (a + b) / 2;
      q.slant = (q.slant ?? 0) + (b - a) / (2 * half);
    } else if (q.kit === 'colossus') {
      // As wide as it is, it lies as deep as the lowest ground around it.
      up = Math.min(...[[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].map(([a, b]) => liftAt(p, q.x + a!, q.z + b!)));
    } else {
      const far = q.foot === undefined ? 0.25 : 0.5;
      up = liftAt(p, q.x + nx * far, q.z + nz * far);
    }
    q.y += up;
    if (q.foot !== undefined) q.foot += up;
  }
  grounded(p);
}

/** Edges have become crooked and flights of stairs have got their steps: what stood right on the squares of the grid may stand over a pit now, or in a step. */
function grounded(p: Place): void {
  const gone = new Set<Piece>();
  for (const q of p.pieces ?? []) {
    if (q.wide || q.up || AIRY.has(q.kit)) continue;
    const loose = q.kit === 'debris' || q.kit === 'block' || q.kit === 'heap';
    const at = (d: number): number => floorAt(p, q.x + Math.sin(q.turn) * d, q.z + Math.cos(q.turn) * d);
    const floor = loose ? at(0) : at(0.5);
    if (loose && !Number.isFinite(floor)) gone.add(q);
    if (!Number.isFinite(floor)) continue;
    const by = floor - (q.foot ?? q.y + 0.02);
    if (Math.abs(by) < 0.25) continue;
    // A flight of stairs goes up past it: nobody has ever cut a niche there.
    if ((by < -1 && (loose || COLUMNS.has(q.kit))) || (by > 0.6 && NICHES.has(q.kit))) gone.add(q);
    else {
      q.y += by;
      if (q.foot !== undefined) q.foot = floor;
    }
  }
  if (!gone.size) return;
  const feet = [...gone].filter((q) => COLUMNS.has(q.kit) && q.foot === undefined);
  // A column goes with all it carries, and nothing is left in the way.
  p.pieces = p.pieces!.filter((q) => !gone.has(q) && !(COLUMNS.has(q.kit) && feet.some((f) => Math.hypot(f.x - q.x, f.z - q.z) < 0.8)));
  p.posts = p.posts.filter((q) => q.r !== 0.5 || !feet.some((f) => Math.hypot(f.x - q.x, f.z - q.z) < 0.3));
}
const COLUMNS: ReadonlySet<Kit> = new Set(Object.values(ORDERS).flatMap((q) => [q.half, q.corner, ...(q.up ? [q.up[0], q.up[1]] : []), ...(q.crown ?? [])]));
const NICHES: ReadonlySet<Kit> = new Set<Kit>(['niche', 'recess', 'keeper', 'mourner', 'warden']);
const AIRY: ReadonlySet<Kit> = new Set<Kit>(['balustrade', 'balustrade-broken', 'stairrail', 'post', 'links', 'chandelier', 'swag']);

/** Wheels of candles over the middles of halls, and chains that have carried something. From above nothing of it is seen. */
function hang(p: Place, m: Mason): void {
  const down = (x: number, z: number, high: number, zone: 0 | 1, to: number): void => {
    const long = high + 0.6 - to;
    const n = Math.max(1, Math.round(long / 2));
    for (let i = 0; i < n; i++) m.add({ kit: 'links', x, y: high + 0.6 - (i * long) / n, z, turn: chance(p, x, z, 71) * 6.28, zone, sy: long / n / 2, foot: high - 8 });
  };
  for (const r of p.rooms) {
    const zone: 0 | 1 = r.id >= 0 && p.from && p.zone[cellAt(p, (r.x + r.w / 2) * CELL, (r.z + r.d / 2) * CELL)] ? 1 : 0;
    const land = BiomeRegistry[landOf(p, zone)];
    if (land.kin !== 'halls' || r.high < 7) continue;
    const y = r.level * RISE;
    const high = y + r.high;
    const free = (x: number, z: number, d: number): boolean => {
      const c = cellAt(p, x, z);
      return c >= 0 && p.kind[c] === FLOOR && p.level[c] === r.level && !p.breaches.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + d);
    };
    if (land.id !== 'foundry')
      for (const [u, v] of r.w > 7 ? [[0.3, 0.5], [0.7, 0.5]] : [[0.5, 0.5]]) {
        const [x, z] = [(r.x + r.w * u!) * CELL, (r.z + r.d * v!) * CELL];
        if (!free(x, z, 1.4) || chance(p, x, z, 72) < 0.35) continue;
        const at = y + Math.min(5.6, r.high - 0.6);
        m.add({ kit: 'chandelier', x, y: at, z, turn: chance(p, x, z, 73) * 6.28, zone, foot: y });
        down(x, z, high, zone, at);
      }
    for (let n = 0; n < 5; n++) {
      const [x, z] = [(r.x + 0.8 + chance(p, r.x, r.z, 80 + n) * (r.w - 1.6)) * CELL, (r.z + 0.8 + chance(p, r.x, r.z, 90 + n) * (r.d - 1.6)) * CELL];
      if (free(x, z, 0.4) && wallAt(p, x, z) > 0.6) down(x, z, high, zone, y + 3.4 + chance(p, x, z, 74) * 2.2);
    }
  }
}

/**
 * What the rules know as decor and lamps, made of carved pieces. It is asked for when the ground has settled, so everything has its height.
 * Free columns under a vault go up to it, those under the sky have lost what they carried.
 */
export function furnished(p: Place): Piece[] {
  const out: Piece[] = [];
  const faces = p.bays.filter((b) => b.wide > 0 && b.kind !== 'opening' && b.kind !== 'stair' && b.kind !== 'landmark' && b.kind !== 'mount' && b.kind !== 'drop' && b.kind !== 'step' && b.kind !== 'edge' && b.kind !== 'pier');
  for (const l of p.lamps) {
    if (l.kind !== 'torch') continue;
    const [nx, nz] = [Math.cos(l.turn ?? 0), Math.sin(l.turn ?? 0)];
    out.push({ kit: 'sconce', x: l.x - nx * 0.12, y: l.y - 0.13, z: l.z - nz * 0.12, turn: Math.atan2(nx, nz), zone: zoneOf(p, l.x, l.z), foot: l.y - 2.55 });
  }
  for (const q of p.decor) {
    const zone = zoneOf(p, q.x, q.z);
    const land = BiomeRegistry[landOf(p, zone)];
    const order = orderOf(p, zone);
    const at = { x: q.x, y: q.y - 0.02, z: q.z, zone };
    const s = q.size;
    switch (q.kind) {
      case 'brazier':
        out.push({ ...at, kit: land.kin === 'halls' || land.kin === 'city' ? 'brazier' : 'tripod', turn: land.kin === 'halls' ? Math.round(q.turn / (Math.PI / 2)) * (Math.PI / 2) : q.turn, sx: s, sy: s, sz: s });
        break;
      case 'tomb':
      case 'tomb2':
        out.push({ ...at, kit: q.kind === 'tomb' ? 'tomb' : 'tomb-open', turn: q.turn - Math.PI / 2 });
        break;
      case 'stump':
        out.push({ ...at, kit: order.stump, turn: q.turn, sx: s * order.stout, sy: s, sz: s * order.stout });
        break;
      case 'rubble': {
        // At the foot of a wall it leans on it.
        let near: Bay | null = null;
        for (const b of faces) {
          const [dx, dz] = [q.x - b.x, q.z - b.z];
          const off = dx * Math.sin(b.turn) + dz * Math.cos(b.turn);
          if (off > 0.2 && off < 1.6 && Math.abs(dx * Math.cos(b.turn) - dz * Math.sin(b.turn)) < b.wide / 2 && Math.abs(b.y - q.y) < 0.6) near = b;
        }
        if (near) {
          const [nx, nz] = [Math.sin(near.turn), Math.cos(near.turn)];
          const off = (q.x - near.x) * nx + (q.z - near.z) * nz;
          out.push({ ...at, kit: 'rubble', x: q.x - nx * off, z: q.z - nz * off, turn: near.turn, sx: s, sy: s * 1.1, sz: s });
        } else out.push({ ...at, kit: 'heap', turn: q.turn, sx: s * 0.7, sy: s * 0.7, sz: s * 0.7 });
        break;
      }
      case 'obelisk':
        out.push({ ...at, kit: 'obelisk', turn: Math.round(q.turn / QUARTER) * QUARTER, sx: s * 0.95, sy: s * 1.1, sz: s * 0.95 });
        break;
      case 'boiler':
        out.push({ ...at, kit: 'boiler', turn: q.turn, sx: s * 1.35, sy: s * 1.2, sz: s * 1.35 });
        break;
      case 'column': {
        const c = cellAt(p, q.x, q.z);
        const e = c >= 0 ? p.high[c]! : q.y + 40;
        const turn = Math.round(q.turn / (Math.PI / 4)) * (Math.PI / 4);
        const w = order.stout;
        out.push({ ...at, kit: order.free, turn, sx: w, sz: w });
        if (!order.up) break;
        const [up, , each] = order.up;
        if (e - q.y > 20) {
          // Under the sky.
          if (chance(p, q.x, q.z, 81) < 0.6) out.push({ ...at, kit: up, y: q.y + ORDER - 0.04, turn, sx: w * 0.8, sy: 0.72, sz: w * 0.8, foot: q.y });
          break;
        }
        for (const e2 of rising({ ...at, y: q.y, turn }, e - 0.04, up, each, order.crown?.[0])) out.push(w === 1 ? e2 : { ...e2, sx: w, sz: w });
        break;
      }
    }
  }
  for (const f of p.fixtures) out.push({ kit: WARES[f.kind] ?? CHESTS[f.size], x: f.x, y: f.y - 0.01, z: f.z, turn: f.turn, zone: zoneOf(p, f.x, f.z) });
  return out;
}
const CHESTS = ['chest-iron', 'chest-silver', 'chest-gold'] as const satisfies readonly Kit[];
const WARES: Partial<Record<string, Kit>> = { printer: 'printer', scrapper: 'scrapper', stall: 'stall' };

/** From where the lower order ends up to the vault. */
function rising(b: Pick<Piece, 'x' | 'y' | 'z' | 'turn' | 'zone'>, high: number, kit: Kit, each: number, crown?: Kit): Piece[] {
  const top = high - b.y - (crown ? CROWN : -0.2);
  const long = top - ORDER;
  if (long < 0.8) return [];
  const n = Math.max(1, Math.round(long / each));
  const out: Piece[] = [];
  for (let i = 0; i < n; i++) out.push({ ...b, kit, y: b.y + ORDER - 0.02 + (i * long) / n, sy: long / n / each, foot: b.y });
  if (crown) out.push({ ...b, kit: crown, y: b.y + top - 0.02, foot: b.y });
  return out;
}

/** Rails on both sides of a flight of stairs, where there is no wall. */
function flight(p: Place, m: Mason, s: Bay): void {
  const land = BiomeRegistry[landOf(p, s.zone)];
  if (land.kin === 'woods' || land.kin === 'wilds' || s.wide < 5) return;
  const [ux, uz] = [Math.sin(s.turn), Math.cos(s.turn)];
  const [tx, tz] = [uz, -ux];
  const rise = (s.y2 ?? s.y) - s.y;
  for (const side of [-1, 1]) {
    const off = side * (s.wide / 2 - 0.36);
    const at = (u: number): [number, number] => [s.x + tx * off + ux * u, s.z + tz * off + uz * u];
    const [mx, mz] = at(CELL / 2);
    const c = cellAt(p, mx, mz);
    if (c < 0 || p.kind[c] !== RAMP || wallAt(p, mx, mz) < 0.75) continue;
    const turn = Math.atan2(tx * side, tz * side);
    // Along its own x it goes up or down.
    const along = Math.cos(turn) * ux - Math.sin(turn) * uz;
    for (const u of [1, 3]) {
      const [x, z] = at(u);
      m.add({ kit: 'stairrail', x, y: s.y + (rise * u) / CELL - 0.02, z, turn, zone: s.zone, slant: (rise / CELL) * Math.sign(along) });
      for (const q of [-0.7, 0, 0.7]) {
        const [a, b] = at(u + q);
        m.post(a, b, 0.22, s.y + (rise * (u + q)) / CELL + RAIL_HIGH);
      }
    }
    for (const [u, y] of [[-0.12, s.y], [CELL + 0.12, s.y + rise]] as const) {
      const [x, z] = at(u);
      if (p.kind[cellAt(p, x, z)] === FLOOR || u > 0) m.end(x, z, y, s.zone, s.turn);
    }
  }
}
