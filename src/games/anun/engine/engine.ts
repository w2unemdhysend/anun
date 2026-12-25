import {
  buildDeck,
  colorOf,
  COLORS,
  DRAW2,
  faceIndex,
  isWild,
  pointsIn,
  rankOf,
  REVERSE,
  SKIP,
  WILD4,
  type Color,
} from './cards';
import {
  DEFAULT_RULES,
  BLITZ_HAND,
  HAND_SIZE,
  MAX_PLAYERS,
  MIN_PLAYERS,
  TARGET_SCORE,
  type Action,
  type ActionResult,
  type DrawReason,
  type EngineError,
  type GameEvent,
  type GameState,
  type PlayerView,
  type RoundResult,
  type Rules,
} from './types';

/* ------------------------------------------------------------------ rng */

/** mulberry32 step: the generator state lives in GameState so every match replays from its seed. */
function nextRandom(state: { rng: number }): number {
  state.rng = (state.rng + 0x6d2b79f5) | 0;
  let t = state.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function shuffle(state: { rng: number }, cards: number[]): void {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(nextRandom(state) * (i + 1));
    [cards[i], cards[j]] = [cards[j]!, cards[i]!];
  }
}

/* ---------------------------------------------------------- shared rules */

/** The part of the table needed to decide legality; both GameState and PlayerView provide it. */
export interface TableContext {
  rules: Rules;
  discard: number[];
  color: Color;
  stack: number;
  stackRank: number;
  phase: string;
  drawn: number | null;
}

const topOf = (t: { discard: number[] }): number => t.discard[t.discard.length - 1]!;

/** A Wild +4 is honest when the hand holds nothing in the active colour. */
export const isHonestWild4 = (color: Color, hand: readonly number[]): boolean =>
  !hand.some((id) => colorOf(id) === color);

export function canStack(t: TableContext, card: number): boolean {
  if (t.stack === 0 || t.rules.stacking === 'off') return false;
  const rank = rankOf(card);
  if (rank === t.stackRank) return true;
  return t.rules.stacking === 'progressive' && t.stackRank === DRAW2 && rank === WILD4;
}

/** Can the player on turn put this card down now? */
export function canPlay(t: TableContext, hand: readonly number[], card: number): boolean {
  if (t.phase === 'drawn') {
    if (card !== t.drawn) return false;
  } else if (t.phase !== 'play') return false;
  if (t.stack > 0) return canStack(t, card);
  if (isWild(card)) {
    return rankOf(card) !== WILD4 || t.rules.bluffing || isHonestWild4(t.color, hand);
  }
  return colorOf(card) === t.color || rankOf(card) === rankOf(topOf(t));
}

/** Can a player who is not on turn cut in with this card? Needs the exact same colour and value. */
export function canJumpIn(t: TableContext, card: number): boolean {
  if (!t.rules.jumpIn || isWild(card)) return false;
  if (t.phase !== 'play' && t.phase !== 'drawn') return false;
  if (faceIndex(card) !== faceIndex(topOf(t))) return false;
  return t.stack === 0 || canStack(t, card);
}

/** ANUN! belongs to the last but one card: it takes two of them, and one that can go down right now. */
export const canAnnounce = (t: TableContext & { turn: number }, seat: number, hand: readonly number[]): boolean =>
  hand.length === 2 && hand.some((id) => (t.turn === seat && canPlay(t, hand, id)) || canJumpIn(t, id));

/** Force Play never forces a bluff: a drawn Wild +4 is compulsory only when it is honest. */
export function mustPlayDrawn(t: TableContext, hand: readonly number[]): boolean {
  if (!t.rules.forcePlay || t.phase !== 'drawn' || t.drawn === null) return false;
  return rankOf(t.drawn) !== WILD4 || isHonestWild4(t.color, hand);
}

export const needsTarget = (rules: Rules, card: number, players: number, handSize: number): boolean =>
  rules.sevenZero && rankOf(card) === 7 && players > 2 && handSize > 1;

/* ----------------------------------------------------------- setup */

export interface MatchOptions {
  players: number;
  rules?: Partial<Rules>;
  seed: number;
}

