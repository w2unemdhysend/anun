export const clockOf = (time: number): string => `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}`;

/** Sets a text or a style only when it has changed: most of them stay the same for many frames. */
export class Pen {
  private readonly was = new Map<string, unknown>();
  private readonly at = new Map<string, HTMLElement>();

  /** For the ref of an element. */
  ref = (key: string) => (el: HTMLElement | null): void => {
    if (el) this.at.set(key, el);
    else this.at.delete(key);
    this.was.delete(key);
  };

  private fresh(key: string, value: unknown): HTMLElement | null {
    const el = this.at.get(key);
    if (!el || this.was.get(key) === value) return null;
    this.was.set(key, value);
    return el;
  }
  text(key: string, value: string): void {
    const el = this.fresh(key, value);
    if (!el) return;
    // The same node with other letters: no node comes or goes, and nothing has to be asked for its style again.
    const at = el.firstChild;
    if (at instanceof Text && at === el.lastChild) at.data = value;
    else el.textContent = value;
  }
  /** A share from 0 to 1 as a length, in steps nobody can see. */
  bar(key: string, share: number): void {
    const v = Math.round(Math.min(1, Math.max(0, share)) * 200) / 200;
    const el = this.fresh(key, v);
    if (el) el.style.setProperty('--v', String(v));
  }
  mark(key: string, state: string): void {
    const el = this.fresh(key, state);
    if (el) el.dataset.is = state;
  }
  place(key: string, spot: { x: number; y: number; turn: number } | null): void {
    const css = spot ? `translate(${Math.round(spot.x)}px, ${Math.round(spot.y)}px) rotate(${spot.turn.toFixed(2)}rad)` : '';
    const el = this.fresh(key, css);
    if (!el) return;
    el.hidden = !spot;
    if (spot) el.style.transform = css;
  }
}
