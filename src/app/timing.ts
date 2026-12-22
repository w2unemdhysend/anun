import type { GameEvent } from '../engine';

/** Animation lengths in seconds. The host uses the same numbers to pace bots and turn timers. */
export const T = {
  dealTotal: 2.1,
  dealCard: 0.42,
  open: 0.62,
  throw: 0.42,
  jump: 0.3,
  wheel: 0.72,
  shock: 0.35,
  draw: 0.42,
  drawGap: 0.11,
  shotGap: 0.075,
  skip: 0.42,
  reverse: 0.5,
  hands: 1.15,
  call: 0.3,
  caught: 0.55,
  reveal: 3.1,
  reshuffle: 0.75,
  finale: 2.4,
};

export function eventSeconds(e: GameEvent): number {
  switch (e.t) {
    case 'deal':
      return T.dealTotal + T.dealCard + 0.2;
    case 'open':
      return T.open;
    case 'play':
      return e.jump ? T.jump + T.throw : T.throw;
    case 'color':
      return e.wild ? T.wheel + T.shock : 0;
    case 'draw':
      return T.draw + Math.min(e.count - 1, 24) * (e.reason === 'turn' ? T.drawGap : T.shotGap);
    case 'skip':
      return T.skip;
    case 'reverse':
      return T.reverse;
    case 'swap':
    case 'rotate':
      return T.hands;
    case 'anun':
      return T.call;
    case 'catch':
      return T.caught;
    case 'challenge':
      return T.reveal;
    case 'reshuffle':
      return T.reshuffle;
    case 'roundEnd':
      return T.finale;
    default:
      return 0;
  }
}

export const eventsSeconds = (events: GameEvent[]): number => events.reduce((s, e) => s + eventSeconds(e), 0);
