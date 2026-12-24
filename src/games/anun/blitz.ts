import { DEFAULT_RULES, type MatchFormat, type Rules } from './engine';

/** How much faster everything on the table moves in a blitz. The host waits as much less. */
export const BLITZ_PACE = 1.4;
/** Seconds for a turn that a blitz brings along. The clock can still be set to anything else. */
export const BLITZ_TIMER = 10;

export const paceOf = (rules: Rules): number => (rules.format === 'blitz' ? BLITZ_PACE : 1);

/** What changes with the format: a blitz comes with its short clock and takes it away again. */
export function pickFormat(rules: Rules, format: MatchFormat): Partial<Rules> {
  if (format === 'blitz') return { format, timer: BLITZ_TIMER };
  return rules.format === 'blitz' && rules.timer === BLITZ_TIMER ? { format, timer: DEFAULT_RULES.timer } : { format };
}
