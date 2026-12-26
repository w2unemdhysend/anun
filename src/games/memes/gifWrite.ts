import type { GifMovie } from './gif';
import { Palette } from './gifColours';

/** A file that grows. */
class Bytes {
  private data = new Uint8Array(1 << 16);
  private n = 0;

  put(...bytes: number[]): void {
    for (const b of bytes) {
      if (this.n === this.data.length) {
        const more = new Uint8Array(this.n * 2);
        more.set(this.data);
        this.data = more;
      }
      this.data[this.n++] = b;
    }
  }
  word(v: number): void {
    this.put(v & 255, (v >> 8) & 255);
  }
  text(s: string): void {
    this.put(...[...s].map((c) => c.charCodeAt(0)));
  }
  done(): Uint8Array {
    return this.data.slice(0, this.n);
  }
}

/** Part of a picture that has to be drawn. */
interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What differs from the picture on screen. A single point where nothing does: every frame needs something to show. */
function changed(now: Uint8Array, shown: Uint8Array | null, w: number, h: number): Rect {
  if (!shown) return { x: 0, y: 0, w, h };
  let [left, right, top, low] = [w, -1, h, -1];
  for (let y = 0, p = 0; y < h; y++)
    for (let x = 0; x < w; x++, p++)
      if (now[p] !== shown[p]) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        low = y;
      }
  return right < 0 ? { x: 0, y: 0, w: 1, h: 1 } : { x: left, y: top, w: right - left + 1, h: low - top + 1 };
}

/** The words of the packing by the shorter word and the next pixel. The time of writing tells old entries from new ones, so nothing is ever wiped. */
const words = new Uint32Array(1 << 20);
let age = 0;

/** Packs a part of a picture. Where it is the same as on screen, a hole does as well: whichever is longer in the table is taken. */
function pack(out: Bytes, now: Uint8Array, shown: Uint8Array | null, { x, y, w, h }: Rect, width: number, bits: number, hole: number): void {
  const clear = 1 << bits;
  const block = new Uint8Array(255);
  let [filled, held, have] = [0, 0, 0];
  let [size, next, word] = [bits + 1, clear + 2, -1];
  const flush = (): void => {
    if (filled) out.put(filled, ...block.subarray(0, filled));
    filled = 0;
  };
  const write = (code: number): void => {
    held |= code << have;
    have += size;
    while (have >= 8) {
      block[filled++] = held & 255;
      if (filled === 255) flush();
      held >>>= 8;
      have -= 8;
    }
  };
  const empty = (): void => {
    write(clear);
    [size, next] = [bits + 1, clear + 2];
    if (++age === 1 << 20) {
      words.fill(0);
      age = 1;
    }
  };
  const find = (pixel: number): number => {
    const v = words[(word << 8) | pixel]!;
    return v >>> 12 === age ? v & 4095 : 0;
  };
  out.put(bits);
  empty();
  for (let row = y; row < y + h; row++)
    for (let p = row * width + x, end = p + w; p < end; p++) {
      const colour = now[p]!;
      const same = hole >= 0 && !!shown && shown[p] === colour;
      const pixel = same ? hole : colour;
      if (word < 0) {
        word = pixel;
        continue;
      }
      const longer = find(pixel) || (same ? find(colour) : 0);
      if (longer) {
        word = longer;
        continue;
      }
      write(word);
      if (next === 4096) empty();
      else {
        words[(word << 8) | pixel] = (age << 12) | next;
        if (next++ === 1 << size) size++;
      }
      word = pixel;
    }
  write(word);
  write(clear + 1);
  if (have) block[filled++] = held & 255;
  flush();
  out.put(0);
}

/** Writes a film as a GIF, one step at a time: it hands out how far it is, 0..1, and in the end the file. Nothing at all for a film without pictures. */
export function* filming({ w, h, frames, delays }: GifMovie): Generator<number, Uint8Array> {
  const n = frames.length;
  if (!n) return new Uint8Array();
  const pictures = frames.map((f) => (f.byteOffset % 4 ? new Uint32Array(f.slice().buffer) : new Uint32Array(f.buffer, f.byteOffset, w * h)));
  const palette = new Palette();
  for (let i = 0; i < n; i++) {
    palette.look(pictures[i]!, pictures[i - 1] ?? null);
    yield ((i + 1) / n) * 0.25;
  }
  const { colours, hole, paint } = palette.choose();
  yield 0.4;
  const bits = Math.max(2, Math.ceil(Math.log2(colours.length + Number(hole >= 0))));

  const out = new Bytes();
  out.text('GIF89a');
  out.word(w);
  out.word(h);
  out.put(0xf0 | (bits - 1), 0, 0);
  for (let i = 0; i < 1 << bits; i++) {
    const c = colours[i] ?? 0;
    out.put(c & 255, (c >> 8) & 255, (c >> 16) & 255);
  }
  if (n > 1) {
    out.put(0x21, 0xff, 11);
    out.text('NETSCAPE2.0');
    // Again and again, without end.
    out.put(3, 1, 0, 0, 0);
  }

  let now = paint(pictures[0]!, null, null, w);
  let shown: Uint8Array | null = null;
  let [time, told] = [0, 0];
  for (let i = 0; i < n; i++) {
    const next = i + 1 < n ? paint(pictures[i + 1]!, pictures[i]!, now, w) : null;
    // Nothing can be drawn that takes a colour away again. When the next picture needs that, all of this one goes first.
    const wipe = palette.holes && (!next || next.some((v, p) => v === hole && now[p] !== hole));
    time += delays[i] ?? 100;
    // Hundredths are rounded along the whole film, so the loop is as long as it should be. Browsers slow down whatever is quicker than two of them.
    const wait = Math.max(2, Math.min(65535, Math.round(time / 10) - told));
    told += wait;
    out.put(0x21, 0xf9, 4, (wipe ? 8 : 4) | Number(hole >= 0));
    out.word(wait);
    out.put(Math.max(0, hole), 0);
    const rect: Rect = wipe ? { x: 0, y: 0, w, h } : changed(now, shown, w, h);
    out.put(0x2c);
    for (const v of [rect.x, rect.y, rect.w, rect.h]) out.word(v);
    out.put(0);
    pack(out, now, shown, rect, w, bits, hole);
    shown = wipe ? new Uint8Array(now.length).fill(hole) : now;
    if (next) now = next;
    yield 0.4 + (0.6 * (i + 1)) / n;
  }
  out.put(0x3b);
  return out.done();
}
