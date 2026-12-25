import { describe, expect, it } from 'vitest';
import {
  applyAction,
  buildDeck,
  canAnnounce,
  canJumpIn,
  canPlay,
  cardId,
  chooseAction,
  chooseReaction,
  createMatch,
  DRAW2,
  eventsFor,
  isHonestWild4,
  openWith,
  pointsIn,
  remembersAnun,
  REVERSE,
  SKIP,
  viewFor,
  WILD,
  WILD4,
  type Action,
  type BotLevel,
  type Color,
  type GameEvent,
  type GameState,
  type Rules,
} from './index';

const RED: Color = 0;
const BLUE: Color = 1;
const GREEN: Color = 2;
const YELLOW: Color = 3;

const OFF: Partial<Rules> = {
  stacking: 'off',
  sevenZero: false,
  jumpIn: false,
  drawToMatch: false,
  forcePlay: false,
  bluffing: true,
  format: 'quick',
};

/** A table with fixed hands; seat 0 is on turn and every other card sits in the pile. */
function table(hands: number[][], top: number, rules: Partial<Rules> = {}, pile?: number[]): GameState {
  const { state } = createMatch({ players: hands.length, rules: { ...OFF, ...rules }, seed: 1 });
  const used = new Set([...hands.flat(), top, ...(pile ?? [])]);
  hands.forEach((hand, i) => (state.seats[i]!.hand = [...hand]));
  state.discard = [top];
  state.draw = pile ? [...pile].reverse() : buildDeck(hands.length).filter((id) => !used.has(id));
  state.color = Math.floor((top % 108) / 25) as Color;
  state.turn = 0;
  state.dir = 1;
  state.phase = 'play';
  state.stack = 0;
  state.stackRank = 0;
  state.wild4 = null;
  state.drawn = null;
  return state;
}

function act(state: GameState, action: Action): { state: GameState; events: GameEvent[] } {
  const result = applyAction(state, action);
  if (!result.ok) throw new Error(`${action.type} rejected: ${result.error}`);
  return result;
}

const errorOf = (state: GameState, action: Action) => {
  const result = applyAction(state, action);
  return result.ok ? null : result.error;
};
const sizes = (s: GameState) => s.seats.map((p) => p.hand.length);
const total = (s: GameState) => s.draw.length + s.discard.length + s.seats.reduce((n, p) => n + p.hand.length, 0);
const filler = (color: Color, ...ranks: number[]) => ranks.map((r) => cardId(color, r));

describe('deck', () => {
  it('uses 108 cards up to 6 players and 216 from 7 to 12', () => {
    for (let players = 2; players <= 12; players++) {
      const { state } = createMatch({ players, seed: players });
      const extra = state.seats.reduce((n, s) => n + s.hand.length, 0) + state.draw.length + state.discard.length;
      expect(extra).toBe(players <= 6 ? 108 : 216);
      expect(new Set([...state.draw, ...state.discard, ...state.seats.flatMap((s) => s.hand)]).size).toBe(extra);
    }
  });

  it('never opens on a Wild +4 and is deterministic for a seed', () => {
    for (let seed = 0; seed < 300; seed++) {
      const { events } = createMatch({ players: 4, seed });
      const open = events.find((e) => e.t === 'open')!;
      expect(open.t === 'open' && open.card % 108 < 104).toBe(true);
    }
    expect(createMatch({ players: 5, seed: 42 })).toEqual(createMatch({ players: 5, seed: 42 }));
  });

  it('applies the opening card', () => {
    const start = (card: number, players = 4) => {
      const s = table(Array.from({ length: players }, () => []), cardId(RED, 5));
      s.dealer = 0;
      openWith(s, card, []);
      return s;
    };
    expect(start(cardId(RED, SKIP)).turn).toBe(2);
    expect(start(cardId(RED, REVERSE))).toMatchObject({ turn: 0, dir: -1 });
    expect(start(cardId(RED, REVERSE), 2).turn).toBe(0);
    const plus2 = start(cardId(RED, DRAW2));
    expect([plus2.turn, plus2.seats[1]!.hand.length]).toEqual([2, 2]);

    let wild = start(cardId(null, WILD));
    expect(wild).toMatchObject({ turn: 1, phase: 'openingColor' });
    wild = act(wild, { type: 'color', seat: 1, color: GREEN }).state;
    expect(wild).toMatchObject({ turn: 1, phase: 'play', color: GREEN });
  });
});

