import type { ButtonHTMLAttributes } from 'preact';
import { BASES, type BaseId } from '../../equipment/bases';
import { EMBERS, type EmberId, type Gear, type GearSlot } from '../../equipment/types';
import type { Play } from '../../hud/play';
import { pictureOf, SLOT_ART } from './art';
import { markOf, spotOf, type Desk, type Spot, type Target } from './desk';

/** The drawn picture of a base or of an ember. The words beside it say the same. */
export const Pic = ({ id, class: cls = '' }: { id: string; class?: string }) => (id in BASES || EMBERS.includes(id as EmberId) ? <img class={`bi-pic ${cls}`} src={pictureOf(id as BaseId | EmberId)} alt="" draggable={false} /> : null);

/** What belongs in an empty place, scratched into it. */
export const Hollow = ({ slot }: { slot: GearSlot }) => (
  <svg class="bi-hollow" viewBox="0 0 48 48" aria-hidden="true">
    <path d={SLOT_ART[slot]} />
  </svg>
);

/** Small rings, filled in the colour of what is in them. */
export const Holes = ({ g }: { g: Gear }) =>
  g.sockets.length ? (
    <span class="bi-holes" aria-hidden="true">
      {g.sockets.map((e, i) => (
        <i key={i} data-ember={e ?? undefined} />
      ))}
    </span>
  ) : null;

/* ------------------------------------------------------------ one way for mouse, thumb, keys and gamepad */

/** Pixels from which a press is a pull. */
const PULL = 7;
/** The press that has just ended was a pull, and not a click. */
let pulled = false;

/** What is under this point: a place, a thing, the bag, the hero. */
function targetAt(x: number, y: number): Target {
  const el = document.elementFromPoint(x, y);
  const to = el?.closest('[data-spot], [data-drop]');
  const spot = spotOf(to?.getAttribute('data-spot'));
  return spot ?? ((to?.getAttribute('data-drop') as 'bag' | 'hero' | null) ?? null);
}
/** Carries a picture along under the mouse until it is let go. */
function carry(d: Desk, spot: Spot, e: PointerEvent, from: HTMLElement): void {
  const img = from.querySelector('img');
  if (!img) return;
  const [x0, y0] = [e.clientX, e.clientY];
  let ghost: HTMLElement | null = null;
  const stop = new AbortController();
  const { signal } = stop;
  const over = (): void => {
    stop.abort();
    ghost?.remove();
    d.drag.value = null;
  };
  window.addEventListener('pointermove', (m) => {
    if (!ghost) {
      if (Math.hypot(m.clientX - x0, m.clientY - y0) < PULL) return;
      const { width } = img.getBoundingClientRect();
      ghost = document.createElement('div');
      ghost.className = 'bi-ghost';
      ghost.style.width = ghost.style.height = `${width}px`;
      ghost.append(img.cloneNode() as HTMLImageElement);
      from.closest('.va')?.append(ghost);
      d.open.value = false;
      d.drag.value = spot;
    }
    ghost.style.transform = `translate(${m.clientX}px, ${m.clientY}px) translate(-50%, -50%)`;
  }, { signal });
  window.addEventListener('pointerup', (u) => {
    const was = ghost;
    over();
    if (!was) return;
    pulled = true;
    setTimeout(() => (pulled = false), 60);
    d.drop(spot, targetAt(u.clientX, u.clientY));
  }, { signal });
  for (const end of ['pointercancel', 'blur'] as const) window.addEventListener(end, over, { signal });
}

/** Everything a thing, a place or an ember answers to. One press of the mouse lays it open, two put it on; Enter puts it on at once; a thumb lays it open. */
export function hands(g: Play, spot: Spot): ButtonHTMLAttributes<HTMLButtonElement> & Record<`data-${string}`, string> {
  const d = g.desk;
  const free = (): boolean => !d.open.peek() && !d.ask.peek() && !d.drag.peek();
  return {
    'data-spot': markOf(spot),
    onPointerEnter: (e) => void (e.pointerType === 'mouse' && ((d.by.value = 'mouse'), free() && d.look(spot))),
    onPointerLeave: (e) => void (e.pointerType === 'mouse' && free() && d.look(null)),
    onFocus: () => void (d.by.peek() !== 'mouse' && !d.ask.peek() && d.look(spot)),
    onPointerDown: (e) => {
      d.by.value = e.pointerType === 'mouse' ? 'mouse' : 'touch';
      if (e.pointerType === 'mouse' && e.button === 0) carry(d, spot, e, e.currentTarget);
    },
    onClick: (e) => {
      if (pulled) return;
      // Enter and the button of a gamepad press without a pointer.
      if (e.detail === 0 || d.held.peek() || 'ember' in spot) return d.act(spot);
      if (e.detail === 1 || d.by.peek() === 'touch') d.more(spot);
    },
    onDblClick: () => void (!pulled && d.by.peek() === 'mouse' && !('ember' in spot) && !d.held.peek() && d.act(spot)),
    onContextMenu: (e) => {
      e.preventDefault();
      if (d.by.peek() === 'mouse') d.act(spot);
    },
  };
}
/** After things have changed places: what is pointed at is whatever lies there now. */
export function again(d: Desk, page: HTMLElement | null): void {
  if (!page || d.open.peek() || d.ask.peek()) return;
  const mouse = d.by.peek() === 'mouse';
  if (d.by.peek() === 'touch') return d.look(null);
  let at = mouse ? page.querySelector('[data-spot]:hover') : document.activeElement;
  if (!mouse && (!at || at === document.body)) {
    // The last thing in the row is gone: the one before it.
    at = [...page.querySelectorAll<HTMLElement>('.bi-grid [data-spot]')].at(-1) ?? page.querySelector<HTMLElement>('[data-spot]');
    (at as HTMLElement | null)?.focus({ preventScroll: true });
  }
  d.look(spotOf(at?.getAttribute('data-spot')));
}
