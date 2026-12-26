import { describe, expect, it } from 'vitest';
import { begin, push, redo, undo } from './history';

describe('undo and redo', () => {
  it('goes back and forth one step at a time', () => {
    const h = push(push(begin('a'), 'b', '', 0), 'c', '', 1);
    expect(undo(h).now).toBe('b');
    expect(undo(undo(h)).now).toBe('a');
    expect(redo(undo(h)).now).toBe('c');
  });

  it('stays where it is when there is nothing more to take back', () => {
    const h = begin('a');
    expect(undo(h)).toBe(h);
    expect(redo(h)).toBe(h);
  });

  it('forgets what was taken back as soon as something new is done', () => {
    const h = push(undo(push(begin('a'), 'b', '', 0)), 'c', '', 1);
    expect(h.future).toEqual([]);
    expect(undo(h).now).toBe('a');
  });

  it('takes letters typed in one go as one step', () => {
    let h = begin('');
    for (const [i, s] of ['к', 'кі', 'кіт'].entries()) h = push(h, s, 'type', i * 200);
    expect(undo(h).now).toBe('');
  });

  it('begins a new step after a pause or with another tool', () => {
    const typed = push(push(begin(''), 'кіт', 'type', 0), 'кіт спить', 'type', 5000);
    expect(undo(typed).now).toBe('кіт');
    const mixed = push(push(begin('a'), 'b', 'type', 0), 'c', 'colour', 50);
    expect(undo(mixed).now).toBe('b');
  });

  it('does not glue a new change to one that was just restored', () => {
    const h = push(undo(push(push(begin('a'), 'b', 'type', 0), 'c', 'type', 5000)), 'd', 'type', 5100);
    expect(undo(h).now).toBe('b');
  });

  it('keeps a bounded number of steps', () => {
    let h = begin(0);
    for (let i = 1; i <= 500; i++) h = push(h, i, '', i);
    expect(h.past.length).toBeLessThanOrEqual(100);
    expect(undo(h).now).toBe(499);
  });
});
