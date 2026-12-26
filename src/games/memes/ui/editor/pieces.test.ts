import { describe, expect, it } from 'vitest';
import { cleanMeme, MAX_ALL_TEXT, MAX_BOXES, MAX_TEXT, sheetOf, startBoxes, type SheetId, type TemplateInfo } from '../../meme';
import { flat, placeKey } from '../../motion';
import { add, adopt, copy, lettersLeft, openPlaces, raise, recast, remove, startPieces, within, type Piece, type Work } from './pieces';

/** A picture with a free place at the top and one at the foot. */
const WIDE: TemplateInfo = { id: 'a-wide', w: 640, h: 480, slots: [{ x: 0.5, y: 0.1, w: 0.94, h: 0.18 }, { x: 0.5, y: 0.9, w: 0.94, h: 0.18 }] };
/** One with a sign that has letters of its own. */
const SIGN: TemplateInfo = { id: 'b-sign', w: 480, h: 640, slots: [{ x: 0.3, y: 0.6, w: 0.4, h: 0.2, a: -8, f: 'plain', k: 'plain', c: '#141014' }] };
const BARE: TemplateInfo = { id: 'c-bare', w: 640, h: 640, slots: [] };

const work = (info: TemplateInfo, sheet: SheetId, words: Record<number, string> = {}): Work => ({ tpl: info.id, sheet, boxes: startPieces(info, sheet).map((p, i) => ({ ...p, s: words[i] ?? '' })) });
const said = (w: Work): string[] => w.boxes.filter((b) => b.s).map((b) => b.s);
const find = (w: Work, s: string): Piece => w.boxes.find((b) => b.s === s)!;
/** Where a piece lies on the picture itself, whatever the sheet. */
const onPicture = (w: Work, info: TemplateInfo, p: Piece) => {
  const { w: sw, h: sh, at } = sheetOf(w.sheet, info);
  return { x: (p.x * sw - at.x) / at.w, y: (p.y * sh - at.y) / at.h, z: (p.z * sw) / at.w };
};

describe('the places to begin with', () => {
  it('are those of the model, with their names and room', () => {
    const list = startPieces(WIDE, 'top');
    expect(list.map(({ of: _of, room: _room, most: _most, ...box }) => box)).toEqual(startBoxes(WIDE, 'top'));
    expect(list.map((p) => p.of)).toEqual(['c0', 's0', 's1']);
    expect(list.every((p) => p.room! > 0 && p.most === p.z)).toBe(true);
  });

  it('are recognised when somebody else has laid them out', () => {
    const plain = { tpl: WIDE.id, sheet: 'over' as const, boxes: startBoxes(WIDE, 'over') };
    expect(adopt(plain, WIDE).boxes).toEqual(startPieces(WIDE, 'over'));
  });

  it('leave finished words as they are', () => {
    const [box] = startBoxes(WIDE, 'over');
    const done = { tpl: WIDE.id, sheet: 'over' as const, boxes: [{ ...box!, s: 'кіт', z: 0.05 }] };
    expect(adopt(done, WIDE).boxes[0]).toEqual({ ...box!, s: 'кіт', z: 0.05 });
  });
});

describe('another sheet under the same picture', () => {
  it('leaves words on an object where they are', () => {
    const before = work(SIGN, 'over', { 0: 'зачинено' });
    for (const sheet of ['top', 'bottom', 'poster'] as const) {
      const after = recast(before, SIGN, SIGN, sheet);
      const [a, b] = [onPicture(before, SIGN, find(before, 'зачинено')), onPicture(after, SIGN, find(after, 'зачинено'))];
      expect(b.x).toBeCloseTo(a.x, 2);
      expect(b.y).toBeCloseTo(a.y, 2);
      expect(b.z).toBeCloseTo(a.z, 2);
    }
  });

  it('puts a caption from the picture on the strip, and back again', () => {
    const top = recast(work(WIDE, 'over', { 0: 'раз' }), WIDE, WIDE, 'top');
    expect(find(top, 'раз').of).toBe('c0');
    expect(find(top, 'раз').c).toBe('#141014');
    const back = recast(top, WIDE, WIDE, 'over');
    expect(find(back, 'раз').of).toBe('s0');
    expect(find(back, 'раз').c).toBe('#ffffff');
  });

  it('makes a title and a line below it on a poster', () => {
    const poster = recast(work(WIDE, 'over', { 0: 'раз', 1: 'два' }), WIDE, WIDE, 'poster');
    expect(find(poster, 'раз').of).toBe('c0');
    expect(find(poster, 'два').of).toBe('c1');
    expect(said(recast(poster, WIDE, WIDE, 'top')).sort()).toEqual(['два', 'раз']);
  });

  it('never makes letters disappear on paper of the same colour', () => {
    const strip = work(WIDE, 'top', { 0: 'раз' });
    strip.boxes[0]!.c = '#1b1015';
    expect(find(recast(strip, WIDE, WIDE, 'poster'), 'раз').c).toBe('#ffffff');
  });

  it('keeps what the player has chosen', () => {
    const over = work(WIDE, 'over', { 0: 'раз' });
    Object.assign(over.boxes[0]!, { f: 'hand', c: '#e5232b' });
    expect(find(recast(over, WIDE, WIDE, 'top'), 'раз')).toMatchObject({ f: 'hand', c: '#e5232b' });
  });

  it('finds room on the picture for words that have no place', () => {
    const over = recast(work(BARE, 'poster', { 0: 'раз', 1: 'два' }), BARE, BARE, 'over');
    expect(said(over)).toHaveLength(2);
    const [a, b] = over.boxes.filter((p) => p.s) as [Piece, Piece];
    expect(Math.abs(a.y - b.y)).toBeGreaterThan(0.2);
    expect(a.k).toBe('outline');
  });
});

