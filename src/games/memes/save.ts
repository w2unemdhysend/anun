import { drawingOf } from './art';
import { TEMPLATES } from './catalog';
import { breathe, encodeGifAsync } from './gif';
import { lettersReady } from './letters';
import { sheetOf, type Meme, type OwnTemplate } from './meme';
import { paintMeme } from './paint';

export type FileKind = 'png' | 'gif' | 'video';

/** Pixels on the longer side. */
const SIDE: Record<FileKind, number> = { png: 1280, gif: 640, video: 1080 };
/** Frames of a GIF: no more of them than this, for films that go on and on. */
const MOST = 60;
/** Films of players have their own pictures, and each should be in the file. */
const MOST_OWN = 100;
/** Shorter videos are taken for broken ones by some messengers. */
const VIDEO_MS = 3000;
const VIDEO_FPS = 30;

/** mp4 opens everywhere, so it comes first. What is in it is named, because some browsers would put in something else. */
const VIDEOS = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.42E028', 'video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
const videoType = (): string | undefined =>
  typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement === 'undefined' || !('captureStream' in HTMLCanvasElement.prototype) ? undefined : VIDEOS.find((t) => MediaRecorder.isTypeSupported(t));

const moves = ({ ms, frames = 2 }: OwnTemplate): boolean => !!ms && frames > 1;

/** The films of Imgflip can be shown everywhere, but no other site may read them: a canvas with one on it gives nothing away. */
const shownOnly = ({ id }: OwnTemplate): boolean => !!TEMPLATES[id]?.src.endsWith('.mp4');

/** What this browser can make of a meme: a moving one can also be a GIF or a video. */
export const kindsFor = (info: OwnTemplate): FileKind[] => (shownOnly(info) ? [] : moves(info) ? ['png', 'gif', ...(videoType() ? (['video'] as const) : [])] : ['png']);

/** The same number for every file of one meme. It says nothing about who made it. */
function numberOf(meme: Meme): string {
  let n = 7;
  for (const c of JSON.stringify(meme)) n = (Math.imul(n, 31) + c.codePointAt(0)!) >>> 0;
  return String(n % 10_000).padStart(4, '0');
}

export function nameOf(meme: Meme, type: string, now = new Date()): string {
  const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((v) => String(v).padStart(2, '0')).join('-');
  return `meme-${date}-${numberOf(meme)}.${/^(?:image|video)\/(\w+)/.exec(type)?.[1] ?? 'png'}`;
}

/** Which moments of the loop a GIF shows, and for how many ms each. */
export function momentsOf({ ms = 1000, frames }: OwnTemplate): { moments: number[]; delays: number[] } {
  let n = Math.min(frames ?? 0, MOST_OWN);
  if (!frames) {
    const [least, most] = [Math.ceil((ms * 12) / 1000), Math.max(1, Math.floor((ms * 16) / 1000))];
    // GIF counts hundredths of a second. Best is a number of frames that shares them out evenly.
    const uneven = (k: number): number => (ms / 10) % k;
    n = most;
    for (let k = most; k >= least; k--) if (!uneven(k)) {
      n = k;
      break;
    }
    n = Math.min(n, MOST);
  }
  // The middle of each picture of a film, so that none is skipped by a rounding.
  const from = frames ? 0.5 : 0;
  return { moments: Array.from({ length: n }, (_, i) => (i + from) / n), delays: Array<number>(n).fill(ms / n) };
}

/** Width and height of a file. `step`: both are multiples of it. */
export function sizeOf(meme: Meme, info: OwnTemplate, side: number, step = 1): [number, number] {
  const { w, h } = sheetOf(meme.sheet, info);
  const k = side / Math.max(w, h) / step;
  return [Math.max(1, Math.round(w * k)) * step, Math.max(1, Math.round(h * k)) * step];
}

/** Gets everything a meme needs, and gives back a brush for its moments. */
async function brush(meme: Meme, info: OwnTemplate, kind: FileKind): Promise<{ canvas: HTMLCanvasElement; paint: (t: number) => CanvasRenderingContext2D }> {
  const [draw] = await Promise.all([drawingOf(info), lettersReady()]);
  if (!draw) throw new Error('the picture is lost');
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = sizeOf(meme, info, SIDE[kind], kind === 'video' ? 2 : 1);
  const g = canvas.getContext('2d', { willReadFrequently: kind === 'gif' })!;
  const sheet = sheetOf(meme.sheet, info);
  // Sizes are rounded. The sheet covers the last row as well, or it would be half transparent.
  const width = Math.max(canvas.width, (canvas.height * sheet.w) / sheet.h);
  const all = kind === 'png';
  const paint = (t: number): CanvasRenderingContext2D => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, canvas.width, canvas.height);
    paintMeme(g, { meme, info, draw, t, width, all });
    return g;
  };
  return { canvas, paint };
}

