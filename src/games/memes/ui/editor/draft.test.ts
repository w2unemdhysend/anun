import { describe, expect, it } from 'vitest';
import type { TemplateInfo } from '../../meme';
import { firstDraft, readDraft, RELAY_SPARE, writeDraft } from './draft';
import { startPieces } from './pieces';

const INFO: TemplateInfo = { id: 'a-wide', w: 640, h: 480, slots: [{ x: 0.5, y: 0.1, w: 0.94, h: 0.18 }] };
const BARE: TemplateInfo = { ...INFO, id: 'c-bare', slots: [] };
const OF = { room: 'ABCD', key: '1.1.write.0', deal: 'a-wide' };
const meme = { tpl: 'a-wide', sheet: 'over' as const, boxes: startPieces(INFO, 'over').map((p) => ({ ...p, s: 'кіт\nспить', own: true as const })) };

describe('a draft that survives a reload', () => {
  it('comes back with everything the editor knows about it', () => {
    expect(readDraft(writeDraft(OF, meme), OF, ['a-wide'])).toEqual(meme);
  });

  it('belongs to one phase of one room', () => {
    const text = writeDraft(OF, meme);
    expect(readDraft(text, { ...OF, key: '2.1.write.0' }, ['a-wide'])).toBeNull();
    expect(readDraft(text, { ...OF, room: 'WXYZ' }, ['a-wide'])).toBeNull();
    // Another match in the same room begins with the same key, but with another picture.
    expect(readDraft(text, { ...OF, deal: 'c-bare' }, ['a-wide', 'c-bare'])).toBeNull();
  });

  it('is dropped when its picture was not dealt', () => {
    expect(readDraft(writeDraft(OF, meme), OF, ['c-bare'])).toBeNull();
  });

  it('is dropped when it cannot be read', () => {
    for (const text of [null, '', '{', '[]', '{"meme":3}', JSON.stringify({ ...OF, meme: { tpl: 'a-wide', boxes: 'x' } })]) expect(readDraft(text, OF, ['a-wide'])).toBeNull();
  });
});

describe('the first draft', () => {
  it('has the places of the picture', () => {
    expect(firstDraft(INFO).boxes.map((b) => b.of)).toEqual(['s0']);
  });

  it('always has something to write in', () => {
    expect(firstDraft(BARE).boxes).toHaveLength(1);
  });

  it('begins with what somebody else has written', () => {
    const base = { tpl: 'a-wide', sheet: 'over' as const, boxes: [{ ...startPieces(INFO, 'over')[0]!, s: 'раз' }] };
    const d = firstDraft(INFO, base);
    expect(d.boxes[0]!.s).toBe('раз');
    expect(d.boxes).toHaveLength(2);
    expect(d.boxes[1]!.s).toBe('');
  });

  it('leaves room for the second author', () => {
    expect(RELAY_SPARE).toBeGreaterThan(0);
  });
});
