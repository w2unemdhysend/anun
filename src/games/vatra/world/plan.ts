import type { Plant } from './thicket';
import type { Left } from '../art/leavings';
import type { Piece } from '../art/plan';
import type { Fixture } from '../items/fixtures';

/** What a place is made of. Everything stands on a grid, so walls, ways and light can be found without a search. */

export const BIOMES = ['crypts', 'catacombs', 'nave', 'foundry', 'pinewood', 'jungle', 'ashwood', 'fungal', 'citadel', 'canals', 'astral', 'coast', 'dunes', 'glacier'] as const;
export type BiomeId = (typeof BIOMES)[number];

/** Metres. */
export const CELL = 4;
export const RISE = 1.9;

/** What a cell can be. A ramp climbs one level towards `dir`. */
export const VOID = 0;
export const FLOOR = 1;
export const RAMP = 2;
export const PIT = 3;

/** East, south, west, north. */
export const DX = [1, 0, -1, 0] as const;
export const DZ = [0, 1, 0, -1] as const;

export interface Spot {
  x: number;
  y: number;
  z: number;
}
export type RoomKind = 'entry' | 'hall' | 'ritual' | 'side' | 'boss' | 'haven';
export interface RoomPlan {
  id: number;
  kind: RoomKind;
  /** In cells. */
  x: number;
  z: number;
  w: number;
  d: number;
  level: number;
  /** The vault above the floor, in metres. */
  high: number;
  /** Laid by masons, or grown. `mixed`: walls break off along the line, and behind it (where nx, nz point) there is bare rock. */
  style?: 'built' | 'rock' | 'mixed';
  split?: { x: number; z: number; nx: number; nz: number };
  /** How the corners of what was built look. */
  corners?: 'square' | 'cut' | 'round';
  /** Apses and rotundas: walls near such a ring follow it. Metres. */
  rounds?: Disc[];
}
/** Throws up whoever steps on it, so that they come down at `to`. `over` is how far above the higher end. */
export interface Pad extends Spot {
  to: Spot;
  over: number;
  /** A vent in the ground, or the elastic cap of a mushroom. */
  look: 'vent' | 'cap';
}
/** A round piece of ground. */
export interface Patch extends Spot {
  r: number;
}
/** Ankle-deep water. Round when it has an r, else as wide and deep as it says, in metres. What stands higher in it is dry. */
export interface Water extends Spot {
  r: number;
  w: number;
  d: number;
}
/** A wheel in the ground, even with it. Whoever stands on it is taken along. Radians a second. */
export interface Gear extends Patch {
  spin: number;
}
/** What can be smashed. Out of an amphora comes oil. */
export type UrnLook = 'urn' | 'crate' | 'amphora';
export interface Urn extends Spot {
  look: UrnLook;
}
/** Round and as high as `y`: pillars, tombs, braziers. */
export interface Post {
  x: number;
  z: number;
  r: number;
  y: number;
}
export type LampKind = 'brazier' | 'torch' | 'hearth' | 'lava' | 'candles' | 'lantern' | 'glowcap' | 'crystal';
export interface Lamp extends Spot {
  kind: LampKind;
  /** Which way a torch looks away from its wall. */
  turn?: number;
}
export type DecorKind = 'column' | 'stump' | 'tomb' | 'tomb2' | 'rubble' | 'brazier' | 'altar' | 'pedestal' | 'pyre' | 'lantern' | 'glowcap' | 'crystal' | 'shrine' | Pillar;
/** What stands upright and in the way, and is not made by hand everywhere. */
export type Pillar = 'column' | 'trunk' | 'boulder' | 'stack' | 'spire' | 'obelisk' | 'shroom' | 'log' | 'boiler';
export interface Decor extends Spot {
  kind: DecorKind;
  turn: number;
  size: number;
}
/** The dead who stand together. `kinds` are their letters, see realm/foes.ts. */
export interface Pack extends Spot {
  room: number;
  kinds: string[];
  elite: boolean;
}
export interface Disc {
  x: number;
  z: number;
  r: number;
}
/** A place where something belongs: exactly on the outline of the room. */
export type BayKind = 'wall' | 'niche' | 'window' | 'torch' | 'tapestry' | 'corner-in' | 'corner-out' | 'opening' | 'drop' | 'step' | 'stair' | 'landmark' | 'mount'
  /** The front of a pier in a narrow way. */
  | 'pier'
  /** A rim that is meant for climbing or jumping: nothing stands on it. */
  | 'edge';
