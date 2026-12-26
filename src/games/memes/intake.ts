import { decodeGif } from './gif';
import { columnsOf, pickFrames } from './sheet';

/**
 * Turns a player's file into the picture of a template. Everything is painted anew in a bearable size, so nothing of the
 * file itself is left: no place where a photo was taken, no name of a camera, no hidden bytes.
 */

/** The longer side in pixels, and how long the data URL may be. */
export const STILL = { side: 960, chars: 90_000 } as const;
export const MOVING = { side: 400, chars: 260_000, frames: 36 } as const;
/** So much of a film is taken. */
const FILM_MS = 4000;
const FILM_FPS = 12;
/** The longer side of a template in its own units, the same as for the pictures of the game. */
const UNITS = 640;
/** Narrower than this, and there is no room for words. */
const NARROWEST = 1 / 10;
/** Two sides of a lossy picture meet on these blocks: a frame that ends with one does not shine into the next. */
const BLOCK = 16;
/** Files above this are not even opened. */
const MAX_BYTES = { picture: 40e6, film: 600e6 } as const;
/** A film with more pictures than this is only looked at up to here. */
const MOST_FRAMES = 900;
/** Pictures with holes get paper behind them. */
const BACKING = '#ffffff';

export interface Taken {
  data: string;
  w: number;
  h: number;
  frames?: number;
  ms?: number;
}
export const FAULTS = ['unreadable', 'narrow', 'large', 'heavy'] as const;
/** unreadable: this browser cannot. narrow: nobody could write on it. large: a file that is too big to open. heavy: it does not get small enough. */
export type Fault = (typeof FAULTS)[number];

interface Size {
  w: number;
  h: number;
}

/* ------------------------------------------------------------ numbers */

