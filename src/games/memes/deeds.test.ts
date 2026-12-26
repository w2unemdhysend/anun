import { describe, expect, it } from 'vitest';
import { deedsOf, houseRules } from './deeds';
import { DEFAULT_RULES, type GameEvent, type PlayerView, type ShownEntry } from './engine';

const entry = (mine: boolean, votes: (number | null)[], points: number): ShownEntry => ({ by: [mine ? 0 : 1], mine, round: 1, meme: { tpl: 'drake', sheet: 'over', boxes: [] }, vote: null, votes, verdict: null, points });
const at = (v: Partial<PlayerView>, ...events: GameEvent['t'][]) => deedsOf({ view: { me: 0, rules: DEFAULT_RULES, entries: [], scores: [0, 0], ...v } as PlayerView, events: events.map((t) => ({ t }) as GameEvent) });

describe('what goes into the profile', () => {
  it('counts own memes, their fives and the best of them once a round is over', () => {
    const entries = [entry(true, [null, 5, 5], 940), entry(false, [5, null, 5], 1000)];
    expect(at({ entries }, 'results')).toEqual({ add: { memes: 1, memeFives: 2 }, peak: { bestMeme: 940 } });
    expect(at({ entries }, 'rated')).toEqual({ add: {} });
  });

  it('knows who has won, and that nobody wins without marks', () => {
    expect(at({ scores: [900, 400] }, 'over').match).toEqual({ won: true, rules: [] });
    expect(at({ scores: [300, 400] }, 'over').match?.won).toBe(false);
    expect(at({ scores: [0, 0] }, 'over').match?.won).toBe(false);
    expect(at({ scores: [900, 400], rules: { ...DEFAULT_RULES, mode: 'relax' } }, 'over').match).toEqual({ won: false, rules: ['relax'] });
  });

  it('names the house rules that were on', () => {
    expect(houseRules({ ...DEFAULT_RULES, mode: 'relay', finale: true, moving: 'moving' })).toEqual(['relay', 'finale', 'moving']);
  });
});
