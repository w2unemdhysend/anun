import { placesOf } from '../places';
import type { GameCore } from '../types';
import { SpyDriver } from './driver';
import { applyAction, createMatch, DEFAULT_RULES, leftOf, PACK_IDS, remember, teamOf, viewFor, type Action, type GameEvent, type GameState, type PlayerView, type Role, type Rules } from './engine';
import { customWords } from './deal';
import { seating } from './seats';

export const MAX_CUSTOM_TEXT = 2400;

function cleanRules(raw: unknown): Rules {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Rules>;
  const d = DEFAULT_RULES;
  const oneOf = <T>(v: T | undefined, list: readonly T[], fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);
  const custom = typeof r.custom === 'string' ? r.custom.slice(0, MAX_CUSTOM_TEXT) : '';
  const packs = Array.isArray(r.packs) ? PACK_IDS.filter((id) => r.packs!.includes(id)) : d.packs;
  return {
    size: oneOf(r.size, [4, 5, 6], d.size),
    mode: oneOf(r.mode, ['duel', 'trio', 'coop'], d.mode),
    blacks: oneOf(r.blacks, [1, 2], d.blacks),
    timer: oneOf(r.timer, [0, 60, 90, 120], d.timer),
    // Without a single pack the words have to come from the friends themselves.
    packs: packs.length || customWords(custom).length ? packs : d.packs,
    custom,
    lang: oneOf(r.lang, ['auto', 'en', 'uk'], d.lang),
  };
}

/** Seconds each event takes to show. */
const PACE: Record<GameEvent['t'], number> = { start: 1.6, clue: 1.1, reveal: 1.15, out: 1.2, turn: 0.7, over: 1.4 };

/** Everybody has the place of their team. A team that is out is behind one that was still searching. */
function result(s: GameState): { places: (number | null)[] } | null {
  const { phase, outcome, out, players } = s;
  if (phase !== 'over' || !outcome) return null;
  // Where all play together there is only the board to lose to.
  const teams = out.length === 1 ? [outcome.winner === 0 ? 1 : 2] : placesOf(out.map((gone, i) => (i === outcome.winner ? 1 : gone ? -1000 : -leftOf(s, i))));
  return { places: players.map((role) => teams[teamOf(role) ?? -1] ?? null) };
}

/** SpyGrid as the host runs it. The rules themselves live in ./engine. */
export const spygrid: GameCore<GameState, Action, GameEvent, PlayerView, Rules> = {
  id: 'spygrid',
  minPlayers: 2,
  maxPlayers: 12,
  defaultRules: DEFAULT_RULES,
  cleanRules,
  create: createMatch,
  result,
  memory: remember,
  seating,
  reduce: applyAction,
  claim: (raw, seat) => {
    const a = raw as { type?: unknown; word?: unknown; count?: unknown; tile?: unknown; role?: unknown };
    switch (a.type) {
      case 'clue':
        return { type: 'clue', seat, word: String(a.word ?? '').slice(0, 60), count: Number(a.count) };
      case 'vote':
        return { type: 'vote', seat, tile: a.tile === null ? null : Number(a.tile) };
      case 'reveal':
        return { type: 'reveal', seat, tile: Number(a.tile) };
      case 'end':
      case 'peek':
        return { type: a.type, seat };
      case 'sit':
        return { type: 'sit', seat, role: String(a.role) as Role };
      default:
        // The clock is the host's alone.
        return null;
    }
  },
  viewFor,
  // Events only ever name what is already face up.
  eventsFor: (events) => events,
  seconds: (events) => events.reduce((n, e) => n + PACE[e.t], 0),
  driver: (table) => new SpyDriver(table),
};
