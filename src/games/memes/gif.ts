import { filming } from './gifWrite';

/** Reads and writes GIF files without any library. */

export interface GifMovie {
  w: number;
  h: number;
  /** Whole pictures, w * h * 4 bytes of RGBA each. */
  frames: Uint8ClampedArray[];
  /** How long each one stays, in ms. */
  delays: number[];
}

/* Files come from strangers. Nothing larger than this is unpacked. */
const MAX_SIDE = 1600;
const MAX_FRAMES = 200;
/** All frames of a film together, in pixels: 200 MB. */
const MAX_FILM = 50e6;
/** Frames in the file, and pixels to draw for all of them. More than that is there to keep a browser busy. */
const MAX_READ = 4000;
const MAX_WORK = MAX_SIDE * MAX_SIDE * MAX_FRAMES;

/** Where a frame lies in the file, and how it is meant. */
interface Part {
  x: number;
  y: number;
  w: number;
  h: number;
  woven: boolean;
  /** Its colours: where they begin and how many there are. */
  table: number;
  colours: number;
  data: number;
  delay: number;
  dispose: number;
  /** The colour that stands for a hole. */
  clear: number;
}

/** The order of everything in the file. null when it does not reach the end. */
function contents(b: Uint8Array): { w: number; h: number; parts: Part[] } | null {
  const word = (i: number): number => b[i]! | (b[i + 1]! << 8);
  if (b.length < 14 || !/^GIF8[79]a$/.test(String.fromCharCode(...b.subarray(0, 6)))) return null;
  let [w, h] = [word(6), word(8)];
  const shared = b[10]! & 0x80 ? 2 << (b[10]! & 7) : 0;
  const parts: Part[] = [];
  let at = 13 + shared * 3;
  let work = 0;
  /** Steps over a chain of blocks. Behind the end of the file every byte is undefined, and the search is over. */
  const skip = (): void => {
    while (b[at]) at += b[at]! + 1;
    at++;
  };
  let next = { delay: 100, dispose: 0, clear: -1 };
  while (at < b.length) {
    const kind = b[at++];
    if (kind === 0x3b) return parts.length ? { w, h, parts } : null;
    if (kind === 0x21) {
      const label = b[at++];
      if (label === 0xf9 && b[at] === 4) {
        const wait = word(at + 2);
        // Whoever writes 0 or 1 means "quickly". Browsers have agreed on a tenth of a second.
        next = { delay: wait < 2 ? 100 : wait * 10, dispose: (b[at + 1]! >> 2) & 7, clear: b[at + 1]! & 1 ? b[at + 4]! : -1 };
      }
      skip();
    } else if (kind === 0x2c) {
      const [x, y, fw, fh] = [word(at), word(at + 2), word(at + 4), word(at + 6)];
      const flags = b[at + 8]!;
      at += 9;
      const own = flags & 0x80 ? 2 << (flags & 7) : 0;
      const table = own ? at : 13;
      at += own * 3;
      const data = at++;
      skip();
      if (at > b.length) return null;
      // Some programs forget to say how large the film is.
      if (!parts.length) [w, h] = [w || x + fw, h || y + fh];
      work += fw * fh;
      if (!w || !h || w > MAX_SIDE || h > MAX_SIDE || fw * fh > MAX_SIDE * MAX_SIDE || work > MAX_WORK || parts.length >= MAX_READ) return null;
      parts.push({ x, y, w: fw, h: fh, woven: !!(flags & 0x40), table, colours: own || shared, data, ...next });
      next = { delay: 100, dispose: 0, clear: -1 };
    } else return null;
  }
  return null;
}

/* The words of the packing: each is a shorter word and one more pixel. */
const before = new Uint16Array(4096);
const last = new Uint8Array(4096);
const pile = new Uint8Array(4097);

/** Unpacks the pixels of a frame. How many there were, or -1 for nonsense. */
function unpack(b: Uint8Array, start: number, out: Uint8Array): number {
  const bits = b[start]!;
  if (bits < 1 || bits > 8) return -1;
  const clear = 1 << bits;
  for (let i = 0; i < clear; i++) last[i] = i;
  let at = start + 1;
  /** Bytes left in this block. */
  let block = b[at++]!;
  let [held, have] = [0, 0];
  let [size, next, old, first] = [bits + 1, clear + 2, -1, 0];
  let n = 0;
  while (n < out.length) {
    while (have < size) {
      if (!block) return n;
      held |= b[at++]! << have;
      have += 8;
      if (!--block) block = b[at++]!;
    }
    const code = held & ((1 << size) - 1);
    held >>>= size;
    have -= size;
    if (code === clear + 1) return n;
    if (code === clear) {
      [size, next, old] = [bits + 1, clear + 2, -1];
      continue;
    }
    if (old < 0) {
      if (code > clear) return -1;
      out[n++] = first = code;
      old = code;
      continue;
    }
    if (code > next || (code === next && next > 4095)) return -1;
    let top = 0;
    let c = code;
    // The word that is only being made right now: the one before it and its own first pixel again.
    if (code === next) {
      pile[top++] = first;
      c = old;
    }
    while (c > clear) {
      pile[top++] = last[c]!;
      c = before[c]!;
    }
    pile[top++] = first = last[c]!;
    if (next < 4096) {
      before[next] = old;
      last[next] = first;
      if (++next === 1 << size && size < 12) size++;
    }
    old = code;
    while (top && n < out.length) out[n++] = pile[--top]!;
  }
  return n;
}

