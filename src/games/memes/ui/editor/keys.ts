import { useEffect } from 'preact/hooks';
import { modal } from '../../../../app/state';
import type { Bench } from './bench';

const ARROWS: Partial<Record<string, readonly [number, number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
/** One press moves a piece by this share of the sheet's width. With Shift it goes faster. */
const NUDGE = 0.005;
const FAST = 5;

/** The keyboard of a computer. It listens before everybody else, and takes only the keys that mean something here. */
export function useKeys(bench: Bench, root: { current: HTMLElement | null }): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const el = e.target as HTMLElement;
      const field = el.closest?.<HTMLElement>('input, textarea, select');
      if (modal.peek() || e.isComposing || (field && !root.current?.contains(field))) return;
      const mine = (): void => {
        e.preventDefault();
        e.stopPropagation();
      };
      if (e.ctrlKey || e.metaKey) {
        // The place of the key, not its letter: it has to work in every alphabet.
        if (e.altKey || (e.code !== 'KeyZ' && e.code !== 'KeyY')) return;
        mine();
        return bench.travel(e.code === 'KeyY' || e.shiftKey ? 'forth' : 'back');
      }
      if (e.altKey) return;
      const picked = bench.picked.peek() >= bench.locked && bench.picked.peek() >= 0;
      if (e.key === 'Escape') {
        if (!picked) return;
        mine();
        if (root.current?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
        return bench.pick(-1);
      }
      if (field) {
        // In a menu these keys would lead out of the field, but here it has more than one line.
        if (field.matches('textarea')) e.stopPropagation();
        return;
      }
      if (bench.moves && e.key === ' ' && !el.closest('button, a')) {
        mine();
        return bench.at.peek() === null ? bench.stop() : bench.run();
      }
      if (!picked) return;
      const arrow = ARROWS[e.key];
      if (arrow) {
        mine();
        bench.grab();
        const p = bench.piece.peek()!;
        const by = NUDGE * (e.shiftKey ? FAST : 1);
        const { w, h } = bench.sheet;
        const inside = (v: number): number => Math.round(Math.max(0, Math.min(1, v)) * 1000) / 1000;
        return bench.edit({ x: inside(p.x + arrow[0] * by), y: inside(p.y + (arrow[1] * by * w) / h) }, 'nudge');
      }
      if (e.key === 'Delete') {
        mine();
        return bench.remove();
      }
      // A button in focus is pressed by these two.
      if ((e.key === 'Enter' || e.key === ' ') && el.closest('button')) return;
      if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Enter') {
        // Letters go to the text field, whatever else has been clicked last.
        e.stopPropagation();
        if (e.key === 'Enter') e.preventDefault();
        bench.focusField();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
}
