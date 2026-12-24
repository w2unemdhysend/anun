import { canAnswerPenalty, lazyMove, momentOf, type Action, type PlayerView } from './engine';

/** Milliseconds, counted from the moment the cards have landed. */
export const PACE = {
  /** Long enough to see what has happened and to step in. */
  think: [800, 1100],
  /** Between the steps of one press: draw, then play. */
  next: 320,
  /** For a player who has touched a card and may still be choosing. */
  grace: 4000,
  /** A penalty without an answer lands by itself after a second and a half. This is only in case it does not. */
  doomed: 2600,
  /** Faster than any rival can catch. */
  shout: 250,
  /** No answer from the host for this long: the move got lost. */
  lost: 3000,
} as const;

export interface Cockpit {
  view(): PlayerView | null;
  /** The table shows what `view` says, and the host can hear us. */
  ready(): boolean;
  /** The card that waits for a colour or a rival, or -1. */
  picked(): number;
  send(action: Action): void;
  /** 0..1 */
  dice(): number;
}

const onTurn = (v: PlayerView | null): v is PlayerView => !!v && v.turn === v.me && v.phase !== 'roundEnd' && v.phase !== 'matchEnd';
const topOf = (v: PlayerView): number => v.discard[v.discard.length - 1]!;

/**
 * Plays for the local player: one turn at a press, or every turn while it is on.
 *
 * Every decision belongs to a moment (see momentOf). Each moment gets one move, no matter whose, and nothing is sent
 * on the strength of an old view: a timer that runs out looks at the table again and decides from what it finds there.
 */
export class Autopilot {
  on = false;
  /** One press goes on until its card is down: where it began. */
  private rush: { round: number; top: number } | null = null;
  /** The moment that already has its move, until the host answers. */
  private sent: { moment: string; mine: boolean } | null = null;
  /** The moment in which the player has begun to choose for themselves. */
  private held = '';
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** What the timer is for. */
  private due = '';
  private owesShout = false;
  private shout: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly at: Cockpit) {}

  set(on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    if (!on) {
      this.rush = null;
      this.owesShout = false;
      this.quiet();
    }
    this.look();
  }

  /** Plays this turn right away. Returns false when there is nothing to play. */
  once(): boolean {
    const v = this.at.view();
    if (!onTurn(v) || !this.at.ready() || this.sent?.moment === momentOf(v)) return false;
    this.rush = { round: v.round, top: topOf(v) };
    this.held = '';
    this.fire(momentOf(v));
    return true;
  }

  /** The player is choosing: no move from here until they are done or have clearly left it. */
  hold(): void {
    const v = this.at.view();
    if (!onTurn(v)) return;
    this.rush = null;
    this.held = momentOf(v);
    this.stop();
    this.look();
  }

  /** Before every move the player makes by hand. False when this moment has already had its move from here. */
  claim(): boolean {
    const v = this.at.view();
    if (!onTurn(v)) return true;
    const moment = momentOf(v);
    if (this.sent?.moment === moment && this.sent.mine) return false;
    this.rush = null;
    this.take(moment, false);
    return true;
  }

  /** Called whenever anything on the table changes. */
  look(): void {
    const v = this.at.view();
    if (!v || !this.at.ready()) return this.quiet();
    this.mindShout(v);
    if (!onTurn(v)) {
      this.rush = this.sent = null;
      this.held = '';
      return this.stop();
    }
    const now = momentOf(v);
    if (this.rush && (this.rush.round !== v.round || this.rush.top !== topOf(v))) this.rush = null;
    if (this.sent && this.sent.moment !== now) this.sent = null;
    if (this.sent) return this.start(`lost ${now}`, PACE.lost, () => this.retry());
    if (!this.on && !this.rush) return this.stop();
    this.start(now, this.delay(v, now), () => this.fire(now));
  }

  dispose(): void {
    this.set(false);
    this.quiet();
  }

  private delay(v: PlayerView, now: string): number {
    if (this.rush) return PACE.next;
    if (this.held === now) return PACE.grace;
    if (v.stack > 0 && !canAnswerPenalty(v)) return PACE.doomed;
    const [least, most] = PACE.think;
    return least + this.at.dice() * (most - least);
  }

  private fire(moment: string): void {
    const v = this.at.view();
    if (!onTurn(v) || !this.at.ready() || momentOf(v) !== moment || this.sent?.moment === moment || !(this.on || this.rush)) return;
    const picked = this.at.picked();
    const move = lazyMove(v, picked < 0 ? undefined : picked);
    if (!move) return;
    this.take(moment, true);
    if (move.call) this.at.send({ type: 'anun', seat: v.me });
    this.at.send(move.action);
  }

  private take(moment: string, mine: boolean): void {
    this.sent = { moment, mine };
    this.held = '';
    this.start(`lost ${moment}`, PACE.lost, () => this.retry());
  }

  private retry(): void {
    this.sent = null;
    this.look();
  }

  /** Down to one card without a call. It happens when the rules themselves play a drawn card. */
  private mindShout(v: PlayerView): void {
    this.owesShout = v.exposed[v.me] === true && (this.owesShout || this.on || this.rush !== null);
    if (!this.owesShout) {
      clearTimeout(this.shout);
      this.shout = undefined;
      return;
    }
    this.shout ??= setTimeout(() => {
      this.shout = undefined;
      const now = this.at.view();
      if (now?.exposed[now.me] && this.at.ready()) this.at.send({ type: 'anun', seat: now.me });
    }, PACE.shout);
  }

  private start(due: string, ms: number, then: () => void): void {
    if (this.due === due) return;
    this.stop();
    this.due = due;
    this.timer = setTimeout(() => {
      this.due = '';
      then();
    }, ms);
  }

  private stop(): void {
    clearTimeout(this.timer);
    this.due = '';
  }

  private quiet(): void {
    this.stop();
    clearTimeout(this.shout);
    this.shout = undefined;
  }
}