/** The size at which the longer side is at most `side`. Nothing is enlarged. */
export function fitInto(w: number, h: number, side: number): Size {
  const k = Math.min(1, side / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

/** The size of a template that has the shape of this picture. null for a strip that nobody could write on. */
export function unitsOf(w: number, h: number): Size | null {
  if (!(w > 0 && h > 0) || Math.min(w, h) / Math.max(w, h) < NARROWEST) return null;
  const k = UNITS / Math.max(w, h);
  return { w: Math.round(w * k), h: Math.round(h * k) };
}

/** How the frames of a moving picture lie on their sheet, and how large each one is. */
export function planSheet(w: number, h: number, frames: number, side: number, scale = 1): Size & { cols: number; rows: number } {
  const fit = fitInto(w, h, side * scale);
  const cols = columnsOf(frames);
  const whole = (v: number): number => Math.ceil(v / BLOCK) * BLOCK;
  return { cols, rows: Math.ceil(frames / cols), w: whole(fit.w), h: whole(fit.h) };
}

const QUALITIES = [0.86, 0.72, 0.55, 0.4];
const SCALES = [1, 0.84, 0.7, 0.58, 0.48, 0.4, 0.32];

/** The best version that is not longer than `max`: a lower quality first, then a smaller picture. */
export async function shrink(encode: (scale: number, quality: number) => Promise<string | null>, max: number): Promise<string | null> {
  for (const scale of SCALES) {
    for (const q of QUALITIES) {
      const data = await encode(scale, q);
      if (!data) return null;
      if (data.length <= max) return data;
      // The lowest quality saves about half. No need to try it on something that is far away.
      if (data.length > max * 2.2) break;
    }
  }
  return null;
}

/** What a file is by its first bytes. Names and types often lie: a "GIF" from a chat is usually a film. */
export function sniff(b: Uint8Array, type = ''): { kind: 'still' | 'gif' | 'moving' | 'film'; type: string } {
  const word = (at: number, n = 4): string => String.fromCharCode(...b.subarray(at, at + n));
  const long = (at: number): number => ((b[at] ?? 0) << 24) | ((b[at + 1] ?? 0) << 16) | ((b[at + 2] ?? 0) << 8) | (b[at + 3] ?? 0);
  if (word(0) === 'GIF8') return { kind: 'gif', type: 'image/gif' };
  if (word(0) === 'RIFF' && word(8) === 'WEBP') return { kind: word(12) === 'VP8X' && (b[20] ?? 0) & 2 ? 'moving' : 'still', type: 'image/webp' };
  if (word(1, 3) === 'PNG') {
    // The mark of a moving one stands before the first picture.
    for (let at = 8; at < b.length && word(at + 4) !== 'IDAT'; ) {
      if (word(at + 4) === 'acTL') return { kind: 'moving', type: 'image/png' };
      const size = long(at);
      if (size < 0) break;
      at += size + 12;
    }
    return { kind: 'still', type: 'image/png' };
  }
  if (word(4) === 'ftyp') {
    if (word(8) === 'avis') return { kind: 'moving', type: 'image/avif' };
    return /^(avif|heic|heix|heim|heis|mif1|msf1)$/.test(word(8)) ? { kind: 'still', type } : { kind: 'film', type };
  }
  if (long(0) === 0x1a45dfa3 || type.startsWith('video/')) return { kind: 'film', type };
  return { kind: 'still', type };
}

/* ------------------------------------------------------------ pictures */

type Canvas = [HTMLCanvasElement, CanvasRenderingContext2D];
function canvas(w: number, h: number): Canvas {
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  const g = c.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  return [c, g];
}

/** A copy in another size. Some browsers skip pixels when they shrink a lot at once, so it is halved step by step. */
function resized(src: CanvasImageSource, from: Size, to: Size, backing = BACKING): HTMLCanvasElement {
  let [w, h] = [from.w, from.h];
  let now: CanvasImageSource = src;
  while (w > to.w * 2 && h > to.h * 2) {
    const [half, g] = canvas(Math.ceil(w / 2), Math.ceil(h / 2));
    g.drawImage(now, 0, 0, w, h, 0, 0, half.width, half.height);
    [w, h, now] = [half.width, half.height, half];
  }
  const [out, g] = canvas(to.w, to.h);
  g.fillStyle = backing;
  g.fillRect(0, 0, to.w, to.h);
  g.drawImage(now, 0, 0, w, h, 0, 0, to.w, to.h);
  return out;
}

let format = '';
/** The canvas as a data URL. WebP where the browser can write it, JPEG elsewhere. */
async function encoded(c: HTMLCanvasElement, quality: number): Promise<string | null> {
  const blobOf = (type: string): Promise<Blob | null> => new Promise((done) => c.toBlob(done, type, quality));
  let blob = await blobOf(format || 'image/webp');
  // Browsers without a WebP encoder silently answer with a PNG.
  if (blob && !format) {
    format = blob.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
    if (blob.type !== format) blob = await blobOf(format);
  }
  if (!blob) return null;
  return new Promise((done) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result));
    reader.onerror = () => done(null);
    reader.readAsDataURL(blob);
  });
}