describe('base play', () => {
  it('Reverse acts as Skip with two players', () => {
    const s = table([[cardId(RED, REVERSE), ...filler(BLUE, 1, 2)], filler(BLUE, 3, 4)], cardId(RED, 5));
    const { state, events } = act(s, { type: 'play', seat: 0, card: cardId(RED, REVERSE) });
    expect(state.turn).toBe(0);
    expect(events).toContainEqual({ t: 'skip', seat: 1 });
  });

  it('Reverse flips direction with three or more players', () => {
    const s = table([[cardId(RED, REVERSE), 30, 31], [32], [33]], cardId(RED, 5));
    const { state } = act(s, { type: 'play', seat: 0, card: cardId(RED, REVERSE) });
    expect(state).toMatchObject({ turn: 2, dir: -1 });
  });

  it('rejects cards that match neither colour nor value, and moves out of turn', () => {
    const s = table([filler(BLUE, 1, 2), filler(RED, 1, 2)], cardId(RED, 5));
    expect(errorOf(s, { type: 'play', seat: 0, card: cardId(BLUE, 1) })).toBe('notPlayable');
    expect(errorOf(s, { type: 'play', seat: 1, card: cardId(RED, 1) })).toBe('notYourTurn');
    expect(errorOf(s, { type: 'play', seat: 0, card: cardId(RED, 9) })).toBe('notInHand');
  });

  it('recycles the discard pile when the draw pile is empty', () => {
    const s = table([filler(BLUE, 1, 2), [40]], cardId(RED, 5), {}, []);
    s.discard = [...filler(YELLOW, 1, 2, 3), cardId(RED, 5)];
    const { state, events } = act(s, { type: 'draw', seat: 0 });
    expect(events.some((e) => e.t === 'reshuffle')).toBe(true);
    expect(state.seats[0]!.hand).toHaveLength(3);
    expect(state.discard).toEqual([cardId(RED, 5)]);
  });

  it('ends a dead table instead of looping forever', () => {
    let s = table([[cardId(BLUE, 9)], [cardId(GREEN, 1)]], cardId(RED, 5), {}, []);
    for (let i = 0; i < 20 && s.phase === 'play'; i++) s = act(s, { type: 'draw', seat: s.turn }).state;
    expect(s.result).toMatchObject({ winner: 1, reason: 'stalemate', gained: 9 });
  });
});

