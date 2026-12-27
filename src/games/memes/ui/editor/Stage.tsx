import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { Icon } from '../../../../ui/icons';
import { drawText } from '../../letters';
import { SIZES, WIDTHS } from '../../meme';
import { tx } from '../../state';
import { MemeCanvas, useDrawing } from '../MemeCanvas';
import { Source } from '../Source';
import type { Bench } from './bench';
import { CORNERS, grab, homeOf, pinch, placeOf, SIDES, snapTurn, stretch, turnTo, widen, type Corner, type Frame, type Grip, type Hug, type Point, type Side } from './geometry';
import { hasWords, type Piece } from './pieces';
import { Sign } from './signs';
import { Timeline } from './Timeline';
import { extentOf, keepIn, snapTo, under } from './snap';

/** How far the turning handle stands off, in pixels. */
const STEM = 34;
/** Two taps within this time are one double tap. */
const TWICE = 350;

/** Above the frame, or below it where there is no room above. */
function stemOf(bench: Bench, f: Frame): number {
  const o = bench.outlook.value;
  if (!o) return STEM;
  const stem = STEM / o.k;
  const seen = (p: Point): boolean => p.x > o.left && p.x < o.right && p.y > o.top + 10 / o.k && p.y < o.bottom - 10 / o.k;
  return seen(placeOf(f, 'turn', stem)) || !seen(placeOf(f, 'turn', -stem)) ? stem : -stem;
}

const isMouse = (e: PointerEvent): boolean => e.pointerType === 'mouse';

/* ------------------------------------------------------------ what fingers do */

interface Drag {
  kind: 'move' | 'pinch' | 'none' | Grip;
  start: Piece | null;
  frame: Hug | null;
  from: Point;
  /** From the finger to the middle of the handle it has taken. */
  off: Point;
  stem: number;
  moved: boolean;
  /** The piece was in hand before the finger came. */
  was: boolean;
  pair?: [Point, Point];
}