describe('another picture under the same words', () => {
  it('moves them to its places', () => {
    const after = recast(work(WIDE, 'over', { 0: 'раз' }), WIDE, SIGN, 'over');
    expect(after.tpl).toBe('b-sign');
    expect(find(after, 'раз')).toMatchObject({ x: 0.3, y: 0.6, a: -8, f: 'plain', k: 'plain', c: '#141014' });
  });

  it('fills the first place when the old one does not exist there', () => {
    expect(find(recast(work(WIDE, 'over', { 1: 'два' }), WIDE, SIGN, 'over'), 'два').of).toBe('s0');
  });

  it('loses no words when there are fewer places', () => {
    const after = recast(work(WIDE, 'over', { 0: 'раз', 1: 'два' }), WIDE, SIGN, 'over');
    expect(said(after).sort()).toEqual(['два', 'раз']);
    expect(said(recast(after, SIGN, BARE, 'over')).sort()).toEqual(['два', 'раз']);
  });

  it('leaves the caption on its strip', () => {
    const after = recast(work(WIDE, 'top', { 0: 'раз' }), WIDE, SIGN, 'top');
    const start = startPieces(SIGN, 'top')[0]!;
    expect(find(after, 'раз')).toMatchObject({ of: 'c0', x: start.x, y: start.y });
  });

  it('offers the places nobody has used', () => {
    const after = recast(work(SIGN, 'over', { 0: 'раз' }), SIGN, WIDE, 'over');
    expect(after.boxes.filter((b) => !b.s).map((b) => b.of)).toEqual(['s1']);
  });

  it('never makes more pieces than a meme may have', () => {
    const full = work(BARE, 'over');
    full.boxes = Array.from({ length: MAX_BOXES }, (_, i) => ({ ...startPieces(WIDE, 'over')[0]!, of: undefined, s: `${i}`, y: i / 8 })) as Piece[];
    const after = recast(full, BARE, WIDE, 'poster');
    expect(after.boxes).toHaveLength(MAX_BOXES);
    expect(said(after)).toHaveLength(MAX_BOXES);
  });
});

describe('single pieces', () => {
  it('are added where nothing is yet', () => {
    const before = work(WIDE, 'over', { 0: 'раз', 1: 'два' });
    const next = add(before, WIDE, MAX_BOXES)!;
    expect(next.at).toBe(2);
    expect(next.work.boxes[2]!.y).toBeCloseTo(0.5, 1);
  });

  it('take the room of an empty one when there are enough', () => {
    const w = work(WIDE, 'over', { 0: 'раз' });
    const next = add(w, WIDE, 2)!;
    expect(next.work.boxes.map((b) => b.of)).toEqual(['s0', undefined]);
    expect(add({ ...w, boxes: w.boxes.map((b) => ({ ...b, s: 'є' })) }, WIDE, 2)).toBeNull();
  });

  it('are copied next to the first one', () => {
    const w = work(WIDE, 'over', { 0: 'раз' });
    const next = copy(w, 0, MAX_BOXES)!;
    const twin = next.work.boxes[next.at]!;
    expect(twin.s).toBe('раз');
    expect(twin.of).toBeUndefined();
    expect(twin.y).toBeGreaterThan(w.boxes[0]!.y);
  });

  it('are removed', () => {
    expect(remove(work(WIDE, 'over', { 0: 'раз' }), 0).boxes.map((b) => b.of)).toEqual(['s1']);
  });

  it('go in front of the next words, past empty places', () => {
    const w = work(WIDE, 'top', { 0: 'раз', 2: 'два' });
    const up = raise(w, 0, 1, 0)!;
    expect(up.work.boxes.map((b) => b.s)).toEqual(['', 'два', 'раз']);
    expect(up.at).toBe(2);
    expect(raise(up.work, up.at, 1, 0)).toBeNull();
    expect(raise(w, 2, -1, 1)).toBeNull();
  });
});