describe('stacking', () => {
  const plus2 = (c: Color, copy = 0) => cardId(c, DRAW2, copy);

  it('off: +2 lands at once', () => {
    const s = table([[plus2(RED), 30, 31], [plus2(BLUE), 32], [33, 34]], cardId(RED, 5));
    const { state } = act(s, { type: 'play', seat: 0, card: plus2(RED) });
    expect(sizes(state)).toEqual([2, 4, 2]);
    expect(state.turn).toBe(2);
  });

  it('same: +2 on +2 adds up, +4 on +2 is refused', () => {
    const rules = { stacking: 'same' as const };
    let s = table([[plus2(RED), 30, 31], [plus2(BLUE), cardId(null, WILD4), 32], [33, 34]], cardId(RED, 5), rules);
    s = act(s, { type: 'play', seat: 0, card: plus2(RED) }).state;
    expect(s).toMatchObject({ turn: 1, stack: 2 });
    expect(errorOf(s, { type: 'play', seat: 1, card: cardId(null, WILD4), color: YELLOW })).toBe('notPlayable');
    expect(errorOf(s, { type: 'play', seat: 1, card: 32 })).toBe('notPlayable');
    s = act(s, { type: 'play', seat: 1, card: plus2(BLUE) }).state;
    expect(s).toMatchObject({ turn: 2, stack: 4 });
    s = act(s, { type: 'draw', seat: 2 }).state;
    expect(sizes(s)).toEqual([2, 2, 6]);
    expect(s).toMatchObject({ turn: 0, stack: 0 });
  });

  it('progressive: +2, +2, +4 cascades to 8 and +2 cannot answer +4', () => {
    const rules = { stacking: 'progressive' as const, bluffing: false };
    let s = table(
      [[plus2(RED), 30, 31], [plus2(BLUE), 32], [cardId(null, WILD4), 33], [plus2(YELLOW), 34]],
      cardId(RED, 5),
      rules,
    );
    s = act(s, { type: 'play', seat: 0, card: plus2(RED) }).state;
    s = act(s, { type: 'play', seat: 1, card: plus2(BLUE) }).state;
    s = act(s, { type: 'play', seat: 2, card: cardId(null, WILD4), color: YELLOW }).state;
    expect(s).toMatchObject({ turn: 3, stack: 8 });
    expect(errorOf(s, { type: 'play', seat: 3, card: plus2(YELLOW) })).toBe('notPlayable');
    s = act(s, { type: 'draw', seat: 3 }).state;
    expect(s.seats[3]!.hand).toHaveLength(10);
    expect(s.turn).toBe(0);
  });
});

describe('Wild +4 bluff and challenge', () => {
  const w4 = cardId(null, WILD4);
  const bluff = () => table([[w4, cardId(RED, 1), 30], [31, 32], [33, 34]], cardId(RED, 5));
  const honest = () => table([[w4, cardId(BLUE, 1), 30], [31, 32], [33, 34]], cardId(RED, 5));

  it('caught bluff: offender draws 4 and the victim plays', () => {
    let s = act(bluff(), { type: 'play', seat: 0, card: w4, color: YELLOW }).state;
    const { state, events } = act(s, { type: 'challenge', seat: 1 });
    s = state;
    expect(events[0]).toMatchObject({ t: 'challenge', by: 1, target: 0, bluff: true, hand: [cardId(RED, 1), 30] });
    expect(sizes(s)).toEqual([6, 2, 2]);
    expect(s).toMatchObject({ turn: 1, stack: 0, color: YELLOW, phase: 'play' });
  });

  it('honest play: challenger draws 6 and loses the turn', () => {
    let s = act(honest(), { type: 'play', seat: 0, card: w4, color: YELLOW }).state;
    s = act(s, { type: 'challenge', seat: 1 }).state;
    expect(sizes(s)).toEqual([2, 8, 2]);
    expect(s.turn).toBe(2);
  });

  it('accepting draws 4; stacking passes the total on', () => {
    let s = act(honest(), { type: 'play', seat: 0, card: w4, color: YELLOW }).state;
    expect(sizes(act(s, { type: 'draw', seat: 1 }).state)).toEqual([2, 6, 2]);

    s = honest();
    s.rules.stacking = 'same';
    s.seats[1]!.hand = [cardId(null, WILD4, 1), 31];
    s = act(s, { type: 'play', seat: 0, card: w4, color: YELLOW }).state;
    s = act(s, { type: 'play', seat: 1, card: cardId(null, WILD4, 1), color: RED }).state;
    expect(s).toMatchObject({ turn: 2, stack: 8 });
  });

  it('No Bluffing blocks an illegal +4 and disables the challenge', () => {
    const s = bluff();
    s.rules.bluffing = false;
    expect(errorOf(s, { type: 'play', seat: 0, card: w4, color: YELLOW })).toBe('notPlayable');
    const h = honest();
    h.rules.bluffing = false;
    const { state } = act(h, { type: 'play', seat: 0, card: w4, color: YELLOW });
    expect(sizes(state)).toEqual([2, 6, 2]);
    expect(errorOf(state, { type: 'challenge', seat: state.turn })).toBe('cannotChallenge');
  });
});

