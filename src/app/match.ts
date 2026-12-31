import type { GameMessage, Stage } from '../games/types';

/** What the match needs to know of a game. */
interface Game {
  /** Brings what is still missing of it. Settles after a failure, too. */
  load(): Promise<void>;
  /** null as long as something is missing. */
  mount(): Stage | null;
}

/**
 * The match on screen. A game's own half may still be loading when its first messages arrive: somebody comes by an
 * invitation into a running match, or the room goes on with another game. Then the messages wait here in their order, and
 * none is lost: what they say about medals counts once for each of them.
 */
export class Match {
  stage: Stage | null = null;
  private game = '';
  /** Messages that came before their game. The list itself is the sign of the match it belongs to. */
  private early: GameMessage[] | null = null;

  constructor(
    private readonly find: (game: string) => Game,
    private readonly show: (stage: Stage, game: string, m: GameMessage) => void,
    /** Milliseconds until a game that did not come is asked for again. */
    private readonly again: number,
  ) {}

  /** Whether a match of another game is still here. It has to be left before this one begins. */
  other(game: string): boolean {
    return this.game !== game && !!(this.stage ?? this.early);
  }

  push(game: string, m: GameMessage): void {
    this.game = game;
    if (this.early) return void this.early.push(m);
    this.stage ??= this.find(game).mount();
    if (this.stage) this.show(this.stage, game, m);
    else void this.wait(game, (this.early = [m]));
  }

  leave(): void {
    this.stage?.dispose();
    this.stage = this.early = null;
  }

  private async wait(game: string, early: GameMessage[]): Promise<void> {
    const { load, mount } = this.find(game);
    for (;;) {
      await load();
      // Nobody waits for it any more: the player has left, or the room plays something else by now.
      if (this.early !== early) return;
      const stage = mount();
      if (stage) {
        this.early = null;
        this.stage = stage;
        for (const m of early) this.show(stage, game, m);
        return;
      }
      await new Promise((done) => setTimeout(done, this.again));
      if (this.early !== early) return;
    }
  }
}
