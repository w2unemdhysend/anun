import { describe, expect, it } from 'vitest';
import {
  applyAction,
  buildDeck,
  cardId,
  createMatch,
  DRAW2,
  lazyMove,
  momentOf,
  REVERSE,
  SKIP,
  viewFor,
  WILD,
  WILD4,
  type Action,
  type Color,
  type GameState,
  type PlayerView,
  type Rules,
} from './index';

const RED: Color = 0;
const BLUE: Color = 1;
const GREEN: Color = 2;
const YELLOW: Color = 3;

/** A table with fixed hands; seat 0 is on turn and every other card sits in the pile. */
function table(hands: number[][], top: number, rules: Partial<Rules> = {}, pile?: number[]): GameState {
  const { state } = createMatch({ players: hands.length, rules: { stacking: 'progressive', ...rules }, seed: 1 });
  const used = new Set([...hands.flat(), top, ...(pile ?? [])]);
  hands.forEach((hand, i) => (state.seats[i]!.hand = [...hand]));
  return Object.assign(state, {
    discard: [top],
    draw: pile ? [...pile].reverse() : buildDeck(hands.length).filter((id) => !used.has(id)),
    color: Math.floor(top / 25) as Color,
    turn: 0,
    dir: 1,
    phase: 'play',
    stack: 0,
    stackRank: 0,
    wild4: null,
    drawn: null,
  });
}
const cards = (color: Color, ...ranks: number[]): number[] => ranks.map((r) => cardId(color, r));
const many = (color: Color): number[] => cards(color, 1, 2, 3, 4, 5, 6, 8);
const view = (s: GameState, seat = 0): PlayerView => viewFor(s, seat);
const pick = (s: GameState, picked?: number): Action | undefined => lazyMove(view(s), picked)?.action;

function act(state: GameState, action: Action): GameState {
  const r = applyAction(state, action);
  if (!r.ok) throw new Error(`${action.type} rejected: ${r.error}`);
  return r.state;
}
/** Everything one press leads to, until the turn is over. */
function wholeTurn(start: GameState, seat = 0): { state: GameState; did: string[] } {
  let state = start;
  const did: string[] = [];
  for (let i = 0; i < 6 && state.turn === seat; i++) {
    const move = lazyMove(view(state, seat));
    if (!move) break;
    if (move.call) state = act(state, { type: 'anun', seat });
    state = act(state, move.action);
    did.push(move.action.type);
    if (move.action.type === 'play') break;
  }
  return { state, did };
}

describe('an ordinary turn', () => {
  it('plays a card that fits, never one that does not', () => {
    const s = table([[...cards(BLUE, 3, 8), ...cards(RED, 6)], many(GREEN)], cardId(RED, 1));
    expect(pick(s)).toEqual({ type: 'play', seat: 0, card: cardId(RED, 6) });
  });

  it('keeps wilds for later while an ordinary card fits', () => {
    const wilds = [cardId(null, WILD), cardId(null, WILD4)];
    for (const rivals of [many(GREEN), cards(GREEN, 1), cards(GREEN, 1, 2)]) {
      expect(pick(table([[...wilds, cardId(BLUE, 1)], rivals], cardId(RED, 1)))).toMatchObject({ card: cardId(BLUE, 1) });
    }
  });

  it('takes the plain Wild before the +4 when nothing else fits', () => {
    const s = table([[cardId(null, WILD4), cardId(null, WILD), cardId(BLUE, 5), cardId(BLUE, 6)], many(GREEN)], cardId(RED, 1));
    expect(pick(s)).toMatchObject({ card: cardId(null, WILD) });
  });

  it('never bluffs with a +4', () => {
    const s = table([[cardId(null, WILD4), cardId(RED, 9)], many(GREEN)], cardId(RED, 1));
    expect(pick(s)).toMatchObject({ card: cardId(RED, 9) });
  });

  it('gets rid of expensive cards once a rival is about to go out', () => {
    // Two more blue cards make the blue one the usual choice. It costs 1 point, the red one 9.
    const hand = [cardId(BLUE, 1), ...cards(BLUE, 4, 5), cardId(RED, 9)];
    expect(pick(table([hand, many(GREEN), many(YELLOW)], cardId(RED, 1)))).toMatchObject({ card: cardId(BLUE, 1) });
    expect(pick(table([hand, many(GREEN), cards(YELLOW, 1, 2)], cardId(RED, 1)))).toMatchObject({ card: cardId(RED, 9) });
  });

  it('always decides the same way', () => {
    const s = table([[...many(RED), ...many(BLUE), cardId(null, WILD)], many(GREEN)], cardId(RED, 9));
    expect(new Set(Array.from({ length: 20 }, () => JSON.stringify(lazyMove(view(s))))).size).toBe(1);
  });

  it('has nothing to do out of turn or between rounds', () => {
    const s = table([many(RED), many(GREEN)], cardId(RED, 9));
    expect(lazyMove(view(s, 1))).toBeNull();
    for (const phase of ['roundEnd', 'matchEnd'] as const) expect(lazyMove(view({ ...s, phase }))).toBeNull();
  });
});

