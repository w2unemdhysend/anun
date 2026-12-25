import { effect } from '@preact/signals';
import { modal } from '../../app/state';
import { sfx } from '../../audio/sfx';
import type { Arena } from '../../scene/arena';
import type { Color } from './engine';
import { lazy, pilot, setLazy } from './lazy';
import { linger } from './notes';
import { callAnun, calling, catchThem, chooseColor, draw, isMyTurn, playable, quickPlay, tryPlay } from './play';
import { hud, prompt } from './state';

/**
 * Pointer and keyboard control of the local hand, for as long as a match lasts.
 * Mouse: hover lifts, click plays. Touch: slide to browse, tap again or flick up to play.
 */
export function mountHand(arena: Arena): { key(e: KeyboardEvent): boolean; dispose(): void } {
  const canvas = arena.canvas;
  const life = new AbortController();
  const on = { signal: life.signal };
  const idAt = (i: number): number => arena.hands[0]?.[i]?.id ?? -1;
  const inPlay = (): boolean => !modal.value && !prompt.value;

  const focus = (i: number): void => {
    if (i === arena.focus) return;
    arena.setFocus(i);
    // A finger has already chosen its card. A mouse passes over many.
    linger(i >= 0 ? idAt(i) : -1, grip ? 280 : 650);
    if (i >= 0) sfx.hover();
    canvas.style.cursor = i >= 0 && playable(idAt(i)) ? 'pointer' : 'default';
  };

  /** `aside` is how far the card under the finger had made room for another one when it was touched. */
  let grip: { id: number; y: number; held: number; moved: boolean; x: number; aside: number } | null = null;
  let touched = false;

  window.addEventListener('pointermove', (e) => {
    if (!inPlay()) return;
    if (e.pointerType === 'mouse') {
      if (!grip) focus(e.target === canvas ? arena.pick(e.clientX, e.clientY) : -1);
      return;
    }
    if (!grip || grip.id !== e.pointerId) return;
    if (Math.abs(e.clientX - grip.x) > 9) grip.moved = true;
    // Once the finger leaves the hand upwards the lifted card stays chosen.
    const at = arena.pick(e.clientX - grip.aside * Math.max(0, 1 - Math.abs(e.clientX - grip.x) / 150), e.clientY);
    if (at >= 0 && grip.y - e.clientY < 34) focus(at);
  }, on);

  canvas.addEventListener('pointerdown', (e) => {
    if (!inPlay()) return;
    const at = arena.pick(e.clientX, e.clientY, true);
    // Whoever reaches for a card wants to choose it: Lazy Mode waits.
    if (at >= 0) pilot.hold();
    touched = at >= 0;
    grip = { id: e.pointerId, x: e.clientX, y: e.clientY, held: arena.focus, moved: false, aside: at < 0 || at === arena.focus ? 0 : arena.aside(at) };
    if (e.pointerType !== 'mouse') {
      canvas.setPointerCapture(e.pointerId);
      if (at >= 0) focus(at);
      else {
        focus(-1);
        grip = null;
      }
    }
  }, on);

  canvas.addEventListener('pointerup', (e) => {
    const g = grip;
    grip = null;
    if (!g || g.id !== e.pointerId || !inPlay()) return;
    if (e.pointerType === 'mouse') {
      let at = arena.pick(e.clientX, e.clientY);
      // Another card has come forward under a mouse that rests: what is seen there counts.
      if (at !== arena.focus) at = arena.pick(e.clientX, e.clientY, true);
      if (e.button === 0 && at >= 0) tryPlay(idAt(at));
      return;
    }
    const flick = g.y - e.clientY > 46;
    const again = !g.moved && g.held === arena.focus;
    if (arena.focus >= 0 && (flick || again)) tryPlay(idAt(arena.focus));
  }, on);
  // After a touch the browser clicks on whatever is there by then: the colour wheel that this very card has opened, and it would close.
  canvas.addEventListener('touchend', (e) => touched && e.preventDefault(), { ...on, passive: false });
  canvas.addEventListener('pointercancel', () => (grip = null), on);
  // A finger "leaves the page" each time it is lifted. The card it has chosen stays up and waits for the second tap.
  document.addEventListener('pointerleave', (e) => (e as PointerEvent).pointerType === 'mouse' && !grip && inPlay() && focus(-1), on);

  // A freshly drawn playable card presents itself.
  const present = effect(() => {
    const h = hud.value;
    if (!h?.settled) return;
    if (h.view.phase === 'drawn' && h.view.turn === h.view.me && h.view.drawn !== null) {
      arena.setFocus(arena.hands[0]!.findIndex((c) => c.id === h.view.drawn));
    }
  });

  return {
    dispose: () => {
      life.abort();
      linger(-1, 0);
      present();
      canvas.style.cursor = 'default';
    },
    key: (e) => {
      if (e.key === 'Escape') {
        if (!prompt.value) return false;
        prompt.value = null;
        return true;
      }
      const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
      if (digit) {
        const choosing = prompt.value?.kind === 'color' || (hud.value?.view.phase === 'openingColor' && isMyTurn());
        if (choosing && Number(digit) <= 4) chooseColor((Number(digit) - 1) as Color);
        return choosing;
      }
      if (e.code === 'KeyA') {
        if (!e.repeat) quickPlay();
        return true;
      }
      if (e.code === 'KeyL') {
        if (!e.repeat) setLazy(!lazy.value);
        return true;
      }
      if (prompt.value) return false;
      // Enter and Space still press whichever control is focused.
      const onControl = !!(e.target as HTMLElement).closest('button, [role=button]');
      const count = arena.hands[0]?.length ?? 0;
      switch (e.code) {
        case 'ArrowLeft':
          if (count) focus(arena.focus <= 0 ? count - 1 : arena.focus - 1);
          pilot.hold();
          return true;
        case 'ArrowRight':
          if (count) focus((arena.focus + 1) % count);
          pilot.hold();
          return true;
        case 'ArrowUp':
        case 'Enter':
          if (e.code === 'Enter' && onControl && arena.focus < 0) return false;
          if (arena.focus >= 0) tryPlay(idAt(arena.focus));
          return true;
        case 'KeyD':
          if (!e.repeat) draw();
          return true;
        case 'KeyC':
          if (!e.repeat) catchThem();
          return true;
        case 'Space':
          if (onControl) return false;
          // While there is nothing to shout, it plays the turn instead.
          if (!e.repeat) (calling() === 'none' ? quickPlay : callAnun)();
          return true;
        default:
          return false;
      }
    },
  };
}
