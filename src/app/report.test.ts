import { describe, expect, it } from 'vitest';
import { Diary, hide, reportOf } from './report';

describe('the report about a problem', () => {
  it('keeps the last things that went wrong and counts what repeats', () => {
    const diary = new Diary(() => 65_000);
    for (let i = 0; i < 20; i++) diary.note(`error ${i}`);
    for (let i = 0; i < 300; i++) diary.note('the same again');
    const lines = diary.lines(125_000);
    expect(lines).toHaveLength(12);
    expect(lines.at(-1)).toBe('1m 0s ago: the same again (300 times)');
    expect(lines[0]).toBe('1m 0s ago: error 9');
  });

  it('leaves out who and where: no room codes, no addresses with one, no pictures', () => {
    const diary = new Diary(() => 0);
    diary.note(new Error('failed for https://w2unemdhysend.github.io/anun/?room=AB2CD3'));
    diary.note('lost https://w2unemdhysend.github.io/anun/join#AB2CD3 twice');
    diary.note(`bad picture data:image/webp;base64,${'A'.repeat(4000)}`);
    diary.note({ toString: () => { throw new Error('no'); } });
    const text = diary.lines(0).join('\n');
    expect(text).not.toContain('AB2CD3');
    expect(text).not.toContain('AAAA');
    expect(text).toContain('failed for');
    for (const line of diary.lines(0)) expect(line.length).toBeLessThan(400);
  });

  it('hides the code and the names of the room it was written in, wherever they turn up', () => {
    expect(hide('Could not connect to peer anun-AB2CD3 of Olena', ['AB2CD3', 'Olena', ''])).toBe('Could not connect to peer anun-… of …');
    // A name of one letter would leave nothing to read.
    expect(hide('a bad day', ['a'])).toBe('a bad day');
  });

  it('is plain text with one fact a line and says so when nothing went wrong', () => {
    const text = reportOf({ Version: 'da58c53', Screen: '390 × 844', Graphics: undefined }, []);
    expect(text).toBe('ANUN.io report\nVersion: da58c53\nScreen: 390 × 844\nErrors: none');
    expect(reportOf({}, ['now: a', 'now: b'])).toBe('ANUN.io report\nErrors:\n- now: a\n- now: b');
  });
});
