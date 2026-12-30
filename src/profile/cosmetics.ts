import type { Design, Layer } from './design';
import type { MedalId, Shelf, Tier } from './medals';

/** Built-in pictures: illustrated characters "p0".. and geometric emblems "e0"... */
export const PORTRAIT_COUNT = 14;
export const EMBLEM_COUNT = 12;
export function isAvatar(id: unknown): id is string {
  const m = /^([ep])(\d{1,2})$/.exec(String(id));
  return !!m && Number(m[2]) < (m[1] === 'p' ? PORTRAIT_COUNT : EMBLEM_COUNT);
}

/** How something is unlocked: at a level, earlier for coins, or with a medal. */
export interface Gate {
  /** Name in the list of purchases. */
  key: string;
  level: number;
  /** 0 when it cannot be bought. */
  price: number;
  medal?: { id: MedalId; tier: Tier };
}

const FRAME_LIST = [
  ['none', 1, 0],
  ['suits', 1, 0],
  ['pixel', 1, 0],
  ['sprout', 2, 40],
  ['catears', 2, 40],
  ['frost', 3, 60],
  ['cassette', 3, 60],
  ['plaster', 4, 80],
  ['frog', 4, 80],
  ['neon', 5, 90],
  ['desk', 5, 90],
  ['pixelcloud', 6, 110],
  ['rain', 6, 110],
  ['ivy', 7, 120],
  ['vhs', 7, 120],
  ['mushrooms', 8, 140],
  ['pins', 8, 140],
  ['bubbles', 9, 150],
  ['chrome', 9, 150],
  ['graffiti', 10, 170],
  ['jelly', 10, 170],
  ['sunflower', 11, 180],
  ['tide', 11, 180],
  ['horns', 12, 210],
  ['embroidery', 12, 210],
  ['ribbon', 13, 220],
  ['sakura', 14, 240],
  ['batwings', 14, 240],
  ['moth', 15, 260],
  ['smoke', 15, 260],
  ['koi', 16, 280],
  ['lace', 16, 280],
  ['circuit', 17, 300],
  ['cathedral', 18, 320],
  ['kitsune', 19, 340],
  ['gears', 20, 360],
  ['lightning', 20, 360],
  ['sigil', 21, 380],
  ['bones', 22, 400],
  ['higan', 22, 400],
  ['comet', 23, 420],
  ['halo', 24, 440],
  ['kintsugi', 25, 470],
  ['flame', 26, 500],
  ['nebula', 28, 560],
  ['arcane', 30, 650],
  ['dragon', 32, 700],
  ['royal', 35, 800],
] as const;
/** Frames that come with a medal. No level and no coins open them. */
const FRAME_AWARDS = [
  ['forged', 'vatra', 1],
  ['horizon', 'vatra', 2],
  ['ashen', 'vatra', 3],
] as const satisfies readonly (readonly [string, MedalId, Tier])[];
export type FrameId = (typeof FRAME_LIST)[number][0] | (typeof FRAME_AWARDS)[number][0];
export const FRAMES: readonly (Gate & { id: FrameId })[] = [
  ...FRAME_LIST.map(([id, level, price]) => ({ id, key: `frame:${id}`, level, price })),
  ...FRAME_AWARDS.map(([id, medal, tier]) => ({ id, key: `frame:${id}`, level: 1, price: 0, medal: { id: medal, tier } })),
];

const TITLE_LIST = [
  ['rookie', null],
  ['houseRegular', ['regular', 1]],
  ['wildCloser', ['finale', 1]],
  ['pointCollector', ['collector', 2]],
  ['untouchable', ['clean', 2]],
  ['stormCaller', ['storm', 1]],
  ['partyStarter', ['crowd', 2]],
  ['tableBoss', ['rival', 2]],
  ['stackSurvivor', ['stack', 1]],
  ['sharpEars', ['ears', 2]],
  ['lieDetector', ['detector', 1]],
  ['jumpSniper', ['jump', 1]],
  ['handThief', ['thief', 1]],
  ['bluffArchitect', ['four', 2]],
  ['loudest', ['loud', 1]],
  ['vatraWalker', ['vatra', 1]],
  ['horizonBreaker', ['vatra', 2]],
  ['ashenSovereign', ['vatra', 3]],
] as const satisfies readonly (readonly [string, readonly [MedalId, Tier] | null])[];
export type TitleId = (typeof TITLE_LIST)[number][0] | 'legend';
export const TITLES: readonly (Gate & { id: TitleId })[] = [
  ...TITLE_LIST.map(([id, medal]) => ({ id, key: `title:${id}`, level: 1, price: 0, ...(medal && { medal: { id: medal[0], tier: medal[1] } }) })),
  { id: 'legend', key: 'title:legend', level: 25, price: 0 },
];

