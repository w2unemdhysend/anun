import { Vector3, type PerspectiveCamera } from 'three';
import { bite, CARD_H, CARD_W, hull, type Pt, type Rect, type TableLayout } from './layout';

/**
 * Where the two piles lie. The layout decides what is around the table; this decides, on that table, where the player takes cards
 * from and where everybody puts them. Pure maths: nothing here draws.
 *
 * pair: side by side in the middle. mirror: the same the other way round. left, right: played cards in the middle, the deck beside them.
 * farLeft, farRight: the deck in one of the far corners. bare: played cards only.
 */
export const SPREADS = ['pair', 'mirror', 'left', 'right', 'farLeft', 'farRight', 'bare'] as const;
export type SpreadId = (typeof SPREADS)[number];

/** Where the deck would like to be, in shares of the cloth, and how it is turned: its far end points to the edge it lies at. */
const WISH = {
  left: { x: -0.6, z: 0.1, twist: 0.2 },
  right: { x: 0.6, z: 0.1, twist: -0.2 },
  farLeft: { x: -0.46, z: -0.56, twist: 0.5 },
  farRight: { x: 0.46, z: -0.56, twist: -0.5 },
} as const;
/** The heap of played cards: how far its untidy corners reach from its middle, and how high it gets. */
const HEAP = { r: 0.98, high: 0.3 };
/** Free cloth between the deck and the rail. */
const BRIM = 0.12;
/** How finely the cloth is searched, in card widths. */
const STEP = 0.16;

const seen = (cam: PerspectiveCamera, l: TableLayout, x: number, y: number, z: number): Pt => {
  const p = new Vector3(x, y, z).project(cam);
  return { x: ((p.x + 1) / 2) * l.W, y: ((1 - p.y) / 2) * l.H };
};
/** The corners of a card that lies here. */
const foot = (x: number, z: number, twist: number): Pt[] => {
  const [c, s] = [Math.cos(twist), Math.sin(twist)];
  return [-1, 1].flatMap((i) => [-1, 1].map((k) => ({ x: x + (i * CARD_W * c) / 2 + (k * CARD_H * s) / 2, y: z - (i * CARD_W * s) / 2 + (k * CARD_H * c) / 2 })));
};
const block = (cam: PerspectiveCamera, l: TableLayout, x: number, z: number, twist: number, high: number): Pt[] => hull(foot(x, z, twist).flatMap((p) => [seen(cam, l, p.x, 0, p.y), seen(cam, l, p.x, high, p.y)]));
/** The deck as it is once everybody holds seven cards; before that there are no hands it could touch. A crowd plays with two decks, and thinner cards. */
const highOf = (l: TableLayout): number => {
  const n = l.seats.length + 1;
  return n > 6 ? (216 - 7 * n) * 0.0056 : (108 - 7 * n) * 0.0082;
};

/** The outline of the deck on the screen. */
export const deckShape = (l: TableLayout, cam: PerspectiveCamera): Pt[] => block(cam, l, l.drawPos.x, l.drawPos.z, l.drawTwist, highOf(l));
/** The outline of the played cards on the screen. */
export const heapShape = (l: TableLayout, cam: PerspectiveCamera): Pt[] =>
  hull(Array.from({ length: 10 }, (_, i) => (i / 10) * Math.PI * 2).flatMap((a) => [0, HEAP.high].map((y) => seen(cam, l, l.discardPos.x + Math.cos(a) * HEAP.r * 0.82, y, l.discardPos.z + Math.sin(a) * HEAP.r))));

/** The same table with the piles where the player wants them, or as near to that as rivals and controls allow. */
export function placePiles(l: TableLayout, id: SpreadId, cam: PerspectiveCamera): TableLayout {
  if (id === 'pair') return l;
  const put = (draw: Vector3, discard: Vector3, drawTwist: number, deck = true): TableLayout => ({ ...l, drawPos: draw, discardPos: discard, centre: seen(cam, l, discard.x, 0, discard.z), drawTwist, deck });
  if (id === 'mirror') return put(flip(l.drawPos), flip(l.discardPos), -l.drawTwist);
  const middle = new Vector3(0, 0, 0);
  if (id === 'bare') return put(middle.clone(), middle, 0, false);

  const wish = WISH[id];
  const side = Math.sign(wish.x);
  const [X, Z] = [l.table.x, l.table.z];
  const [wx, wz] = [wish.x * X, wish.z * Z];
  const hand: Rect = { x: l.hand.x0, y: l.hand.bottom - l.hand.budget - l.hand.lift, w: l.hand.x1 - l.hand.x0, h: l.hand.budget + l.hand.lift };
  const taken = [...l.docks, ...l.bars, l.strip, hand, ...l.seats.map((s) => s.badge)];
  const tall = highOf(l);
  let best: { x: number; z: number; twist: number } | null = null;
  let least = Infinity;
  // A corner deck may lie straighter where it would touch somebody's cards.
  for (const twist of [wish.twist, wish.twist * 0.4, wish.twist * 1.7]) {
    for (let x = side * STEP; Math.abs(x) < X; x += side * STEP) {
      for (let z = -Z; z < Z; z += STEP) {
        const far = Math.hypot(x - wx, z - wz) + Math.abs(twist - wish.twist) * 0.6;
        // Nothing found here can be better than what there is.
        if (far >= least || Math.hypot(x, z) < 1.42) continue;
        if (foot(x, z, twist).some((p) => (p.x / (X - BRIM)) ** 2 + (p.y / (Z - BRIM)) ** 2 > 1)) continue;
        const shape = block(cam, l, x, z, twist, tall);
        if (taken.some((r) => bite(shape, r) > 0) || l.seats.some((s) => bite(shape, s.fan) > 0.5)) continue;
        // The arrows run round the played cards. A deck beside them has other places to go; one in a corner has to be seen as
        // lying in a corner, so on a small table it may cover a little of them.
        const over = bite(shape, l.ring);
        const cost = far + (over <= 0.5 ? 0 : wish.z < 0 ? 0.3 + over / l.ppu : 4);
        if (cost < least) [best, least] = [{ x, z, twist }, cost];
      }
    }
  }
  // So full that the deck finds no place of its own: both lie in the middle after all, the deck at least on the right side.
  if (!best) return placePiles(l, side < 0 ? 'pair' : 'mirror', cam);
  return put(new Vector3(best.x, 0, best.z), middle, best.twist);
}

const flip = (v: Vector3): Vector3 => v.clone().setX(-v.x);
