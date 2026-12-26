import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HostTable } from '../types';
import { lasting, MemeDriver, lengthOf } from './driver';
import { applyAction, createMatch, DEFAULT_RULES, type Action, type GameState, type Rules } from './engine';
import { cleanMeme } from './meme';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function room(r: Partial<Rules> = {}, players = 3) {
  let deadline: number | null = null;
  const table = {
    wait: 0,
    state: createMatch({ players, rules: { ...DEFAULT_RULES, ...r }, seed: 5 }).state,
    seats: Array.from({ length: players }, () => ({ bot: null, online: true })),
    setDeadline: (at: number | null) => void (deadline = at),
    act: (a: Action) => {
      const next = applyAction(table.state, a);
      if ('error' in next) return next.error;
      table.state = next.state;
      driver.update();
      return null;
    },
  };
  const driver = new MemeDriver(table as unknown as HostTable<GameState, Action>);
  driver.update();
  const send = (seat: number) => table.act({ type: 'send', seat, meme: { tpl: table.state.desks[seat]!.offers[0]!, sheet: 'over', boxes: cleanMeme({ tpl: 'x-x', boxes: [{ s: `joke ${seat}` }] })!.boxes } });
  return { table, driver, send, left: () => (deadline === null ? null : deadline - Date.now()) };
}

describe('the clock of a match', () => {
  it('gives the time from the rules, and a moment more for what is still on its way', () => {
    const { table, left } = room({ write: 30 });
    expect(left()).toBe(30_000);
    vi.advanceTimersByTime(30_500);
    expect(table.state.phase).toBe('write');
    vi.advanceTimersByTime(3000);
    expect(table.state.phase).not.toBe('write');
  });

  it('moves on early once everybody has sent a meme, after the last one is forged', () => {
    const { table, send } = room();
    for (const seat of [0, 1, 2]) send(seat);
    vi.advanceTimersByTime(1500);
    expect(table.state.phase).toBe('write');
    vi.advanceTimersByTime(2200);
    expect(table.state.phase).toBe('show');
  });

  it('waits again when somebody takes their meme back', () => {
    const { table, send } = room();
    for (const seat of [0, 1, 2]) send(seat);
    vi.advanceTimersByTime(1000);
    table.act({ type: 'reopen', seat: 1 });
    vi.advanceTimersByTime(5000);
    expect(table.state.phase).toBe('write');
  });

  it('does not wait for somebody who has left', () => {
    const { table, driver, send } = room();
    send(0);
    send(1);
    table.seats[2]!.online = false;
    driver.update();
    vi.advanceTimersByTime(3700);
    expect(table.state.phase).toBe('show');
  });

  it('leaves the scores on screen until the host moves on, where the rules say so', () => {
    const { table, left, send } = room({ pace: 'host', rounds: 2 });
    for (const seat of [0, 1, 2]) send(seat);
    for (let i = 0; i < 80 && table.state.phase !== 'round'; i++) vi.advanceTimersByTime(1000);
    expect(table.state.phase).toBe('round');
    expect(left()).toBeNull();
    vi.advanceTimersByTime(120_000);
    expect(table.state.phase).toBe('round');
    expect(lengthOf(table.state)).toBe(0);
  });
});

describe('how long a match can last', () => {
  const minutes = (patch: Partial<Rules>, players = 6): number => lasting({ ...DEFAULT_RULES, ...patch }, players) / 60_000;
  it('grows with the rounds and with the people', () => {
    expect(minutes({ rounds: 1, write: 60, rate: 10 })).toBeGreaterThan(2);
    expect(minutes({ rounds: 1, write: 60, rate: 10 })).toBeLessThan(4);
    expect(minutes({ rounds: 5 })).toBeCloseTo(minutes({ rounds: 1 }) * 5);
    expect(minutes({}, 12)).toBeGreaterThan(minutes({}, 4));
  });
  it('counts both halves of a relay, and the marks after every meme', () => {
    expect(minutes({ mode: 'relay', rounds: 1 }) - minutes({ rounds: 1 })).toBeCloseTo(1.5);
    // Two people play without passing on.
    expect(minutes({ mode: 'relay' }, 2)).toBe(minutes({}, 2));
    expect(minutes({ reveal: 'each', rounds: 1 }) - minutes({ rounds: 1 })).toBeCloseTo(0.6);
    expect(minutes({ mode: 'relax', reveal: 'each' })).toBe(minutes({ mode: 'relax' }));
  });
  it('is the same when the host moves on: nobody knows how long they look', () => {
    expect(minutes({ pace: 'host' })).toBe(minutes({}));
  });
});
