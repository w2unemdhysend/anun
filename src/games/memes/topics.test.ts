import { describe, expect, test } from 'vitest';
import { TOPIC_COUNT, topicText, TOPICS } from './topics';

const words = (s: string): number => s.split(' ').length;

describe('topics of a round', () => {
  test('there are enough of them, and every one exists in both languages', () => {
    expect(TOPIC_COUNT).toBeGreaterThanOrEqual(150);
    expect(TOPICS.uk).toHaveLength(TOPIC_COUNT);
    expect(TOPICS.en).toHaveLength(TOPIC_COUNT);
  });

  test.each(['uk', 'en'] as const)('%s: none comes twice', (lang) => {
    const plain = TOPICS[lang].map((s) => s.toLocaleLowerCase(lang).replace(/[«»“”.,]/g, ''));
    expect(plain.filter((s, i) => plain.indexOf(s) !== i)).toEqual([]);
  });

  // They stand in the bar over the picture, on a phone, too.
  test.each(['uk', 'en'] as const)('%s: they are short', (lang) => {
    expect(TOPICS[lang].filter((s) => s.length < 6 || s.length > 42 || words(s) < 2 || words(s) > 6)).toEqual([]);
  });

  test('they are written with the right letters and signs', () => {
    expect(TOPICS.uk.filter((s) => !/^«?[А-ЩЬЮЯҐЄІЇ][А-ЩЬЮЯҐЄІЇа-щьюяґєії0-9’«»…,:? -]*$/.test(s))).toEqual([]);
    expect(TOPICS.en.filter((s) => !/^“?[A-Z][A-Za-z0-9’“”…,.:? -]*$/.test(s))).toEqual([]);
    for (const s of [...TOPICS.uk, ...TOPICS.en]) expect(s).toBe(s.trim());
  });

  test('a number is read in the language of the player, a topic of the friends as it is', () => {
    expect(topicText(0, 'uk')).toBe(TOPICS.uk[0]);
    expect(topicText(0, 'en')).toBe(TOPICS.en[0]);
    expect(topicText('Наш похід', 'en')).toBe('Наш похід');
    expect(topicText(99_999, 'uk')).toBe('');
  });
});
