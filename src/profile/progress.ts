import { cleanSparks, sparksOf } from '../games/vatra/progression/hubRelics';
import { due, isMedal, isTier, PRIZE, type Award, type Shelf } from './medals';
import { cleanStats, freshStats, type CountId, type Deeds, type PeakId, type Stats } from './stats';

/** Everything a player has earned. Choices such as the equipped frame live with the settings. */
export interface Progress {
  xp: number;
  coins: number;
  stats: Stats;
  medals: Shelf;
  /** Table Sparks: every finished match leaves some, and VATRA burns them at its altar. */
  sparks: number;
}

/** The table a match was played at. */
export interface Room {
  game: string;
  players: number;
  /** People at the table, this player included. */
  humans: number;
  hosting: boolean;
}

/** What one report brought in. */
export interface Haul {
  xp: number;
  coins: number;
  medals: Award[];
}

/** A win with this many house rules on counts for the rules medal. */
export const MANY_RULES = 4;

const PAY = {
  round: { xp: 15, coins: 4 },
  roundWon: { xp: 20, coins: 6 },
  match: { xp: 40, coins: 10 },
  matchWon: { xp: 60, coins: 20 },
  /** On top, for playing with at least one other person. */
  friends: { xp: 20, coins: 5 },
};

export const freshProgress = (): Progress => ({ xp: 0, coins: 0, stats: freshStats(), medals: {}, sparks: 0 });

const amount = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(1e9, Math.floor(v)) : 0);

export function cleanProgress(raw: unknown): Progress {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Progress>;
  const medals = Object.entries(r.medals && typeof r.medals === 'object' ? r.medals : {}).filter(([id, tier]) => isMedal(id) && isTier(tier));
  return { xp: amount(r.xp), coins: amount(r.coins), stats: cleanStats(r.stats), medals: Object.fromEntries(medals), sparks: cleanSparks(r.sparks) };
}

/** Adds a report to a profile: totals, personal bests, pay for rounds and matches, then any medal that is due. */
export function earn(p: Progress, d: Deeds, room: Room): { next: Progress; haul: Haul } {
  const stats: Stats = { ...p.stats, rules: { ...p.stats.rules } };
  const haul: Haul = { xp: 0, coins: 0, medals: [] };
  const pay = (x: { xp: number; coins: number }): void => {
    haul.xp += x.xp;
    haul.coins += x.coins;
  };
  for (const [k, n] of Object.entries(d.add ?? {})) stats[k as CountId] += n;
  for (const [k, n] of Object.entries(d.peak ?? {})) stats[k as PeakId] = Math.max(stats[k as PeakId], n);

  if (d.round) {
    stats.rounds++;
    pay(PAY.round);
    if (d.round.won) pay(PAY.roundWon);
  }
  if (d.match) {
    const friends = room.humans > 1;
    stats.matches++;
    stats.table = Math.max(stats.table, room.players);
    pay(PAY.match);
    if (friends) {
      stats.friendMatches++;
      if (room.hosting) stats.hosted++;
      pay(PAY.friends);
    }
    if (d.match.won) {
      stats[friends ? 'onlineWins' : 'botWins']++;
      if (d.match.rules.length >= MANY_RULES) stats.ruledWins++;
      pay(PAY.matchWon);
    }
    for (const rule of d.match.rules) stats.rules[`${room.game}:${rule}`] = (stats.rules[`${room.game}:${rule}`] ?? 0) + 1;
  }

  const medals: Shelf = { ...p.medals };
  haul.medals = due(stats, medals);
  for (const { id, tier } of haul.medals) {
    medals[id] = tier;
    pay(PRIZE[tier]);
  }
  return { next: { xp: p.xp + haul.xp, coins: p.coins + haul.coins, stats, medals, sparks: cleanSparks(p.sparks + (d.match ? sparksOf(room.game) : 0)) }, haul };
}
