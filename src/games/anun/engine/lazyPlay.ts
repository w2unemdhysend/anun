import { bestColor, dress, suspicion, worth } from './bot';
import { isWild, pointsOf, rankOf, WILD4 } from './cards';
import { canPlay, isHonestWild4, mustPlayDrawn } from './engine';
import type { Action, PlayerView } from './types';

/**
 * The move the game makes for a player who does not feel like deciding. It judges cards the way the bots do, from
 * the same PlayerView, but without their dice: the same table always gives the same move, and it is always legal.
 */

export interface LazyMove {
  action: Action;
  /** ANUN! has to be called first, or the player can be caught. */
  call: boolean;
}

/** A rival with this many cards is about to go out: whatever is left in the hand will be counted. */
const NEARLY_OUT = 3;

/**
 * Names the decision a view asks for. It stays the same while others only shout or catch, and changes with everything
 * that makes an answer to it stale: a card, a draw, a penalty, a cut-in, the next turn or the next round.
 */
export const momentOf = (v: PlayerView): string => [v.round, v.turn, v.phase, v.stack, v.discard[v.discard.length - 1], v.hand.length].join(':');

/** The colour of most cards in the hand; points only decide between equals. */
const colorFor = (v: PlayerView) => (rest: readonly number[]) => bestColor(rest, v.color, 1e-4);

function play(v: PlayerView, card: number): LazyMove {
  // After a swap or a rotation this hand is somebody else's, and nobody can be caught for it.
  const givenAway = v.rules.sevenZero && (rankOf(card) === 7 || rankOf(card) === 0);
  return { action: dress(v, card, colorFor(v)), call: v.hand.length === 2 && !v.called[v.me] && !givenAway };
}

/** What to do now, or null when it is not up to this player. `picked` is a card they have already chosen themselves. */
export function lazyMove(v: PlayerView, picked?: number): LazyMove | null {
  if (v.turn !== v.me) return null;
  const seat = v.me;
  const just = (action: Action): LazyMove => ({ action, call: false });

  if (v.phase === 'openingColor') return just({ type: 'color', seat, color: colorFor(v)(v.hand) });
  if (v.phase !== 'play' && v.phase !== 'drawn') return null;

  const fits = v.hand.filter((id) => canPlay(v, v.hand, id));
  if (picked !== undefined && fits.includes(picked)) return play(v, picked);

  if (v.phase === 'drawn') {
    const card = v.drawn;
    if (card === null) return null;
    const bluff = rankOf(card) === WILD4 && !isHonestWild4(v.color, v.hand);
    return mustPlayDrawn(v, v.hand) || (!bluff && worth(v, card) > 0) ? play(v, card) : just({ type: 'pass', seat });
  }

  if (v.stack > 0) {
    // The smaller answer first: a +4 is worth keeping.
    if (fits.length) return play(v, fits.sort((a, b) => rankOf(a) - rankOf(b))[0]!);
    return just({ type: v.challengeable >= 0 && suspicion(v) > 0.5 ? 'challenge' : 'draw', seat });
  }

  const hurry = v.counts.some((n, i) => i !== seat && n <= NEARLY_OUT);
  const value = (id: number): number => worth(v, id) + (hurry ? pointsOf(id) / 2 : 0);
  // A +4 that would be a bluff never stands alone: the card that makes it one fits as well.
  const fair = fits.filter((id) => rankOf(id) !== WILD4 || isHonestWild4(v.color, v.hand));
  // Wilds wait, unless the only other way is a 7 or a 0 that costs a short hand.
  const plain = fair.filter((id) => !isWild(id) && worth(v, id) > 0);
  const pool = plain.length ? plain : fair;
  if (!pool.length) return just({ type: 'draw', seat });
  return play(v, pool.reduce((best, id) => (value(id) > value(best) ? id : best)));
}
