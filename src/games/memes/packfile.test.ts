import { describe, expect, it } from 'vitest';
import { stickerId } from '../../stickers/custom';
import { MAX_ITEMS, type OwnPack } from './own';
import { fileName, MAX_PACK_FILE, readPack, sizeOf, writePack } from './packfile';

const b64 = (bytes: number[]): string => btoa(String.fromCharCode(...bytes));
const be = (n: number): number[] => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
/** The head of a PNG is all that is read here. `n` makes pictures differ. */
const png = (w: number, h: number, n = 0): string => `data:image/png;base64,${b64([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, ...be(w), ...be(h), 8, 2, 0, 0, 0, n, n, n])}`;
const jpeg = (w: number, h: number): string => `data:image/jpeg;base64,${b64([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 1, 0xff, 0xc2, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 1, 1])}`;
const webp = (kind: 'VP8 ' | 'VP8L' | 'VP8X', w: number, h: number): string => {
  const tail =
    kind === 'VP8 '
      ? [0, 0, 0, 0x9d, 0x01, 0x2a, w & 255, w >> 8, h & 255, h >> 8]
      : kind === 'VP8L'
        ? [0x2f, (w - 1) & 255, (((w - 1) >> 8) & 63) | (((h - 1) & 3) << 6), ((h - 1) >> 2) & 255, ((h - 1) >> 10) & 15]
        : [0, 0, 0, 0, (w - 1) & 255, (w - 1) >> 8, 0, (h - 1) & 255, (h - 1) >> 8, 0];
  return `data:image/webp;base64,${b64([...'RIFF'].map((c) => c.charCodeAt(0)).concat([1, 1, 1, 1], [...`WEBP${kind}`].map((c) => c.charCodeAt(0)), [tail.length, 0, 0, 0], tail, [0, 0, 0]))}`;
};

const [A, B] = [png(640, 480), png(300, 300, 7)];
const [idA, idB] = [stickerId(A), stickerId(B)];
const pack: OwnPack = {
  id: 'abcdef123456',
  name: 'Наш офіс',
  items: [
    { id: idA, w: 640, h: 480, slots: [{ x: 0.5, y: 0.1, w: 0.9, h: 0.2, a: 5, f: 'hand', c: '#ff8800', k: 'plain' }] },
    { id: idB, w: 640, h: 640, slots: [], frames: 4, ms: 900 },
  ],
};
const pictures = new Map([[idA, A], [idB, B]]);
const file = (change: (raw: any) => void = () => {}): string => {
  const raw = JSON.parse(writePack(pack, pictures));
  change(raw);
  return JSON.stringify(raw);
};
const read = (text: string) => {
  const got = readPack(text);
  if ('fault' in got) throw new Error(got.fault);
  return got;
};

describe('a pack in a file', () => {
  it('comes back as it was, under a new id', () => {
    const got = read(file());
    expect(got.pack).toEqual({ ...pack, id: got.pack.id });
    expect(got.pack.id).not.toBe(pack.id);
    expect(got.pack.id).toMatch(/^[0-9a-z]{6,24}$/);
    expect([...got.pictures]).toEqual([...pictures]);
    expect(got.lost).toBe(0);
  });
  it('leaves out templates whose picture is gone, and pictures nobody uses', () => {
    const text = writePack(pack, new Map([[idA, A], ['~00000000000', B]]));
    expect(read(text).pack.items.map((t) => t.id)).toEqual([idA]);
    expect(text).not.toContain('~00000000000');
  });
  it('has a name that every system accepts', () => {
    expect(fileName('Наш офіс')).toBe('Наш офіс.anunmemes');
    expect(fileName('../a\\b:c*?"<>|\u0000d. ')).toBe('a b c d.anunmemes');
    expect(fileName('  ')).toBe('memes.anunmemes');
    expect(fileName('...')).toBe('memes.anunmemes');
  });
});

