import { describe, expect, it } from 'vitest';
import { anun } from './core';
import { applyAction, cardId, DEFAULT_RULES, type GameEvent, type GameState, type Rules } from './engine';
import { BLITZ_PACE, pickFormat } from './blitz';

const RED = 0;
const blitz: Rules = { ...DEFAULT_RULES, format: 'blitz' };
const start = (rules: Rules, players = 4): { state: GameState; events: GameEvent[] } => {
  const r = anun.create({ players, rules, seed: 7 } as Parameters<typeof anun.create>[0]);
  if (!('state' in r)) throw new Error('no match');
  return r as { state: GameState; events: GameEvent[] };
};

describe('blitz', () => {
  it('survives the way through the room like every other format', () => {
    expect(anun.cleanRules({ format: 'blitz' }).format).toBe('blitz');
    expect(anun.cleanRules({ format: 'turbo' }).format).toBe('quick');
  });

  it('deals five cards, not seven', () => {
    const { state, events } = start(blitz);
    expect(events.find((e) => e.t === 'deal')).toMatchObject({ each: 5 });
    // The opening card may have made somebody draw.
    expect(Math.min(...state.seats.map((s) => s.hand.length))).toBe(5);
    expect(start(DEFAULT_RULES).events.find((e) => e.t === 'deal')).toMatchObject({ each: 7 });
  });

  it('is over after one round', () => {
    const { state } = start(blitz, 2);
    const card = cardId(RED, 5);
    const last: GameState = { ...state, phase: 'play', stack: 0, stackRank: 0, turn: 0, color: RED, discard: [cardId(RED, 3)], seats: state.seats.map((s, i) => ({ ...s, hand: i ? [cardId(RED, 9)] : [card] })) };
    const r = applyAction(last, { type: 'play', seat: 0, card });
    expect(r.ok && r.state.phase).toBe('matchEnd');
  });

  it('shows every move faster, and the host counts on it', () => {
    const { state, events } = start(blitz);
    const slow = anun.seconds(events, { ...state, rules: DEFAULT_RULES });
    expect(anun.seconds(events, state)).toBeCloseTo(slow / BLITZ_PACE);
  });

  it('brings its short clock along and takes it away again', () => {
    expect(pickFormat({ ...DEFAULT_RULES, timer: 30 }, 'blitz')).toEqual({ format: 'blitz', timer: 10 });
    expect(pickFormat({ ...blitz, timer: 10 }, 'quick')).toEqual({ format: 'quick', timer: 20 });
    // Somebody who chose another clock keeps it.
    expect(pickFormat({ ...blitz, timer: 15 }, 'classic')).toEqual({ format: 'classic' });
    expect(pickFormat({ ...DEFAULT_RULES, timer: 10 }, 'classic')).toEqual({ format: 'classic' });
  });
});