/**
 * Level and price of every locked layer of a design. Whatever is not listed is free, which includes
 * everything that was free before a layer existed, the pixel world, which is an extra anybody may switch on, every place for the piles and every look of the shout.
 */
const DESIGN_GATES: { readonly [L in Layer]: Partial<Record<Design[L], readonly [level: number, price: number]>> } = {
  theme: { camp: [4, 120], raft: [6, 170], carpet: [11, 260], ink: [11, 260], reef: [8, 200], foundry: [16, 350], rain: [3, 90], sakura: [5, 160], arcade: [9, 220], tavern: [13, 300], orbital: [18, 380] },
  world: {},
  piles: {},
  skin: { pop: [4, 110], manga: [5, 140], pixel: [9, 190], tarot: [13, 250], hud: [18, 320], ice: [6, 150], glow: [7, 170], ink: [11, 220], bolt: [16, 290] },
  back: { petals: [6, 150], signal: [12, 250], pop: [4, 50], manga: [5, 60], pixel: [9, 80], tarot: [13, 110], hud: [18, 140], velvet: [3, 40], ice: [6, 65], glow: [7, 70], hearth: [10, 85], ink: [11, 90], cosmos: [15, 120], bolt: [16, 125] },
  vfx: { ribbons: [3, 60], fireworks: [5, 90], vortex: [9, 130], sparks: [13, 170], spotlight: [18, 210], splash: [4, 80], pixels: [7, 110], ink: [8, 120], frost: [10, 140], storm: [12, 160], nova: [16, 200] },
  music: { rain: [3, 40], sakura: [5, 50], arcade: [9, 70], ink: [11, 80], tavern: [13, 90], orbital: [18, 110] },
  call: { chime: [3, 30], hype: [5, 40], chip: [9, 60], horn: [13, 80], drop: [18, 100], kid: [2, 20], pal: [4, 35], granny: [6, 50], sport: [8, 55], giant: [10, 65], diva: [12, 75] },
  shout: {},
  forge: { crane: [2, 30], kiln: [3, 40], seal: [3, 40], press: [4, 60], folds: [5, 70], rollers: [6, 80], weld: [7, 90], conveyor: [8, 100], pour: [8, 100], layers: [9, 110], letterpress: [11, 120], meteor: [11, 120], mint: [12, 130], runes: [13, 140], clockwork: [14, 150], dragon: [16, 170] },
};
const DESIGN_GATE_LIST: readonly Gate[] = [
  ...Object.entries(DESIGN_GATES).flatMap(([layer, gates]) => Object.entries(gates).map(([id, [level, price]]) => ({ key: `${layer}:${id}`, level, price }))),
  { key: 'back:vatra', level: 1, price: 0, medal: { id: 'vatra', tier: 2 } },
];
const byKey = new Map(DESIGN_GATE_LIST.map((g) => [g.key, g]));
/** What keeps a choice closed, or undefined when it is free for everybody. */
export const gateOf = <L extends Layer>(layer: L, id: Design[L]): Gate | undefined => byKey.get(`${layer}:${id}`);

/** Everything that can be earned. */
export const ALL_GATES: readonly Gate[] = [...FRAMES, ...TITLES, ...DESIGN_GATE_LIST];

/** What is given for something the player has done. Bots leave it alone. */
export const isAward = (gate: Gate | undefined): boolean => !!gate?.medal;

export const isFrame = (id: unknown): id is FrameId => FRAMES.some((f) => f.id === id);
export const isTitle = (id: unknown): id is TitleId => TITLES.some((x) => x.id === id);

const FOR_SALE = new Set(ALL_GATES.filter((g) => g.price > 0).map((g) => g.key));
export const cleanOwned = (raw: unknown): string[] => [...new Set(Array.isArray(raw) ? raw.filter((k): k is string => FOR_SALE.has(k as string)) : [])];

export interface Wallet {
  level: number;
  owned: readonly string[];
  medals: Shelf;
  /** "Unlock All Cosmetics" for friends who do not want to collect anything. */
  sandbox: boolean;
}

export const isOpen = (gate: Gate | undefined, w: Wallet): boolean =>
  !gate || w.sandbox || (gate.medal ? (w.medals[gate.medal.id] ?? 0) >= gate.medal.tier : w.level >= gate.level || w.owned.includes(gate.key));