export function createMatch({ players, rules, seed }: MatchOptions): { state: GameState; events: GameEvent[] } {
  if (players < MIN_PLAYERS || players > MAX_PLAYERS) throw new RangeError(`players must be ${MIN_PLAYERS}-${MAX_PLAYERS}`);
  const state: GameState = {
    rules: { ...DEFAULT_RULES, ...rules },
    seats: Array.from({ length: players }, () => ({ hand: [], called: false, exposed: false, score: 0 })),
    draw: [],
    discard: [],
    color: 0,
    dir: 1,
    turn: 0,
    phase: 'play',
    stack: 0,
    stackRank: 0,
    wild4: null,
    drawn: null,
    dealer: 0,
    round: 0,
    rng: seed | 0,
    idle: 0,
    result: null,
  };
  state.dealer = Math.floor(nextRandom(state) * players);
  const events: GameEvent[] = [];
  startRound(state, events);
  return { state, events };
}

function startRound(s: GameState, ev: GameEvent[]): void {
  const n = s.seats.length;
  s.round++;
  s.draw = buildDeck(n);
  shuffle(s, s.draw);
  s.discard = [];
  s.dir = 1;
  s.stack = 0;
  s.stackRank = 0;
  s.wild4 = null;
  s.drawn = null;
  s.idle = 0;
  s.result = null;
  for (const seat of s.seats) {
    seat.hand = [];
    seat.called = false;
    seat.exposed = false;
  }
  const each = s.rules.format === 'blitz' ? BLITZ_HAND : HAND_SIZE;
  for (let i = 0; i < each; i++) {
    for (let k = 1; k <= n; k++) s.seats[(s.dealer + k) % n]!.hand.push(s.draw.pop()!);
  }
  ev.push({ t: 'deal', dealer: s.dealer, each });
  // A Wild +4 can never open the round: put it back and turn another card.
  while (rankOf(s.draw[s.draw.length - 1]!) === WILD4) shuffle(s, s.draw);
  openWith(s, s.draw.pop()!, ev);
}

/** Applies the turned-up card. Exported so tests can force a specific opening. */
export function openWith(s: GameState, card: number, ev: GameEvent[]): void {
  const n = s.seats.length;
  const first = (s.dealer + 1) % n;
  s.discard = [card];
  s.phase = 'play';
  ev.push({ t: 'open', card });
  const color = colorOf(card);
  if (color === null) {
    s.turn = first;
    s.phase = 'openingColor';
    ev.push({ t: 'turn', seat: first });
    return;
  }
  s.color = color;
  s.turn = first;
  switch (rankOf(card)) {
    case SKIP:
      ev.push({ t: 'skip', seat: first });
      s.turn = seatAfter(s, first);
      break;
    case REVERSE:
      // The dealer leads and play runs the other way. With two players that equals a skip.
      s.dir = -1;
      ev.push({ t: 'reverse', dir: -1 });
      if (n === 2) ev.push({ t: 'skip', seat: first });
      s.turn = s.dealer;
      break;
    case DRAW2:
      give(s, first, 2, 'opening', ev);
      ev.push({ t: 'skip', seat: first });
      s.turn = seatAfter(s, first);
      break;
  }
  ev.push({ t: 'turn', seat: s.turn });
}

/* ----------------------------------------------------------- helpers */

const seatAfter = (s: GameState, from: number, steps = 1): number => {
  const n = s.seats.length;
  return (((from + s.dir * steps) % n) + n) % n;
};

function passTurn(s: GameState, from: number, steps: number, ev: GameEvent[]): void {
  s.turn = seatAfter(s, from, steps);
  s.phase = 'play';
  s.drawn = null;
  ev.push({ t: 'turn', seat: s.turn });
}

/** Moves cards from the pile to a hand, recycling the discard pile when it runs dry. */
function give(s: GameState, seat: number, count: number, reason: DrawReason, ev: GameEvent[]): number[] {
  const got: number[] = [];
  const flush = (cards: number[]) => {
    if (cards.length) ev.push({ t: 'draw', seat, count: cards.length, reason, cards });
  };
  let batch: number[] = [];
  while (got.length < count) {
    if (s.draw.length === 0) {
      if (s.discard.length <= 1) break;
      flush(batch);
      batch = [];
      const top = s.discard.pop()!;
      s.draw = s.discard;
      s.discard = [top];
      shuffle(s, s.draw);
      ev.push({ t: 'reshuffle', count: s.draw.length });
    }
    const card = s.draw.pop()!;
    got.push(card);
    batch.push(card);
  }
  flush(batch);
  if (got.length) {
    const st = s.seats[seat]!;
    st.hand.push(...got);
    st.called = false;
    st.exposed = false;
  }
  return got;
}

