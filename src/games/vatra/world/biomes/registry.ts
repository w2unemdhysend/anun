import type { FoeKind } from '../../realm/types';
import { luck } from '../chance';
import { BIOMES, type BiomeId, type Place } from '../plan';
import type { BiomePlan, Lay } from './types';

const BUILT: Lay = { tile: 15, entry: [6, 7], hall: [8, 11], ritual: [9, 11], side: [5, 7], boss: [11, 11], ragged: 0, lane: 2, bridge: 0, high: { way: 5.5, hall: 9 } };
/** Under the sky there is more room, and nothing is straight. */
const WIDE: Lay = { tile: 18, entry: [8, 9], hall: [10, 13], ritual: [11, 14], side: [7, 8], boss: [13, 14], ragged: 0.6, lane: 3, bridge: 0, high: { way: 6, hall: 12 } };
const TOWN: Lay = { tile: 17, entry: [7, 8], hall: [8, 12], ritual: [10, 13], side: [6, 7], boss: [12, 13], ragged: 0.12, lane: 2, bridge: 0, high: { way: 6, hall: 12 } };

/** One entry for every land. A new land is a new entry, a look in stage/looks.ts and its name in words/. */
export const BiomeRegistry: Readonly<Record<BiomeId, BiomePlan>> = {
  /* ------------------------------------------------------------ halls */
  crypts: {
    id: 'crypts', kin: 'halls', open: false, from: 'pinewood', rim: 'wall', pit: 'lava', lay: BUILT,
    nature: { ice: 0.4 }, pillar: 'column', order: 'rows', pillars: [4, 8], lamp: 'brazier', urns: ['urn'], overhead: ['vault', 'arch'],
    crowd: ['bbbb', 'bbabb', 'ccccc', 'vvvbb', 'hbbb', 'lllb', 'aabbb', 'ebbbb', 'hhaa', 'lllaa', 'elllb', 'fbbb'], keepers: ['knight', 'ringer'], boss: 'warden', bed: 'crypt',
  },
  catacombs: {
    id: 'catacombs', kin: 'halls', open: false, from: 'ashwood', rim: 'wall', pit: 'lava', lay: { ...BUILT, bridge: 0.45, high: { way: 5.5, hall: 12 } },
    nature: {}, pillar: 'column', order: 'rows', pillars: [4, 8], lamp: 'brazier', urns: ['urn', 'amphora'], overhead: ['vault', 'arch'],
    crowd: ['bbbb', 'hhbb', 'ccccc', 'iicc', 'vvvbb', 'hcccc', 'iiih', 'sbb', 'ehbbb', 'iivvv', 'qhh'], keepers: ['sentinel', 'ogre'], boss: 'colossus', bed: 'cavern',
  },
  nave: {
    id: 'nave', kin: 'halls', open: false, from: 'citadel', rim: 'wall', pit: 'lava', lay: { ...BUILT, hall: [9, 11], ritual: [10, 11], high: { way: 8, hall: 15 } },
    nature: {}, pillar: 'column', order: 'rows', pillars: [6, 10], lamp: 'brazier', urns: ['urn'], overhead: ['vault', 'arch'],
    crowd: ['bbbb', 'aabb', 'lllb', 'wwwbb', 'mbbb', 'llaa', 'ebbb', 'mmww', 'elll', 'aaabb', 'fbb'], keepers: ['ringer', 'knight'], boss: 'morok', bed: 'nave',
  },
  foundry: {
    id: 'foundry', kin: 'halls', open: false, from: 'canals', rim: 'wall', pit: 'chasm', lay: { ...BUILT, hall: [9, 10], ritual: [10, 11], bridge: 0.3, high: { way: 7.5, hall: 14 } },
    nature: { gears: 0.9, steams: 2.2 }, pillar: 'boiler', order: 'rows', pillars: [2, 6], lamp: 'brazier', urns: ['crate', 'amphora'], overhead: ['vault', 'arch'],
    crowd: ['bbbb', 'ccccc', 'sbb', 'zccc', 'aabbb', 'yybb', 'lllb', 'sccc', 'yyaa', 'zzyy', 'szz', 'ssaa'], keepers: ['sentinel', 'ogre'], boss: 'regent', bed: 'foundry',
  },
  /* ------------------------------------------------------------ woods */
  pinewood: {
    id: 'pinewood', kin: 'woods', open: true, from: 'crypts', rim: 'grove', pit: 'chasm', lay: WIDE,
    nature: { pools: 0.3 }, pillar: 'trunk', order: 'wild', pillars: [7, 13], lamp: 'lantern', urns: ['crate', 'urn'], overhead: ['canopy'],
    crowd: ['bbbb', 'dddd', 'aabb', 'cccccc', 'hhbb', 'dddaa', 'rbb', 'wwwhh', 'rrdd', 'wwrr', 'jdd'], keepers: ['stag', 'knight'], boss: 'grove', bed: 'pines',
  },
  jungle: {
    id: 'jungle', kin: 'woods', open: true, from: 'fungal', rim: 'grove', pit: 'chasm', lay: { ...WIDE, hall: [10, 12], ragged: 0.5 },
    nature: { pools: 1.7, pods: 2.2 }, pillar: 'trunk', order: 'wild', pillars: [6, 11], lamp: 'brazier', urns: ['urn', 'amphora'], overhead: ['canopy', 'vines', 'arch'],
    crowd: ['ttt', 'cccccc', 'iicc', 'hhh', 'oocc', 'ttii', 'rtt', 'ooii', 'rrii', 'tttoo', 'utt'], keepers: ['serpent', 'ogre'], boss: 'grove', bed: 'jungle',
  },
  ashwood: {
    id: 'ashwood', kin: 'woods', open: true, from: 'catacombs', rim: 'grove', pit: 'chasm', lay: { ...WIDE, ragged: 0.45 },
    nature: { brush: 2.6 }, pillar: 'trunk', order: 'wild', pillars: [5, 10], lamp: 'lantern', urns: ['crate', 'amphora'], overhead: ['canopy'],
    crowd: ['bbbb', 'hhbb', 'dddd', 'aabb', 'vvvhh', 'dddhh', 'rhh', 'aaddd', 'rraa', 'vvvdd', 'qhh'], keepers: ['ogre', 'knight'], boss: 'colossus', bed: 'leaves',
  },
  fungal: {
    id: 'fungal', kin: 'woods', open: false, from: 'jungle', rim: 'cliff', pit: 'chasm', lay: { ...WIDE, tile: 16, hall: [9, 11], ritual: [10, 12], boss: [12, 12], ragged: 0.5, lane: 2, high: { way: 6, hall: 13 } },
    nature: { caps: 1.5, pods: 1.3, pools: 0.4 }, pillar: 'shroom', order: 'wild', pillars: [6, 11], lamp: 'glowcap', urns: ['urn'], overhead: ['cap', 'vault'],
    crowd: ['cccccc', 'oohh', 'hhh', 'iicc', 'oocc', 'zcc', 'iioo', 'mhh', 'zzoo', 'mmoo', 'uoo'], keepers: ['serpent', 'ogre'], boss: 'grove', bed: 'fungal',
  },
  /* ------------------------------------------------------------ cities */
  citadel: {
    id: 'citadel', kin: 'city', open: true, from: 'dunes', rim: 'houses', pit: 'chasm', lay: TOWN,
    nature: {}, pillar: 'column', order: 'rows', pillars: [2, 6], lamp: 'brazier', urns: ['crate', 'amphora', 'crate'], overhead: ['roof', 'arch'],
    crowd: ['bbbb', 'aabb', 'lllb', 'yybb', 'aaabb', 'lllaa', 'sbb', 'yyll', 'elllb', 'syy', 'fll'], keepers: ['ringer', 'sentinel'], boss: 'regent', bed: 'city',
  },
  canals: {
    id: 'canals', kin: 'city', open: true, from: 'crypts', rim: 'houses', pit: 'deep', lay: { ...TOWN, bridge: 0.85 },
    nature: { flood: 0.75, pools: 0.4 }, pillar: 'column', order: 'rows', pillars: [2, 6], lamp: 'lantern', urns: ['crate', 'urn'], overhead: ['roof', 'arch'],
    crowd: ['ttt', 'bbbb', 'nbb', 'vvvbb', 'aabb', 'ntt', 'wwwtt', 'tttaa', 'nnb', 'wwnn', 'unn'], keepers: ['serpent', 'knight'], boss: 'herald', bed: 'canal',
  },
  astral: {
    id: 'astral', kin: 'city', open: true, from: 'nave', rim: 'abyss', pit: 'abyss', lay: { ...TOWN, tile: 16, hall: [7, 10], ritual: [9, 11], boss: [12, 12], ragged: 0.3, bridge: 1 },
    nature: { low: 1.1 }, pillar: 'column', order: 'rows', pillars: [2, 5], lamp: 'crystal', urns: ['urn'], overhead: ['arch'],
    crowd: ['bbbb', 'wwwb', 'mbb', 'aabb', 'gbb', 'mww', 'yybb', 'ggww', 'mmgg', 'syy', 'sgg'], keepers: ['sentinel', 'ringer'], boss: 'morok', bed: 'void',
  },
  /* ------------------------------------------------------------ wilds */
  coast: {
    id: 'coast', kin: 'wilds', open: true, from: 'canals', rim: 'cliff', pit: 'deep', lay: { ...WIDE, ragged: 0.4 },
    nature: { shore: true, pools: 0.5, lightning: true }, pillar: 'stack', order: 'wild', pillars: [3, 6], lamp: 'lantern', urns: ['crate', 'crate', 'amphora'], overhead: [],
    crowd: ['cccccc', 'ttt', 'zcc', 'ncc', 'vvvtt', 'hhtt', 'zztt', 'nntt', 'hhzz', 'nnvvv', 'unn'], keepers: ['serpent', 'ringer'], boss: 'herald', bed: 'surf',
  },
  dunes: {
    id: 'dunes', kin: 'wilds', open: true, from: 'citadel', rim: 'cliff', pit: 'chasm', lay: { ...WIDE, hall: [11, 13], ragged: 0.5 },
    nature: { pools: 0.35, gusts: true }, pillar: 'obelisk', order: 'wild', pillars: [3, 7], lamp: 'brazier', urns: ['amphora', 'urn'], overhead: ['arch'],
    crowd: ['bbbb', 'cccccc', 'aabb', 'zcc', 'ddbb', 'yybb', 'aaabb', 'dddaa', 'zzyy', 'yyaa', 'ubb'], keepers: ['serpent', 'sentinel'], boss: 'colossus', bed: 'desert',
  },
  glacier: {
    id: 'glacier', kin: 'wilds', open: true, from: 'crypts', rim: 'cliff', pit: 'chasm', lay: { ...WIDE, ragged: 0.45, bridge: 0.3 },
    nature: { ice: 2.4 }, pillar: 'spire', order: 'wild', pillars: [4, 8], lamp: 'crystal', urns: ['urn', 'crate'], overhead: ['arch'],
    crowd: ['bbbb', 'dddb', 'wwwb', 'aabb', 'mbbb', 'gbb', 'dddaa', 'mww', 'ggdd', 'mmgg', 'jdd'], keepers: ['stag', 'ogre'], boss: 'warden', bed: 'ice',
  },
};
export const LANDS = BIOMES.map((id) => BiomeRegistry[id]);

/** The land a point belongs to: the one of the stone, or the one in front of it. */
export function landAt(p: Pick<Place, 'biome' | 'from' | 'zone' | 'w' | 'd'>, i: number, k: number): BiomePlan {
  const there = p.from && i >= 0 && k >= 0 && i < p.w && k < p.d && p.zone[k * p.w + i] === 1;
  return BiomeRegistry[there ? p.from! : p.biome];
}
/** Who leads packs in this land and keeps the middle of the way there. Everything that has to have their bodies ready can ask here. */
export const keepersOf = (land: BiomeId): readonly FoeKind[] => BiomeRegistry[land].keepers;
/** Which of them it is this time. The same on both ends of a line: it only depends on the place. */
export const keeperAt = (p: Pick<Place, 'biome' | 'tier' | 'seed'>, n = 0): FoeKind => {
  const all = keepersOf(p.biome);
  return all[Math.floor(luck(n, 91 + p.tier, p.seed) * all.length)]!;
};
