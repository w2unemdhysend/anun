import { describe, expect, it } from 'vitest';
import { en } from '../i18n/en';
import { uk } from '../i18n/uk';
import { memes as memesEn } from '../i18n/memes/en';
import { memes as memesUk } from '../i18n/memes/uk';
import { anunLessons, ANUN_LESSONS, type AnunMoment } from './anun/lessons';
import { memesLessons, MEMES_LESSONS } from './memes/lessons';
import { spyLessons, SPY_LESSONS } from './spygrid/lessons';

describe('what a newcomer is told', () => {
  describe('in ANUN', () => {
    const quiet: AnunMoment = { mine: false, phase: 'play', stack: 0, bluff: false, playable: 0, call: 'none', silent: false, touch: false };
    const at = (m: Partial<AnunMoment>) => anunLessons({ ...quiet, ...m });

    it('nothing while others are thinking', () => {
      expect(at({})).toEqual([]);
    });
    it('how to play a card, then the keys, which a phone does not have', () => {
      expect(at({ mine: true, playable: 3 })).toEqual(['play', 'keys']);
      expect(at({ mine: true, playable: 3, touch: true })).toEqual(['play']);
    });
    it('to draw when nothing fits', () => {
      expect(at({ mine: true })).toEqual(['draw']);
    });
    it('to call before the last card but one, and to catch who does not', () => {
      expect(at({ mine: true, playable: 1, call: 'ready' })[0]).toBe('anun');
      expect(at({ silent: true })[0]).toBe('catch');
    });
    it('what a doubt about a +4 is worth', () => {
      expect(at({ mine: true, stack: 4, bluff: true })).toEqual(['bluff']);
      // The question on the table already says what to do about a +2.
      expect(at({ mine: true, stack: 2 })).toEqual([]);
    });
  });

  describe('in SpyGrid', () => {
    it('what the captain, the agents and the waiting ones have to do', () => {
      expect(spyLessons({ phase: 'clue', role: 'c0', team: 0 })).toEqual(['clue', 'number']);
      expect(spyLessons({ phase: 'guess', role: 'c0', team: 0 })).toEqual(['hush']);
      expect(spyLessons({ phase: 'guess', role: 'a0', team: 0 })).toEqual(['guess', 'stop']);
      expect(spyLessons({ phase: 'clue', role: 'a0', team: 0 })).toEqual(['wait']);
      expect(spyLessons({ phase: 'guess', role: 'a1', team: 0 })).toEqual(['rivals']);
      expect(spyLessons({ phase: 'guess', role: null, team: 0 })).toEqual([]);
      expect(spyLessons({ phase: 'over', role: 'a0', team: 0 })).toEqual([]);
    });
  });

  describe('in MemeForge', () => {
    it('how to write, how to send, and how to rate', () => {
      expect(memesLessons({ phase: 'write', mode: 'mix', sent: false, mine: false })).toEqual(['write', 'move']);
      expect(memesLessons({ phase: 'write', mode: 'mix', sent: true, mine: false })).toEqual([]);
      expect(memesLessons({ phase: 'show', mode: 'mix', sent: false, mine: false })).toEqual(['rate']);
      expect(memesLessons({ phase: 'show', mode: 'mix', sent: false, mine: true })).toEqual([]);
      expect(memesLessons({ phase: 'show', mode: 'relax', sent: false, mine: false })).toEqual([]);
    });
  });

  it('is written in both languages, and short enough for a phone', () => {
    const texts = [
      ...[uk, en].flatMap((d) => ANUN_LESSONS.flatMap((id) => [d.games.anun.lessons[id](true), d.games.anun.lessons[id](false)])),
      ...[uk, en].flatMap((d) => SPY_LESSONS.map((id) => d.games.spygrid.lessons[id])),
      ...[memesUk, memesEn].flatMap((d) => MEMES_LESSONS.map((id) => d.lessons[id])),
    ];
    for (const text of texts) expect(text.length, text).toBeLessThanOrEqual(92);
    expect(texts.every((s) => s.length > 12)).toBe(true);
  });
});