function clearPenalty(s: GameState): void {
  s.stack = 0;
  s.stackRank = 0;
  s.wild4 = null;
}

/** Whoever ends a swap with one card received it openly, so it counts as announced. */
function resetCalls(s: GameState, seats: number[]): void {
  for (const i of seats) {
    const st = s.seats[i]!;
    st.exposed = false;
    st.called = st.hand.length === 1;
  }
}

function finishRound(s: GameState, winner: number, reason: RoundResult['reason'], ev: GameEvent[]): void {
  const rows = s.seats.map((st, seat) => ({ seat, cards: [...st.hand], points: pointsIn(st.hand), total: st.score }));
  const gained = rows.reduce((sum, r) => sum + (r.seat === winner ? 0 : r.points), 0);
  s.seats[winner]!.score += gained;
  rows[winner]!.total = s.seats[winner]!.score;
  clearPenalty(s);
  s.drawn = null;
  s.turn = winner;
  s.result = { winner, reason, gained, rows };
  ev.push({ t: 'roundEnd', result: s.result });
  const over = s.rules.format !== 'classic' || s.seats[winner]!.score >= TARGET_SCORE;
  s.phase = over ? 'matchEnd' : 'roundEnd';
  if (over) ev.push({ t: 'matchEnd', winner });
}

/* ----------------------------------------------------------- actions */

const fail = (error: EngineError): ActionResult => ({ ok: false, error });

export function applyAction(prev: GameState, action: Action): ActionResult {
  const s = structuredClone(prev);
  const ev: GameEvent[] = [];
  const error = run(s, action, ev);
  return error ? fail(error) : { ok: true, state: s, events: ev };
}

function run(s: GameState, a: Action, ev: GameEvent[]): EngineError | null {
  if (a.type === 'nextRound') {
    if (s.phase !== 'roundEnd') return 'wrongPhase';
    s.dealer = (s.dealer + 1) % s.seats.length;
    startRound(s, ev);
    return null;
  }
  if (s.phase === 'roundEnd' || s.phase === 'matchEnd') return 'wrongPhase';
  const me = s.seats[a.seat];
  if (!me) return 'notYourTurn';

  switch (a.type) {
    case 'anun':
      if (me.exposed) {
        // Forgotten until now: it is heard at once.
        me.exposed = false;
        ev.push({ t: 'anun', seat: a.seat });
      } else if (me.called || !canAnnounce(s, a.seat, me.hand)) return 'cannotCall';
      // Otherwise it waits for the card.
      me.called = true;
      return null;

    case 'catch': {
      if (a.target === a.seat || !s.seats[a.target]?.exposed) return 'cannotCatch';
      ev.push({ t: 'catch', by: a.seat, target: a.target });
      s.seats[a.target]!.exposed = false;
      give(s, a.target, 2, 'caught', ev);
      return null;
    }

    case 'color':
      if (s.phase !== 'openingColor') return 'wrongPhase';
      if (s.turn !== a.seat) return 'notYourTurn';
      if (!COLORS.includes(a.color)) return 'needColor';
      s.color = a.color;
      s.phase = 'play';
      ev.push({ t: 'color', seat: a.seat, color: a.color, wild: true }, { t: 'turn', seat: s.turn });
      return null;

    case 'play':
      return play(s, a, ev);

    case 'draw':
      if (s.turn !== a.seat) return 'notYourTurn';
      if (s.phase !== 'play') return 'wrongPhase';
      me.exposed = me.called = false;
      if (s.stack > 0) {
        const total = s.stack;
        clearPenalty(s);
        give(s, a.seat, total, 'penalty', ev);
        ev.push({ t: 'skip', seat: a.seat });
        passTurn(s, a.seat, 1, ev);
        return null;
      }
      return drawForTurn(s, a.seat, ev);

    case 'pass':
      if (s.turn !== a.seat) return 'notYourTurn';
      if (s.phase !== 'drawn') return 'wrongPhase';
      if (mustPlayDrawn(s, me.hand)) return 'mustPlay';
      me.called = false;
      ev.push({ t: 'keep', seat: a.seat });
      passTurn(s, a.seat, 1, ev);
      return null;

    case 'challenge': {
      if (s.turn !== a.seat) return 'notYourTurn';
      const w = s.wild4;
      if (!s.rules.bluffing || !w || s.stack === 0) return 'cannotChallenge';
      const total = s.stack;
      clearPenalty(s);
      ev.push({ t: 'challenge', by: a.seat, target: w.by, bluff: w.bluff, hand: w.hand, against: w.against, stack: total });
      if (w.bluff) {
        give(s, w.by, total, 'bluff', ev);
        ev.push({ t: 'turn', seat: s.turn });
      } else {
        give(s, a.seat, total + 2, 'failedChallenge', ev);
        ev.push({ t: 'skip', seat: a.seat });
        passTurn(s, a.seat, 1, ev);
      }
      return null;
    }

    default:
      // Actions arrive over the network: anything unknown is refused, not ignored.
      return 'wrongPhase';
  }
}

