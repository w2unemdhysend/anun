import { useEffect, useRef, useState } from 'preact/hooks';
import { drawingNow, drawingOf, peekOf } from '../art';
import { lettersReady } from '../letters';
import { sheetOf, type Meme, type OwnTemplate } from '../meme';
import { paintMeme, type Draw } from '../paint';

/** Moving templates are drawn this often. More would not be seen, and a phone would grow warm. */
const FPS = 24;
const WIDEST = 1600;
/** In a list a small picture is enough, up to this width in CSS pixels. */
const SMALL = 300;

/** Moments of all loops, so that two copies of one picture move together. */
export const momentOf = ({ ms, still = 0 }: Pick<OwnTemplate, 'ms' | 'still'>, now: number, draw?: Draw | null | false): number => (draw && draw.film ? draw.film.now() : ms ? (now % ms) / ms : still);

/** The drawing of a template, as soon as it is there. false: it is lost. */
export function useDrawing(info: OwnTemplate | undefined, small = false): Draw | null | false {
  /** Until the large one is there, the small one is better than nothing. */
  const now = (): Draw | null => (info ? (drawingNow(info.id, small) ?? drawingNow(info.id, true)) : null);
  const [draw, setDraw] = useState<Draw | null | false>(now);
  useEffect(() => {
    let mine = true;
    setDraw(now);
    if (info) void Promise.all([(small ? peekOf : drawingOf)(info).catch(() => null), lettersReady()]).then(([d]) => mine && setDraw(() => d ?? false));
    return () => void (mine = false);
  }, [info?.id, small]);
  return draw;
}

interface Props {
  meme: Meme;
  info: OwnTemplate;
  /** Shows one moment instead of the loop: for small pictures in lists. */
  still?: boolean;
  /** Stops the loop at this moment. */
  at?: number | null;
  /** Pieces of text that somebody else draws. */
  skip?: (i: number) => boolean;
  /** The piece in the editor's hand, see ../paint. */
  faint?: number;
  cls?: string;
  label?: string;
}

/** A meme on screen, as wide as its place. It moves only while it can be seen. */
export const MemeCanvas = ({ meme, info, still = false, at = null, skip, faint = -1, cls = '', label }: Props) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const [large, setLarge] = useState(false);
  const draw = useDrawing(info, still && !large);
  const sheet = sheetOf(meme.sheet, info);
  const latest = useRef({ meme, info, draw, skip, faint, still });
  latest.current = { meme, info, draw, skip, faint, still };
  const paint = useRef((now: number): void => {
    const c = ref.current;
    const w = c?.clientWidth ?? 0;
    if (!c || !w) return;
    const { meme: m, info: i, draw: d, skip: s, faint: f, still: one } = latest.current;
    const { w: sw, h: sh } = sheetOf(m.sheet, i);
    const width = Math.min(WIDEST, Math.round(w * Math.min(2, devicePixelRatio || 1)));
    // Rounded down: a last row that is only half painted would show in saved files.
    const height = Math.floor((width * sh) / sw);
    if (c.width !== width || c.height !== height) [c.width, c.height] = [width, height];
    paintMeme(c.getContext('2d')!, { meme: m, info: i, draw: d || null, t: now, width, all: one || !i.ms, faint: f, ...(s && { skip: s }) });
  });
  const moment = useRef((_now?: number): number => 0);
  moment.current = (now = performance.now()) => at ?? (still ? (info.still ?? 0) : momentOf(info, now, draw));
  const moves = !still && at === null && !!info.ms && !!draw;
  useEffect(() => {
    const c = ref.current!;
    const once = (): void => {
      if (still && c.clientWidth > SMALL) setLarge(true);
      paint.current(moment.current());
    };
    const watch = new ResizeObserver(once);
    watch.observe(c);
    once();
    if (!moves) return () => watch.disconnect();
    let raf = 0;
    let last = 0;
    let seen = true;
    const frame = (now: number): void => {
      raf = requestAnimationFrame(frame);
      if (!seen || now - last < 1000 / FPS - 2) return;
      last = now;
      paint.current(moment.current(now));
    };
    raf = requestAnimationFrame(frame);
    const eye = new IntersectionObserver(([e]) => void (seen = e!.isIntersecting));
    eye.observe(c);
    return () => {
      cancelAnimationFrame(raf);
      watch.disconnect();
      eye.disconnect();
    };
  }, [moves, still, info.id]);
  // Text changes with every letter that is typed.
  useEffect(() => paint.current(moment.current()));
  // A film is not at once where it should stop.
  const film = draw ? draw.film : undefined;
  useEffect(() => {
    if (!film || still) return;
    film.hold(at, () => paint.current(moment.current()));
  }, [film, at, still]);
  useEffect(() => (film && !still ? () => film.hold(null) : undefined), [film, still]);
  return <canvas ref={ref} class={`meme ${cls} ${draw === false ? 'lost' : ''}`} style={{ aspectRatio: `${sheet.w} / ${sheet.h}` }} role="img" aria-label={label ?? meme.boxes.map((b) => b.s).join('. ')} />;
};

/** One moment of a meme on a canvas of its own: for animations and files. */
export async function printMeme(meme: Meme, info: OwnTemplate, width: number, t = info.still ?? 0): Promise<HTMLCanvasElement> {
  const [draw] = await Promise.all([drawingOf(info), lettersReady()]);
  const sheet = sheetOf(meme.sheet, info);
  const c = document.createElement('canvas');
  [c.width, c.height] = [Math.round(width), Math.floor((Math.round(width) * sheet.h) / sheet.w)];
  paintMeme(c.getContext('2d')!, { meme, info, draw, t, width: c.width, all: true });
  return c;
}