/** Films that players bring are compressed, and still places in them tremble. Whatever is almost the same as in the frame before becomes the same: no shimmer, and a much smaller file. */
export function steady(now: Uint8ClampedArray, was: Uint8ClampedArray, near = 5): void {
  for (let i = 0; i < now.length; i += 4) {
    if (Math.abs(now[i]! - was[i]!) > near || Math.abs(now[i + 1]! - was[i + 1]!) > near || Math.abs(now[i + 2]! - was[i + 2]!) > near) continue;
    now[i] = was[i]!;
    now[i + 1] = was[i + 1]!;
    now[i + 2] = was[i + 2]!;
  }
}

async function gif(meme: Meme, info: OwnTemplate, progress: (k: number) => void): Promise<Blob> {
  const { canvas, paint } = await brush(meme, info, 'gif');
  const { width: w, height: h } = canvas;
  const { moments, delays } = momentsOf(info);
  const frames: Uint8ClampedArray[] = [];
  for (const t of moments) {
    const { data } = paint(t).getImageData(0, 0, w, h);
    const was = frames.at(-1);
    if (info.frames && was) steady(data, was);
    frames.push(data);
    progress((frames.length / moments.length) * 0.4);
    await breathe();
  }
  const file = await encodeGifAsync({ w, h, frames, delays }, (k) => progress(0.4 + k * 0.6));
  return new Blob([file as Uint8Array<ArrayBuffer>], { type: 'image/gif' });
}

/** Plays whole loops in front of a recorder. It takes as long as the video lasts. */
async function video(meme: Meme, info: OwnTemplate, progress: (k: number) => void): Promise<Blob> {
  const type = videoType();
  if (!type) throw new Error('no videos here');
  const { canvas, paint } = await brush(meme, info, 'video');
  const ms = info.ms!;
  const total = ms * Math.ceil(VIDEO_MS / ms);
  // A stream begins with what is on the canvas, and an empty one would be black.
  paint(0);
  // Without a rate it takes a frame whenever something has been painted.
  const stream = canvas.captureStream();
  const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6e6 });
  const parts: Blob[] = [];
  recorder.ondataavailable = ({ data }) => parts.push(data);
  let raf = 0;
  let [played, before, last] = [0, 0, -Infinity];
  // Nothing is painted in a tab that nobody sees. The recorder waits until it is seen again.
  const wait = (): void => {
    if (recorder.state === 'inactive') return;
    if (document.hidden) recorder.pause();
    else {
      before = performance.now();
      recorder.resume();
    }
  };
  document.addEventListener('visibilitychange', wait);
  try {
    await new Promise<void>((done, fail) => {
      const play = (): void => {
        const now = performance.now();
        played += now - before;
        before = now;
        if (played >= total) return recorder.stop();
        raf = requestAnimationFrame(play);
        if (played - last < 1000 / VIDEO_FPS - 2) return;
        last = played;
        paint((played % ms) / ms);
        progress(played / total);
      };
      recorder.onstop = () => done();
      recorder.onerror = () => fail(new Error('the recorder gave up'));
      recorder.start();
      // At once, not when it says that it has started: until then it collects frames, and the first one would stand still for a second.
      before = performance.now();
      play();
      wait();
    });
  } finally {
    cancelAnimationFrame(raf);
    document.removeEventListener('visibilitychange', wait);
    for (const track of stream.getTracks()) track.stop();
  }
  const blob = new Blob(parts, { type: type.split(';')[0]! });
  if (!blob.size) throw new Error('nothing was recorded');
  progress(1);
  return blob;
}

/** Makes the file. `progress` hears 0..1. */
export async function fileOf(meme: Meme, info: OwnTemplate, kind: FileKind, progress: (k: number) => void = () => {}): Promise<Blob> {
  if (kind === 'gif') return gif(meme, info, progress);
  if (kind === 'video') return video(meme, info, progress);
  const { canvas, paint } = await brush(meme, info, 'png');
  paint(info.still ?? 0);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
  if (!blob) throw new Error('no picture');
  progress(1);
  return blob;
}
