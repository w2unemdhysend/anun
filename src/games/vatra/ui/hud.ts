import type { Hero, Sight } from '../types';
import { SIN, spanOf } from '../view/frames';
import { clockOf, Pen } from './pen';

/** The numbers of the fight that change all the time. They go straight into the page, and only when they really are new. */

export { clockOf } from './pen';

/** Where a line from the middle of the window towards (dx, dy) meets the frame `pad` inside its edge. */
export function edgeOf(dx: number, dy: number, w: number, h: number, pad: number): { x: number; y: number } {
  const [halfW, halfH] = [w / 2 - pad, h / 2 - pad];
  const k = Math.min(halfW / Math.abs(dx || 1e-9), halfH / Math.abs(dy || 1e-9));
  return { x: w / 2 + dx * k, y: h / 2 + dy * k };
}

export interface Spot {
  x: number;
  z: number;
}
/** Which way something is, when it cannot be seen: `middle` is what the picture shows in its middle. */
export function wayTo(to: Spot, middle: Spot, w: number, h: number): { x: number; y: number; turn: number } | null {
  const span = spanOf(w, h);
  // The camera looks down at a slant, so a step away from the viewer is shorter.
  const [dx, dy] = [to.x - middle.x, (to.z - middle.z) * SIN];
  if (Math.abs(dx) < span.w - 0.5 && Math.abs(dy) < span.h - 0.5) return null;
  return { ...edgeOf(dx, dy, w, h, Math.min(72, w * 0.11)), turn: Math.atan2(dy, dx) + Math.PI / 2 };
}

export class Hud {
  private readonly pen = new Pen();
  readonly ref = this.pen.ref;

  paint(s: Sight, seat: number, level: string, middle: Spot): void {
    const { pen } = this;
    pen.text('clock', clockOf(s.time));
    pen.text('level', level);
    pen.bar('fire', s.fire);
    pen.mark('fire', s.fire < 0.2 ? 'low' : 'fine');
    const souls = s.need ? s.xp / s.need : 0;
    let mine: Hero | undefined;
    for (const h of s.heroes) {
      if (h.id === seat) mine = h;
      pen.bar(`hp${h.id}`, h.down ? h.revive : h.hp / h.maxHp);
      pen.bar(`shield${h.id}`, h.shield / h.maxHp);
      pen.bar(`xp${h.id}`, souls);
      pen.mark(`hero${h.id}`, h.gone ? 'gone' : h.down ? 'down' : h.hp < h.maxHp * 0.3 ? 'weak' : 'fine');
    }
    if (!mine) return;
    const wait = mine.waitMax ? mine.wait / mine.waitMax : 0;
    pen.bar('skill', wait);
    pen.mark('skill', mine.wait > 0 ? 'wait' : 'ready');
    pen.text('wait', mine.wait > 0 ? String(Math.ceil(mine.wait)) : '');
    this.point(s, mine, middle);
  }

  /** The bar at the top for a champion or Morok. */
  foe(hp: number): void {
    this.pen.bar('foe', hp);
  }

  private point(s: Sight, me: Hero, middle: Spot): void {
    const way = (to: Spot) => wayTo(to, middle, innerWidth, innerHeight);
    for (let id = 0; id < 4; id++) {
      const h = s.heroes.find((one) => one.id === id);
      this.pen.place(`to${id}`, h && h !== me && h.down && !h.gone ? way(h) : null);
    }
    const dawn = s.foes.some((f) => f.kind === 'morok');
    s.braziers.forEach((b, i) => this.pen.place(`fire${i}`, dawn && b.lit < 1 ? way(b) : null));
  }
}