/** The file as a picture that stands upright, whichever way the phone was held. */
async function open(file: Blob): Promise<(Size & { src: CanvasImageSource; close(): void }) | null> {
  try {
    const src = await createImageBitmap(file, { imageOrientation: 'from-image' });
    return { src, w: src.width, h: src.height, close: () => src.close() };
  } catch {
    // Some formats are only read by <img>.
    const url = URL.createObjectURL(file);
    try {
      const src = new Image();
      src.src = url;
      await src.decode();
      return { src, w: src.naturalWidth, h: src.naturalHeight, close: () => {} };
    } catch {
      return null;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

async function takeStill(file: Blob): Promise<Taken | Fault> {
  const pic = await open(file);
  if (!pic) return 'unreadable';
  const units = unitsOf(pic.w, pic.h);
  if (!units) return pic.w && pic.h ? 'narrow' : 'unreadable';
  const full = resized(pic.src, pic, fitInto(pic.w, pic.h, STILL.side));
  pic.close();
  const data = await shrink((scale, q) => encoded(scale === 1 ? full : resized(full, { w: full.width, h: full.height }, fitInto(full.width, full.height, STILL.side * scale)), q), STILL.chars);
  return data ? { data, ...units } : 'heavy';
}

/* ------------------------------------------------------------ moving pictures */

/** Puts frames on a sheet that is small enough. All of them have the size of the first plan. */
async function sheeted(shots: HTMLCanvasElement[], of: Size, ms: number, progress: (k: number) => void): Promise<Taken | Fault> {
  const units = unitsOf(of.w, of.h);
  if (!units) return 'narrow';
  let [last, lastScale] = [null as HTMLCanvasElement | null, 0];
  let step = 0;
  const data = await shrink((scale, q) => {
    if (!last || lastScale !== scale) {
      const p = planSheet(of.w, of.h, shots.length, MOVING.side, scale);
      const [c, g] = canvas(p.w * p.cols, p.h * p.rows);
      shots.forEach((s, i) => g.drawImage(s, (i % p.cols) * p.w, Math.floor(i / p.cols) * p.h, p.w, p.h));
      [last, lastScale] = [c, scale];
    }
    progress(Math.min(0.98, 0.7 + ++step * 0.05));
    return encoded(last, q);
  }, MOVING.chars);
  return data ? { data, ...units, frames: shots.length, ms } : 'heavy';
}

/** A frame as large as it is going to be on the sheet. */
const shotOf = (src: CanvasImageSource, of: Size): HTMLCanvasElement => {
  const { w, h } = planSheet(of.w, of.h, 1, MOVING.side);
  return resized(src, of, { w, h });
};

/** A moving picture through the browser's own decoder. null where it has none for this format. */
async function takeDecoded(file: Blob, type: string, progress: (k: number) => void): Promise<Taken | Fault | null> {
  if (typeof ImageDecoder === 'undefined' || !(await ImageDecoder.isTypeSupported(type).catch(() => false))) return null;
  const decoder = new ImageDecoder({ data: await file.arrayBuffer(), type });
  try {
    await decoder.tracks.ready;
    await decoder.completed;
    const n = Math.min(MOST_FRAMES, decoder.tracks.selectedTrack?.frameCount ?? 0);
    if (n < 2) return null;
    const delays: number[] = [];
    for (let i = 0; i < n; i++) {
      // A file that was cut off is good for as long as it goes.
      const got = await decoder.decode({ frameIndex: i }).catch(() => null);
      if (!got) break;
      delays.push((got.image.duration ?? 0) / 1000);
      got.image.close();
      progress((i / n) * 0.35);
    }
    if (delays.length < 2) return null;
    const { at, ms } = pickFrames(delays, MOVING.frames);
    const shots: HTMLCanvasElement[] = [];
    let of: Size = { w: 0, h: 0 };
    for (const [k, i] of at.entries()) {
      if (k && i === at[k - 1]) shots.push(shots[k - 1]!);
      else {
        const { image } = await decoder.decode({ frameIndex: i });
        of = { w: image.displayWidth, h: image.displayHeight };
        if (!unitsOf(of.w, of.h)) return 'narrow';
        shots.push(shotOf(image, of));
        image.close();
      }
      progress(0.35 + (k / at.length) * 0.35);
    }
    return shots.length > 1 ? await sheeted(shots, of, ms, progress) : null;
  } catch {
    return null;
  } finally {
    decoder.close();
  }
}

async function takeGif(file: Blob, progress: (k: number) => void): Promise<Taken | Fault | null> {
  const movie = decodeGif(new Uint8Array(await file.arrayBuffer()));
  // Damaged at its end, or something new: perhaps the browser knows better.
  if (!movie) return takeDecoded(file, 'image/gif', progress);
  if (movie.frames.length < 2) return null;
  if (!unitsOf(movie.w, movie.h)) return 'narrow';
  const { at, ms } = pickFrames(movie.delays, MOVING.frames);
  if (at.length < 2) return null;
  const [c, g] = canvas(movie.w, movie.h);
  const shots: HTMLCanvasElement[] = [];
  for (const [k, i] of at.entries()) {
    if (k && i === at[k - 1]) shots.push(shots[k - 1]!);
    else {
      g.putImageData(new ImageData(new Uint8ClampedArray(movie.frames[i]!), movie.w, movie.h), 0, 0);
      shots.push(shotOf(c, movie));
    }
    progress((k / at.length) * 0.7);
  }
  return sheeted(shots, movie, ms, progress);
}

/** Waits for one event of a film, and gives up on a film that says nothing. In a tab that nobody looks at, films do not go on. */
const when = (film: HTMLVideoElement, type: string, patience = 8000): Promise<boolean> =>
  new Promise((done) => {
    let left = patience / 250;
    const end = (ok: boolean): void => {
      clearInterval(timer);
      film.removeEventListener(type, good);
      film.removeEventListener('error', bad);
      done(ok);
    };
    const [good, bad] = [() => end(true), () => end(false)];
    const timer = setInterval(() => !document.hidden && --left < 0 && bad(), 250);
    film.addEventListener(type, good);
    film.addEventListener('error', bad);
  });

/** The first seconds of a film, seen in a player that nobody sees. */
async function takeFilm(file: Blob, progress: (k: number) => void): Promise<Taken | Fault> {
  const url = URL.createObjectURL(file);
  const film = document.createElement('video');
  [film.muted, film.playsInline, film.preload] = [true, true, 'auto'];
  try {
    const ready = when(film, 'loadeddata', 15_000);
    film.src = url;
    film.load();
    if (!(await ready) || !film.videoWidth) return 'unreadable';
    const of = { w: film.videoWidth, h: film.videoHeight };
    if (!unitsOf(of.w, of.h)) return 'narrow';
    // A film from a camera in the browser does not know how long it is until somebody has been at its end.
    if (!Number.isFinite(film.duration)) {
      const there = when(film, 'seeked');
      film.currentTime = 1e7;
      await there;
    }
    const ms = Math.min(FILM_MS, (Number.isFinite(film.duration) ? film.duration : FILM_MS / 1000) * 1000);
    const n = Math.min(MOVING.frames, Math.max(1, Math.round((ms / 1000) * FILM_FPS)));
    const shots: HTMLCanvasElement[] = [];
    for (let i = 0; i < n; i++) {
      const there = when(film, 'seeked');
      film.currentTime = ((i + 0.5) * ms) / n / 1000;
      if (!(await there)) return 'unreadable';
      shots.push(shotOf(film, of));
      progress((i / n) * 0.7);
    }
    if (n > 1) return sheeted(shots, of, Math.max(100, Math.round(ms)), progress);
    const still = await new Promise<Blob | null>((done) => shots[0]!.toBlob(done));
    return still ? takeStill(still) : 'unreadable';
  } finally {
    film.removeAttribute('src');
    film.load();
    URL.revokeObjectURL(url);
  }
}

/** The one way in for a picture, a GIF or a film. `progress` hears 0..1. */
export async function takeFile(file: Blob, progress: (k: number) => void = () => {}): Promise<Taken | Fault> {
  try {
    const { kind, type } = sniff(new Uint8Array(await file.slice(0, 65_536).arrayBuffer()), file.type);
    if (file.size > (kind === 'film' ? MAX_BYTES.film : MAX_BYTES.picture)) return 'large';
    if (kind === 'film') return await takeFilm(file, progress);
    // Whatever does not move after all, or cannot be read as a film here, is a picture.
    const moving = kind === 'gif' ? await takeGif(file, progress) : kind === 'moving' ? await takeDecoded(file, type, progress) : null;
    return moving ?? (await takeStill(file));
  } catch {
    return 'unreadable';
  }
}
