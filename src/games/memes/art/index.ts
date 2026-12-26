import { files } from '../../../app/files';
import { TEMPLATES, type Template } from '../catalog';
import { decodeGif } from '../gif';
import type { OwnTemplate } from '../meme';
import type { Draw } from '../paint';
import { columnsOf, pickFrames } from '../sheet';
import { film } from './film';
import { peeksOf, sourcesOf } from './sources';

type Size = Pick<OwnTemplate, 'w' | 'h'>;
type Sheet = CanvasImageSource & { width: number; height: number };

/** One address after another gets this long. */
const PATIENCE = 15_000;
/** So many moving pictures are kept ready: a round of twelve, and a few more. */
const MOST_MOVING = 16;
/** Whoever was painted this short a while ago is still on screen. */
const FRESH = 3000;

const drawings = new Map<string, Draw>();
const peeks = new Map<string, Draw>();
const jobs = new Map<string, Promise<Draw | null>>();
/** Moving pictures take a lot of memory. The ones that nobody has looked at for the longest time go first. */
const moving = new Map<string, { seen: number; free: () => void }>();

function makeRoom(): void {
  const now = performance.now();
  const old = [...moving].sort(([, a], [, b]) => a.seen - b.seen);
  for (const [id, it] of old.slice(0, Math.max(0, moving.size - MOST_MOVING))) {
    if (now - it.seen < FRESH) return;
    moving.delete(id);
    drawings.delete(id);
    it.free();
  }
}

/** Keeps a moving picture, and notes when it is looked at. */
function keep(id: string, draw: Draw, free = (): void => {}): Draw {
  const it = { seen: performance.now(), free };
  moving.set(id, it);
  makeRoom();
  const noted: Draw = (g, t) => {
    it.seen = performance.now();
    // It was given back, and somebody still paints it.
    if (!moving.has(id)) moving.set(id, it);
    draw(g, t);
  };
  return Object.assign(noted, draw.film && { film: draw.film });
}

/** The first address that answers. */
async function first<T>(urls: readonly string[], get: (url: string, signal: AbortSignal) => Promise<T>): Promise<T> {
  let fault: unknown;
  for (const url of urls) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), PATIENCE);
    try {
      return await get(url, stop.signal);
    } catch (e) {
      fault = e;
    } finally {
      clearTimeout(timer);
    }
  }
  throw fault;
}

const picture = (url: string, signal: AbortSignal): Promise<HTMLImageElement> =>
  new Promise((done, fail) => {
    const img = new Image();
    // Without it a finished meme could not be saved as a file.
    img.crossOrigin = 'anonymous';
    img.onload = () => done(img);
    img.onerror = () => fail(new Error(url));
    signal.addEventListener('abort', () => {
      fail(new Error(`no answer: ${url}`));
      img.src = '';
    });
    img.src = url;
  });

/** A sheet of frames, or a single picture. */
function fromSheet(img: Sheet, { w, h }: Size, frames = 1): Draw {
  const cols = columnsOf(frames);
  const [fw, fh] = [img.width / cols, img.height / Math.ceil(frames / cols)];
  return (g, t) => {
    const i = Math.min(frames - 1, Math.floor(t * frames));
    g.drawImage(img, (i % cols) * fw, Math.floor(i / cols) * fh, fw, fh, 0, 0, w, h);
  };
}

/** A small picture may have another shape. Its middle is shown. */
function fromPeek(img: HTMLImageElement, { w, h }: Size): Draw {
  const k = Math.min(img.width / w, img.height / h);
  const [sw, sh] = [w * k, h * k];
  return (g) => g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, w, h);
}

async function gif(t: Template): Promise<Draw> {
  const bytes = await first(sourcesOf(t.src), async (url, signal) => {
    const answer = await fetch(url, { signal });
    if (!answer.ok) throw new Error(`${answer.status} ${url}`);
    return new Uint8Array(await answer.arrayBuffer());
  });
  const movie = decodeGif(bytes);
  if (!movie) throw new Error(`not a GIF: ${t.src}`);
  const { at } = pickFrames(movie.delays, t.frames ?? 1);
  const cols = columnsOf(at.length);
  const sheet = document.createElement('canvas');
  [sheet.width, sheet.height] = [movie.w * cols, movie.h * Math.ceil(at.length / cols)];
  const g = sheet.getContext('2d')!;
  at.forEach((i, k) => g.putImageData(new ImageData(movie.frames[i] as Uint8ClampedArray<ArrayBuffer>, movie.w, movie.h), (k % cols) * movie.w, Math.floor(k / cols) * movie.h));
  // Whoever still holds it may go on painting: only the memory of the sheet is given back.
  return keep(t.id, fromSheet(sheet, t, at.length));
}

async function famous(t: Template): Promise<Draw> {
  if (t.src.endsWith('.gif')) return gif(t);
  if (!t.src.endsWith('.mp4')) return fromSheet(await first(sourcesOf(t.src), picture), t);
  const { draw, free } = await film(sourcesOf(t.src)[0]!, t, PATIENCE);
  return keep(t.id, draw, free);
}

/** A picture that a player has added. It comes from this browser or from the host of the room. */
async function own(info: OwnTemplate): Promise<Draw | null> {
  const data = await files.get(info.id);
  if (!data) return null;
  const img = new Image();
  img.src = data;
  await img.decode();
  return fromSheet(img, info, info.frames);
}

/** A drawing that is already here. `small`: a little one that stands still will do. */
export const drawingNow = (id: string, small = false): Draw | null => (small ? (peeks.get(id) ?? drawings.get(id)) : drawings.get(id)) ?? null;

/** Gets a drawing once, however many ask for it. */
function once(key: string, id: string, into: Map<string, Draw>, get: () => Promise<Draw | null>): Promise<Draw | null> {
  const known = into.get(id);
  if (known) return Promise.resolve(known);
  let job = jobs.get(key);
  if (!job) {
    job = get()
      .then((draw) => {
        if (draw) into.set(id, draw);
        return draw;
      })
      .finally(() => jobs.delete(key));
    jobs.set(key, job);
  }
  return job;
}

/** How to draw a template. null when its picture cannot be found any more. */
export function drawingOf(info: OwnTemplate): Promise<Draw | null> {
  const t = TEMPLATES[info.id];
  return once(info.id, info.id, drawings, () => (t ? famous(t) : own(info)));
}

/** The same for a list: small, quick to fetch, and without a film for every tile. */
export function peekOf(info: OwnTemplate): Promise<Draw | null> {
  const t = TEMPLATES[info.id];
  if (!t) return drawingOf(info);
  return once(`${info.id}/peek`, info.id, peeks, async () => fromPeek(await first(peeksOf(t), picture), t));
}