/** Everything that can be done with a mouse or with fingers on the picture. */
function useHands(bench: Bench) {
  const room = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);

  // How large the sheet is, and how much can be seen around it.
  useLayoutEffect(() => {
    const look = (): void => {
      const [r, s] = [room.current!.getBoundingClientRect(), sheet.current!.getBoundingClientRect()];
      if (!s.width) return;
      const k = s.width / bench.sheet.w;
      const old = bench.outlook.peek();
      const next = { k, left: (r.left - s.left) / k, top: (r.top - s.top) / k, right: (r.right - s.left) / k, bottom: (r.bottom - s.top) / k };
      if (!old || Object.entries(next).some(([key, v]) => Math.abs(v - old[key as keyof typeof next]) > 0.01)) bench.outlook.value = next;
    };
    const watch = new ResizeObserver(look);
    watch.observe(room.current!);
    watch.observe(sheet.current!);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    const el = room.current!;
    const fingers = new Map<number, Point>();
    let drag: Drag | null = null;
    let last = { at: -TWICE, i: -1 };

    const point = (e: PointerEvent): Point => {
      const s = sheet.current!.getBoundingClientRect();
      const k = s.width / bench.sheet.w;
      return { x: (e.clientX - s.left) / k, y: (e.clientY - s.top) / k };
    };
    const k = (): number => bench.outlook.peek()?.k ?? 1;
    const list = (): ({ frame: Frame; blank: boolean } | null)[] => bench.work.peek().boxes.map((b, i) => (i < bench.locked || (!bench.seen(b) && i !== bench.picked.peek()) ? null : { frame: bench.frameOf(b), blank: !hasWords(b) }));
    const held = (): { piece: Piece; frame: Hug } | null => {
      const piece = bench.piece.peek();
      return piece && bench.picked.peek() >= bench.locked ? { piece, frame: bench.frameOf(piece) } : null;
    };
    const free = { off: { x: 0, y: 0 }, stem: 0, moved: false, was: false };

    /** The kind of thing under the pointer, and the piece it belongs to. */
    const find = (p: Point, mouse: boolean): { grip: Grip | null; hit: number; stem: number } => {
      const h = held();
      const stem = h ? stemOf(bench, h.frame) : 0;
      const grip = h && grab(h.frame, p, (mouse ? 15 : 25) / k(), stem);
      return { grip, stem, hit: grip ? -1 : under(list(), p, bench.picked.peek(), false, (mouse ? 2 : 8) / k()) };
    };

    const down = (e: PointerEvent): void => {
      if (e.button !== 0 || (e.target as Element).closest('a')) return;
      const p = point(e);
      fingers.set(e.pointerId, p);
      el.setPointerCapture(e.pointerId);
      if (fingers.size > 2) return;
      if (fingers.size === 2) {
        const h = held();
        const [a, b] = [...fingers.values()] as [Point, Point];
        if (h) drag = { ...free, kind: 'pinch', start: h.piece, frame: h.frame, from: p, pair: [{ ...a }, { ...b }], moved: true };
        return;
      }
      const mouse = isMouse(e);
      const { grip, stem, hit } = find(p, mouse);
      if (grip) {
        bench.grab();
        const h = held()!;
        const at = placeOf(h.frame, grip, stem);
        drag = { ...free, kind: grip, start: h.piece, frame: h.frame, from: p, off: { x: at.x - p.x, y: at.y - p.y }, stem };
        return;
      }
      if (hit < 0) {
        drag = { ...free, kind: 'none', start: null, frame: null, from: p };
        return;
      }
      const was = hit === bench.picked.peek();
      bench.pick(hit);
      bench.grab();
      const h = held()!;
      drag = { ...free, kind: 'move', start: h.piece, frame: h.frame, from: p, was };
      // With a mouse the keyboard now belongs to the piece: arrows move it, letters still go to the text field.
      if (mouse) el.querySelector<HTMLElement>(`[data-piece="${hit}"]`)?.focus({ preventScroll: true });
    };

    const move = (e: PointerEvent): void => {
      const p = point(e);
      if (!fingers.has(e.pointerId)) {
        if (isMouse(e)) hover(p);
        return;
      }
      fingers.set(e.pointerId, p);
      if (!drag?.start || !drag.frame) return;
      if (!drag.moved) {
        if (Math.hypot(p.x - drag.from.x, p.y - drag.from.y) * k() < (isMouse(e) ? 3 : 7)) return;
        drag.moved = true;
        // It starts from where the finger is now, without a jump.
        if (drag.kind === 'move') drag.from = p;
      }
      bench.hold(next(drag, p, e));
    };

    /** The piece as it would be with the finger at p. */
    const next = ({ kind, start, frame, from, off, stem, pair }: Drag, p: Point, e: PointerEvent): Piece => {
      const [piece, f] = [start!, frame!];
      const { w, h } = bench.sheet;
      const blank = !hasWords(piece);
      /** The frame is put at `at`, and the box of the piece goes with it. */
      const put = (at: Point, a = f.a, by = 1, dx = f.dx): Pick<Piece, 'x' | 'y'> => {
        const c = homeOf(keepIn(at, { w, h }), a, dx * by, f.dy * by);
        return { x: c.x / w, y: c.y / h };
      };
      /** An empty place grows with its room, words with their letters. */
      const grow = (by: number): Partial<Piece> => ({ z: piece.z * by, w: piece.w * by, ...(blank ? { room: (piece.room ?? piece.z * 1.3) * by, most: (piece.most ?? piece.z) * by } : { own: true }) });
      const [least, most] = [Math.max(SIZES.min / piece.z, WIDTHS.min / piece.w), Math.min(SIZES.max / piece.z, WIDTHS.max / piece.w)];
      if (kind === 'move') {
        const at = { x: f.x + p.x - from.x, y: f.y + p.y - from.y };
        const others = bench.work.peek().boxes.flatMap((b, i) => (i === bench.picked.peek() || !bench.seen(b) ? [] : [extentOf(bench.frameOf(b, true))]));
        const s = snapTo(extentOf({ ...bench.frameOf(piece, true), ...at }), { w, h }, others, e.altKey ? 0 : 6 / k());
        bench.guides.value = s.guides;
        return { ...piece, ...put(s) };
      }
      if (kind === 'pinch') {
        const now = [...fingers.values()] as [Point, Point];
        const r = pinch(f, pair!, now, least, most);
        const a = snapTurn(r.a, 3);
        bench.doing.value = 'turn';
        return { ...piece, ...grow(r.k), ...put(r, a, r.k), a };
      }
      const q = { x: p.x + off.x, y: p.y + off.y };
      if (kind === 'turn') {
        const free = turnTo(f, q, stem);
        const a = e.shiftKey ? Math.round(free / 15) * 15 : snapTurn(free);
        bench.doing.value = 'turn';
        return { ...piece, ...put(f, a), a };
      }
      if (SIDES.includes(kind as Side)) {
        const r = widen(f, kind as Side, q, Math.max(WIDTHS.min, piece.z) * w + f.air, WIDTHS.max * w);
        bench.doing.value = 'width';
        return { ...piece, ...put(r, f.a, 1, 0), w: (r.w - f.air + (blank ? 0 : 1)) / w, ...(!blank && { own: true }) };
      }
      const r = stretch(f, kind as Corner, q, least, most);
      return { ...piece, ...grow(r.k), ...put(r, f.a, r.k) };
    };

    const up = (e: PointerEvent): void => {
      if (!fingers.delete(e.pointerId)) return;
      const d = drag;
      if (d?.kind === 'pinch' && fingers.size === 1) {
        // One finger is left and goes on moving.
        const h = held()!;
        bench.doing.value = null;
        drag = { ...free, kind: 'move', start: h.piece, frame: h.frame, from: [...fingers.values()][0]!, moved: true };
        return;
      }
      if (fingers.size) return;
      drag = null;
      if (d?.moved) return bench.drop();
      bench.release();
      if (d && e.type === 'pointerup') tap(d, e);
    };

    const tap = (d: Drag, e: PointerEvent): void => {
      const i = bench.picked.peek();
      const twice = e.timeStamp - last.at < TWICE && last.i === i;
      last = { at: e.timeStamp, i };
      if (d.kind === 'none') {
        (document.activeElement as HTMLElement | null)?.blur();
        return bench.pick(-1);
      }
      if (d.kind !== 'move') return;
      if (twice || !hasWords(d.start!)) return bench.focusField();
      if (d.was) bench.pick(under(list(), d.from, i, true, 0));
    };

    const hover = (p: Point): void => {
      const { grip, hit } = find(p, true);
      const f = held()?.frame;
      const slope = ((((f?.a ?? 0) + (grip === 'ne' || grip === 'sw' ? -45 : grip === 'nw' || grip === 'se' ? 45 : 0)) % 180) + 180) % 180;
      const resize = ['ew', 'nwse', 'ns', 'nesw'][Math.round(slope / 45) % 4];
      el.style.cursor = grip === 'turn' ? 'grab' : grip ? `${resize}-resize` : hit >= 0 ? 'move' : '';
    };

    /** Otherwise a tap on the picture would take the text field its keyboard away. */
    const stay = (e: Event): void => e.preventDefault();
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('mousedown', stay);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('mousedown', stay);
    };
  }, []);

  return { room, sheet };
}

