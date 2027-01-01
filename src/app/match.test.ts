import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameMessage, Stage } from '../games/types';
import { Match } from './match';

const AGAIN = 2000;
const message = (seq: number): GameMessage => ({ seq, view: {}, events: [], left: null, resync: seq === 1, at: seq * 10 });

/** A game whose half has to be loaded first. `come` and `fail` end the try that is under way. */
class Slow {
  here = false;
  tries = 0;
  readonly stages: { dispose: ReturnType<typeof vi.fn> }[] = [];
  private end: (() => void) | undefined;

  load = (): Promise<void> => {
    this.tries++;
    return this.here ? Promise.resolve() : new Promise((done) => (this.end = done));
  };
  mount = (): Stage | null => {
    if (!this.here) return null;
    const stage = { dispose: vi.fn() };
    this.stages.push(stage);
    return stage as unknown as Stage;
  };
  come = async (): Promise<void> => {
    this.here = true;
    await this.fail();
  };
  fail = async (): Promise<void> => {
    this.end?.();
    await vi.advanceTimersByTimeAsync(0);
  };
}

describe('messages of a match whose game is still loading', () => {
  let games: Record<string, Slow>;
  let shown: string[];
  let match: Match;
  /** What main.tsx does with every message. */
  const arrive = (game: string, seq: number): void => {
    if (match.other(game)) match.leave();
    match.push(game, message(seq));
  };

  beforeEach(() => {
    vi.useFakeTimers();
    games = { adun: new Slow(), spygrid: new Slow(), memes: new Slow() };
    games.adun!.here = true;
    shown = [];
    match = new Match(
      (game) => games[game]!,
      (stage, game, m) => void shown.push(`${game}${games[game]!.stages.indexOf(stage as never)}:${m.seq}@${m.at}`),
      AGAIN,
    );
  });
  afterEach(() => vi.useRealTimers());

  it('are shown at once where nothing is missing', () => {
    arrive('adun', 1);
    arrive('adun', 2);
    expect(shown).toEqual(['adun0:1@10', 'adun0:2@20']);
    expect(games.adun!.tries).toBe(0);
  });

  it('wait in their order, each is shown once, and they keep the time of their arrival', async () => {
    arrive('spygrid', 1);
    arrive('spygrid', 2);
    expect(match.stage).toBeNull();
    arrive('spygrid', 3);
    expect(shown).toEqual([]);
    await games.spygrid!.come();
    expect(shown).toEqual(['spygrid0:1@10', 'spygrid0:2@20', 'spygrid0:3@30']);
    arrive('spygrid', 4);
    expect(shown.at(-1)).toBe('spygrid0:4@40');
    expect(games.spygrid!.stages).toHaveLength(1);
    expect(games.spygrid!.tries).toBe(1);
  });

  it('go on waiting while the connection is lost', async () => {
    arrive('memes', 1);
    await games.memes!.fail();
    arrive('memes', 2);
    expect(shown).toEqual([]);
    await vi.advanceTimersByTimeAsync(AGAIN);
    expect(games.memes!.tries).toBe(2);
    await games.memes!.come();
    expect(shown).toEqual(['memes0:1@10', 'memes0:2@20']);
  });

  it('are forgotten when the player leaves before the game has come', async () => {
    arrive('spygrid', 1);
    match.leave();
    await games.spygrid!.come();
    expect(shown).toEqual([]);
    expect(games.spygrid!.stages).toEqual([]);
    expect(match.stage).toBeNull();
  });

  it('do not get mixed up when the room goes on with another game', async () => {
    arrive('spygrid', 1);
    arrive('memes', 1);
    await games.spygrid!.come();
    expect(shown).toEqual([]);
    await games.memes!.come();
    expect(shown).toEqual(['memes0:1@10']);
    arrive('adun', 1);
    expect(games.memes!.stages[0]!.dispose).toHaveBeenCalledTimes(1);
    expect(shown.at(-1)).toBe('adun0:1@10');
  });

  it('belong to the match they came for, even if the same game is started anew meanwhile', async () => {
    arrive('spygrid', 1);
    match.leave();
    arrive('spygrid', 7);
    await games.spygrid!.come();
    expect(shown).toEqual(['spygrid0:7@70']);
    expect(games.spygrid!.stages).toHaveLength(1);
  });

  it('do not ask for a game any more once its match is over', async () => {
    arrive('memes', 1);
    await games.memes!.fail();
    match.leave();
    await vi.advanceTimersByTimeAsync(AGAIN * 3);
    expect(games.memes!.tries).toBe(1);
  });
});
