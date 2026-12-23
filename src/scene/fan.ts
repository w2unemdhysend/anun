import { Euler, Quaternion, Vector3 } from 'three';

/**
 * How a rival holds cards: a fan that stands on the table in front of them, backs to the middle and tops leaning a little
 * towards the holder. The cards splay into a low arch, and the outer ones curl back around whoever holds them. Every card
 * always shows a slice of itself, so a hand can be counted at a glance.
 *
 * Numbers are in card widths, in the frame of the hand: x along the edge of the table, y up, z towards its middle.
 * The player's own hand follows the same idea in pixels (planHand in layout.ts).
 */

const RAD = Math.PI / 180;
/** The cards lean back towards their holder. */
export const PITCH = 11 * RAD;
/** Each card lies on the one before it a little aslant, like tiles on a roof: every face catches the light on its own. */
const TILE = 0.09;
/** At the least this much of depth from one card to the next, unless the hand is so long that it would add up. */
const DEPTH = 0.006;

/** The lowest corner of a hand is this far over the table. */
export const FEET = 0.03;
/**
 * Seen from above, whatever is farther away also looks higher. Across the table, outer cards are held lower by this share of
 * it, so the arch stays an arch. At the sides the curl leads across the picture instead of up, and there is nothing to make up for.
 */
const SINK = 0.8;

/** A hand at its place in the room. */
export interface FanSpot {
  /** The point of the table under the middle of the hand. */
  pos: Vector3;
  /** Which way the backs look: 0 is straight to the viewer, counter-clockwise from above. */
  yaw: number;
  /** Size of a card. */
  scale: number;
  /** 1 or -1: which end of the hand has the front card. It is always the one nearer to the viewer. */
  side: number;
}

export interface HeldCard {
  /** Middle of the card. */
  x: number;
  y: number;
  z: number;
  /** Turn around the vertical. */
  phi: number;
  /** Lean within the arch, counter-clockwise. */
  roll: number;
}

/** How much of a card shows beside its neighbour: nearly half in a small hand, a clear rib in a very big one. */
export const sliceOf = (n: number): number => (n < 2 ? 0 : n <= 8 ? 0.45 - 0.0125 * Math.max(0, n - 4) : n <= 16 ? 0.28 - (0.08 * (n - 9)) / 7 : 3 / (n - 1));

/** How far the outer cards turn away to either side. */
const wrapOf = (n: number): number => RAD * (n < 2 ? 0 : n < 4 ? 8 : Math.min(20, 14 + (n - 4) * 1.5));

const SPLAY = [0, 0, 6, 10, 14, 18, 21.5, 25, 28];
/** From the lean of the first card to the lean of the last one. */
export const splayOf = (n: number): number => RAD * (SPLAY[n] ?? Math.min(40, 28 + (n - 8) * 1.72));

const DEEP = new Map<number, number[]>();
/** How far in front of the first card each of `n` cards is, on top of the bend itself. */
function deepOf(n: number): number[] {
  let deep = DEEP.get(n);
  if (!deep) {
    const slice = sliceOf(n);
    const turn = (wrapOf(n) * 2) / (n - 1);
    deep = [0];
    for (let i = 1; i < n; i++) {
      // On the outside of a bend the edge of a card would come through the next one, more so at the corner of a card that leans.
      const lean = Math.max(Math.abs((2 * i) / (n - 1) - 1), Math.abs((2 * i - 2) / (n - 1) - 1)) * (splayOf(n) / 2);
      deep.push(deep[i - 1]! + Math.min(DEPTH, 0.12 / n) + Math.max(0, turn * (0.5 - slice / 2 + 0.75 * Math.sin(lean)) - slice * TILE));
    }
    DEEP.set(n, deep);
  }
  return deep;
}

