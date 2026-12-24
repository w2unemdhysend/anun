import type { Driver, HostTable } from '../types';
import { paceOf } from './blitz';
import { canAnswerPenalty, chooseAction, chooseReaction, remembersAnun, timeoutAction, viewFor, type Action, type BotLevel, type GameState } from './engine';

const NEXT_ROUND = 16000;

/** Runs on the host: turn clocks, bot moves, unanswerable penalties and the pause between rounds. */
export class AnunDriver implements Driver {
  private turnKey = '';
  private turnTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly reactions = new Set<ReturnType<typeof setTimeout>>();
  private readonly rolled = new Set<string>();

  constructor(private readonly table: HostTable<GameState, Action>) {}

  stop(): void {
    clearTimeout(this.turnTimer);
    this.reactions.forEach(clearTimeout);
    this.reactions.clear();
    this.rolled.clear();
    this.turnKey = '';
    this.table.setDeadline(null);
  }

  update(): void {
    const s = this.table.state;
    const { wait } = this.table;

    if (s.phase === 'matchEnd' || s.phase === 'roundEnd') {
      const key = `${s.phase}:${s.round}`;
      if (key === this.turnKey) return;
      this.stop();
      this.turnKey = key;
      if (s.phase === 'roundEnd') {
        this.table.setDeadline(Date.now() + wait + NEXT_ROUND);
        this.turnTimer = setTimeout(() => this.table.act({ type: 'nextRound' }), wait + NEXT_ROUND);
      }
      return;
    }

    const seat = this.table.seats[s.turn]!;
    const auto = seat.bot !== null || !seat.online;
    const view = viewFor(s, s.turn);
    // Calls and catches do not restart the clock of whoever is on turn.
    const key = [s.round, s.turn, s.phase, s.stack, s.discard.length, s.discard[s.discard.length - 1], auto].join(':');
    if (key !== this.turnKey) {
      this.turnKey = key;
      clearTimeout(this.turnTimer);
      this.table.setDeadline(null);
      if (auto) {
        const think = seat.bot === 'ruthless' ? 500 : seat.bot === 'chill' ? 1100 : 800;
        this.turnTimer = setTimeout(() => this.botTurn(), wait + (think + Math.random() * 700) / paceOf(s.rules) ** 2);
      } else if (s.stack > 0 && !canAnswerPenalty(view)) {
        // No possible answer: a short dread, then the cards fly.
        this.turnTimer = setTimeout(() => this.table.act({ type: 'draw', seat: s.turn }), wait + 1500 / paceOf(s.rules));
      } else if (s.rules.timer > 0) {
        this.table.setDeadline(Date.now() + wait + s.rules.timer * 1000);
        this.turnTimer = setTimeout(() => {
          const now = this.table.state;
          this.table.act(timeoutAction(viewFor(now, now.turn), Math.random));
        }, wait + s.rules.timer * 1000 + 500);
      }
    }
    this.rollReactions(s, wait);
  }

  private later(ms: number, fn: () => void): void {
    const id = setTimeout(() => {
      this.reactions.delete(id);
      fn();
    }, ms);
    this.reactions.add(id);
  }

  private botTurn(): void {
    const s = this.table.state;
    const seat = this.table.seats[s.turn]!;
    const level: BotLevel = seat.bot ?? 'smart';
    const move = chooseAction(viewFor(s, s.turn), level, Math.random);
    if (move.type === 'play' && s.seats[s.turn]!.hand.length === 2 && remembersAnun(level, Math.random)) this.table.act({ type: 'anun', seat: s.turn });
    if (this.table.act(move)) this.table.act(timeoutAction(viewFor(this.table.state, this.table.state.turn), Math.random));
  }

  /** Every bot gets exactly one chance per opportunity to cut in, catch, or remember its own call. */
  private rollReactions(s: GameState, wait: number): void {
    const top = s.discard[s.discard.length - 1];
    const exposed = s.seats.findIndex((x) => x.exposed);
    this.table.seats.forEach((seat, i) => {
      if (seat.bot === null) return;
      const speed = seat.bot === 'ruthless' ? 0.6 : seat.bot === 'chill' ? 1.4 : 1;
      if (exposed === i) {
        const key = `call:${i}:${s.round}:${s.discard.length}`;
        if (!this.rolled.has(key)) {
          this.rolled.add(key);
          if (Math.random() < 0.7) this.later(wait + 2200 + Math.random() * 2600, () => this.table.act({ type: 'anun', seat: i }));
        }
        return;
      }
      const key = `react:${i}:${s.round}:${top}:${exposed}`;
      if (this.rolled.has(key)) return;
      this.rolled.add(key);
      const move = chooseReaction(viewFor(s, i), seat.bot, Math.random);
      if (!move) return;
      const delay = move.type === 'catch' ? 1500 + Math.random() * 1700 : 350 + Math.random() * 500;
      this.later(wait + delay * speed, () => {
        if (move.type === 'play') {
          // Only while the same card is still on top.
          const now = this.table.state;
          if (now.discard[now.discard.length - 1] !== top) return;
          if (now.seats[i]!.hand.length === 2 && Math.random() < 0.8) this.table.act({ type: 'anun', seat: i });
        }
        this.table.act(move);
      });
    });
  }
}