export interface Bay extends Spot {
  kind: BayKind;
  /** atan2(nx, nz) of the way out of the wall, into the room. */
  turn: number;
  /** The cap of the wall as it is seen from above, and the vault. */
  top: number;
  high: number;
  /** Metres of straight wall one may use, and how deep the recess behind it is. For an opening: how wide and how deep it is. */
  wide: number;
  deep: number;
  zone: 0 | 1;
  room: number;
  /** The other end of a rim or of a terrace. For a flight of stairs y2 is its head. */
  x2?: number;
  y2?: number;
  z2?: number;
}
/** A hole in a vault, and the vault around it. */
export interface Breach extends Spot {
  r: number;
}
/** A half-broken wall with something behind it. Whoever is thrown into it, or a heavy blow, opens it. */
export interface Secret extends Spot {
  /** The way out of the wall, into the room: atan2(nx, nz), as for bays. */
  turn: number;
  /** The cells that are stone until then, and the ones behind them. */
  shut: number[];
  cells: number[];
  /** What waits there. */
  holds: 'chest' | 'printer';
}
/** A bowl of fire on a chain under a vault. Shot down, it burns whoever stands below. `y` is the bowl, `top` where the chain hangs. */
export interface Hanging extends Spot {
  top: number;
  r: number;
}
/** What tells without a word where one can climb: chipped pale stone on an edge, vines down a wall, a light above. */
export interface Cue extends Spot {
  kind: 'chip' | 'vine' | 'light';
  turn: number;
  wide: number;
}
/** A chain with a weight: whoever takes hold of it is pulled up, and everybody can use it then. */
export interface Lift extends Spot {
  to: Spot;
}
/** Shuts a room while its master lives. Cells, and the side on which it stands. */
export interface Gate {
  i: number;
  k: number;
  dir: number;
}
/**
 * A winding tunnel that two places of the drift have in common, stone by stone: one ends with it, the next begins with it.
 * Whatever is random in it comes from its own seed and is counted from its own corner.
 */
export interface Joint {
  side: 'in' | 'out';
  seed: number;
  /** The way through it. */
  dir: number;
  /** Its box, in cells. */
  i: number;
  k: number;
  w: number;
  d: number;
  level: number;
  land: BiomeId;
}

export interface Place {
  biome: BiomeId;
  /** What the unevenness of the place comes from. */
  seed: number;
  /** The land one comes from, and which cells belong to it. */
  from: BiomeId | null;
  zone: Uint8Array;
  tier: number;
  /** In cells. */
  w: number;
  d: number;
  kind: Uint8Array;
  level: Int8Array;
  dir: Uint8Array;
  /** 1 where nobody gets on foot, and is not meant to: high spots, and islands behind a gap. */
  loft: Uint8Array;
  /** Where the vault is, above zero and not above the floor. */
  high: Float32Array;
  /** The number of the room, -1 in corridors, -2 behind a secret wall. */
  room: Int16Array;
  rooms: RoomPlan[];
  pads: Pad[];
  posts: Post[];
  urns: Urn[];
  barrels: Spot[];
  /** Points in the ground, with the moment at which their round begins. */
  spikes: (Spot & { at: number })[];
  ice: Disc[];
  water: Water[];
  /** On which side the sea lies, or -1. */
  sea: number;
  /** Dry brush that burns, pods that burst, places where everything is light, wheels, and steam that comes in turns. */
  brush: Patch[];
  pods: Spot[];
  low: Patch[];
  gears: Gear[];
  steams: (Spot & { at: number })[];
  /** Where a curse can be woken, and where the keeper of the middle of the way stands. */
  shrine: Spot | null;
  keeper: Spot | null;
  lamps: Lamp[];
  decor: Decor[];
  packs: Pack[];
  gates: Gate[];
  /** Where one land ends and the other begins. */
  pass: Gate[];
  /** How far the bottom of a pit lies below its rim. */
  deep: number;
  bays: Bay[];
  /** The same for the upper half of high walls: `y` is where it begins. See ORDERS in world/architecturalPlans.ts. */
  upper: Bay[];
  /** Carved things: columns, arches, statues, rails. See art/plan.ts. */
  pieces?: Piece[];
  /** Trees in the way of whoever walks, see world/thicket.ts. */
  plants?: Plant[];
  /** What people and storms left behind along the walls. See art/leavings.ts. */
  left?: Left[];
  breaches: Breach[];
  /** What sells something, see items/fixtures.ts. */
  fixtures: Fixture[];
  start: Spot;
  boss: Spot | null;
  /** Where it goes over into other places, see maps/passage.ts. */
  ends?: Joint[];
  /** What stands in the middle of an arena or of a gauntlet and is woken by a hand. */
  device?: Spot;
  secrets: Secret[];
  hangings: Hanging[];
  cues: Cue[];
  lifts: Lift[];
}

export const middle = (r: RoomPlan): { x: number; z: number } => ({ x: (r.x + r.w / 2) * CELL, z: (r.z + r.d / 2) * CELL });

/** Rock everywhere. */
export function blank(biome: BiomeId, w: number, d: number): Place {
  const n = w * d;
  return {
    biome, seed: 0, from: null, zone: new Uint8Array(n), tier: 1, w, d,
    kind: new Uint8Array(n), level: new Int8Array(n), dir: new Uint8Array(n), loft: new Uint8Array(n), high: new Float32Array(n), room: new Int16Array(n).fill(-1),
    rooms: [], pads: [], posts: [], urns: [], barrels: [], spikes: [], ice: [], water: [], sea: -1, brush: [], pods: [], low: [], gears: [], steams: [], shrine: null, keeper: null,
    lamps: [], decor: [], packs: [], gates: [], pass: [], deep: 3, bays: [], upper: [], breaches: [], fixtures: [], secrets: [], hangings: [], cues: [], lifts: [], start: { x: 0, y: 0, z: 0 }, boss: null,
  };
}
