import { describe, expect, it } from 'vitest';
import { Courier, isCustomId, MAX_STICKER, StickerCache, stickerId } from './custom';

const pic = (seed: string): string => `data:image/webp;base64,${btoa(seed.repeat(20)).replace(/=+$/, '')}`;

describe('custom sticker ids', () => {
  it('are short, depend only on the picture and look nothing like a Bluemoji slot', () => {
    const a = stickerId(pic('cat'));
    expect(a).toBe(stickerId(pic('cat')));
    expect(a).not.toBe(stickerId(pic('dog')));
    expect(a.length).toBeLessThanOrEqual(16);
    expect(isCustomId(a)).toBe(true);
    expect(isCustomId('laugh')).toBe(false);
  });
});

describe('sticker cache', () => {
  it('keeps a picture under its own hash and refuses forged, oversized and foreign ones', () => {
    const cache = new StickerCache(4);
    const data = pic('cat');
    const id = stickerId(data);
    expect(cache.add(id, data)).toBe(true);
    expect(cache.get(id)).toBe(data);
    expect(cache.add(id, pic('dog'))).toBe(false);
    expect(cache.get(id)).toBe(data);
    const huge = `data:image/webp;base64,${'A'.repeat(MAX_STICKER)}`;
    expect(cache.add(stickerId(huge), huge)).toBe(false);
    const svg = 'data:image/svg+xml;base64,PHN2Zy8+';
    expect(cache.add(stickerId(svg), svg)).toBe(false);
  });

  it('is full after its limit but still accepts what it already has', () => {
    const cache = new StickerCache(2);
    const [a, b, c] = ['a', 'b', 'c'].map(pic) as [string, string, string];
    expect([a, b, c].map((d) => cache.add(stickerId(d), d))).toEqual([true, true, false]);
    expect(cache.add(stickerId(a), a)).toBe(true);
  });
});

describe('courier', () => {
  it('sends the picture once and only the id after that, until the connection is new', () => {
    const data = pic('cat');
    const id = stickerId(data);
    const courier = new Courier((x) => (x === id ? data : undefined));
    const spam = Array.from({ length: 20 }, () => courier.pack(id)).flat();
    expect(spam.filter((m) => m.t === 'art')).toEqual([{ t: 'art', id, data }]);
    expect(spam.filter((m) => m.t === 'sticker')).toHaveLength(20);
    expect(JSON.stringify(courier.pack(id)).length).toBeLessThan(60);
    expect(courier.pack(5)).toEqual([{ t: 'sticker', s: 5 }]);
    courier.reset();
    expect(courier.pack(id).map((m) => m.t)).toEqual(['art', 'sticker']);
  });

  it('sends nothing for a sticker that no longer exists', () => {
    expect(new Courier(() => undefined).pack('~gone')).toEqual([]);
  });
});
