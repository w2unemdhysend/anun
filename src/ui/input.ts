import { live, throwSticker } from '../app/live';
import { patch, settings } from '../app/settings';
import { modal, screen, trayOpen } from '../app/state';
import type { Arena } from '../scene/arena';
import { mine } from '../app/profile';
import { pinned } from '../stickers/gallery';

/** Shortcuts that work the same in every game. The game on the table sees each key first. */
export function mountInput(arena: Arena): void {
  window.addEventListener('pointermove', (e) => arena.setPointer((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1));

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.target as HTMLElement).closest('input, textarea, select')) return;
    const escape = e.key === 'Escape';
    if (escape && modal.value) {
      modal.value = null;
      return;
    }
    if (e.code === 'KeyM') return patch({ muted: !settings.value.muted });
    if (screen.value !== 'game' || modal.value) return;
    if (live.stage?.key(e)) return e.preventDefault();
    if (escape) {
      if (trayOpen.value) trayOpen.value = false;
      else modal.value = 'leave';
      return;
    }
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
    if (digit) throwSticker(pinned(settings.value.pins[Number(digit) - 1] ?? null, mine.value)?.ref);
  });
}
