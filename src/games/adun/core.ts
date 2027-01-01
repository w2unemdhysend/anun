import { placesOf } from '../places';
import type { GameCore } from '../types';
import { paceOf } from './blitz';
import { AdunDriver } from './driver';
import { applyAction, createMatch, DEFAULT_RULES, eventsFor, MAX_PLAYERS, MIN_PLAYERS, viewFor, type Action, type GameEvent, type GameState, type PlayerView, type Rules } from './engine';
import { eventsSeconds } from './timing';

const STACKING: readonly Rules['stacking'][] = ['off', 'same', 'progressive'];
const FORMATS: readonly Rules['format'][] = ['quick', 'blitz', 'classic'];
const TIMERS: readonly Rules['timer'][] = [0, 10, 15, 20, 30];

function cleanRules(raw: unknown): Rules {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Rules>;
  const d = DEFAULT_RULES;
  const flag = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);
  const oneOf = <T>(v: T | undefined, list: readonly T[], fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);
  return {
    stacking: oneOf(r.stacking, STACKING, d.stacking),
    sevenZero: flag(r.sevenZero, d.sevenZero),
    jumpIn: flag(r.jumpIn, d.jumpIn),
    drawToMatch: flag(r.drawToMatch, d.drawToMatch),
    forcePlay: flag(r.forcePlay, d.forcePlay),
    bluffing: flag(r.bluffing, d.bluffing),
    format: oneOf(r.format, FORMATS, d.format),
    timer: oneOf(r.timer, TIMERS, d.timer),
  };
}

/** In a short match the fewest points left in hand come first, in a long one the most points won. */
function result({ phase, rules, result: r }: GameState): { places: number[] } | null {
  if (phase !== 'matchEnd' || !r) return null;
  const rows = [...r.rows].sort((a, b) => a.seat - b.seat);
  return { places: placesOf(rows.map((row) => (rules.format === 'classic' ? row.total : row.seat === r.winner ? Infinity : -row.points))) };
}

/** ADUN as the host runs it. The rules themselves live in ./engine. */
export const adun: GameCore<GameState, Action, GameEvent, PlayerView, Rules> = {
  id: 'adun',
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  defaultRules: DEFAULT_RULES,
  cleanRules,
  create: createMatch,
  result,
  reduce: applyAction,
  claim: (raw, seat, host) => {
    const action = raw as Action;
    if (action.type === 'nextRound') return host ? { type: 'nextRound' } : null;
    // The sender never gets to say which seat it is.
    return { ...action, seat };
  },
  viewFor,
  eventsFor,
  seconds: (events, { rules }) => eventsSeconds(events) / paceOf(rules),
  driver: (table) => new AdunDriver(table),
};
