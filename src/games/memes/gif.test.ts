import { describe, expect, it } from 'vitest';
import { decodeGif, encodeGif, encodeGifAsync, type GifMovie } from './gif';

/* ---------------------------------------------------------------- GIFs made by hand */

const word = (n: number): number[] => [n & 255, n >> 8];
const PAINT = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]];
const [R, G, B, W, _] = ['r', 'g', 'b', 'w', '.'];
const LETTER = [R, G, B, W];

/** LZW without any packing: the table is emptied before its codes grow. 2 bits per pixel. */
function raw(pixels: readonly number[]): number[] {
  const codes = pixels.flatMap((p, i) => (i % 2 ? [p] : [4, p]));
  codes.push(5);
  const out: number[] = [];
  codes.forEach((c, i) => {
    for (let bit = 0; bit < 3; bit++) {
      const at = i * 3 + bit;
      out[at >> 3] = (out[at >> 3] ?? 0) | (((c >> bit) & 1) << (at & 7));
    }
  });
  const blocks: number[] = [];
  for (let i = 0; i < out.length; i += 255) blocks.push(Math.min(255, out.length - i), ...out.slice(i, i + 255));
  return [2, ...blocks, 0];
}
interface Part {
  x?: number;
  y?: number;
  w: number;
  h: number;
  px: number[];
  /** Hundredths of a second. */
  delay?: number;
  dispose?: number;
  clear?: number;
  table?: number[][];
  woven?: boolean;
}
const head = (w: number, h: number, v = '89a'): number[] => [...[...`GIF${v}`].map((c) => c.charCodeAt(0)), ...word(w), ...word(h), 0x81, 0, 0, ...PAINT.flat()];
const part = ({ x = 0, y = 0, w, h, px, delay = 5, dispose = 0, clear, table, woven }: Part): number[] => [
  0x21, 0xf9, 4, (dispose << 2) | (clear === undefined ? 0 : 1), ...word(delay), clear ?? 0, 0,
  0x2c, ...word(x), ...word(y), ...word(w), ...word(h), (table ? 0x81 : 0) | (woven ? 0x40 : 0), ...(table ?? []).flat(), ...raw(px),
];
const gif = (w: number, h: number, ...parts: Part[]): Uint8Array => new Uint8Array([...head(w, h), ...parts.flatMap(part), 0x3b]);

/** Pictures as letters, row by row, so that a failing test can be read. */
const read = (m: GifMovie | null): string[] =>
  (m?.frames ?? []).map((f) =>
    Array.from({ length: m!.h }, (__, y) =>
      Array.from({ length: m!.w }, (___, x) => {
        const [r, g, b, a] = f.subarray((y * m!.w + x) * 4);
        return a ? (LETTER[PAINT.findIndex((c) => c[0] === r && c[1] === g && c[2] === b)] ?? '?') : _;
      }).join(''),
    ).join(' '),
  );

