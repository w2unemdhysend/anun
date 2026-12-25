import { useEffect, useRef } from 'preact/hooks';
import { live } from '../app/live';
import { t } from '../app/settings';
import { furnishing } from '../app/state';
import { sfx } from '../audio/sfx';

/** The last one to open is the one that is shown: the studio opens over a menu that has a window of its own. */
const open: HTMLElement[] = [];

function aim(): void {
  const { arena } = live;
  const el = open.at(-1);
  if (!arena) return;
  if (!el) return arena.frameIn(null);
  const { x, y, width: w, height: h } = el.getBoundingClientRect();
  if (w > 40 && h > 40) arena.frameIn({ x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) });
}

/** The free part of a menu through which the 3D table is seen. The cards in the hand can be played there, just for the look of it. */
export const TableWindow = () => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    open.push(el);
    aim();
    const watch = new ResizeObserver(aim);
    watch.observe(el);
    // The same size can still be another place.
    addEventListener('resize', aim);
    return () => {
      watch.disconnect();
      removeEventListener('resize', aim);
      open.splice(open.indexOf(el), 1);
      live.arena?.setFocus(-1);
      aim();
    };
  }, []);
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