describe('the colour of a Wild', () => {
  it('is the one most of the other cards have', () => {
    const hand = [cardId(null, WILD), ...cards(GREEN, 2, 3, 4), ...cards(BLUE, 8, 9)];
    expect(pick(table([hand, many(YELLOW)], cardId(RED, 1)))).toMatchObject({ card: cardId(null, WILD), color: GREEN });
  });

  it('counts cards, not points', () => {
    const hand = [cardId(null, WILD), ...cards(GREEN, 2, 3, 4, 5), ...cards(BLUE, SKIP, REVERSE, DRAW2)];
    expect(pick(table([hand, many(YELLOW)], cardId(RED, 1)))).toMatchObject({ color: GREEN });
  });

  it('is named for a Wild that opens the round', () => {
    const s = { ...table([[...cards(YELLOW, 2, 3), cardId(BLUE, 1)], many(GREEN)], cardId(null, WILD)), phase: 'openingColor' as const };
    expect(pick(s)).toEqual({ type: 'color', seat: 0, color: YELLOW });
  });

  it('answers for the card that the player has already picked', () => {
    const hand = [cardId(null, WILD), cardId(RED, 5), ...cards(GREEN, 2, 3)];
    const s = table([hand, many(YELLOW)], cardId(RED, 1));
    expect(pick(s, cardId(null, WILD))).toEqual({ type: 'play', seat: 0, card: cardId(null, WILD), color: GREEN });
    // Not a card of this hand, or one that no longer fits: decide afresh.
    expect(pick(s, cardId(YELLOW, 9))).toMatchObject({ card: cardId(RED, 5) });
    expect(pick(s, cardId(GREEN, 2))).toMatchObject({ card: cardId(RED, 5) });
  });
});

describe('a penalty on the way', () => {
  const under = (hand: number[], stack: number, stackRank: number, more: Partial<GameState> = {}, rules: Partial<Rules> = {}): GameState =>
    Object.assign(table([hand, many(GREEN)], cardId(stackRank === WILD4 ? null : RED, stackRank), rules), { stack, stackRank, color: RED }, more);

  it('is passed on with a +2, and the +4 stays in the hand', () => {
    expect(pick(under([cardId(RED, 7), cardId(null, WILD4), cardId(BLUE, DRAW2)], 2, DRAW2))).toMatchObject({ type: 'play', card: cardId(BLUE, DRAW2) });
  });

  it('is passed on with a +4 in the best colour when that is all there is', () => {
    expect(pick(under([...cards(GREEN, 7, 8), cardId(null, WILD4)], 2, DRAW2))).toMatchObject({ card: cardId(null, WILD4), color: GREEN });
  });

  it('is taken when nothing answers it', () => {
    expect(pick(under(cards(RED, 7, 8), 4, DRAW2))).toEqual({ type: 'draw', seat: 0 });
    expect(pick(under([cardId(BLUE, DRAW2)], 2, DRAW2, {}, { stacking: 'off' }))).toEqual({ type: 'draw', seat: 0 });
  });

  it('is accepted from a player with few cards and challenged with many', () => {
    const wild4 = { by: 1, bluff: true, against: RED, hand: [] };
    const few = under(cards(RED, 7, 8), 4, WILD4, { wild4 });
    expect(pick(few)).toEqual({ type: 'draw', seat: 0 });
    const full = under(cards(RED, 7, 8), 4, WILD4, { wild4 });
    full.seats[1]!.hand = [...many(GREEN), ...many(YELLOW)];
    expect(pick(full)).toEqual({ type: 'challenge', seat: 0 });
    // Either answer is one the rules accept, and the turn goes on.
    for (const s of [few, full]) expect(() => wholeTurn(s)).not.toThrow();
  });
});

