import type { BotLevel, Driver, HostTable } from '../types';
import { chooseClue, chooseGuess } from './bots';
import { viewFor, type Action, type GameState } from './engine';

/** How long a player who lost the connection may take to come back before a bot steps in. */
const GRACE = 9000;

/** Runs on the host: the turn clock, bots, and players who have gone missing. */
export class SpyDriver implements Driver {
  private clockKey = '';
  private botKey = '';
  private clock: ReturnType<typeof setTimeout> | undefined;
  private readonly plans = new Set<ReturnType<typeof setTimeout>>();

  constructor(private readonly table: HostTable<GameState, Action>) {}

  stop(): void {
    clearTimeout(this.clock);
    this.dropPlans();
    this.clockKey = this.botKey = '';
    this.table.setDeadline(null);
  }

  update(): void {
    const s = this.table.state;
    if (s.phase === 'over') {
      if (this.clockKey !== 'over') this.stop();
      this.clockKey = 'over';
      return;
    }
    const { wait } = this.table;
    // Every turn adds a line to the log, so this names one phase of one turn.
    const turn = `${s.log.length}:${s.phase}`;
    if (turn !== this.clockKey) {
      this.clockKey = turn;
      clearTimeout(this.clock);
      this.table.setDeadline(null);
      if (s.rules.timer) {
        const ms = wait + s.rules.timer * 1000;
        this.table.setDeadline(Date.now() + ms);
        this.clock = setTimeout(() => this.table.act({ type: 'timeout' }), ms + 400);
      }
    }
    const crew = s.players.flatMap((role, i) => (role === `${s.phase === 'clue' ? 'c' : 'a'}${s.team}` ? [i] : []));
    const key = [turn, s.open.filter(Boolean).length, ...crew.map((i) => `${i}${this.level(i) ?? '-'}${this.table.seats[i]?.online}`)].join(':');
    if (key === this.botKey) return;
    this.botKey = key;
    this.dropPlans();
    const bots = crew.filter((i) => this.level(i) !== null);
    if (!bots.length) return;
    if (s.phase === 'clue') this.plan(wait + this.think(bots[0]!, 1700, 2200), () => this.giveClue(bots[0]!));
    else this.guess(bots, bots.length === crew.length, wait);
  }

  /** null for a person who is here. */
  private level(seat: number): BotLevel | null {
    const s = this.table.seats[seat];
    return !s ? 'smart' : (s.bot ?? (s.online ? null : 'smart'));
  }

  private think(seat: number, least: number, spread: number): number {
    const s = this.table.seats[seat];
    const pace = s?.bot === 'ruthless' ? 0.75 : s?.bot === 'chill' ? 1.2 : 1;
    return (least + Math.random() * spread) * pace + (s && !s.bot ? GRACE : 0);
  }

  private plan(ms: number, fn: () => void): void {
    const id = setTimeout(() => {
      this.plans.delete(id);
      fn();
    }, ms);
    this.plans.add(id);
  }

  private dropPlans(): void {
    this.plans.forEach(clearTimeout);
    this.plans.clear();
  }

  private giveClue(seat: number): void {
    const clue = chooseClue(viewFor(this.table.state, seat), this.level(seat) ?? 'smart', Math.random);
    if (!clue || this.table.act({ type: 'clue', seat, ...clue })) this.table.act({ type: 'timeout' });
  }

  /** Bots point at what they would take. They only turn a tile over when there is no person to do it. */
  private guess(bots: number[], alone: boolean, wait: number): void {
    const pick = (seat: number): number | null => chooseGuess(viewFor(this.table.state, seat), this.level(seat) ?? 'smart', Math.random);
    const lead = bots[0]!;
    for (const seat of bots) {
      if (alone && seat === lead) continue;
      this.plan(wait + this.think(seat, 900, 1500), () => {
        const tile = pick(seat);
        if (tile !== null) this.table.act({ type: 'vote', seat, tile });
      });
    }
    if (!alone) return;
    this.plan(wait + this.think(lead, 1500, 1100), () => {
      const tile = pick(lead);
      if (tile === null || this.table.act({ type: 'vote', seat: lead, tile })) {
        this.table.act({ type: 'end', seat: lead });
        return;
      }
      this.plan(1100, () => this.table.act({ type: 'reveal', seat: lead, tile }));
    });
  }
}
