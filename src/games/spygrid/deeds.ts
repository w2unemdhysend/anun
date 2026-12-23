import type { Deeds } from '../../profile/stats';
import type { GameMessage } from '../types';
import { teamOf, type GameEvent, type PlayerView, type Rules } from './engine';

/** What makes a match special, by the names of the rule cards. */
export const houseRules = (r: Rules): string[] => [
  ...(r.size === 5 ? [] : ['size']),
  ...(r.mode === 'duel' ? [] : ['mode']),
  ...(r.blacks === 2 ? ['blacks'] : []),
  ...(r.timer ? ['timer'] : []),
  ...(r.custom.trim() ? ['custom'] : []),
];

/** What this player has just achieved. Spectators only watch. */
export function deedsOf({ view: v, events }: Pick<GameMessage<PlayerView, GameEvent>, 'view' | 'events'>): Deeds {
  const team = teamOf(v.role);
  const add: NonNullable<Deeds['add']> = {};
  const out: Deeds = { add };
  if (team === null) return out;
  for (const e of events) {
    if (e.t === 'reveal' && e.seat === v.me && e.color === team) add.gridWords = (add.gridWords ?? 0) + 1;
    else if (e.t === 'over') {
      const won = e.outcome.winner === team;
      if (won) add.gridWins = 1;
      out.match = { won, rules: houseRules(v.rules) };
    }
  }
  return out;
}