describe('7-0', () => {
  const rules = { sevenZero: true };
  it('swaps with whoever has the fewest cards', () => {
    const s = table([[...many(RED), cardId(RED, 7)], many(GREEN), cards(BLUE, 1, 2), many(YELLOW)], cardId(BLUE, 7), rules);
    expect(pick(s)).toEqual({ type: 'play', seat: 0, card: cardId(RED, 7), target: 2 });
  });

  it('needs no name with two players, and none for the last card', () => {
    expect(pick(table([[...many(RED), cardId(RED, 7)], cards(BLUE, 1)], cardId(BLUE, 7), rules))).toEqual({ type: 'play', seat: 0, card: cardId(RED, 7) });
    expect(pick(table([[cardId(RED, 7)], many(GREEN), many(BLUE)], cardId(BLUE, 7), rules))).toEqual({ type: 'play', seat: 0, card: cardId(RED, 7) });
  });

  it('would rather spend a Wild than give a short hand away', () => {
    const s = table([[cardId(RED, 7), cardId(null, WILD), cardId(GREEN, 1)], many(BLUE), many(YELLOW)], cardId(RED, 1), rules);
    expect(pick(s)).toMatchObject({ card: cardId(GREEN, 1) });
    s.seats[0]!.hand = [cardId(RED, 7), cardId(null, WILD), cardId(GREEN, 2)];
    expect(pick(s)).toMatchObject({ card: cardId(null, WILD) });
  });
});

describe('ANUN!', () => {
  it('is called with the second to last card, once', () => {
    const s = table([[cardId(RED, 5), cardId(BLUE, 3)], many(GREEN)], cardId(RED, 1));
    expect(lazyMove(view(s))).toEqual({ call: true, action: { type: 'play', seat: 0, card: cardId(RED, 5) } });
    const { state } = wholeTurn(s);
    expect(state.seats[0]).toMatchObject({ hand: [cardId(BLUE, 3)], called: true, exposed: false });
    s.seats[0]!.called = true;
    expect(lazyMove(view(s))?.call).toBe(false);
  });

  it('is not called with more cards, for a draw, or for a hand that is about to be given away', () => {
    expect(lazyMove(view(table([[...cards(RED, 5, 6), cardId(BLUE, 3)], many(GREEN)], cardId(RED, 1))))?.call).toBe(false);
    expect(lazyMove(view(table([cards(BLUE, 5, 6), many(GREEN)], cardId(RED, 1))))).toEqual({ call: false, action: { type: 'draw', seat: 0 } });
    const swap = table([cards(RED, 7, 3).reverse(), cards(GREEN, 1), many(BLUE)], cardId(BLUE, 7), { sevenZero: true });
    expect(lazyMove(view(swap))).toMatchObject({ call: false, action: { card: cardId(RED, 7) } });
  });
});

