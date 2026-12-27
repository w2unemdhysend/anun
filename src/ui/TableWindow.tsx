import type { RefObject } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { live } from '../app/live';
import { t } from '../app/settings';
import { furnishing } from '../app/state';
import { sfx } from '../audio/sfx';
import type { Rect } from '../scene/layout';
import type { Mesa } from '../scene/mesa';
import { upright } from './upright';

/** The last one to open is the one that is shown: the studio opens over a menu that has a window of its own. */
interface Window {
  el: HTMLElement;
  /** Where a picture stands on the table in this window. Without it the table shows its cards. */
  mesa?: (() => Mesa | null) | undefined;
  /** The table has just moved to its place. */
  moved?: (() => void) | undefined;
}
const open: Window[] = [];

const aim = (): void => upright(look);
function look(): void {
  const { arena } = live;
  // The menu waits hidden behind the studio, and its window may even have come later.
  const top = [...open].reverse().find((w) => getComputedStyle(w.el).visibility !== 'hidden') ?? open.at(-1);
  if (!arena) return;
  if (!top) return arena.frameIn(null);
  const view = rectOf(top.el);
  if (view.w <= 40 || view.h <= 40) return;
  arena.frameIn(view, top.mesa?.() ?? null);
  top.moved?.();
}

export const rectOf = (el: Element): Rect => {
  const { x, y, width: w, height: h } = upright(() => el.getBoundingClientRect());
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
};

/** Shows the table in this element for as long as it is on the page. A change of `key` asks for its place anew. */
export function useWindow(ref: RefObject<HTMLElement | null>, { mesa, moved, on = true, key = '' }: { mesa?: () => Mesa | null; moved?: () => void; on?: boolean; key?: string | number } = {}): void {
  const latest = useRef({ mesa, moved });
  latest.current = { mesa, moved };
  useEffect(() => {
    if (!on) return;
    const entry: Window = { el: ref.current!, mesa: mesa && (() => latest.current.mesa?.() ?? null), moved: () => latest.current.moved?.() };
    open.push(entry);
    aim();
    const watch = new ResizeObserver(aim);
    watch.observe(entry.el);
    // The same size can still be another place.
    addEventListener('resize', aim);
    return () => {
      watch.disconnect();
      removeEventListener('resize', aim);
      open.splice(open.indexOf(entry), 1);
      live.arena?.setFocus(-1);
      aim();
    };
  }, [on]);
  useEffect(aim, [key]);
}

/** The free part of a menu through which the 3D table is seen. The cards in the hand can be played there, just for the look of it. */
export const TableWindow = () => {
  const ref = useRef<HTMLDivElement>(null);
  useWindow(ref);
  const over = (e: { clientX: number; clientY: number }): number => live.arena?.pick(e.clientX, e.clientY) ?? -1;
  return (
    <div
      ref={ref}
      class="table-window"
      onPointerMove={(e) => {
        const { arena } = live;
        if (e.pointerType !== 'mouse' || !arena?.menu) return;
        const at = over(e);
        if (at === arena.focus) return;
        arena.setFocus(at);
        if (at >= 0) sfx.hover();
        e.currentTarget.style.cursor = at >= 0 ? 'pointer' : '';
      }}
      onPointerLeave={() => live.arena?.menu && live.arena.setFocus(-1)}
      onClick={(e) => {
        const at = over(e);
        // The cards of a match are played on its own screen.
        if (at >= 0) void (live.arena?.menu && live.demo?.play(at));
        else if (live.arena?.greet(e.clientX, e.clientY)) sfx.pop(2, (e.clientX / innerWidth) * 2 - 1);
      }}
    >
      {/* Most arenas are there before it shows itself. */}
      {furnishing.value && (
        <p class="setting-up" role="status">
          <i />
          <i />
          <i />
          {t.value.design.settingUp}
        </p>
      )}
    </div>
  );
};
