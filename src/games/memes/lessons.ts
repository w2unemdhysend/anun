import type { Mode, Phase } from './engine';

export const MEMES_LESSONS = ['write', 'move', 'rate'] as const;
export type MemesLesson = (typeof MEMES_LESSONS)[number];

/** The advice that suits this moment, most important first. `mine` is the meme on show, `sent` the one being written. */
export function memesLessons(m: { phase: Phase; mode: Mode; sent: boolean; mine: boolean }): MemesLesson[] {
  if (m.phase === 'write') return m.sent ? [] : ['write', 'move'];
  return m.phase === 'show' && m.mode !== 'relax' && !m.mine ? ['rate'] : [];
}
