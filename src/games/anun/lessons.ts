import type { CallState } from './call';
import type { PlayerView } from './engine';

export const ANUN_LESSONS = ['play', 'keys', 'draw', 'anun', 'catch', 'bluff'] as const;
export type AnunLesson = (typeof ANUN_LESSONS)[number];

/** What the table looks like to this player right now. */
export interface AnunMoment {
  mine: boolean;
  phase: PlayerView['phase'];
  /** Cards of a penalty that is waiting to be taken or passed on. */
  stack: number;
  /** The penalty comes from a +4 that may be doubted. */
  bluff: boolean;
  /** How many cards in hand can be played. */
  playable: number;
  call: CallState;
  /** Somebody else is quiet with one card. */
  silent: boolean;
  /** A finger instead of a mouse. */
  touch: boolean;
}

/** The advice that suits this moment, most urgent first. */
export function anunLessons(m: AnunMoment): AnunLesson[] {
  if (m.silent) return ['catch'];
  if (!m.mine || m.phase !== 'play') return [];
  if (m.stack > 0) return m.bluff ? ['bluff'] : [];
  if (!m.playable) return ['draw'];
  return [...(m.call === 'ready' ? (['anun'] as const) : []), 'play', ...(m.touch ? [] : (['keys'] as const))];
}
