import { describe, expect, it } from 'vitest';
import { callState } from './call';
import { applyAction, cardId, createMatch, viewFor, type Action, type Color, type GameState } from './engine';

const RED: Color = 0;
const BLUE: Color = 1;

function table(mine: number[], turn = 0): GameState {
  const { state } = createMatch({ players: 3, seed: 1 });
  [mine, [30, 31, 32], [33, 34, 35]].forEach((hand, i) => (state.seats[i]!.hand = hand));
  return Object.assign(state, { discard: [cardId(RED, 5)], color: RED, turn, dir: 1, phase: 'play', stack: 0, stackRank: 0, wild4: null, drawn: null });
}
const say = (s: GameState): string => callState(viewFor(s, 0));
const act = (s: GameState, a: Action): GameState => {
  const r = applyAction(s, a);
  if (!r.ok) throw new Error(r.error);
  return r.state;
};
const pair = [cardId(RED, 1), cardId(BLUE, 9)];

describe('the ANUN! button', () => {
  it('is not there before there are two cards and one of them fits', () => {
    expect(say(table([...pair, cardId(BLUE, 8)]))).toBe('none');
    expect(say(table([cardId(BLUE, 1), cardId(BLUE, 9)]))).toBe('none');
    expect(say(table(pair, 1))).toBe('none');
    expect(say(table(pair))).toBe('ready');
  });

  it('is pressed once, holds until the card is down, and goes', () => {
    const armed = act(table(pair), { type: 'anun', seat: 0 });
    expect(say(armed)).toBe('armed');
    expect(say(act(armed, { type: 'play', seat: 0, card: pair[0]! }))).toBe('none');
    expect(say(act(armed, { type: 'draw', seat: 0 }))).not.toBe('armed');
  });

  it('stays for whoever forgot it, until they call or are caught', () => {
    const forgot = act(table(pair), { type: 'play', seat: 0, card: pair[0]! });
    expect(say(forgot)).toBe('late');
    expect(say(act(forgot, { type: 'anun', seat: 0 }))).toBe('none');
    expect(say(act(forgot, { type: 'catch', seat: 1, target: 0 }))).toBe('none');
  });

  it('is gone when the round is over', () => {
    expect(say({ ...table(pair), phase: 'roundEnd' })).toBe('none');
  });
});