describe('7-0', () => {
  const rules = { sevenZero: true };

  it('7 swaps with the chosen opponent and requires a target', () => {
    const seven = cardId(RED, 7);
    const s = table([[seven, 30, 31, 32], [33], [34, 35]], cardId(RED, 5), rules);
    expect(errorOf(s, { type: 'play', seat: 0, card: seven })).toBe('needTarget');
    expect(errorOf(s, { type: 'play', seat: 0, card: seven, target: 0 })).toBe('needTarget');
    const { state } = act(s, { type: 'play', seat: 0, card: seven, target: 2 });
    expect(state.seats.map((p) => p.hand)).toEqual([[34, 35], [33], [30, 31, 32]]);
  });

  it('0 rotates every hand in turn direction', () => {
    const zero = cardId(RED, 0);
    const s = table([[zero, 30, 31], [33], [34, 35]], cardId(RED, 5), rules);
    expect(act(s, { type: 'play', seat: 0, card: zero }).state.seats.map((p) => p.hand)).toEqual([[34, 35], [30, 31], [33]]);
    s.dir = -1;
    expect(act(s, { type: 'play', seat: 0, card: zero }).state.seats.map((p) => p.hand)).toEqual([[33], [34, 35], [30, 31]]);
  });

  it('going out on a 7 wins instead of swapping', () => {
    const s = table([[cardId(RED, 7)], [33], [34]], cardId(RED, 5), rules);
    expect(act(s, { type: 'play', seat: 0, card: cardId(RED, 7) }).state.result?.winner).toBe(0);
  });
});

describe('Jump-In', () => {
  it('accepts only an exact duplicate and continues from the jumper', () => {
    const top = cardId(RED, 5);
    const twin = cardId(RED, 5, 1);
    const s = table([[30, 31], [32, 33], [twin, cardId(BLUE, 5), 34], [35, 36]], top, { jumpIn: true });
    expect(errorOf(s, { type: 'play', seat: 2, card: cardId(BLUE, 5) })).toBe('notYourTurn');
    const { state, events } = act(s, { type: 'play', seat: 2, card: twin });
    expect(events[0]).toMatchObject({ t: 'play', seat: 2, jump: true });
    expect(state.turn).toBe(3);
    s.rules.jumpIn = false;
    expect(errorOf(s, { type: 'play', seat: 2, card: twin })).toBe('notYourTurn');
  });

  it('adds to a pending +2 stack', () => {
    let s = table(
      [[cardId(RED, DRAW2), 30, 31], [32, 33], [cardId(RED, DRAW2, 1), 34], [35, 36]],
      cardId(RED, 5),
      { jumpIn: true, stacking: 'same' },
    );
    s = act(s, { type: 'play', seat: 0, card: cardId(RED, DRAW2) }).state;
    s = act(s, { type: 'play', seat: 2, card: cardId(RED, DRAW2, 1) }).state;
    expect(s).toMatchObject({ turn: 3, stack: 4 });
  });
});

