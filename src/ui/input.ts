import { effect } from '@preact/signals';
import { sfx } from '../audio/sfx';
import type { Color } from '../engine';
import { callAnun, catchThem, chooseColor, draw, isMyTurn, playable, throwSticker, tryPlay } from '../app/play';
import { patch, settings } from '../app/settings';
import { hud, modal, prompt, screen, trayOpen } from '../app/state';
import type { Arena } from '../scene/arena';
import { stickers } from '../stickers/pack';

/**
 * Pointer and keyboard control of the local hand.
 * Mouse: hover lifts, click plays. Touch: slide to browse, tap again or flick up to play.
 */
export function mountInput(arena: Arena): void {
  const canvas = arena.canvas;
  const idAt = (i: number): number => arena.hands[0]?.[i]?.id ?? -1;
  const inPlay = (): boolean => screen.value === 'game' && !modal.value && !prompt.value;

  const focus = (i: number): void => {
    if (i === arena.focus) return;
    arena.setFocus(i);
    if (i >= 0) sfx.hover();
    canvas.style.cursor = i >= 0 && playable(idAt(i)) ? 'pointer' : 'default';
  };

  let grip: { id: number; y: number; held: number; moved: boolean; x: number } | null = null;

  window.addEventListener('pointermove', (e) => {
    arena.setPointer((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
    if (!inPlay()) return;
    if (e.pointerType === 'mouse') {
      if (!grip) focus(e.target === canvas ? arena.pick(e.clientX, e.clientY) : -1);
      return;
    }
    if (!grip || grip.id !== e.pointerId) return;
    if (Math.abs(e.clientX - grip.x) > 9) grip.moved = true;
    // Once the finger leaves the hand upwards the lifted card stays chosen.
    const at = arena.pick(e.clientX, e.clientY);
    if (at >= 0 && grip.y - e.clientY < 34) focus(at);
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (!inPlay()) return;
    const at = arena.pick(e.clientX, e.clientY);
    grip = { id: e.pointerId, x: e.clientX, y: e.clientY, held: arena.focus, moved: false };
    if (e.pointerType !== 'mouse') {
      canvas.setPointerCapture(e.pointerId);
      if (at >= 0) focus(at);
      else {
        focus(-1);
        grip = null;
      }
    }
  });

  canvas.addEventListener('pointerup', (e) => {
    const g = grip;
    grip = null;
    if (!g || g.id !== e.pointerId || !inPlay()) return;
    if (e.pointerType === 'mouse') {
      const at = arena.pick(e.clientX, e.clientY);
      if (e.button === 0 && at >= 0) tryPlay(idAt(at));
      return;
    }
    const flick = g.y - e.clientY > 46;
    const again = !g.moved && g.held === arena.focus;
    if (arena.focus >= 0 && (flick || again)) tryPlay(idAt(arena.focus));
  });
  canvas.addEventListener('pointercancel', () => (grip = null));
  document.addEventListener('pointerleave', () => !grip && inPlay() && focus(-1));

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const el = e.target as HTMLElement;
    if (el.closest('input, textarea, select')) return;
    if (e.key === 'Escape') {
      if (modal.value) modal.value = null;
      else if (prompt.value) prompt.value = null;
      else if (trayOpen.value) trayOpen.value = false;
      else if (screen.value === 'game') modal.value = 'leave';
      return;
    }
    if (e.code === 'KeyM') return patch({ muted: !settings.value.muted });
    if (screen.value !== 'game' || modal.value) return;
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
    if (digit) {
      const choosing = prompt.value?.kind === 'color' || (hud.value?.view.phase === 'openingColor' && isMyTurn());
      if (choosing) {
        if (Number(digit) <= 4) chooseColor((Number(digit) - 1) as Color);
      } else throwSticker(stickers.value.findIndex((s) => s.hotkey === Number(digit)));
      return;
    }
    if (prompt.value) return;
    // Enter and Space still press whichever control is focused.
    const onControl = !!el.closest('button, [role=button]');
    const count = arena.hands[0]?.length ?? 0;
    switch (e.code) {
      case 'ArrowLeft':
        if (count) focus(arena.focus <= 0 ? count - 1 : arena.focus - 1);
        break;
      case 'ArrowRight':
        if (count) focus((arena.focus + 1) % count);
        break;
      case 'ArrowUp':
      case 'Enter':
        if (e.code === 'Enter' && onControl && arena.focus < 0) return;
        if (arena.focus >= 0) tryPlay(idAt(arena.focus));
        break;
      case 'KeyD':
        if (!e.repeat) draw();
        break;
      case 'KeyC':
        if (!e.repeat) catchThem();
        break;
      case 'Space':
        if (onControl) return;
        if (!e.repeat) callAnun();
        break;
      default:
        return;
    }
    e.preventDefault();
  });

  // A freshly drawn playable card presents itself.
  effect(() => {
    const h = hud.value;
    if (!h?.settled) return;
    if (h.view.phase === 'drawn' && h.view.turn === h.view.me && h.view.drawn !== null) {
      arena.setFocus(arena.hands[0]!.findIndex((c) => c.id === h.view.drawn));
    }
  });
}