describe('somebody else’s half of a meme', () => {
  it('takes up the places it has filled', () => {
    const base = cleanMeme(work(WIDE, 'over', { 0: 'раз' }))!;
    expect(openPlaces(WIDE, base).map((p) => p.of)).toEqual(['s1']);
  });
});

describe('a limit on texts', () => {
  const SIX: TemplateInfo = { id: 'd-six', w: 640, h: 480, slots: [0, 1, 2, 3, 4, 5].map((i) => ({ x: 0.25 + 0.5 * (i % 2), y: 0.2 + 0.3 * Math.floor(i / 2), w: 0.4, h: 0.2 })) };

  it('takes the last empty places away and never a word', () => {
    const w = within(work(SIX, 'poster', { 1: 'раз', 7: 'два' }), 5);
    expect(w.boxes.map((b) => b.of)).toEqual(['c0', 'c1', 's0', 's1', 's5']);
    expect(said(w)).toEqual(['раз', 'два']);
    const full = work(SIX, 'over', { 0: 'а', 1: 'б', 2: 'в', 3: 'г', 4: 'ґ', 5: 'д' });
    expect(within(full, 5)).toEqual(full);
  });

  it('leaves room for the second author of any picture', () => {
    const first = within(work(SIX, 'poster'), 5);
    const base = cleanMeme({ ...first, boxes: first.boxes.map((b) => ({ ...b, s: 'так' })) })!;
    expect(base.boxes).toHaveLength(5);
    expect(openPlaces(SIX, base).length).toBeGreaterThan(0);
  });

  it('changes nothing when there are few', () => {
    const w = work(WIDE, 'over');
    expect(within(w, 5)).toBe(w);
  });
});

describe('how much can still be written', () => {
  it('counts one text and all of them together', () => {
    const boxes = startPieces(WIDE, 'over');
    expect(lettersLeft(boxes, 0)).toBe(MAX_TEXT);
    boxes[0]!.s = 'кіт';
    expect(lettersLeft(boxes, 0)).toBe(MAX_TEXT - 3);
    boxes[1]!.s = 'я'.repeat(MAX_ALL_TEXT - 10);
    expect(lettersLeft(boxes, 0)).toBe(7);
  });
});

describe('pieces that move', () => {
  const swing = (p: Piece): Piece => placeKey(placeKey(p, { ...p, x: 0.2, y: 0.1 }, 0.1), { ...flat(p, 0.8), x: 0.8, y: 0.5 }, 0.8);

  it('go with the picture when a strip is put above it', () => {
    const w = work(WIDE, 'over', { 1: 'іде' });
    const moving = { ...w, boxes: w.boxes.map((p, i) => (i === 1 ? swing(p) : p)) };
    const now = recast(moving, WIDE, WIDE, 'top');
    for (const t of [0.1, 0.45, 0.8]) {
      const [a, b] = [onPicture(moving, WIDE, flat(find(moving, 'іде'), t)), onPicture(now, WIDE, flat(find(now, 'іде'), t))];
      expect(b.x).toBeCloseTo(a.x, 2);
      expect(b.y).toBeCloseTo(a.y, 2);
    }
  });

  it('stand still on another picture', () => {
    const w = work(WIDE, 'over', { 0: 'іде' });
    const moving = { ...w, boxes: w.boxes.map((p, i) => (i ? p : swing(p))) };
    expect(find(recast(moving, WIDE, SIGN, 'over'), 'іде')).not.toHaveProperty('m');
    expect(find(recast(moving, WIDE, BARE, 'over'), 'іде')).not.toHaveProperty('m');
  });

  it('are copied with their movement', () => {
    const w = work(WIDE, 'over', { 0: 'іде' });
    const next = copy({ ...w, boxes: [swing(w.boxes[0]!)] }, 0, MAX_BOXES)!;
    const [first, twin] = next.work.boxes;
    expect(twin!.m!.map((k) => k[0])).toEqual([0.1, 0.8]);
    expect(twin!.m![1]![1]).toBeCloseTo(first!.m![1]![1] + 0.03);
  });
});