describe('a file from somebody else', () => {
  const fault = (text: string): string | null => {
    const got = readPack(text);
    return 'fault' in got ? got.fault : null;
  };
  it('is refused with a reason when it is not a pack', () => {
    for (const text of ['', 'hello', '{', 'null', '[]', '7', '"x"', '{}', '{"kind":"anun-profile"}']) expect([text, fault(text)]).toEqual([text, 'foreign']);
    expect(fault(file((r) => (r.v = 2)))).toBe('newer');
    expect(fault(file((r) => (r.v = 'x')))).toBe('foreign');
    expect(fault(file((r) => (r.pack.items = [])))).toBe('empty');
    expect(fault(file((r) => (r.pictures = {})))).toBe('empty');
    expect(fault(file((r) => (r.pictures = null)))).toBe('empty');
    expect(fault(file((r) => (r.pack = null)))).toBe('empty');
    expect(fault('x'.repeat(MAX_PACK_FILE + 1))).toBe('large');
  });
  it('cannot pass one picture off as another', () => {
    const got = read(file((r) => (r.pictures[idA] = B)));
    expect(got.pack.items.map((t) => t.id)).toEqual([idB]);
    expect(got.lost).toBe(1);
  });
  it('brings nothing but pictures', () => {
    for (const bad of ['javascript:alert(1)', 'https://example.com/a.png', 'data:text/html;base64,PGI+', `data:image/svg+xml;base64,${btoa('<svg onload="alert(1)"/>')}`, 42, null, { toString: 'x' }]) {
      const raw = JSON.parse(file());
      const id = typeof bad === 'string' ? stickerId(bad) : idA;
      raw.pack.items = [{ ...pack.items[0], id }];
      raw.pictures = { [id]: bad };
      expect(fault(JSON.stringify(raw))).toBe('empty');
    }
  });
  it('has no pictures that would fill the memory, and none that are none', () => {
    for (const data of [png(30_000, 30_000), png(0, 40), `data:image/png;base64,${btoa('not a picture at all, really not')}`]) {
      const id = stickerId(data);
      expect(fault(JSON.stringify({ kind: 'anun-memes', v: 1, pack: { name: 'x', items: [{ id, w: 640, h: 480, slots: [] }] }, pictures: { [id]: data } }))).toBe('empty');
    }
  });
  it('has its numbers brought within limits', () => {
    const got = read(
      file((r) => {
        r.pack.items[0].slots = [...Array(50)].map(() => ({ x: 9e9, y: -4, w: null, h: 'big', a: 1e6, f: 'evil', c: 'red;}', k: '__proto__', onload: 'x' }));
        r.pack.items[1].frames = 1e9;
        r.pack.items[1].ms = -1;
        r.pack.name = `${'я'.repeat(500)}\u202e\n`;
        r.pack.extra = { deep: true };
      }),
    );
    expect(got.pack.name.length).toBeLessThanOrEqual(32);
    expect(got.pack.items[0]!.slots.length).toBeLessThanOrEqual(6);
    for (const s of got.pack.items[0]!.slots) {
      expect(Object.keys(s).sort()).toEqual(['h', 'w', 'x', 'y']);
      for (const v of [s.x, s.y, s.w, s.h]) expect(v >= 0 && v <= 1).toBe(true);
    }
    expect(got.pack.items[1]).not.toHaveProperty('frames');
    expect(Object.keys(got.pack).sort()).toEqual(['id', 'items', 'name']);
  });
  it('leaves out templates with impossible sizes or names, and copies', () => {
    const got = read(
      file((r) => {
        const [a] = r.pack.items;
        r.pack.items.push({ ...a }, { ...a, w: 1e6 }, { ...a, id: '../../x' }, { ...a, id: '__proto__' }, 5, null);
      }),
    );
    expect(got.pack.items.map((t) => t.id)).toEqual([idA, idB]);
  });
  it('never has more templates than a pack can hold', () => {
    const many = Array.from({ length: MAX_ITEMS + 20 }, (_, i) => png(100 + i, 100));
    const text = JSON.stringify({ kind: 'anun-memes', v: 1, pack: { name: 'x', items: many.map((d) => ({ id: stickerId(d), w: 640, h: 480, slots: [] })) }, pictures: Object.fromEntries(many.map((d) => [stickerId(d), d])) });
    const got = read(text);
    expect(got.pack.items).toHaveLength(MAX_ITEMS);
    expect(got.pictures.size).toBe(MAX_ITEMS);
  });
  it('cannot reach into objects', () => {
    const got = read(file((r) => void Object.defineProperty(r.pictures, '__proto__', { value: { [idA]: A }, enumerable: true })));
    expect(got.pictures.size).toBe(2);
    expect(({} as Record<string, unknown>)[idA]).toBeUndefined();
  });
});

describe('the size of a picture, read from its head', () => {
  it('is known for all three formats', () => {
    expect(sizeOf(png(640, 481))).toEqual({ w: 640, h: 481 });
    expect(sizeOf(jpeg(1000, 700))).toEqual({ w: 1000, h: 700 });
    expect(sizeOf(webp('VP8 ', 960, 541))).toEqual({ w: 960, h: 541 });
    expect(sizeOf(webp('VP8L', 961, 700))).toEqual({ w: 961, h: 700 });
    expect(sizeOf(webp('VP8X', 2400, 1801))).toEqual({ w: 2400, h: 1801 });
  });
  it('is null for anything else', () => {
    for (const d of ['', 'data:image/png;base64,', 'data:image/png;base64,AAAA', 'data:image/jpeg;base64,/9j/', 'data:image/webp;base64,UklGRg==', 'nonsense']) expect(sizeOf(d)).toBeNull();
  });
});
