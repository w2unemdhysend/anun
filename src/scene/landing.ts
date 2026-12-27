import { Vector3, type PerspectiveCamera } from 'three';
import { bite, type Pt, type Rect, type TableLayout } from './layout';
import { deckShape, heapShape } from './piles';

/** Where a thrown sticker comes to rest: a free place near whoever threw it. Pure maths on the picture, in pixels. */

export interface Room {
  /** Where it would like to lie. */
  near: Pt;
  /** The ground it has to stay on: a convex shape. */
  within: Pt[];
  /** What must not be covered. */
  taken: (Rect | Pt[])[];
  /** What may be covered if there is no better place. */
  spare?: Pt[][];
  /** How wide it should look. */
  size: number;
  /** Its height next to its width: the ground is seen at an angle. */
  flat: number;
}
export interface Landing extends Pt {
  size: number;
}

/** Where it is tight a sticker is smaller, but never so small that nobody can tell what is on it. */
const SMALLER = [1, 0.86, 0.74, 0.62];
/** Clear ground around it: it sways. */
const AIR = 1.08;

export const footOf = (l: Landing, flat: number): Rect => ({ x: l.x - l.size / 2, y: l.y - (l.size * flat) / 2, w: l.size, h: l.size * flat });

/** Round corners fit a round table better. */
const outline = (r: Rect): Pt[] => {
  const [cx, cy] = [r.w * 0.22, r.h * 0.22];
  return [0, r.w].flatMap((x) => [0, r.h].flatMap((y) => [{ x: r.x + (x || cx) - (x ? cx : 0), y: r.y + y }, { x: r.x + x, y: r.y + (y || cy) - (y ? cy : 0) }]));
};
const inside = (shape: Pt[], p: Pt): boolean => {
  let side = 0;
  for (let i = 0; i < shape.length; i++) {
    const [a, b] = [shape[i]!, shape[(i + 1) % shape.length]!];
    const turn = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    if (Math.abs(turn) < 1e-9) continue;
    if (side && Math.sign(turn) !== side) return false;
    side = Math.sign(turn);
  }
  return true;
};

/** The best free place, or null when there is none. `random` keeps two stickers in a row from lying on the very same spot. */
export function landing({ near, within, taken, spare = [], size, flat }: Room, random: () => number = Math.random): Landing | null {
  const xs = within.map((p) => p.x);
  const ys = within.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  for (const k of SMALLER) {
    const s = size * k;
    const step = s * 0.15;
    let best: Landing | null = null;
    let least = Infinity;
    for (let y = y0 + (s * flat) / 2; y <= y1; y += step * flat) {
      for (let x = x0 + s / 2; x <= x1; x += step) {
        const spot = { x, y, size: s };
        let cost = Math.hypot(x - near.x, y - near.y) / s + (random() - 0.5) * 0.3;
        if (cost >= least) continue;
        const foot = footOf({ ...spot, size: s * AIR }, flat);
        if (!outline(foot).every((p) => inside(within, p)) || taken.some((t) => bite(foot, t) > 0)) continue;
        for (const t of spare) cost += (bite(foot, t) / s) * 5;
        if (cost < least) [best, least] = [spot, cost];
      }
    }
    if (best) return best;
  }
  return null;
}

/** The ground around the boards of a game that covers its table. They stand in front of it, so the far edge of a sticker, which rocks up and down, needs some air below them. */
export function openRoom(near: Pt, boards: readonly Rect[], lying: readonly Landing[], flat: number, w: number, h: number): Room {
  const size = Math.max(66, Math.min(150, Math.min(w, h) * 0.2));
  const [rim, air] = [6, size * 0.13];
  return {
    near,
    within: [{ x: rim, y: rim + air }, { x: w - rim, y: rim + air }, { x: w - rim, y: h - rim }, { x: rim, y: h - rim }],
    taken: [...boards.filter((b) => b.w > 0).map((b) => ({ ...b, h: b.h + air })), ...lying.map((s) => footOf(s, flat))],
    size,
    flat,
  };
}

/** The free cloth of a card table for the sticker of one seat, counted from the player's own. */
export function tableRoom(l: TableLayout, cam: PerspectiveCamera, seat: number, lying: readonly Landing[]): Room {
  const see = (x: number, z: number): Pt => {
    const p = new Vector3(x, 0, z).project(cam);
    return { x: ((p.x + 1) / 2) * l.W, y: ((1 - p.y) / 2) * l.H };
  };
  const { x, z } = l.discardPos;
  const flat = Math.abs(see(x, z + 0.5).y - see(x, z - 0.5).y) / Math.abs(see(x + 0.5, z).x - see(x - 0.5, z).x);
  const size = Math.max(80, Math.min(190, Math.min(l.W, l.H) * 0.2));
  const top = l.hand.bottom - l.hand.budget - l.hand.lift;
  const spot = l.seats[seat - 1];
  const words = { ...l.strip, x: l.strip.x + l.strip.w * 0.22, w: l.strip.w * 0.56 };
  const near = spot ? see(spot.pos.x * 0.8, spot.pos.z * 0.8) : { x: l.W * (l.portrait ? 0.36 : 0.27), y: top - size * flat * 0.54 };
  return {
    near,
    within: l.felt,
    taken: [
      heapShape(l, cam),
      ...(l.deck ? [deckShape(l, cam)] : []),
      ...l.seats.flatMap((s) => [s.fan, s.badge]),
      ...l.docks,
      ...l.bars,
      { x: l.hand.x0, y: top, w: l.hand.x1 - l.hand.x0, h: l.hand.budget + l.hand.lift },
      ...lying.map((s) => footOf(s, flat)),
    ],
    // Words are written over a sticker, not under it. Still, it had better lie beside them.
    spare: [l.ring, [{ x: words.x, y: words.y }, { x: words.x + words.w, y: words.y }, { x: words.x + words.w, y: words.y + words.h }, { x: words.x, y: words.y + words.h }]],
    size,
    flat,
  };
}