describe('reading a GIF', () => {
  it('unpacks repeated pixels, also when a code names the piece that is being made', () => {
    // Codes 4 (clear), 1, 6, 6, 5 (end), written out bit by bit: 1, then 11, then 11 again.
    const bytes = new Uint8Array([...head(5, 1), 0x2c, ...word(0), ...word(0), ...word(5), ...word(1), 0, 2, 2, 0x8c, 0x5d, 0, 0x3b]);
    expect(read(decodeGif(bytes))).toEqual(['ggggg']);
  });

  it('knows the older version without any extras', () => {
    const bytes = new Uint8Array([...head(2, 1, '87a'), 0x2c, ...word(0), ...word(0), ...word(2), ...word(1), 0, ...raw([0, 2]), 0x3b]);
    expect(read(decodeGif(bytes))).toEqual(['rb']);
  });

  it('puts frames on top of each other and shows through where they are clear', () => {
    const film = decodeGif(gif(3, 2, { w: 3, h: 2, px: [0, 0, 0, 0, 0, 0] }, { w: 3, h: 1, px: [1, 3, 1], clear: 3, dispose: 1 }, { x: 2, y: 1, w: 1, h: 1, px: [2] }));
    expect(read(film)).toEqual(['rrr rrr', 'grg rrr', 'grg rrb']);
  });

  it('takes a frame away again the way it asks for', () => {
    const film = decodeGif(
      gif(
        3,
        1,
        { w: 3, h: 1, px: [0, 0, 0], dispose: 1 },
        // Gone afterwards, together with what was below it.
        { w: 1, h: 1, px: [1], dispose: 2 },
        // Gone afterwards, and what was below it is back.
        { x: 1, w: 2, h: 1, px: [2, 2], dispose: 3 },
        { x: 2, w: 1, h: 1, px: [3], dispose: 1 },
      ),
    );
    expect(read(film)).toEqual(['rrr', 'grr', '.bb', '.rw']);
  });

  it('starts from nothing when the first frame asks for what was before it', () => {
    expect(read(decodeGif(gif(2, 1, { w: 2, h: 1, px: [0, 0], dispose: 3 }, { w: 1, h: 1, px: [1] })))).toEqual(['rr', 'g.']);
  });

  it('sorts woven rows', () => {
    // Rows 0 and 8, then 4, then 2 and 6, then all odd ones.
    const rows = [0, 1, 2, 3, 3, 0, 1, 2, 0];
    expect(read(decodeGif(gif(1, 9, { w: 1, h: 9, px: rows, woven: true })))).toEqual([['r', 'r', 'w', 'g', 'b', 'b', 'w', 'r', 'g'].join(' ')]);
  });

  it('uses the colours of a single frame, and only for that frame', () => {
    const swapped = [PAINT[1]!, PAINT[0]!, PAINT[2]!, PAINT[3]!];
    expect(read(decodeGif(gif(2, 1, { w: 2, h: 1, px: [0, 1], table: swapped }, { w: 2, h: 1, px: [0, 1] })))).toEqual(['gr', 'rg']);
  });

  it('cuts off what hangs over the edge', () => {
    expect(read(decodeGif(gif(2, 2, { w: 2, h: 2, px: [0, 0, 0, 0] }, { x: 1, y: 1, w: 3, h: 2, px: [1, 2, 2, 3, 3, 3] })))).toEqual(['rr rr', 'rr rg']);
  });

  it('gives frames without a time of their own a tenth of a second, like browsers do', () => {
    const one = { w: 1, h: 1, px: [0] };
    expect(decodeGif(gif(1, 1, { ...one, delay: 0 }, { ...one, delay: 1 }, { ...one, delay: 2 }, { ...one, delay: 150 }))?.delays).toEqual([100, 100, 20, 1500]);
  });

  it('thins out a film that is too long and keeps its length', () => {
    const film = decodeGif(gif(1, 1, ...Array.from({ length: 450 }, (__, i): Part => ({ w: 1, h: 1, px: [i % 4], delay: 4 }))))!;
    expect(film.frames.length).toBeLessThanOrEqual(200);
    expect(film.frames).toHaveLength(film.delays.length);
    expect(film.delays.reduce((a, b) => a + b)).toBe(450 * 40);
  });

  it('refuses what would fill the memory', () => {
    const px = [0];
    expect(decodeGif(gif(1601, 10, { w: 1, h: 1, px }))).toBeNull();
    expect(decodeGif(gif(65535, 65535, { w: 1, h: 1, px }))).toBeNull();
    expect(decodeGif(gif(10, 10, { w: 65535, h: 65535, px }))).toBeNull();
    // Large frames that cost nothing to write down.
    const wide: Part = { w: 1600, h: 1600, px };
    const film = decodeGif(gif(1600, 1600, ...Array.from({ length: 30 }, () => wide)));
    expect((film?.frames.length ?? 0) * 1600 * 1600 * 4).toBeLessThanOrEqual(256e6);
  });

  it('says no to everything that is not a whole GIF', () => {
    const whole = gif(3, 2, { w: 3, h: 2, px: [0, 1, 2, 3, 0, 1], clear: 3 }, { x: 1, w: 2, h: 2, px: [0, 1, 2, 3], dispose: 2 });
    expect(decodeGif(whole)).not.toBeNull();
    for (let n = 0; n < whole.length; n++) expect(decodeGif(whole.slice(0, n)), `${n} bytes`).toBeNull();
    expect(decodeGif(new Uint8Array([...head(3, 2), 0x3b]))).toBeNull();
    expect(decodeGif(new TextEncoder().encode('<svg onload="alert(1)"/>'))).toBeNull();
  });

  it('survives any bytes at all', () => {
    let seed = 7;
    const dice = (n: number): number => (seed = (seed * 48271) % 2147483647) % n;
    const whole = gif(3, 2, { w: 3, h: 2, px: [0, 1, 2, 3, 0, 1], clear: 3 }, { x: 1, w: 2, h: 2, px: [0, 1, 2, 3], dispose: 2, woven: true });
    for (let i = 0; i < 4000; i++) {
      expect(decodeGif(Uint8Array.from({ length: dice(200) }, () => dice(256)))).toBeNull();
      const bent = whole.slice();
      for (let k = 0; k <= dice(4); k++) bent[dice(bent.length)] = dice(256);
      const film = decodeGif(bent);
      for (const f of film?.frames ?? []) expect(f).toHaveLength(film!.w * film!.h * 4);
      decodeGif(new Uint8Array([...head(20, 20), ...Array.from({ length: 80 }, () => dice(256)), 0, 0x3b]));
    }
  });
});

/* ---------------------------------------------------------------- films made up for the encoder */

type Rgba = readonly [number, number, number, number?];
const film = (w: number, h: number, n: number, colour: (x: number, y: number, i: number) => Rgba, delays = Array<number>(n).fill(80)): GifMovie => ({
  w,
  h,
  delays,
  frames: Array.from({ length: n }, (__, i) => {
    const f = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) f.set([...colour(x, y, i).slice(0, 3), colour(x, y, i)[3] ?? 255] as number[], (y * w + x) * 4);
    return f;
  }),
});
const back = (m: GifMovie): GifMovie => {
  const found = decodeGif(encodeGif(m));
  expect(found).not.toBeNull();
  return found!;
};
const same = (m: GifMovie): void => {
  const b = back(m);
  expect([b.w, b.h, b.frames.length]).toEqual([m.w, m.h, m.frames.length]);
  m.frames.forEach((f, i) => expect(Buffer.compare(Buffer.from(b.frames[i]!), Buffer.from(f)), `frame ${i}`).toBe(0));
  expect(b.delays).toEqual(m.delays);
};

