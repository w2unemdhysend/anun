import type { Deeds } from '../../profile/stats';
import type { GameMessage } from '../types';
import { DRAW2, isWild, rankOf, SKIP, WILD4, type GameEvent, type PlayerView, type Rules } from './engine';

type Counter = keyof NonNullable<Deeds['add']>;

/** House rules that are on, in the order the lobby shows them. */
const houseRules = (r: Rules): string[] => [
  ...(r.stacking === 'off' ? [] : ['stacking']),
  ...(['sevenZero', 'jumpIn', 'drawToMatch', 'forcePlay', 'bluffing'] as const).filter((id) => r[id]),
];

/** Turns what happened on the table into what the player on this screen has achieved. */
export class DeedReader {
  /** Cards drawn this round, or null when the round was not seen from its start. */
  private drawn: number | null = null;
  private last = -1;

  read({ view, events, resync }: Pick<GameMessage<PlayerView, GameEvent>, 'view' | 'events' | 'resync'>): Deeds {
    if (resync) this.drawn = null;
    const { me } = view;
    const add: NonNullable<Deeds['add']> = {};
    const peak: NonNullable<Deeds['peak']> = {};
    const out: Deeds = { add, peak };
    const count = (key: Counter, n = 1): void => void (add[key] = (add[key] ?? 0) + n);
    const survived = (n: number): void => {
      if (n > 0) peak.stack = Math.max(peak.stack ?? 0, n);
    };

    for (const e of events) {
      if (e.t === 'deal') this.drawn = 0;
      else if (e.t === 'play' && e.seat === me) {
        const rank = rankOf(e.card);
        this.last = e.card;
        if (rank >= SKIP) count('actions');
        if (rank === WILD4) count('wild4');
        if (e.jump) count('jumps');
        // Answering a stack passes it on: what counts is the size it had when it arrived.
        if (rank === DRAW2 || rank === WILD4) survived(e.stack - (rank === DRAW2 ? 2 : 4));
      } else if (e.t === 'draw' && e.seat === me) {
        if (this.drawn !== null) this.drawn += e.count;
        if (e.reason === 'penalty' || e.reason === 'failedChallenge') survived(e.count);
      } else if (e.t === 'swap' && e.a === me) count('swaps');
      else if (e.t === 'anun' && e.seat === me) count('shouts');
      else if (e.t === 'catch' && e.by === me) count('catches');
      else if (e.t === 'challenge' && e.by === me && e.bluff) {
        count('bluffs');
        survived(e.stack);
      } else if (e.t === 'roundEnd') {
        const { winner, reason, gained } = e.result;
        const won = winner === me;
        out.round = { won };
        if (won) {
          count('points', gained);
          peak.bestRound = gained;
          if (reason === 'out' && isWild(this.last)) count('wildFinish');
          if (reason === 'out' && this.drawn === 0) count('cleanRounds');
        }
        this.drawn = null;
        this.last = -1;
      } else if (e.t === 'matchEnd') out.match = { won: e.winner === me, rules: houseRules(view.rules) };
    }
    return out;
  }
}
