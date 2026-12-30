import type { Deed, Drop } from '../types';
import type { Ground, Missile, Spark } from './bodies';

/** What happened, in the words of the line: guests hear about these. */
export type News =
  | { is: 'deed'; deed: Deed }
  | { is: 'hit'; id: number; amount: number; crit: boolean }
  | { is: 'dead'; id: number; killed: boolean }
  | { is: 'soul'; soul: Spark }
  | { is: 'fly'; id: number; hero: number }
  | { is: 'merged'; id: number }
  | { is: 'drop'; drop: Drop }
  /** -1 when nobody has it: it made room for something else. */
  | { is: 'picked'; id: number; hero: number }
  | { is: 'zone'; zone: Ground }
  | { is: 'shot'; shot: Missile }
  | { is: 'spent'; id: number };

const KEEP = 4000;

/** Everything that happened lately. Each reader remembers how far it has read, so several can listen at once. */
export class Log {
  private list: News[] = [];
  private gone = 0;

  get end(): number {
    return this.gone + this.list.length;
  }

  push(one: News): void {
    this.list.push(one);
    if (this.list.length <= KEEP * 2) return;
    this.list = this.list.slice(KEEP);
    this.gone += KEEP;
  }

  since(mark: number): News[] {
    return this.list.slice(Math.max(0, mark - this.gone));
  }
}
