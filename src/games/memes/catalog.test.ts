import { describe, expect, it } from 'vitest';
import { linkOf, peeksOf, sourcesOf } from './art/sources';
import { ALL_TEMPLATES, PACK_IDS, PACKS } from './catalog';
import { cleanOwn } from './core';
import { cleanBox, isTemplateId, MAX_BOXES, startBoxes } from './meme';

describe('the memes of the game', () => {
  it('have ids that can be sent, and each meme is there once', () => {
    expect(new Set(ALL_TEMPLATES.map((t) => t.id)).size).toBe(ALL_TEMPLATES.length);
    expect(new Set(ALL_TEMPLATES.map((t) => t.src)).size).toBe(ALL_TEMPLATES.length);
    for (const t of ALL_TEMPLATES) {
      expect(isTemplateId(t.id), t.id).toBe(true);
      expect(t.name.trim().length, t.id).toBeGreaterThan(1);
    }
  });

  it('are enough for a round of twelve in every pack', () => {
    for (const id of PACK_IDS) expect(PACKS[id].length, id).toBeGreaterThanOrEqual(12);
  });

  it('leave room for words inside of the picture', () => {
    for (const t of ALL_TEMPLATES) {
      expect(Math.max(t.w, t.h), t.id).toBe(640);
      expect(t.slots.length, t.id).toBeGreaterThanOrEqual(1);
      expect(t.slots.length, t.id).toBeLessThanOrEqual(MAX_BOXES);
      for (const s of t.slots) {
        for (const [at, size] of [[s.x, s.w], [s.y, s.h]] as const) {
          expect(at - (s.a ? 0 : size / 2), t.id).toBeGreaterThanOrEqual(-0.001);
          expect(at + (s.a ? 0 : size / 2), t.id).toBeLessThanOrEqual(1.001);
        }
      }
      const boxes = startBoxes(t, 'over');
      expect(boxes, t.id).toHaveLength(t.slots.length);
      // Whatever moves by itself has to arrive at the others the way it was sent.
      for (const b of boxes) expect(cleanBox({ ...b, s: 'а' }), t.id).toEqual({ ...b, s: 'а' });
    }
  });

  it('know how long they move: films by their own clock, GIFs by the pictures on their sheet', () => {
    for (const t of ALL_TEMPLATES) {
      expect(!!t.ms, t.id).toBe(/\.(mp4|gif)$/.test(t.src));
      expect(!!t.frames, t.id).toBe(t.src.endsWith('.gif'));
      if (t.ms) expect(t.ms, t.id).toBeGreaterThanOrEqual(300);
    }
  });

  it('are shown from where they lie, with a second place if the first one is closed', () => {
    expect(sourcesOf('i/30b1gx.jpg')).toEqual(['https://i.imgflip.com/30b1gx.jpg']);
    const [first, second] = sourcesOf('m/doge/default.jpg');
    expect(first).toMatch(/^https:\/\/cdn\.jsdelivr\.net\/gh\/jacebrowning\/memegen@[0-9a-f]{40}\/templates\/doge\/default\.jpg$/);
    expect(second).toMatch(/^https:\/\/raw\.githubusercontent\.com\/jacebrowning\/memegen\/[0-9a-f]{40}\/templates\/doge\/default\.jpg$/);
  });

  it('have a small picture for lists', () => {
    // Some clips have only the smaller one of the two.
    expect(peeksOf({ src: 'i/43a45p.png' })).toEqual(['https://i.imgflip.com/4/43a45p.jpg', 'https://i.imgflip.com/2/43a45p.jpg']);
    expect(peeksOf({ src: 'i/3ohapu.mp4' })).toEqual(['https://i.imgflip.com/4/3ohapu.jpg', 'https://i.imgflip.com/2/3ohapu.jpg']);
    expect(peeksOf({ src: 'm/fine/default.gif', peek: 'm/fine/default.png' })[0]).toMatch(/fine\/default\.png$/);
    expect(peeksOf({ src: 'm/doge/default.jpg' })).toEqual(sourcesOf('m/doge/default.jpg'));
  });

  it('say where they come from', () => {
    expect(linkOf('i/30b1gx.jpg')).toEqual({ name: 'Imgflip', href: 'https://imgflip.com' });
    expect(linkOf('m/doge/default.jpg')).toEqual({ name: 'Memegen', href: 'https://github.com/jacebrowning/memegen' });
  });

  it('cannot be passed off as a picture of a player', () => {
    expect(cleanOwn({ ...ALL_TEMPLATES[0] })).toBeNull();
  });
});