describe('Draw-to-Match and Force Play', () => {
  const pile = [...filler(BLUE, 1, 2, 3), cardId(RED, 9), 90];
  const hands = () => [filler(GREEN, 1, 2), filler(GREEN, 3, 4)];

  it('a single draw that does not match ends the turn', () => {
    const { state } = act(table(hands(), cardId(RED, 5), {}, pile), { type: 'draw', seat: 0 });
    expect(state.turn).toBe(1);
    expect(sizes(state)).toEqual([3, 2]);
  });

  it('draws until playable, then lets the player keep it', () => {
    let s = act(table(hands(), cardId(RED, 5), { drawToMatch: true }, pile), { type: 'draw', seat: 0 }).state;
    expect(s).toMatchObject({ phase: 'drawn', drawn: cardId(RED, 9), turn: 0 });
    expect(sizes(s)).toEqual([6, 2]);
    expect(errorOf(s, { type: 'play', seat: 0, card: cardId(GREEN, 1) })).toBe('notPlayable');
    s = act(s, { type: 'pass', seat: 0 }).state;
    expect(s.turn).toBe(1);
  });

  it('Force Play puts the drawn card down immediately', () => {
    const s = act(table(hands(), cardId(RED, 5), { drawToMatch: true, forcePlay: true }, pile), { type: 'draw', seat: 0 }).state;
    expect(s.discard.at(-1)).toBe(cardId(RED, 9));
    expect(sizes(s)).toEqual([5, 2]);
    expect(s.turn).toBe(1);
  });

  it('Force Play on a drawn Wild waits for a colour and refuses to keep it', () => {
    const wild = cardId(null, WILD);
    let s = act(table(hands(), cardId(RED, 5), { forcePlay: true }, [wild]), { type: 'draw', seat: 0 }).state;
    expect(errorOf(s, { type: 'pass', seat: 0 })).toBe('mustPlay');
    s = act(s, { type: 'play', seat: 0, card: wild, color: BLUE }).state;
    expect(s).toMatchObject({ turn: 1, color: BLUE });
  });
});

describe('ANUN! and Catch', () => {
  const start = () => table([[cardId(RED, 1), cardId(BLUE, 9)], [30, 31], [32, 33]], cardId(RED, 5));

  it('a forgotten call can be caught for +2, once', () => {
    let s = act(start(), { type: 'play', seat: 0, card: cardId(RED, 1) }).state;
    expect(s.seats[0]!.exposed).toBe(true);
    s = act(s, { type: 'catch', seat: 2, target: 0 }).state;
    expect(sizes(s)).toEqual([3, 2, 2]);
    expect(errorOf(s, { type: 'catch', seat: 1, target: 0 })).toBe('cannotCatch');
  });

  it('is prepared in silence and heard together with the last but one card', () => {
    const ready = act(start(), { type: 'anun', seat: 0 });
    expect(ready.events).toEqual([]);
    expect(viewFor(ready.state, 0).called).toEqual([true, false, false]);
    // Nobody else is told before the card is down.
    expect(viewFor(ready.state, 1).called).toEqual([false, false, false]);

    const { state, events } = act(ready.state, { type: 'play', seat: 0, card: cardId(RED, 1) });
    expect(events.map((e) => e.t)).toEqual(['play', 'anun', 'turn']);
    expect(viewFor(state, 1).called).toEqual([true, false, false]);
    expect(errorOf(state, { type: 'catch', seat: 1, target: 0 })).toBe('cannotCatch');
  });

  it('comes after the colour of a Wild and before what the card does to others', () => {
    const wild = table([[cardId(null, WILD), cardId(BLUE, 9)], [30, 31], [32, 33]], cardId(RED, 5));
    const said = act(wild, { type: 'anun', seat: 0 }).state;
    expect(act(said, { type: 'play', seat: 0, card: cardId(null, WILD), color: BLUE }).events.map((e) => e.t)).toEqual(['play', 'color', 'anun', 'turn']);
    const skip = act(table([[cardId(RED, SKIP), cardId(BLUE, 9)], [30, 31], [32, 33]], cardId(RED, 5)), { type: 'anun', seat: 0 }).state;
    expect(act(skip, { type: 'play', seat: 0, card: cardId(RED, SKIP) }).events.map((e) => e.t)).toEqual(['play', 'anun', 'skip', 'turn']);
  });

  it('a late call is heard at once and saves from being caught', () => {
    const late = act(act(start(), { type: 'play', seat: 0, card: cardId(RED, 1) }).state, { type: 'anun', seat: 0 });
    expect(late.events).toEqual([{ t: 'anun', seat: 0 }]);
    expect(errorOf(late.state, { type: 'catch', seat: 1, target: 0 })).toBe('cannotCatch');
    expect(errorOf(late.state, { type: 'anun', seat: 0 })).toBe('cannotCall');
  });

  it('takes two cards and one of them that can go down right now', () => {
    const call = { type: 'anun', seat: 0 } as const;
    const top = cardId(RED, 5);
    expect(errorOf(table([[cardId(BLUE, 1), cardId(BLUE, 9)], [30, 31]], top), call)).toBe('cannotCall');
    expect(errorOf(table([[cardId(RED, 1), cardId(RED, 2), cardId(BLUE, 9)], [30, 31]], top), call)).toBe('cannotCall');
    expect(errorOf({ ...start(), turn: 1 }, call)).toBe('cannotCall');
    expect(errorOf(act(start(), call).state, call)).toBe('cannotCall');
    // A penalty leaves only the cards that answer it.
    expect(errorOf({ ...start(), stack: 2, stackRank: DRAW2, rules: { ...start().rules, stacking: 'same' } }, call)).toBe('cannotCall');
    // Somebody who may cut in does not have to be on turn.
    const cut = { ...table([[cardId(RED, 5), cardId(BLUE, 9)], [30, 31]], cardId(RED, 5, 1), { jumpIn: true }), turn: 1 };
    expect(errorOf(cut, call)).toBeNull();
  });

  it('is forgotten when the card stays in the hand', () => {
    const said = act(start(), { type: 'anun', seat: 0 }).state;
    expect(act(said, { type: 'draw', seat: 0 }).state.seats[0]!.called).toBe(false);
    // Somebody cuts in: another top card, another decision.
    const cut = { ...said, rules: { ...said.rules, jumpIn: true }, seats: said.seats.map((x, i) => (i === 1 ? { ...x, hand: [cardId(RED, 5, 1), 31] } : x)) };
    const after = act(cut, { type: 'play', seat: 1, card: cardId(RED, 5, 1) }).state;
    expect(after.seats[0]!.called).toBe(false);
    // A card from the pile that fits, but is kept.
    const one = table([[cardId(BLUE, 9)], [30, 31]], cardId(RED, 5), {}, [cardId(RED, 7)]);
    const drawn = act(one, { type: 'draw', seat: 0 }).state;
    expect(drawn.phase).toBe('drawn');
    expect(act(act(drawn, { type: 'anun', seat: 0 }).state, { type: 'pass', seat: 0 }).state.seats[0]!.called).toBe(false);
  });
});

