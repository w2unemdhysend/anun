import type { BedId } from '../../audio/beds';
import type { FoeKind } from '../../realm/types';
import type { BiomeId, LampKind, Pillar, UrnLook } from '../plan';

/** How rooms and ways are laid out. Cells are four metres wide. */
export interface Lay {
  /** One room to every square of so many cells. */
  tile: number;
  entry: readonly [number, number];
  hall: readonly [number, number];
  ritual: readonly [number, number];
  side: readonly [number, number];
  boss: readonly [number, number];
  /** How much of the edge of a room is eaten away, 0 for straight walls. */
  ragged: number;
  /** How many cells wide the ways between rooms are. */
  lane: 2 | 3;
  /** How likely a way is a bridge, with nothing to its sides. */
  bridge: number;
  /** Metres from the floor up to where the vault springs from the walls: in the ways, and in the largest halls. */
  high: { way: number; hall: number };
}
/** What the ground itself does. Numbers are how many of them a room has on average. */
export interface Nature {
  ice?: number;
  pools?: number;
  /** Whole rooms stand under water. */
  flood?: number;
  /** One side of every room is the sea. */
  shore?: boolean;
  brush?: number;
  pods?: number;
  caps?: number;
  low?: number;
  gears?: number;
  steams?: number;
  gusts?: boolean;
  /** Soft light behind the clouds, far away. */
  lightning?: boolean;
}
/** Everything the rules and the picture have to know about a land. How it looks is in stage/looks.ts, under the same name. */
export interface BiomePlan {
  id: BiomeId;
  kin: 'halls' | 'woods' | 'city' | 'wilds';
  /** Sky above it, and no vault. */
  open: boolean;
  /** The land in front of it: every way begins there. */
  from: BiomeId;
  /** What stands where nobody can go. */
  rim: 'wall' | 'grove' | 'houses' | 'cliff' | 'abyss';
  /** What is at the bottom of a pit. */
  pit: 'lava' | 'chasm' | 'deep' | 'abyss';
  lay: Lay;
  nature: Nature;
  pillar: Pillar;
  /** In rows as somebody built them, or wherever they grew. So many to a room. */
  order: 'rows' | 'wild';
  pillars: readonly [number, number];
  lamp: Extract<LampKind, 'brazier' | 'lantern' | 'glowcap' | 'crystal'>;
  urns: readonly UrnLook[];
  /** What hangs above heads and has to give way when one looks from above. */
  overhead: readonly ('vault' | 'arch' | 'canopy' | 'vines' | 'roof' | 'cap')[];
  /** Packs, by the letters of realm/kinds.ts. The later ones come in higher tiers: the first five are for everybody. */
  crowd: readonly string[];
  /** The big ones: one of them leads a pack now and then, and keeps the middle of the way. */
  keepers: readonly FoeKind[];
  boss: FoeKind;
  bed: BedId;
}