function drawForTurn(s: GameState, seat: number, ev: GameEvent[]): EngineError | null {
  const me = s.seats[seat]!;
  const probe: TableContext = { ...s, phase: 'play' };
  let last: number | undefined;
  let playable = false;
  const got: number[] = [];
  const draws: GameEvent[] = [];
  do {
    last = give(s, seat, 1, 'turn', draws)[0];
    if (last === undefined) break;
    got.push(last);
    probe.discard = s.discard;
    playable = canPlay(probe, me.hand, last);
  } while (s.rules.drawToMatch && !playable);

  // Collapse single draws into one event per uninterrupted run.
  for (const e of draws) {
    const tail = ev[ev.length - 1];
    if (e.t === 'draw' && tail?.t === 'draw') {
      tail.count += e.count;
      tail.cards!.push(...e.cards!);
    } else ev.push(e);
  }

  if (got.length === 0) {
    s.idle++;
    if (s.idle > s.seats.length * 2) {
      const points = s.seats.map((st) => pointsIn(st.hand));
      finishRound(s, points.indexOf(Math.min(...points)), 'stalemate', ev);
      return null;
    }
  }
  if (!playable || last === undefined) {
    ev.push({ t: 'keep', seat });
    passTurn(s, seat, 1, ev);
    return null;
  }
  s.phase = 'drawn';
  s.drawn = last;
  const needsChoice = isWild(last) || needsTarget(s.rules, last, s.seats.length, me.hand.length);
  if (mustPlayDrawn(s, me.hand) && !needsChoice) return play(s, { type: 'play', seat, card: last }, ev);
  return null;
}

