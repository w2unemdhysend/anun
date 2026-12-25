import type { GameEvent } from './engine';

/** Animation lengths in seconds. The host uses the same numbers to pace bots and turn timers. */
export const T = {
  /** The pile stirs, the cards fly out one by one, and the player's hand closes and opens again in order. */
  riffle: 0.24,
  dealTotal: 1.62,
  dealCard: 0.42,
  gather: 0.42,
  open: 0.62,
  throw: 0.42,
  jump: 0.3,
  wheel: 0.72,
  shock: 0.35,
  draw: 0.42,
  drawGap: 0.11,
  shotGap: 0.075,
  /** From the moment a sign rises out of its card until it reaches the player it is meant for. */
  send: 0.46,
  skip: 0.24,
  /** How long the hand of a skipped player stays grey. Nothing waits for that. */
  numb: 1.3,
  reverse: 0.5,
  hands: 1.15,
  /** The word needs a moment of its own before the next thing happens. */
  call: 0.9,
  caught: 0.55,
  reveal: 3.1,
  reshuffle: 0.75,
  finale: 2.4,
};

/** `before` is what happened just before it in the same move, apart from the colour and the shout. */
export function eventSeconds(e: GameEvent, before?: GameEvent): number {
  switch (e.t) {
    case 'deal':
      return T.riffle + T.dealTotal + T.dealCard + T.gather;
    case 'open':
      return T.open;
    case 'play':
      return e.jump ? T.jump + T.throw : T.throw;
    case 'color':
      return e.wild ? T.wheel + T.shock : 0;
    case 'draw':
      return T.draw + Math.min(e.count - 1, 24) * (e.reason === 'turn' ? T.drawGap : T.shotGap);
    case 'skip':
      // The sign flies over from its card. Whoever has just taken a penalty is stopped on the spot.
      return before?.t === 'play' || before?.t === 'open' ? T.send + T.skip : T.skip;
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

export const eventsSeconds = (events: GameEvent[]): number => events.reduce((s, e, i) => s + eventSeconds(e, events.slice(0, i).filter((b) => b.t !== 'color' && b.t !== 'anun').at(-1)), 0);