/* ------------------------------------------------------------ what is seen */

/** The meme itself, without the piece that is in hand. */
const Picture = ({ bench }: { bench: Bench }) => {
  const lifted = bench.lifted.value;
  void bench.letters.value;
  const there = useDrawing(bench.info) !== null;
  return (
    <div key={bench.info.id} class={`ed-slot ${there ? 'in' : ''}`} data-plate>
      <MemeCanvas meme={bench.work.value} info={bench.info} at={bench.at.value} faint={bench.picked.value} skip={(i) => i === lifted} label={tx.value.editor.stage} />
    </div>
  );
};

/** The piece in hand on a layer of its own: however it moves, the picture below does not have to be painted again. */
const Held = ({ bench }: { bench: Bench }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const p = bench.live.value;
  const k = bench.outlook.value?.k ?? 1;
  useLayoutEffect(() => {
    const c = ref.current!;
    const g = c.getContext('2d')!;
    const { w, h } = bench.sheet;
    const scale = Math.min(1600 / w, k * Math.min(2, devicePixelRatio || 1));
    const [cw, ch] = [Math.round(w * scale), Math.round(h * scale)];
    if (c.width !== cw || c.height !== ch) [c.width, c.height] = [cw, ch];
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cw, ch);
    if (!p) return;
    g.scale(cw / w, cw / w);
    drawText(g, p, w, h);
  }, [p, k]);
  return <canvas ref={ref} class="ed-held" aria-hidden="true" />;
};