/** Row by row, or every eighth row first and the gaps in three more rounds. */
function* rows(h: number, woven: boolean): Generator<number> {
  for (const [from, step] of woven ? [[0, 8], [4, 8], [2, 4], [1, 2]] : [[0, 1]]) for (let y = from!; y < h; y += step!) yield y;
}

/** null for anything that is not a complete GIF, or too large. Of a very long film every second or third frame is left out. */
export function decodeGif(b: Uint8Array): GifMovie | null {
  const found = contents(b);
  if (!found) return null;
  const { w, h, parts } = found;
  const most = Math.min(parts.length, MAX_FRAMES, Math.floor(MAX_FILM / (w * h)));
  const frames: Uint8ClampedArray[] = [];
  const delays: number[] = [];
  const canvas = new Uint32Array(w * h);
  const bytes = new Uint8Array(canvas.buffer);
  let pixels = new Uint8Array(0);
  for (const [i, p] of parts.entries()) {
    const area = p.w * p.h;
    if (pixels.length < area) pixels = new Uint8Array(area);
    const n = unpack(b, p.data, pixels.subarray(0, area));
    if (n < 0) return null;
    const [right, low] = [Math.min(w, p.x + p.w), Math.min(h, p.y + p.h)];
    /** What the frame covers, row by row. */
    const covered = (fn: (from: number, to: number) => void): void => {
      if (p.x < right) for (let y = p.y; y < low; y++) fn(y * w + p.x, y * w + right);
    };
    // 4 was never agreed on, but old programs write it for 3.
    const under = p.dispose === 3 || p.dispose === 4 ? canvas.slice(p.y * w, Math.max(p.y, low) * w) : null;
    let from = 0;
    for (const row of rows(p.h, p.woven)) {
      if (from >= n) break;
      const y = p.y + row;
      if (y < h)
        for (let x = p.x, k = from; x < right && k < n; x++, k++) {
          const c = pixels[k]!;
          if (c === p.clear || c >= p.colours) continue;
          const at = p.table + c * 3;
          canvas[y * w + x] = 0xff000000 | (b[at + 2]! << 16) | (b[at + 1]! << 8) | b[at]!;
        }
      from += p.w;
    }
    const at = Math.floor((i * most) / parts.length);
    if (at === frames.length) {
      frames.push(new Uint8ClampedArray(bytes.slice().buffer));
      delays.push(0);
    }
    delays[at]! += p.delay;
    if (p.dispose === 2) covered((a, z) => canvas.fill(0, a, z));
    else if (under) covered((a, z) => canvas.set(under.subarray(a - p.y * w, z - p.y * w), a));
  }
  return { w, h, frames, delays };
}

/** The whole file in one go. A long film takes a second or two: where somebody is waiting, use encodeGifAsync. */
export function encodeGif(movie: GifMovie): Uint8Array {
  const work = filming(movie);
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
  }
}

/** Lets the page breathe. Timers would do, but they stand still in a tab nobody looks at. */
export const breathe = (): Promise<void> =>
  new Promise((done) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      done();
    };
    port2.postMessage(0);
  });

export type Told = { k: number } | { file: Uint8Array };

const aside = (movie: GifMovie, progress: (k: number) => void): Promise<Uint8Array> =>
  new Promise((done, fail) => {
    const worker = new Worker(new URL('./gifWorker.ts', import.meta.url), { type: 'module' });
    let given = false;
    worker.onmessage = ({ data }: MessageEvent<Told>) => {
      // Its first word means that it is there. Only then the pictures move over: two copies would be too much for a phone.
      if (!given) {
        given = true;
        return worker.postMessage(movie, [...new Set(movie.frames.map((f) => f.buffer as ArrayBuffer))]);
      }
      if ('k' in data) return progress(data.k);
      worker.terminate();
      done(data.file);
    };
    worker.onerror = (e) => {
      worker.terminate();
      fail(new Error(e.message));
    };
  });

/** Writes the file in a thread of its own, or in small steps where there is none. `progress` hears 0..1. The pictures are given away: the film is of no use afterwards. */
export async function encodeGifAsync(movie: GifMovie, progress: (k: number) => void = () => {}): Promise<Uint8Array> {
  try {
    return await aside(movie, progress);
  } catch {
    const work = filming(movie);
    let since = performance.now();
    for (;;) {
      const { done, value } = work.next();
      if (done) return value;
      progress(value);
      if (performance.now() - since < 12) continue;
      await breathe();
      since = performance.now();
    }
  }
}