describe('scoring', () => {
  it('sums the losers cards, after a final +2 has been drawn', () => {
    const last = cardId(RED, DRAW2);
    const pile = [cardId(YELLOW, 9), cardId(YELLOW, SKIP)];
    const s = table([[last], [cardId(BLUE, 4)], [cardId(null, WILD)]], cardId(RED, 5), { stacking: 'progressive' }, pile);
    const { state, events } = act(s, { type: 'play', seat: 0, card: last });
    expect(events.find((e) => e.t === 'draw')).toMatchObject({ seat: 1, count: 2, reason: 'final' });
    expect(state.result).toMatchObject({ winner: 0, gained: 4 + 9 + 20 + 50 });
    expect(state.phase).toBe('matchEnd');
    expect(pointsIn([cardId(null, WILD4), cardId(RED, 0), cardId(RED, REVERSE)])).toBe(70);
  });

  it('classic continues until somebody reaches 500', () => {
    const last = cardId(RED, 1);
    const setup = (score: number) => {
      const s = table([[last], [cardId(null, WILD)]], cardId(RED, 5), { format: 'classic' });
      s.seats[0]!.score = score;
      return act(s, { type: 'play', seat: 0, card: last }).state;
    };
    const ongoing = setup(0);
    expect(ongoing.phase).toBe('roundEnd');
    const next = act(ongoing, { type: 'nextRound' }).state;
    expect(next).toMatchObject({ round: 2, result: null });
    expect(next.seats[0]!.score).toBe(50);
    expect(setup(450).phase).toBe('matchEnd');
  });
});