function play(s: GameState, a: Extract<Action, { type: 'play' }>, ev: GameEvent[]): EngineError | null {
  const n = s.seats.length;
  const me = s.seats[a.seat]!;
  const at = me.hand.indexOf(a.card);
  if (at < 0) return 'notInHand';

  const onTurn = s.turn === a.seat;
  const jump = !(onTurn && canPlay(s, me.hand, a.card)) && canJumpIn(s, a.card);
  if (!onTurn && !jump) return 'notYourTurn';
  if (onTurn && !jump && !canPlay(s, me.hand, a.card)) return 'notPlayable';

  const wild = isWild(a.card);
  const rank = rankOf(a.card);
  if (wild && (a.color === undefined || !COLORS.includes(a.color))) return 'needColor';
  let target = -1;
  if (s.rules.sevenZero && rank === 7 && me.hand.length > 1) {
    target = n === 2 ? 1 - a.seat : (a.target ?? -1);
    if (target === a.seat || !s.seats[target]) return 'needTarget';
  }

  /* --- commit --- */
  const against = s.color;
  me.hand.splice(at, 1);
  s.discard.push(a.card);
  s.drawn = null;
  s.phase = 'play';
  s.idle = 0;
  s.turn = a.seat;
  const penalty = rank === DRAW2 ? 2 : rank === WILD4 ? 4 : 0;
  if (penalty) {
    s.stack += penalty;
    s.stackRank = rank;
  }
  s.wild4 =
    rank === WILD4 && s.rules.bluffing
      ? { by: a.seat, bluff: !isHonestWild4(against, me.hand), against, hand: [...me.hand] }
      : null;
  ev.push({ t: 'play', seat: a.seat, card: a.card, left: me.hand.length, jump, stack: s.stack });

  const color = wild ? a.color! : colorOf(a.card)!;
  if (wild || color !== s.color) ev.push({ t: 'color', seat: a.seat, color, wild });
  s.color = color;

  me.exposed = false;
  if (me.hand.length === 1) {
    me.exposed = !me.called;
    if (me.called) ev.push({ t: 'anun', seat: a.seat });
  } else me.called = false;
  // Whoever was ready to go down to one card has another card to answer now.
  for (const other of s.seats) if (other !== me && other.hand.length > 1) other.called = false;

  const next = seatAfter(s, a.seat);

  if (me.hand.length === 0) {
    // A final +2 / +4 still lands before the round is scored.
    const owed = s.stack;
    clearPenalty(s);
    if (owed) give(s, next, owed, 'final', ev);
    finishRound(s, a.seat, 'out', ev);
    return null;
  }

  if (s.rules.sevenZero && target >= 0) {
    const other = s.seats[target]!;
    [me.hand, other.hand] = [other.hand, me.hand];
    ev.push({ t: 'swap', a: a.seat, b: target });
    resetCalls(s, [a.seat, target]);
  } else if (s.rules.sevenZero && rank === 0) {
    const hands = s.seats.map((st) => st.hand);
    hands.forEach((hand, i) => (s.seats[seatAfter(s, i)]!.hand = hand));
    ev.push({ t: 'rotate', dir: s.dir });
    resetCalls(s, s.seats.map((_, i) => i));
  }

  if (rank === SKIP) {
    ev.push({ t: 'skip', seat: next });
    passTurn(s, a.seat, 2, ev);
  } else if (rank === REVERSE) {
    s.dir = s.dir === 1 ? -1 : 1;
    ev.push({ t: 'reverse', dir: s.dir });
    if (n === 2) {
      ev.push({ t: 'skip', seat: next });
      passTurn(s, a.seat, 2, ev);
    } else passTurn(s, a.seat, 1, ev);
  } else if (penalty && s.rules.stacking === 'off' && !s.wild4) {
    // Nothing the victim could answer with: resolve on the spot.
    const owed = s.stack;
    clearPenalty(s);
    give(s, next, owed, 'penalty', ev);
    ev.push({ t: 'skip', seat: next });
    passTurn(s, a.seat, 2, ev);
  } else passTurn(s, a.seat, 1, ev);
  return null;
}

/* ----------------------------------------------------------- views */

export function viewFor(s: GameState, seat: number): PlayerView {
  return {
    me: seat,
    rules: s.rules,
    hand: s.seats[seat] ? [...s.seats[seat].hand] : [],
    counts: s.seats.map((st) => st.hand.length),
    // A call that still waits for its card is nobody else's business.
    called: s.seats.map((st, i) => st.called && (i === seat || st.hand.length === 1)),
    exposed: s.seats.map((st) => st.exposed),
    scores: s.seats.map((st) => st.score),
    drawCount: s.draw.length,
    discard: s.discard.slice(-12),
    color: s.color,
    dir: s.dir,
    turn: s.turn,
    phase: s.phase,
    stack: s.stack,
    stackRank: s.stackRank,
    challengeable: s.wild4 && s.stack > 0 ? s.wild4.by : -1,
    drawn: s.turn === seat ? s.drawn : null,
    round: s.round,
    result: s.result,
  };
}

/** Strips information a seat must not see. */
export const eventsFor = (events: GameEvent[], seat: number): GameEvent[] =>
  events.map((e) => (e.t === 'draw' && e.seat !== seat ? { t: 'draw', seat: e.seat, count: e.count, reason: e.reason } : e));

/** Does the player on turn have any answer to a pending penalty other than taking it? */
export function canAnswerPenalty(v: PlayerView): boolean {
  return v.challengeable >= 0 || v.hand.some((id) => canStack(v, id));
}
