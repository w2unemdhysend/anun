import type { BackId, ThemeId } from '../scene/palette';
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
  ['frost', 3, 60],
  ['neon', 5, 90],
  ['ivy', 7, 120],
  ['chrome', 9, 150],
  ['tide', 11, 180],
  ['sakura', 14, 240],
  ['circuit', 17, 300],
  ['gears', 20, 360],
  ['comet', 23, 420],
  ['flame', 26, 500],
  ['arcane', 30, 650],
  ['royal', 35, 800],
] as const;
export type FrameId = (typeof FRAME_LIST)[number][0];
export const FRAMES: readonly (Gate & { id: FrameId })[] = FRAME_LIST.map(([id, level, price]) => ({ id, key: `frame:${id}`, level, price }));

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
] as const satisfies readonly (readonly [string, readonly [MedalId, Tier] | null])[];
export type TitleId = (typeof TITLE_LIST)[number][0] | 'legend';
export const TITLES: readonly (Gate & { id: TitleId })[] = [
  ...TITLE_LIST.map(([id, medal]) => ({ id, key: `title:${id}`, level: 1, price: 0, ...(medal && { medal: { id: medal[0], tier: medal[1] } }) })),
  { id: 'legend', key: 'title:legend', level: 25, price: 0 },
];

/** The arenas and card backs that came first stay free for everybody. */
export const THEME_GATES: Partial<Record<ThemeId, Gate>> = {
  reef: { key: 'theme:reef', level: 8, price: 200 },
  foundry: { key: 'theme:foundry', level: 16, price: 350 },
};
export const BACK_GATES: Partial<Record<BackId, Gate>> = {
  petals: { key: 'back:petals', level: 6, price: 150 },
  signal: { key: 'back:signal', level: 12, price: 250 },
};

export const isFrame = (id: unknown): id is FrameId => FRAMES.some((f) => f.id === id);
export const isTitle = (id: unknown): id is TitleId => TITLES.some((x) => x.id === id);

const FOR_SALE = new Set([...FRAMES, ...Object.values(THEME_GATES), ...Object.values(BACK_GATES)].filter((g) => g.price > 0).map((g) => g.key));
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
