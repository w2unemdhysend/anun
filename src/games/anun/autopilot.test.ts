import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Autopilot, PACE } from './autopilot';
import { applyAction, cardId, createMatch, SKIP, viewFor, WILD, type Action, type Color, type GameState, type Rules } from './engine';

const RED: Color = 0;
const BLUE: Color = 1;
const GREEN: Color = 2;
const cards = (color: Color, ...ranks: number[]): number[] => ranks.map((r) => cardId(color, r));

/** One seat at a table. `lag` keeps the answer of the host on the way until deliver(). */
class Seat {
  readonly sent: Action[] = [];
  readonly refused: string[] = [];
  /** What the player sees; the host may already be further. */
  shown: GameState;
  settled = true;
  online = true;
  picked = -1;
  lag = false;
  readonly pilot: Autopilot;

  constructor(public host: GameState) {
    this.shown = host;
    this.pilot = new Autopilot({
      view: () => viewFor(this.shown, 0),
      ready: () => this.settled && this.online,
      picked: () => this.picked,
      send: (a) => this.act(a),
      dice: () => 0,
    });
  }
  act(a: Action): void {
    this.sent.push(a);
    const r = applyAction(this.host, a);
    if (r.ok) this.host = r.state;
    else this.refused.push(r.error);
    if (!this.lag) this.deliver();
  }
  deliver(state = this.host): void {
    this.host = this.shown = state;
    this.pilot.look();
  }
  /** A click of the player's own, as the game sends it. */
  click(a: Action): boolean {
    if (!this.pilot.claim()) return false;
    this.act(a);
    return true;
  }
  get moves(): string[] {
    return this.sent.map((a) => a.type);
  }
}

function table(hands: number[][], top: number, rules: Partial<Rules> = {}, pile: number[] = []): GameState {
  const { state } = createMatch({ players: hands.length, rules, seed: 1 });
  hands.forEach((hand, i) => (state.seats[i]!.hand = [...hand]));
  return Object.assign(state, { discard: [top], draw: [...pile].reverse(), color: Math.floor(top / 25) as Color, turn: 0, dir: 1, phase: 'play', stack: 0, wild4: null, drawn: null });
}
const plain = (): GameState => table([cards(RED, 1, 2, 3, 4), cards(GREEN, 1, 2, 3)], cardId(RED, 9));
const play = (card: number): Action => ({ type: 'play', seat: 0, card });
const wait = (ms: number): void => void vi.advanceTimersByTime(ms);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('lazy mode', () => {
  it('does nothing until it is switched on, then plays after a moment', () => {
    const s = new Seat(plain());
    s.pilot.look();
    wait(20_000);
    expect(s.sent).toEqual([]);
    s.pilot.set(true);
    wait(PACE.think[0] - 1);
    expect(s.sent).toEqual([]);
    wait(1);
    expect(s.moves).toEqual(['play']);
  });

  it('waits between 800 and 1100 ms', () => {
    expect(PACE.think).toEqual([800, 1100]);
  });

  it('plays one card per turn, and again when the turn comes back', () => {
    const s = new Seat(plain());
    s.pilot.set(true);
    wait(30_000);
    expect(s.moves).toEqual(['play']);
    s.deliver({ ...s.host, turn: 0 });
    wait(30_000);
    expect(s.moves).toEqual(['play', 'play']);
    expect(s.refused).toEqual([]);
  });

  it('starts counting only when the cards have landed', () => {
    const s = new Seat(plain());
    s.settled = false;
    s.pilot.set(true);
    wait(5000);
    expect(s.sent).toEqual([]);
    s.settled = true;
    s.pilot.look();
    wait(PACE.think[0]);
    expect(s.moves).toEqual(['play']);
  });

  it('stops at once when it is switched off', () => {
    const s = new Seat(plain());
    s.pilot.set(true);
    wait(PACE.think[0] - 1);
    s.pilot.set(false);
    wait(30_000);
    expect(s.sent).toEqual([]);
  });

  it('calls ANUN! before the second to last card', () => {
    const s = new Seat(table([[cardId(RED, 1), cardId(BLUE, 5)], cards(GREEN, 1, 2)], cardId(RED, 9)));
    s.pilot.set(true);
    wait(PACE.think[0]);
    expect(s.moves).toEqual(['anun', 'play']);
    expect(s.host.seats[0]).toMatchObject({ called: true, exposed: false });
  });

  it('calls ANUN! at once for a hand that is down to one card without it', () => {
    const s = new Seat(plain());
    s.pilot.set(true);
    const seats = structuredClone(s.host.seats);
    seats[0]!.hand = [cardId(BLUE, 5)];
    seats[0]!.exposed = true;
    s.deliver({ ...s.host, turn: 1, seats });
    wait(PACE.shout);
    expect(s.sent).toEqual([{ type: 'anun', seat: 0 }]);
    wait(30_000);
    expect(s.sent).toHaveLength(1);
  });

  it('leaves a penalty without an answer to the table, which lands it by itself', () => {
    const s = new Seat({ ...plain(), stack: 2, stackRank: 12 });
    s.pilot.set(true);
    wait(1500);
    expect(s.sent).toEqual([]);
    // But never waits for ever.
    wait(PACE.doomed);
    expect(s.moves).toEqual(['draw']);
  });
});