describe('writing a GIF', () => {
  it('brings back flat colours exactly', () => {
    // A ball on a striped floor.
    same(film(64, 40, 6, (x, y, i) => ((x - 10 - i * 8) ** 2 + (y - 18) ** 2 < 80 ? [229, 35, 43] : y > 28 ? (x >> 3) % 2 ? [252, 203, 18] : [20, 16, 20] : [255, 247, 232])));
  });

  it('brings back every colour as long as there are no more than 256', () => {
    const many = (n: number) => film(80, 60, 3, (x, y, i) => {
      const k = (x * 7 + y * 13 + i * 31) % n;
      return [k, (k * 37) % 256, 255 - k];
    });
    same(many(2));
    same(many(255));
    same(many(256));
  });

  it('survives noise that fills the table of codes again and again', () => {
    let seed = 3;
    same(film(150, 110, 2, () => {
      const k = (seed = (seed * 48271) % 2147483647) % 200;
      return [k, 255 - k, k >> 1];
    }));
  });

  it('keeps holes, also where something was before', () => {
    same(film(30, 20, 4, (x, y, i) => ((x - 6 - i * 5) ** 2 + (y - 10) ** 2 < 25 ? [26, 102, 238] : [0, 0, 0, 0])));
  });

  it('is content with the smallest films', () => {
    same(film(1, 1, 1, () => [1, 2, 3], [100]));
    same(film(3, 1, 3, () => [9, 9, 9]));
    expect(decodeGif(encodeGif({ w: 4, h: 4, frames: [], delays: [] }))).toBeNull();
  });

  it('writes nothing for what does not move', () => {
    const noise = (x: number, y: number): Rgba => [(x * 83 + y * 41) % 256, (x * 29) % 256, (y * 57) % 256];
    const one = encodeGif(film(120, 90, 1, noise)).length;
    expect(encodeGif(film(120, 90, 20, noise)).length).toBeLessThan(one + 20 * 40);
  });

  it('runs for ever and as long as it was meant to, although GIF only counts hundredths of a second', () => {
    const m = film(8, 8, 15, (x, __, i) => (x === i % 8 ? [255, 0, 0] : [0, 0, 0]), Array<number>(15).fill(1000 / 15));
    const bytes = encodeGif(m);
    expect(decodeGif(bytes)!.delays.reduce((a, b) => a + b)).toBe(1000);
    expect(String.fromCharCode(...bytes.slice(0, 200))).toContain('NETSCAPE2.0\x03\x01\x00\x00\x00');
  });

  describe('with more colours than fit', () => {
    // A soft sky, a flat sign on it and a sun that crosses both.
    const sky = film(160, 120, 5, (x, y, i) => {
      if ((x - 20 - i * 25) ** 2 + (y - 60) ** 2 < 150) return [255, 200 + ((x + y) % 40), 60];
      if (y > 95) return [20, 16, 20];
      return [40 + y, 90 + ((x * 100) / 160), 230 - y];
    });
    const got = back(sky);
    const at = (m: GifMovie, i: number, x: number, y: number): number[] => [...m.frames[i]!.subarray((y * 160 + x) * 4, (y * 160 + x) * 4 + 3)];

    it('leaves large flat areas flat and true', () => {
      for (let x = 0; x < 160; x += 7) expect(at(got, 2, x, 110)).toEqual([20, 16, 20]);
    });

    it('mixes the rest so that small areas have the right colour', () => {
      for (const [x0, y0] of [[4, 4], [60, 20], [120, 70], [148, 84]] as const) {
        for (const c of [0, 1, 2]) {
          let [a, b] = [0, 0];
          for (let y = y0; y < y0 + 8; y++) for (let x = x0; x < x0 + 8; x++) [a, b] = [a + at(sky, 0, x, y)[c]!, b + at(got, 0, x, y)[c]!];
          expect(Math.abs(a - b) / 64, `${x0} ${y0}`).toBeLessThan(2.5);
        }
      }
    });

    it('never flickers where nothing changes', () => {
      for (let y = 0; y < 40; y++) for (let x = 0; x < 160; x++) expect(at(got, 4, x, y)).toEqual(at(got, 0, x, y));
    });

    it('takes the same way whether it works aside or not', async () => {
      const heard: number[] = [];
      expect(await encodeGifAsync(sky, (k) => heard.push(k))).toEqual(encodeGif(sky));
      expect(heard.length).toBeGreaterThan(3);
      expect([...heard].sort((a, b) => a - b)).toEqual(heard);
      expect(heard.at(-1)).toBe(1);
    });
  });
});
