import { live, throwSticker } from '../app/live';
import { back } from '../app/nav';
import { mine } from '../app/profile';
import { leave } from '../app/session';
import { settings, toggleSound } from '../app/settings';
import { askPack, connecting, loading, lobby, modal, problem, screen, showcase, studio, trayOpen, workshop } from '../app/state';
import { sfx } from '../audio/sfx';
import type { Arena } from '../scene/arena';
import { pinned } from '../stickers/gallery';
import { wearSlot } from './Look';
import { nextFocus, type Dir } from './spatial';
import { turnTab } from './Studio';

const ARROWS: Partial<Record<string, Dir>> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
const digitOf = (e: KeyboardEvent): number => Number(/^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1] ?? 0);

/** Arrow keys on a screen of buttons. Enter presses the one in focus, as everywhere else in a browser. */
function walk(dir: Dir): void {
  const root = document.querySelector('.ask-pack') ?? document.querySelector('.studio') ?? document.querySelector('.workshop') ?? document.querySelector('main');
  const all = [...(root?.querySelectorAll<HTMLElement>('button:not(:disabled), input') ?? [])].filter((el) => el.getClientRects().length);
  if (!all.length) return;
  const at = all.indexOf(document.activeElement as HTMLElement);
  const boxes = all.map((el) => {
    // A cartridge is a solid thing: what is seen of it is its front.
    const { x, y, width: w, height: h } = (el.querySelector('.gc-shell') ?? el).getBoundingClientRect();
    return { x, y, w, h };
  });
  const to = at < 0 ? Math.max(0, all.findIndex((el) => el.dataset.first !== undefined)) : nextFocus(boxes, at, dir);
  all[to]?.focus({ preventScroll: true });
  all[to]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

/** One step back, or whatever Esc means while something is still going on. */
function escape(): void {
  if (problem.value) problem.value = null;
  else if (connecting.value) leave();
  // Nobody leaves an open room by a stray key.
  else if (screen.value === 'lobby' && lobby.value?.open && !modal.value && !studio.value && !workshop.value && !askPack.value) modal.value = 'leave';
  else back(leave);
}

/** The Back button of a phone does what Esc does, wherever that is. */
export const pressEsc = (): void => void document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));

/** Shortcuts that work the same in every game. The game on the table sees each key first. */
export function mountInput(arena: Arena): void {
  window.addEventListener('pointermove', (e) => arena.setPointer((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1));

  // Somebody in the crowd was tapped, and nothing on the table.
  arena.canvas.addEventListener('pointerdown', (e) => {
    if (!modal.value && arena.pick(e.clientX, e.clientY) < 0 && arena.greet(e.clientX, e.clientY)) sfx.pop(2, (e.clientX / innerWidth) * 2 - 1);
  });

  // What stands behind the loading screen cannot be seen, so no key may reach it.
  window.addEventListener(
    'keydown',
    (e) => {
      if (!loading.value || e.ctrlKey || e.metaKey || e.altKey || /^F\d/.test(e.key) || (e.target as HTMLElement).closest?.('#load')) return;
      e.stopImmediatePropagation();
      e.preventDefault();
    },
    { capture: true },
  );
  window.addEventListener('keydown', (e) => {
    // On the way through the television there is nothing to press.
    if (e.ctrlKey || e.metaKey || e.altKey || document.documentElement.hasAttribute('data-tube')) return;
    const esc = e.key === 'Escape';
    const field = (e.target as HTMLElement).closest<HTMLElement>('input, textarea, select');
    if (field && !esc) {
      // Up and down lead out of a field; left and right belong to it.
      if (screen.value !== 'game' && !modal.value && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && !(field as HTMLInputElement).matches('[type=range]')) {
        e.preventDefault();
        walk(ARROWS[e.key]!);
      }
      return;
    }
    if (e.code === 'KeyM') return toggleSound();
    if (esc && (modal.value || studio.value || workshop.value || screen.value !== 'game')) return escape();
    if (modal.value) return;
    if (screen.value !== 'game' || studio.value) {
      const dir = ARROWS[e.key];
      if (dir) {
        e.preventDefault();
        return walk(dir);
      }
      if (!studio.value || askPack.value) return;
      const digit = digitOf(e);
      if (e.code === 'KeyQ') turnTab(-1);
      else if (e.code === 'KeyE') turnTab(1);
      else if (e.code === 'KeyZ') showcase.value = !showcase.value;
      else if (digit && digit <= settings.value.designs.length) wearSlot(digit - 1);
      return;
    }
    if (live.stage?.key(e)) return e.preventDefault();
    if (esc) {
      if (trayOpen.value) trayOpen.value = false;
      else modal.value = 'leave';
      return;
    }
    const digit = digitOf(e);
    if (digit) throwSticker(pinned(settings.value.pins[digit - 1] ?? null, mine.value)?.ref);
  });
}
