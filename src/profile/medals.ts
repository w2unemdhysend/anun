import { wins, type Stats } from './stats';

export const TRACKS = ['classic', 'social', 'action'] as const;
export type Track = (typeof TRACKS)[number];
export type Tier = 1 | 2 | 3;

interface MedalDef {
  id: string;
  track: Track;
  /** Bronze, silver, gold. */
  goals: readonly [number, number, number];
  value(s: Stats): number;
}

const LIST = [
  { id: 'winner', track: 'classic', goals: [1, 10, 50], value: wins },
  { id: 'regular', track: 'classic', goals: [5, 25, 100], value: (s) => s.matches },
  { id: 'finale', track: 'classic', goals: [1, 5, 20], value: (s) => s.wildFinish },
  { id: 'jackpot', track: 'classic', goals: [75, 150, 250], value: (s) => s.bestRound },
  { id: 'collector', track: 'classic', goals: [500, 2500, 10000], value: (s) => s.points },
  { id: 'clean', track: 'classic', goals: [1, 5, 20], value: (s) => s.cleanRounds },
  { id: 'rules', track: 'classic', goals: [1, 10, 30], value: (s) => s.ruledWins },

  { id: 'storm', track: 'social', goals: [25, 100, 400], value: (s) => s.stickers },
  { id: 'combo', track: 'social', goals: [5, 12, 30], value: (s) => s.combo },
  { id: 'crowd', track: 'social', goals: [4, 8, 12], value: (s) => s.table },
  { id: 'company', track: 'social', goals: [1, 10, 50], value: (s) => s.friendMatches },
  { id: 'rival', track: 'social', goals: [1, 10, 40], value: (s) => s.onlineWins },
  { id: 'host', track: 'social', goals: [1, 10, 40], value: (s) => s.hosted },
  { id: 'artist', track: 'social', goals: [1, 6, 16], value: (s) => s.ownStickers },

  { id: 'actions', track: 'action', goals: [50, 250, 1000], value: (s) => s.actions },
  { id: 'stack', track: 'action', goals: [8, 12, 20], value: (s) => s.stack },
  { id: 'ears', track: 'action', goals: [1, 10, 50], value: (s) => s.catches },
  { id: 'detector', track: 'action', goals: [1, 5, 20], value: (s) => s.bluffs },
  { id: 'jump', track: 'action', goals: [1, 10, 40], value: (s) => s.jumps },
  { id: 'thief', track: 'action', goals: [1, 10, 40], value: (s) => s.swaps },
  { id: 'four', track: 'action', goals: [5, 25, 100], value: (s) => s.wild4 },
  { id: 'loud', track: 'action', goals: [5, 30, 150], value: (s) => s.shouts },
  /** The steps are counted in VATRA itself: see its progression/rewards.ts. */
  { id: 'vatra', track: 'action', goals: [1, 2, 3], value: (s) => s.vatra },
] as const satisfies readonly MedalDef[];

export type MedalId = (typeof LIST)[number]['id'];
export interface Medal extends MedalDef {
  id: MedalId;
}
export const MEDALS: readonly Medal[] = LIST;
/** Highest tier already awarded, by medal. */
export type Shelf = Partial<Record<MedalId, Tier>>;
export interface Award {
  id: MedalId;
  tier: Tier;
}

export const TIERS: readonly Tier[] = [1, 2, 3];
/** What each tier pays, once. */
export const PRIZE: Record<Tier, { xp: number; coins: number }> = {
  1: { xp: 60, coins: 25 },
  2: { xp: 140, coins: 60 },
  3: { xp: 320, coins: 150 },
};

export const medalOf = (id: MedalId): Medal => MEDALS.find((m) => m.id === id)!;
export const isMedal = (id: unknown): id is MedalId => MEDALS.some((m) => m.id === id);
export const isTier = (v: unknown): v is Tier => v === 1 || v === 2 || v === 3;

/** Every tier the stats have reached that has not been handed out yet. */
export const due = (stats: Stats, shelf: Shelf): Award[] =>
  MEDALS.flatMap((m) => TIERS.filter((tier) => tier > (shelf[m.id] ?? 0) && m.value(stats) >= m.goals[tier - 1]!).map((tier) => ({ id: m.id, tier })));

export function completion(shelf: Shelf, track?: Track): { done: number; total: number; share: number } {
  const medals = MEDALS.filter((m) => !track || m.track === track);
  const done = medals.reduce((n, m) => n + (shelf[m.id] ?? 0), 0);
  const total = medals.length * TIERS.length;
  return { done, total, share: done / total };
}
