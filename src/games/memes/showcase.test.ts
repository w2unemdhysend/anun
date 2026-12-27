import { describe, expect, it } from 'vitest';
import { TEMPLATES } from './catalog';
import { bare, SHOWCASE } from './showcase';

describe('what the forge of the main menu makes', () => {
  it('is a meme that the game has, and none is there twice', () => {
    expect(new Set(SHOWCASE).size).toBe(SHOWCASE.length);
    expect(SHOWCASE.length).toBeGreaterThanOrEqual(40);
    for (const id of SHOWCASE) expect(TEMPLATES[id], id).toBeDefined();
  });

  it('has both pictures and GIFs', () => {
    const moving = SHOWCASE.filter((id) => TEMPLATES[id]?.ms).length;
    expect(moving).toBeGreaterThan(12);
    expect(SHOWCASE.length - moving).toBeGreaterThan(12);
  });

  it('never has a word on it', () => {
    for (const id of SHOWCASE) expect(bare(id)).toEqual({ tpl: id, sheet: 'over', boxes: [] });
  });
});