/** Card `f` of `n`, from the one behind to the one in front; they go from left to right. `f` may lie between two cards. */
export function heldCard(f: number, n: number, sink = SINK): HeldCard {
  if (n < 2) return { x: 0, y: 0, z: 0, phi: 0, roll: 0 };
  const t = (2 * f) / (n - 1) - 1;
  const wrap = wrapOf(n);
  const slice = sliceOf(n);
  const turn = (wrap * 2) / (n - 1);
  const radius = slice / (2 * Math.sin(turn / 2));
  const phi = t * wrap;
  const deep = deepOf(n);
  const under = Math.min(n - 2, Math.floor(f));
  const front = deep[under]! + (deep[under + 1]! - deep[under]!) * (f - under);
  const curl = (Math.cos(phi) - 1) * radius;
  const half = splayOf(n) / 2;
  const drop = 1.5 * Math.sin(wrap) * radius * Math.tan(half / 2);
  // They slide down along the leaning plane of the hand, so a lower card also comes a little forward.
  const y = -t * t * drop + sink * curl;
  return { x: Math.sin(phi) * radius, y, z: curl + front - y * Math.tan(PITCH), phi: phi + TILE, roll: -t * half };
}

const Y = new Vector3(0, 1, 0);
const LEAN = new Quaternion();
const E = new Euler();
const P = new Vector3();

const pose = (c: HeldCard, way: number, out: Quaternion): Quaternion => out.setFromEuler(E.set(-PITCH, c.phi * way, c.roll * way, 'YXZ'));

/** The lowest corner of a hand of `n` cards, from the middle of its middle card: it belongs to one of the two outer ones. */
function lowOf(n: number, sink: number): number {
  let low = 0;
  for (const f of [0, n - 1]) {
    const c = heldCard(f, n, sink);
    pose(c, 1, LEAN);
    for (const x of [-0.5, 0.5]) low = Math.min(low, c.y + P.set(x, -0.75, 0).applyQuaternion(LEAN).y);
  }
  return low;
}

/** Where card `f` of `n` is in the room. The hand rests on the table, however many cards there are. */
export function hold(spot: FanSpot, f: number, n: number, at: Vector3, q: Quaternion): void {
  const sink = SINK * Math.cos(spot.yaw) ** 2;
  const c = heldCard(f, n, sink);
  const way = spot.side < 0 ? -1 : 1;
  q.setFromAxisAngle(Y, spot.yaw);
  at.set(c.x * way, c.y - lowOf(n, sink), c.z - heldCard((n - 1) / 2, n, sink).z).multiplyScalar(spot.scale).applyQuaternion(q).add(spot.pos);
  at.y += FEET;
  q.multiply(pose(c, way, LEAN));
}

/** The outermost corners of all hands from one card to thirty, in the frame of the hand: whoever makes room for them has room for any. */
export function solid(): Vector3[] {
  const spot: FanSpot = { pos: new Vector3(), yaw: 0, scale: 1, side: 1 };
  const [at, q] = [new Vector3(), new Quaternion()];
  const all: Vector3[] = [];
  for (let n = 1; n <= 30; n++) {
    for (let f = 0; f < n; f++) {
      hold(spot, f, n, at, q);
      for (const x of [-0.52, 0.52]) {
        for (const y of [-0.77, 0.77]) {
          const p = new Vector3(x, y, 0).applyQuaternion(q).add(at);
          all.push(p, new Vector3(-p.x, p.y, p.z));
        }
      }
    }
  }
  // Looked at from many sides, spread evenly over a ball.
  const out = new Set<Vector3>();
  for (let i = 0; i < 160; i++) {
    const up = 1 - (2 * i + 1) / 160;
    const a = i * 2.399963;
    const way = P.set(Math.cos(a) * Math.sqrt(1 - up * up), up, Math.sin(a) * Math.sqrt(1 - up * up)).clone();
    out.add(all.reduce((best, p) => (p.dot(way) > best.dot(way) ? p : best)));
  }
  return [...out];
}