describe('the player comes first', () => {
  it('a card played by hand takes the place of the automatic one', () => {
    const s = new Seat(plain());
    s.pilot.set(true);
    wait(PACE.think[0] - 10);
    expect(s.click(play(cardId(RED, 1)))).toBe(true);
    wait(30_000);
    expect(s.sent).toEqual([play(cardId(RED, 1))]);
  });

  it('also while the answer of the host is still on its way', () => {
    const s = new Seat(plain());
    s.lag = true;
    s.pilot.set(true);
    s.click(play(cardId(RED, 1)));
    s.pilot.look();
    wait(PACE.think[1] + 500);
    expect(s.sent).toHaveLength(1);
  });

  it('a click that comes just after the automatic card is not a second move', () => {
    const s = new Seat(plain());
    s.lag = true;
    s.pilot.set(true);
    wait(PACE.think[0]);
    expect(s.moves).toEqual(['play']);
    expect(s.click(play(cardId(RED, 1)))).toBe(false);
    expect(s.sent).toHaveLength(1);
  });

  it('touching a card buys time, and the turn is still not lost', () => {
    const s = new Seat(plain());
    s.pilot.set(true);
    wait(PACE.think[0] - 10);
    s.pilot.hold();
    wait(PACE.grace - 10);
    s.pilot.hold();
    wait(PACE.grace - 10);
    // Somebody shouts: the cards fly and land again, and the player is still thinking.
    s.settled = false;
    s.pilot.look();
    s.settled = true;
    s.pilot.look();
    wait(PACE.think[1] + 100);
    expect(s.sent).toEqual([]);
    wait(PACE.grace);
    expect(s.moves).toEqual(['play']);
  });

  it('finishes a card whose colour the player has not named', () => {
    const s = new Seat(table([[cardId(null, WILD), cardId(RED, 1), ...cards(BLUE, 4, 5)], cards(GREEN, 1, 2)], cardId(RED, 9)));
    s.pilot.set(true);
    s.picked = cardId(null, WILD);
    s.pilot.hold();
    wait(PACE.grace);
    expect(s.sent).toEqual([{ ...play(cardId(null, WILD)), color: BLUE }]);
  });
});

