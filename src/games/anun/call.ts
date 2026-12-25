import { canAnnounce, type PlayerView } from './engine';

/**
 * What the ANUN! button is for right now.
 * none:  nothing to call, so there is no button.
 * ready: the next card can be the last but one.
 * armed: pressed, and heard together with that card.
 * late:  the card is down without a call. It can still be made up for, until somebody notices.
 */
export type CallState = 'none' | 'ready' | 'armed' | 'late';

export function callState(v: PlayerView): CallState {
  if (v.phase === 'roundEnd' || v.phase === 'matchEnd') return 'none';
  if (v.exposed[v.me]) return 'late';
  if (v.hand.length === 2 && v.called[v.me]) return 'armed';
  return canAnnounce(v, v.me, v.hand) ? 'ready' : 'none';
}
