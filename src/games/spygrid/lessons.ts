import { isCaptain, teamOf, type PlayerView } from './engine';

export const SPY_LESSONS = ['clue', 'number', 'hush', 'guess', 'stop', 'wait', 'rivals'] as const;
export type SpyLesson = (typeof SPY_LESSONS)[number];

/** The advice that suits this moment, most important first. */
export function spyLessons({ phase, role, team }: Pick<PlayerView, 'phase' | 'role' | 'team'>): SpyLesson[] {
  const mine = teamOf(role);
  if (mine === null || phase === 'over') return [];
  if (mine !== team) return ['rivals'];
  if (isCaptain(role)) return phase === 'clue' ? ['clue', 'number'] : ['hush'];
  return phase === 'clue' ? ['wait'] : ['guess', 'stop'];
}