describe('nothing to play', () => {
  const hand = cards(BLUE, 3, 4, 5);
  const dud = cardId(YELLOW, 8);
  const fits = cardId(RED, 9);

  it('draws one card, and the turn passes when it does not fit', () => {
    const { state, did } = wholeTurn(table([hand, many(GREEN)], cardId(RED, 1), {}, [dud, fits]));
    expect(did).toEqual(['draw']);
    expect(state.turn).toBe(1);
  });

  it('plays a drawn card that fits', () => {
    const { state, did } = wholeTurn(table([hand, many(GREEN)], cardId(RED, 1), {}, [fits, dud]));
    expect(did).toEqual(['draw', 'play']);
    expect(state.discard.at(-1)).toBe(fits);
  });

  it('keeps a drawn +4 that would be a bluff, and a drawn 7 that would cost it a short hand', () => {
    const bluff = Object.assign(table([[...hand, cardId(null, WILD4)], many(GREEN)], cardId(BLUE, 1)), { phase: 'drawn', drawn: cardId(null, WILD4) });
    expect(pick(bluff)).toEqual({ type: 'pass', seat: 0 });
    const seven = Object.assign(table([[cardId(BLUE, 3), cardId(RED, 7)], many(GREEN), many(YELLOW)], cardId(RED, 1), { sevenZero: true }), { phase: 'drawn', drawn: cardId(RED, 7) });
    expect(pick(seven)).toEqual({ type: 'pass', seat: 0 });
    // Force Play leaves no choice.
    seven.rules.forcePlay = true;
    expect(pick(seven)).toMatchObject({ type: 'play', card: cardId(RED, 7), target: 1 });
  });

  it('goes on until something fits with Draw to Match, also when the card must be played', () => {
    for (const forcePlay of [false, true]) {
      const { state } = wholeTurn(table([hand, many(GREEN)], cardId(RED, 1), { drawToMatch: true, forcePlay }, [dud, cardId(YELLOW, 9), fits]));
      expect(state.discard.at(-1)).toBe(fits);
      expect(state.turn).toBe(1);
    }
    const wild = wholeTurn(table([hand, many(GREEN)], cardId(RED, 1), { drawToMatch: true, forcePlay: true }, [dud, cardId(null, WILD), fits]));
    expect(wild.state).toMatchObject({ turn: 1, color: BLUE });
  });

  it('does not get stuck on an empty pile', () => {
    const { state } = wholeTurn(table([hand, many(GREEN)], cardId(RED, 1), {}, []));
    expect(state.turn).toBe(1);
  });
});

describe('the moment a decision belongs to', () => {
  const s = table([[...many(RED), cardId(RED, SKIP)], many(GREEN)], cardId(RED, 9));

  it('outlives a shout, and nothing that changes the turn', () => {
    const now = momentOf(view(s));
    const shouted = structuredClone(s);
    shouted.seats[1]!.called = true;
    expect(momentOf(view(shouted))).toBe(now);

    const after: GameState[] = [
      act(s, { type: 'play', seat: 0, card: cardId(RED, 1) }),
      // A skip between two players: the same seat is on turn again.
      act(s, { type: 'play', seat: 0, card: cardId(RED, SKIP) }),
      act(s, { type: 'draw', seat: 0 }),
      { ...s, stack: 2, stackRank: DRAW2 },
      { ...s, phase: 'openingColor' },
      { ...s, round: s.round + 1 },
      { ...s, turn: 1 },
    ];
    for (const next of after) expect(momentOf(view(next))).not.toBe(now);
  });

  it('ends when somebody cuts in', () => {
    const jump = table([many(RED), [cardId(RED, 9, 1), ...many(GREEN)], many(BLUE)], cardId(RED, 9), { jumpIn: true });
    const after = act(jump, { type: 'play', seat: 1, card: cardId(RED, 9, 1) });
    expect(momentOf(view(after))).not.toBe(momentOf(view(jump)));
    expect(lazyMove(view(after))).toBeNull();
  });
});

describe('whole matches', () => {
  const HOUSE: Partial<Rules>[] = [];
  for (const stacking of ['off', 'same', 'progressive'] as const)
    for (const bits of [0, 5, 10, 15]) HOUSE.push({ stacking, sevenZero: !!(bits & 1), drawToMatch: !!(bits & 2), forcePlay: !!(bits & 4), bluffing: !!(bits & 8) });

  it.each(HOUSE.map((r) => [JSON.stringify(r), r] as const))('are played to the end with %s', (_, rules) => {
    for (const players of [2, 3, 5, 9]) {
      let { state } = createMatch({ players, rules, seed: players * 977 });
      let steps = 0;
      while (state.phase !== 'matchEnd' && steps++ < 6000) {
        const { turn } = state;
        const move = lazyMove(view(state, turn));
        if (!move) throw new Error(`no move in ${state.phase}`);
        const before = momentOf(view(state, turn));
        if (move.call) state = act(state, { type: 'anun', seat: turn });
        expect(momentOf(view(state, turn))).toBe(before);
        state = act(state, move.action);
        // Nobody who played through ANUN! can be caught, except after a card that the rules played for them.
        if (move.action.type === 'play') expect(state.seats[turn]!.exposed).toBe(false);
      }
      expect(state.phase).toBe('matchEnd');
    }
  });
});
