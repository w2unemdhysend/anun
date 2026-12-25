import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { sfx } from '../audio/sfx';
import { t } from '../app/settings';
import type { FrameId } from '../profile/cosmetics';
import { cutOut, isPhoto, loadPhoto, squeeze } from './avatarImage';
import { Btn } from './bits';
import { drag, matrix, MAX_TILT, mirror, settle, start, turn, withShare, zoomAt, zoomShare, type Point, type Size, type View } from './crop';
import { Frame } from './frames';

/** Share of the stage that the mask takes up. A frame reaches 14% past the avatar on every side. */
const ROOM = { avatar: 0.7, card: 0.86 };
const STEP = 6;
const GROW = 1.09;

const Sign = ({ d }: { d: string }) => (
  <svg class="icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="square" aria-hidden="true">
    <path d={d} />
  </svg>
);

/**
 * Lets a picture be moved, turned and scaled under the shape it is going to have. A plain block: put it into a panel or in
 * place of what was there. `shape` says how the mask is cut, `out` how large the result is and how long its data URL may be.
 */
export const PictureEditor = ({
  file,
  shape,
  frame = 'none',
  out,
  from,
  onDone,
  onCancel,
}: {
  file: File;
  shape: 'avatar' | 'card';
  frame?: FrameId | undefined;
  out: { w: number; h: number; max: number };
  /** Where to go on from, when the same picture has been here before. */
  from?: View | undefined;
  onDone: (dataUrl: string, view: View) => void;
  onCancel: () => void;
}) => {
  const tr = t.value.editor;
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null);
  const [view, setView] = useState<View | null>(null);
  const [side, setSide] = useState(0);
  const [bad, setBad] = useState('');
  const stage = useRef<HTMLDivElement>(null);
  const around = useRef<HTMLCanvasElement>(null);
  const inside = useRef<HTMLCanvasElement>(null);
  const small = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let live = true;
    setPhoto(null);
    setBad('');
    void (isPhoto(file) ? loadPhoto(file) : Promise.resolve(null)).then((c) => {
      if (!live) return;
      if (!c) return setBad(t.peek().avatar.bad);
      setPhoto(c);
      setView(from ?? start({ w: c.width, h: c.height }));
    });
    return () => {
      live = false;
    };
  }, [file]);

  useLayoutEffect(() => {
    const el = stage.current!;
    const seen = new ResizeObserver(() => setSide(el.clientWidth));
    seen.observe(el);
    setSide(el.clientWidth);
    el.focus({ preventScroll: true });
    return () => seen.disconnect();
  }, []);

  const tall = side * ROOM[shape];
  const mask: Size = { w: (tall * out.w) / Math.max(out.w, out.h), h: (tall * out.h) / Math.max(out.w, out.h) };
  const picture: Size = { w: photo?.width ?? 1, h: photo?.height ?? 1 };

  useLayoutEffect(() => {
    if (!photo || !view || !side) return;
    const paint = (c: HTMLCanvasElement | null, w: number, h: number, k = 1): void => {
      if (!c) return;
      const dpr = Math.min(2, devicePixelRatio || 1);
      const [pw, ph] = [Math.round(w * dpr), Math.round(h * dpr)];
      if (c.width !== pw || c.height !== ph) [c.width, c.height] = [pw, ph];
      const g = c.getContext('2d')!;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, pw, ph);
      g.imageSmoothingQuality = 'high';
      g.setTransform(...matrix(view, picture, { w: mask.w * k * dpr, h: mask.h * k * dpr }, { x: pw / 2, y: ph / 2 }));
      g.drawImage(photo, 0, 0);
    };
    paint(around.current, side, side);
    paint(inside.current, mask.w, mask.h);
    if (small.current) paint(small.current, small.current.clientWidth, small.current.clientHeight, small.current.clientWidth / mask.w);
  }, [photo, view, side]);

  const change = (how: (v: View) => View): void => setView((v) => v && how(v));

  /* ---------------------------------------- fingers, mouse and keys */

  const held = useRef(new Map<number, Point>());
  /** Where fingers rest, counted from the middle of the mask: one of them, or the middle and the gap of two. */
  const grip = (): { at: Point; gap: number } => {
    const r = stage.current!.getBoundingClientRect();
    const [a, b = a] = [...held.current.values()] as [Point, Point?];
    return { at: { x: (a.x + b.x) / 2 - r.x - r.width / 2, y: (a.y + b.y) / 2 - r.y - r.height / 2 }, gap: Math.hypot(a.x - b.x, a.y - b.y) };
  };
  const down = (e: PointerEvent): void => {
    if (e.button || held.current.size > 1) return;
    stage.current!.setPointerCapture(e.pointerId);
    held.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const move = (e: PointerEvent): void => {
    if (!held.current.has(e.pointerId)) return;
    const was = grip();
    held.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const now = grip();
    change((v) => {
      const next = drag(v, picture, mask, now.at.x - was.at.x, now.at.y - was.at.y);
      return was.gap > 8 && now.gap > 8 ? zoomAt(next, picture, mask, now.gap / was.gap, now.at) : next;
    });
  };
  const up = (e: PointerEvent): void => void held.current.delete(e.pointerId);
  const wheel = (e: WheelEvent): void => {
    e.preventDefault();
    const r = stage.current!.getBoundingClientRect();
    // One notch of a mouse is about 100, a touchpad sends many small steps.
    const by = GROW ** (-Math.max(-150, Math.min(150, e.deltaY * (e.deltaMode ? 33 : 1))) / 60);
    change((v) => zoomAt(v, picture, mask, by, { x: e.clientX - r.x - r.width / 2, y: e.clientY - r.y - r.height / 2 }));
  };
  const middle = { x: 0, y: 0 };
  const KEYS: Record<string, (far: number) => (v: View) => View> = {
    ArrowLeft: (n) => (v) => drag(v, picture, mask, -n, 0),
    ArrowRight: (n) => (v) => drag(v, picture, mask, n, 0),
    ArrowUp: (n) => (v) => drag(v, picture, mask, 0, -n),
    ArrowDown: (n) => (v) => drag(v, picture, mask, 0, n),
    Equal: () => (v) => zoomAt(v, picture, mask, GROW, middle),
    NumpadAdd: () => (v) => zoomAt(v, picture, mask, GROW, middle),
    Minus: () => (v) => zoomAt(v, picture, mask, 1 / GROW, middle),
    NumpadSubtract: () => (v) => zoomAt(v, picture, mask, 1 / GROW, middle),
    KeyR: () => turn,
    KeyF: () => mirror,
    Digit0: () => () => start(picture),
  };
  const key = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      return onCancel();
    }
    if (e.target !== stage.current || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Enter') done();
    else if (KEYS[e.code]) change(KEYS[e.code]!(e.shiftKey ? STEP * 4 : STEP));
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  const done = (): void => {
    if (!photo || !view) return;
    const data = squeeze(cutOut(photo, view, out), out.max);
    if (data) onDone(data, view);
    else {
      setBad(tr.fail);
      sfx.deny();
    }
  };
  const press = (how: (v: View) => View) => () => {
    sfx.toggle(true);
    change(how);
  };

  const shown = view && settle(view, picture, mask);
  const share = view ? zoomShare(view, picture, mask) : 0;
  const lean = shown?.tilt ?? 0;
  return (
    <div role="group" class={`picedit ${photo ? '' : 'empty'}`} aria-label={tr.title} onKeyDown={key}>
      <div
        ref={stage}
        class="picedit-stage"
        role="application"
        tabIndex={0}
        aria-label={tr.stage}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onLostPointerCapture={up}
        onWheel={wheel}
      >
        <canvas ref={around} class="picedit-around" />
        <span class={`picedit-mask framed f-${frame}`} style={{ width: `${mask.w}px`, height: `${mask.h}px`, '--w': `${mask.w}px` }}>
          <span class={shape === 'avatar' ? 'avatar' : 'picedit-card'}>
            <canvas ref={inside} />
          </span>
          {shape === 'avatar' && <Frame id={frame} />}
        </span>
      </div>
      <div class="picedit-side">
        {bad ? (
          <p class="bad" role="alert">
            {bad}
          </p>
        ) : (
          <p>{tr.hint}</p>
        )}
        <label>
          <b>{tr.zoom}</b>
          <output>{Math.round((shown ? shown.scale / settle({ ...start(picture), quarter: shown.quarter }, picture, mask).scale : 1) * 100)}%</output>
          <input
            type="range"
            min="0"
            max="100"
            value={share * 100}
            style={{ '--v': share }}
            disabled={!view}
            onInput={(e) => {
              const at = Number(e.currentTarget.value) / 100;
              change((v) => withShare(v, picture, mask, at));
            }}
          />
        </label>
        <label>
          <b>{tr.tilt}</b>
          <output>{Math.round(lean)}°</output>
          <input
            type="range"
            class="from-middle"
            min={-MAX_TILT}
            max={MAX_TILT}
            value={lean}
            style={{ '--v': (lean + MAX_TILT) / (2 * MAX_TILT) }}
            disabled={!view}
            onInput={(e) => {
              const tilt = Number(e.currentTarget.value);
              change((v) => ({ ...v, tilt }));
            }}
          />
        </label>
        <div class="picedit-tools">
          <Btn tone="ink" cls="square" label={tr.turn} disabled={!view} onClick={press(turn)}>
            <Sign d="M20 12a8 8 0 1 1-2.700-6M20 2.800v4.700h-4.700" />
          </Btn>
          <Btn tone="ink" cls="square" label={tr.mirror} disabled={!view} onClick={press(mirror)}>
            <Sign d="M12 3v2M12 9v2M12 15v2M12 20.500v.5M8 7v10H2.500zM16 7v10h5.500z" />
          </Btn>
          <Btn tone="ink" disabled={!view} onClick={press(() => start(picture))}>
            {tr.reset}
          </Btn>
          {shape === 'avatar' && (
            <span class={`picedit-small framed still f-${frame}`} role="img" aria-label={tr.small} title={tr.small}>
              <span class="avatar">
                <canvas ref={small} />
              </span>
              <Frame id={frame} />
            </span>
          )}
        </div>
        <p class="picedit-keys">{tr.keys}</p>
        <div class="picedit-end">
          <Btn tone="green" icon="check" disabled={!view} onClick={done}>
            {t.value.common.save}
          </Btn>
          <Btn tone="ink" onClick={onCancel}>
            {t.value.common.cancel}
          </Btn>
        </div>
      </div>
    </div>
  );
};