describe('stale timers', () => {
  const armed = (): Seat => {
    const s = new Seat(plain());
    s.pilot.set(true);
    wait(PACE.think[0] - 10);
    return s;
  };

  it.each<[string, (s: Seat) => void]>([
    ['somebody cuts in', (s) => s.deliver({ ...s.host, turn: 1, discard: [...s.host.discard, cardId(RED, 9, 1)] })],
    ['the round ends', (s) => s.deliver({ ...s.host, phase: 'roundEnd' })],
    ['the match ends', (s) => s.deliver({ ...s.host, phase: 'matchEnd' })],
    ['the connection drops', (s) => void ((s.online = false), s.pilot.look())],
    ['the player leaves', (s) => s.pilot.dispose()],
  ])('never fire after %s', (_, happens) => {
    const s = armed();
    happens(s);
    wait(60_000);
    expect(s.sent).toEqual([]);
  });

  it('look once more at the table before anything is sent', () => {
    const s = armed();
    // The view has changed without a word: the timer is all there is.
    s.shown = { ...s.host, turn: 1 };
    wait(60_000);
    expect(s.sent).toEqual([]);
  });

  it('start afresh when the player is back after a lost connection', () => {
    const s = armed();
    s.online = false;
    s.pilot.look();
    wait(9000);
    s.online = true;
    s.deliver({ ...s.host, round: s.host.round });
    wait(PACE.think[0]);
    expect(s.moves).toEqual(['play']);
    expect(s.refused).toEqual([]);
  });

  it('try again when a move got lost on the way', () => {
    const s = new Seat(plain());
    s.lag = true;
    const { host } = s;
    s.pilot.set(true);
    wait(PACE.think[0]);
    s.host = host;
    wait(PACE.lost - 10);
    expect(s.sent).toHaveLength(1);
    s.lag = false;
    wait(PACE.think[0] + 20);
    expect(s.sent).toHaveLength(2);
  });
});

describe('one press', () => {
  it('plays at once and does not switch anything on', () => {
    const s = new Seat(plain());
    expect(s.pilot.once()).toBe(true);
    expect(s.moves).toEqual(['play']);
    expect(s.pilot.on).toBe(false);
    s.deliver({ ...s.host, turn: 0 });
    wait(30_000);
    expect(s.moves).toEqual(['play']);
  });

  it('is refused out of turn and does not come back later', () => {
    const s = new Seat({ ...plain(), turn: 1 });
    expect(s.pilot.once()).toBe(false);
    s.deliver({ ...s.host, turn: 0 });
    wait(30_000);
    expect(s.sent).toEqual([]);
  });

  it('goes through with the turn: draws, then plays what fits', () => {
    const s = new Seat(table([cards(BLUE, 1, 2, 3), cards(GREEN, 1, 2)], cardId(RED, 9), {}, [cardId(RED, 5)]));
    s.pilot.once();
    expect(s.moves).toEqual(['draw']);
    wait(PACE.next);
    expect(s.moves).toEqual(['draw', 'play']);
  });

  it('names a colour for the opening Wild and plays on', () => {
    const s = new Seat({ ...table([cards(BLUE, 1, 2, 3), cards(GREEN, 4, 5)], cardId(null, WILD)), phase: 'openingColor' });
    s.pilot.once();
    wait(PACE.next);
    expect(s.moves).toEqual(['color', 'play']);
  });

  it('ends with the card, also when a skip brings the turn straight back', () => {
    const s = new Seat(table([[cardId(RED, SKIP), ...cards(BLUE, 1, 2, 3)], cards(GREEN, 4, 5)], cardId(RED, 9)));
    s.pilot.once();
    expect(s.host.turn).toBe(0);
    wait(30_000);
    expect(s.moves).toEqual(['play']);
  });

  it('calls ANUN! for a card that the rules played right from the pile', () => {
    const s = new Seat(table([cards(BLUE, 1), cards(GREEN, 4, 5)], cardId(RED, 9), { forcePlay: true }, [cardId(RED, 5)]));
    s.pilot.once();
    wait(PACE.shout);
    expect(s.moves).toEqual(['draw', 'anun']);
    expect(s.host.seats[0]).toMatchObject({ called: true, exposed: false });
  });

  it('does not wait for the timer of the lazy mode, and does not leave it running', () => {
    const s = new Seat(plain());
    s.pilot.set(true);
    wait(300);
    s.pilot.once();
    wait(30_000);
    expect(s.moves).toEqual(['play']);
    expect(s.pilot.on).toBe(true);
  });

  it('pressed twice is one move', () => {
    const s = new Seat(plain());
    s.lag = true;
    s.pilot.once();
    expect(s.pilot.once()).toBe(false);
    expect(s.sent).toHaveLength(1);
  });
});