describe('hidden information', () => {
  it('views and events never leak other hands', () => {
    const { state } = createMatch({ players: 3, rules: OFF, seed: 9 });
    const view = viewFor(state, 1);
    expect(view.hand).toEqual(state.seats[1]!.hand);
    expect(JSON.stringify(view)).not.toContain('"draw"');
    const events: GameEvent[] = [{ t: 'draw', seat: 0, count: 1, reason: 'turn', cards: [7] }];
    expect(eventsFor(events, 1)[0]).not.toHaveProperty('cards');
    expect(eventsFor(events, 0)[0]).toHaveProperty('cards', [7]);
  });
});

describe('automated matches', () => {
  function playOut(players: number, rules: Partial<Rules>, seed: number) {
    let r = seed * 7919 + 1;
    const rand = () => ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0), r / 4294967296);
    const levels: BotLevel[] = ['chill', 'smart', 'ruthless'];
    const level = (i: number) => levels[i % 3]!;
    let { state } = createMatch({ players, rules, seed });
    const deck = total(state);
    const seen = new Set<string>();
    let steps = 0;
    while (state.phase !== 'matchEnd') {
      if (++steps > 60000) throw new Error('match did not finish');
      if (state.phase === 'roundEnd') {
        state = act(state, { type: 'nextRound' }).state;
        continue;
      }
      const seat = state.turn;
      const { hand, called } = state.seats[seat]!;
      const sure = canAnnounce(state, seat, hand);
      // chooseAction must always be legal: act() throws otherwise.
      if (sure && !called && remembersAnun(level(seat), rand)) state = act(state, { type: 'anun', seat }).state;
      const { state: next, events } = act(state, chooseAction(viewFor(state, seat), level(seat), rand));
      state = next;
      events.forEach((e) => seen.add(e.t));
      for (let i = 0; i < players && state.phase !== 'matchEnd' && state.phase !== 'roundEnd'; i++) {
        const reaction = chooseReaction(viewFor(state, i), level(i), rand);
        if (!reaction) continue;
        const reacted = act(state, reaction);
        state = reacted.state;
        reacted.events.forEach((e) => seen.add(e.t));
      }
      expect(total(state)).toBe(deck);
    }
    return { state, seen };
  }

  it('12 bots finish a classic match with every house rule on', () => {
    const { state, seen } = playOut(
      12,
      { stacking: 'progressive', sevenZero: true, jumpIn: true, drawToMatch: true, forcePlay: true, bluffing: true, format: 'classic' },
      2024,
    );
    expect(Math.max(...state.seats.map((s) => s.score))).toBeGreaterThanOrEqual(500);
    for (const t of ['play', 'draw', 'skip', 'reverse', 'swap', 'rotate', 'anun', 'catch', 'challenge', 'roundEnd']) {
      expect(seen, t).toContain(t);
    }
  });

  it('every table size and rule mix finishes', () => {
    for (let players = 2; players <= 12; players++) {
      for (let mask = 0; mask < 8; mask++) {
        playOut(
          players,
          {
            stacking: (['off', 'same', 'progressive'] as const)[(mask + players) % 3]!,
            sevenZero: !!(mask & 1),
            jumpIn: !!(mask & 2),
            drawToMatch: !!(mask & 4),
            forcePlay: (mask + players) % 2 === 0,
            bluffing: mask % 3 !== 0,
            format: 'quick',
          },
          players * 100 + mask,
        );
      }
    }
  });
});

describe('legality helpers', () => {
  it('agree with each other', () => {
    const s = table([[cardId(null, WILD4), cardId(RED, 1)], [cardId(RED, 5, 1)]], cardId(RED, 5), { bluffing: false, jumpIn: true });
    expect(isHonestWild4(RED, s.seats[0]!.hand)).toBe(false);
    expect(canPlay(s, s.seats[0]!.hand, cardId(null, WILD4))).toBe(false);
    expect(canJumpIn(s, cardId(RED, 5, 1))).toBe(true);
  });
});
