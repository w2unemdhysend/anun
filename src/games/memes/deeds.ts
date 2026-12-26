import type { Deeds } from '../../profile/stats';
import type { GameMessage } from '../types';
import { DEFAULT_RULES, type GameEvent, type PlayerView, type Rules } from './engine';

/** What makes a match special, by the names of the rule cards. */
export const houseRules = (r: Rules): string[] => [
  ...(r.mode === DEFAULT_RULES.mode ? [] : [r.mode]),
  ...(r.finale ? ['finale'] : []),
  ...(r.own.length ? ['own'] : []),
  ...(r.moving === 'moving' ? ['moving'] : []),
];

/** What this player has just achieved. */
export function deedsOf({ view: v, events }: Pick<GameMessage<PlayerView, GameEvent>, 'view' | 'events'>): Deeds {
  const add: NonNullable<Deeds['add']> = {};
  const out: Deeds = { add };
  for (const e of events) {
    if (e.t === 'results') {
      const mine = v.entries.filter((m) => m.mine);
      add.memes = mine.length;
      add.memeFives = mine.reduce((n, m) => n + (m.votes?.filter((x) => x === 5).length ?? 0), 0);
      out.peak = { bestMeme: Math.max(0, ...mine.map((m) => m.points ?? 0)) };
    } else if (e.t === 'over') {
      const top = Math.max(...v.scores);
      const won = v.rules.mode !== 'relax' && top > 0 && v.scores[v.me] === top;
      if (won) add.memeWins = 1;
      out.match = { won, rules: houseRules(v.rules) };
    }
  }
  return out;
}
