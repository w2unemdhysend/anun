import { useEffect, useRef, useState } from 'preact/hooks';
import type { FrameId } from '../profile/cosmetics';
import { Avatar } from './art';
import painted from './frameArt.json';

/**
 * Avatar frames, made by tools/frames and listed in frameArt.json: pictures laid behind and over the avatar on a square
 * 1.6 times as wide. Movement lives in frames.css, where it also stops: on weak machines and out of view. Eye-Comfort slows and softens it.
 */
interface Part {
  /** File in public/frames, without its ending. */
  f: string;
  /** 0 lies behind the avatar, 1 over it. */
  at: number;
  /** Left, top, width and height in percent of the square. */
  box: number[];
  /** Name of its movement, and the point it turns around in percent of itself. */
  move?: string;
  from?: number[];
  /** Cut to the shape of the avatar. The cut stays where it is while the picture moves. */
  clip?: number;
  /** Pictures side by side that are shown one after another. */
  cells?: number;
  /** Numbers for the movement: how long, how late, how far. */
  set?: Record<string, string | undefined>;
}
const PAINTED: Partial<Record<string, Part[]>> = painted;

const Piece = ({ f, box, move, from, clip, cells, set }: Part) => {
  const [left, top, width, height] = box.map((v) => `${v}%`);
  const place = { left, top, width, height, ...(from && { transformOrigin: `${from[0]}% ${from[1]}%` }), ...(cells && { '--cells': cells }) };
  const vars = Object.fromEntries(Object.entries(set ?? {}).map(([k, v]) => [`--${k}`, v]));
  const img = { src: `${import.meta.env.BASE_URL}frames/${f}.webp`, alt: '', draggable: false, decoding: 'async' } as const;
  // Pictures side by side slide behind a window of the size of one. Eye-Comfort holds those that change faster than the eye can rest on.
  const fast = cells && parseFloat(set?.dur ?? '4') / cells < 0.15;
  const piece = cells ? (
    <span class="fr-cells" style={{ ...place, ...vars }}>
      <img {...img} class={fast ? 'mv-strip fr-fast' : 'mv-strip'} style={{ width: `${cells * 100}%` }} />
    </span>
  ) : (
    <img {...img} class={move ? `mv-${move}` : undefined} style={{ ...place, ...vars }} />
  );
  return clip ? <span class="fr-clip">{piece}</span> : piece;
};

/** One observer tells every frame on the page when it comes near the view and when it leaves. */
const watchers = new WeakMap<Element, (near: boolean) => void>();
let observer: IntersectionObserver | undefined;
function watch(el: Element, tell: (near: boolean) => void): () => void {
  // The second margin is for lists that scroll inside a window. Browsers without it load a tile when its edge shows.
  const margins = { rootMargin: '90px', scrollMargin: '90px' };
  observer ??= new IntersectionObserver((seen) => {
    for (const e of seen) watchers.get(e.target)?.(e.isIntersecting);
  }, margins);
  watchers.set(el, tell);
  observer.observe(el);
  return () => {
    watchers.delete(el);
    observer?.unobserve(el);
  };
}

/** `lazy` keeps the pictures unasked for until the frame first comes near the view. */
const Painted = ({ parts, lazy }: { parts: Part[]; lazy?: boolean | undefined }) => {
  const layer = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(!lazy);
  const [wanted, setWanted] = useState(!lazy);
  useEffect(
    () =>
      layer.current
        ? watch(layer.current, (now) => {
            setNear(now);
            if (now) setWanted(true);
          })
        : undefined,
    [],
  );
  return (
    <>
      {[0, 1].map((at) => (
        <span key={at} ref={at ? layer : null} class={`frame ${at ? '' : 'behind'} ${near ? '' : 'away'}`} aria-hidden="true">
          {wanted && parts.map((p, i) => p.at === at && <Piece key={i} {...p} />)}
        </span>
      ))}
    </>
  );
};

/** Only the frame, for places that draw the avatar themselves. The parent needs `isolation: isolate`. */
export const Frame = ({ id, lazy }: { id: FrameId; lazy?: boolean | undefined }) => {
  const parts = PAINTED[id];
  // By name, so that a change of frame starts afresh.
  return parts ? <Painted key={id} parts={parts} lazy={lazy} /> : null;
};

export const Framed = ({ avatar, picture, frame, still, lazy }: { avatar: string; picture?: string | undefined; frame: FrameId; still?: boolean; lazy?: boolean }) => (
  <span class={`framed f-${frame} ${still ? 'still' : ''}`}>
    <Avatar avatar={avatar} picture={picture} />
    <Frame id={frame} lazy={lazy} />
  </span>
);
