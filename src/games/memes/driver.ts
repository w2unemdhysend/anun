import type { Driver, HostTable } from '../types';
import { keyOf, type Action, type GameState, type Rules } from './engine';

/** A phone needs a moment to send what is on its screen when the time is up. */
const LAST_CALL = 2600;
/** The last meme is still being forged on its author's screen. */
export const FORGING = 5000;
const BLINK = 700;

/** How long a phase lasts, in ms. 0: until everybody is ready, or the host moves on. */
export function lengthOf(s: Pick<GameState, 'rules' | 'phase' | 'entries'>): number {
  const { rules } = s;
  switch (s.phase) {
    case 'write':
      return rules.write * 1000;
    case 'show':
      return rules.rate * 1000;
    case 'verdict':
      return rules.pace === 'host' ? 0 : 6000;
    case 'round':
      return rules.pace === 'host' ? 0 : Math.min(40_000, 9000 + s.entries.length * 3000);
    case 'over':
      return 0;
  }
}

/** What is seen between two memes and between two rounds, in ms. */
const BETWEEN = { memes: 1300, rounds: 5000 };
/** How long a match lasts if everybody uses up all of their time, in ms. Where the host moves on, the scores count as long as they would by the clock. */
export function lasting(rules: Rules, players: number): number {
  const n = Math.max(2, players);
  const time = (phase: GameState['phase']): number => lengthOf({ rules: { ...rules, pace: 'auto' }, phase, entries: Array(n) });
  const halves = rules.mode === 'relay' && n > 2 ? 2 : 1;
  const marks = rules.reveal === 'each' && rules.mode !== 'relax' ? time('verdict') : 0;
  return rules.rounds * (time('write') * halves + n * (time('show') + marks + BETWEEN.memes) + time('round') + BETWEEN.rounds);
}

/** Runs on the host: the clock, and moving on early when everybody who is here is done. */
export class MemeDriver implements Driver {
  private key = '';
  private clock: ReturnType<typeof setTimeout> | undefined;
  private early: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly table: HostTable<GameState, Action>) {}

  stop(): void {
    clearTimeout(this.clock);
    clearTimeout(this.early);
    this.early = undefined;
    this.key = '';
    this.table.setDeadline(null);
  }

  update(): void {
    const s = this.table.state;
    const key = keyOf(s);
    const close = (): void => void this.table.act({ type: 'close', key });
    if (key !== this.key) {
      this.stop();
      this.key = key;
      const ms = lengthOf(s);
      if (ms) {
        const all = this.table.wait + ms;
        this.table.setDeadline(Date.now() + all);
        this.clock = setTimeout(close, all + (s.phase === 'write' ? LAST_CALL : 400));
      }
    }
    const done = this.done(s);
    if (!done) {
      // Somebody has taken their meme back.
      clearTimeout(this.early);
      this.early = undefined;
    } else this.early ??= setTimeout(close, this.table.wait + (s.phase === 'write' ? FORGING : BLINK));
  }

  /** Whether everybody who is here has done their part. */
  private done(s: GameState): boolean {
    if (s.phase === 'over') return false;
    // Only the host moves on from the scores where the rules say so.
    if (s.rules.pace === 'host' && (s.phase === 'round' || s.phase === 'verdict')) return false;
    const here = this.table.seats.flatMap((seat, i) => (seat.online && s.desks[i] ? [i] : []));
    if (!here.length) return false;
    if (s.phase === 'write') return here.every((i) => s.desks[i]!.sent);
    const entry = s.entries[s.at];
    if (s.phase === 'show' && s.rules.mode !== 'relax') return here.every((i) => entry!.by.includes(i) || entry!.votes[i] != null);
    return here.every((i) => s.seen[i]);
  }
}