/** A frame as CSS: places in shares of the sheet, so that it follows when the sheet changes its size. */
const frameStyle = (bench: Bench, f: Frame) => {
  const { w, h } = bench.sheet;
  return { left: `${(f.x / w) * 100}%`, top: `${(f.y / h) * 100}%`, width: `${(f.w / w) * 100}%`, height: `${(f.h / w) * 100}cqw`, transform: `translate(-50%, -50%) rotate(${f.a}deg)` };
};

/** What can be reached with the Tab key, and the empty places with their hint. */
const Spots = ({ bench }: { bench: Bench }) => {
  const tr = tx.value.editor;
  const { boxes } = bench.work.value;
  const lifted = bench.lifted.value;
  const picked = bench.picked.value;
  void bench.letters.value;
  void bench.at.value;
  void bench.tick.value;
  return (
    <>
      {boxes.map((b, i) => {
        const blank = !hasWords(b);
        const style = { ...frameStyle(bench, bench.frameOf(b)), ...(i !== picked && !bench.seen(b) && { visibility: 'hidden' as const }) };
        if (i < bench.locked)
          return (
            <span key={i} class="ed-lock" style={style} title={tr.locked}>
              <i>
                <Icon name="lock" size={13} />
              </i>
            </span>
          );
        return (
          <button key={i} type="button" class={`ed-spot ${blank ? 'blank' : ''} ${i === lifted ? 'away' : ''}`} data-piece={i} style={style} aria-label={blank ? tr.blank(i + 1) : tr.piece(i + 1, b.s)} onFocus={() => bench.pick(i)} onClick={() => bench.focusField()}>
            {blank && (
              <span>
                <Icon name="plus" size={14} />
                <b>{tr.here}</b>
              </span>
            )}
          </button>
        );
      })}
    </>
  );
};

/** The frame around the piece in hand, with its handles. */
const Grips = ({ bench }: { bench: Bench }) => {
  const p = bench.piece.value;
  void bench.letters.value;
  if (!p || bench.picked.value < bench.locked) return null;
  const doing = bench.doing.value;
  const f = doing === 'width' ? bench.boxOf(p) : bench.frameOf(p);
  const stem = stemOf(bench, f);
  return (
    <div class={`ed-frame ${stem < 0 ? 'below' : ''} ${bench.live.value ? 'moving' : ''}`} style={{ ...frameStyle(bench, f), '--turn': `${-f.a}deg` }}>
      {[...CORNERS, ...SIDES].map((g) => (
        <i key={g} class={g} />
      ))}
      <i class="turn">
        <Sign name="turn" size={14} />
      </i>
      {doing === 'turn' && <output>{p.a}°</output>}
    </div>
  );
};

const Guides = ({ bench }: { bench: Bench }) => {
  const { w, h } = bench.sheet;
  return (
    <>
      {bench.guides.value.map(({ axis, at }) => (
        <i key={axis} class={`ed-guide ${axis}`} style={axis === 'x' ? { left: `${(at / w) * 100}%` } : { top: `${(at / h) * 100}%` }} />
      ))}
    </>
  );
};

const Sheet = ({ bench, children }: { bench: Bench; children: preact.ComponentChildren }) => {
  void bench.work.value.sheet;
  const { w, h } = bench.sheet;
  return (
    <div class="ed-ratio" style={{ '--ratio': w / h }}>
      {children}
    </div>
  );
};

export const Stage = ({ bench }: { bench: Bench }) => {
  const { room, sheet } = useHands(bench);
  return (
    <div class="ed-view">
      <div class="ed-room" ref={room}>
        <Sheet bench={bench}>
          <div class="ed-sheet" ref={sheet}>
            <Picture bench={bench} />
            <Held bench={bench} />
            <Spots bench={bench} />
            <Guides bench={bench} />
            <Grips bench={bench} />
            <Source id={bench.info.id} />
          </div>
        </Sheet>
      </div>
      {bench.moves && <Timeline bench={bench} />}
    </div>
  );
};
