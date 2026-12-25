import type { Quaternion, Vector3 } from 'three';
import { pickHand, type HandBox, type HandPlan, type HandSlot, type RowArc } from './layout';

/**
 * How the player looks through the own hand. A chosen card is pulled up between its neighbours, and those on its right
 * move over like a harmonica until it can be read. It never leaves its place in the stack: whoever comes to the front of
 * others has to go through them, however fast it is done.
 */

/** A wide hand is cupped: every card turns a little towards its owner, by this share of its lean. */
const CUP = 0.3;
/** The hand leans back a little, like cards somebody really holds. All of it is one slanted plane, the chosen card too. */
export const PITCH = 0.2;
/** Depth between two resting neighbours, as a share of the nearness scale. */
export const NEAR_STEP = 0.0011;
/** Cards that make room move this much closer together, as a share of the strip each of them shows. */
const GIVE = 0.42;
/** How far a row in front goes down for a card behind it, in card heights. */
const DIP = 0.38;

export interface HeldPose {
  /** Middle of the card on the screen, in pixels. */
  x: number;
  y: number;
  /** Lean on the screen, and turn around the upright axis of the hand. */
  roll: number;
  yaw: number;
  grow: number;
  /** How near it is, in units of the nearness scale. */
  near: number;
}

export interface HandView {
  W: number;
  H: number;
  portrait: boolean;
  box: HandBox;
  /** One pixel, in units of the nearness scale. */
  px: number;
}

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const smooth = (u: number): number => u * u * (3 - 2 * u);

/** How far each card of the row moves along its arc so that card `k` can be seen, in pixels. */
function partings(arc: RowArc, k: number, w: number, grow: number): number[] {
  const { n, strip } = arc;
  const out = Array.from({ length: n }, () => 0);
  if (k >= n - 1) return out;
  const push = Math.max(0, w * (grow * 0.5 + 0.42) - strip);
  const give = strip * GIVE;
  // Whatever the gaps between them cannot take up is left over for the last card. If the row is full, the chosen card gives way instead.
  const rest = Math.max(0, push - (n - 2 - k) * give);
  const back = Math.max(0, rest - arc.spare);
  for (let j = 0; j < n; j++) out[j] = j > k ? Math.max(0, push - (j - k - 1) * give) - back : -Math.max(0, back - (k - j) * give);
  return out;
}

/** Where every card of the hand belongs while card `focus` is looked at (-1: none). `nudge` is how far a card stands out by itself, in pixels. */
export function heldPoses(plan: HandPlan, focus: number, view: HandView, nudge: (i: number) => number): HeldPose[] {
  const { slots, arcs, cardH, rows } = plan;
  const { W, H, box, px } = view;
  const chosen = slots[focus];
  const grow = clamp((H * (view.portrait ? 0.17 : 0.24)) / cardH, 1.16, 1.55);
  const row = chosen ? arcs[chosen.row]! : null;
  const apart = chosen && row ? partings(row, focus - row.first, chosen.w, grow) : [];
  /** The hollow of the hand at one place: its ends come forward, and every card lies flat against it. */
  const hollow = (s: HandSlot, mid: number): number => (CUP / 2) * Math.abs(s.angle * (s.x - mid));

  return slots.map((slot, i) => {
    const arc = arcs[slot.row]!;
    const by = slot.row === chosen?.row ? apart[i - arc.first]! : 0;
    const s = by && arc.radius ? along(slot, arc, by) : slot;
    const pose: HeldPose = { x: s.x, y: s.y, roll: s.angle, yaw: rows > 1 ? 0 : s.angle * CUP, grow: 1, near: i * NEAR_STEP + slot.row * 0.05 };
    // Along the card's own spoke of the fan, away from the grip.
    const rise = (far: number): void => {
      pose.x -= Math.sin(s.angle) * far;
      pose.y -= Math.cos(s.angle) * far;
    };
    if (i === focus) {
      pose.grow = grow;
      rise(cardH * (0.16 + (grow - 1) * 0.5));
      // Up and out of the fan, but only as far as the space kept free above the hand.
      pose.y = clamp(pose.y, box.bottom - box.budget - box.lift + (cardH * grow) / 2, box.bottom - (cardH * grow) / 2);
      pose.roll *= 0.5;
      pose.x = clamp(pose.x, (s.w * grow) / 2 + 5, W - (s.w * grow) / 2 - 5);
    } else {
      rise(nudge(i));
      // The rows in front of it go down where they would hide it.
      if (chosen && slot.row > chosen.row) pose.y += cardH * DIP * smooth(clamp((1.75 - Math.abs(s.x - chosen.x) / s.w) / 0.75, 0, 1));
      pose.x = clamp(pose.x, s.w / 2 + 2, W - s.w / 2 - 2);
    }
    if (rows === 1) {
      const first = slots[0]!;
      // As deep as the hollow is at its slot, enough to clear the card it lies on, and from there along its own plane.
      pose.near += (hollow(s, arc.x) - hollow(first, arc.x) + 0.9 * s.w * CUP * (first.angle - s.angle) - Math.tan(pose.yaw) * (pose.x - s.x)) * px;
    }
    return pose;
  });
}

/** The place on the arc that is `by` pixels further along. */
function along(slot: HandSlot, arc: RowArc, by: number): HandSlot {
  const lean = -slot.angle + by / arc.radius;
  return { ...slot, x: arc.x + arc.radius * Math.sin(lean), y: arc.y + arc.radius * (1 - Math.cos(lean)), angle: -lean };
}

/** Which card is seen at this point of the screen, wherever it has moved to. For a finger that comes down on it. */
export function seenAt(plan: HandPlan, poses: readonly HeldPose[], focus: number, x: number, y: number, slack = 0): number {
  const slots = plan.slots.map((s, i) => ({ ...s, x: poses[i]!.x, y: poses[i]!.y, angle: poses[i]!.roll }));
  const chosen = plan.slots[focus];
  // Only the rows in front of it can cover the chosen card. Its neighbours have made room.
  if (chosen && over(plan, chosen, poses[focus]!, x, y, slack) && pickHand({ ...plan, slots: slots.filter((s) => s.row > chosen.row) }, x, y, 0) < 0) return focus;
  const at = pickHand({ ...plan, slots }, x, y, slack);
  // A finger that just misses the cards still means the nearest one.
  return at < 0 && !slack ? seenAt(plan, poses, focus, x, y, 10) : at;
}

/**
 * Which card a pointer that goes over the hand looks at. This goes by where the cards rest: they part under the pointer,
 * and if that counted, the choice would flicker between two of them. The chosen card also keeps it above the hand.
 */
export function browseAt(plan: HandPlan, poses: readonly HeldPose[], focus: number, x: number, y: number): number {
  const chosen = plan.slots[focus];
  if (chosen && y < chosen.y - plan.cardH / 2 && over(plan, chosen, poses[focus]!, x, y, 10)) return focus;
  const at = pickHand(plan, x, y);
  // On the border of two cards an unsteady hand stays with the one it has.
  if (chosen && at >= 0 && Math.abs(at - focus) === 1 && plan.slots[at]!.row === chosen.row) {
    const back = Math.sign(chosen.x - plan.slots[at]!.x) * Math.min(6, plan.arcs[chosen.row]!.strip * 0.12);
    if (pickHand(plan, x + back, y) === focus) return focus;
  }
  return at < 0 && chosen && over(plan, chosen, poses[focus]!, x, y, 0) ? focus : at;
}

/** Whether a point is on the raised card. */
function over(plan: HandPlan, slot: HandSlot, { x: cx, y: cy, roll, grow }: HeldPose, x: number, y: number, slack: number): boolean {
  const u = (x - cx) * Math.cos(roll) - (y - cy) * Math.sin(roll);
  const v = (x - cx) * Math.sin(roll) + (y - cy) * Math.cos(roll);
  return Math.abs(u) <= (slot.w * grow) / 2 && Math.abs(v) <= (plan.cardH * grow) / 2 + slack;
}

/** Something that follows its target like on a soft spring: it starts gently, never swings over, and any frame rate looks the same. */
export class Follow {
  private readonly v = new Float64Array(8);

  stop(): void {
    this.v.fill(0);
  }

  /** One number, `d` away from where it belongs. Returns how far away it is after `dt`. */
  private next(k: number, d: number, pull: number, dt: number, left: number): number {
    const go = (this.v[k]! + pull * d) * dt;
    this.v[k] = (this.v[k]! - pull * go) * left;
    return (d + go) * left;
  }

  step(c: { p: Vector3; q: Quaternion; s: number; tp: Vector3; tq: Quaternion; ts: number }, pull: number, dt: number): void {
    const left = Math.exp(-pull * dt);
    const { p, q, tp, tq } = c;
    p.set(tp.x + this.next(0, p.x - tp.x, pull, dt, left), tp.y + this.next(1, p.y - tp.y, pull, dt, left), tp.z + this.next(2, p.z - tp.z, pull, dt, left));
    // The same turn can be written with either sign. The shorter way is the one with the same.
    if (q.dot(tq) < 0) {
      q.set(-q.x, -q.y, -q.z, -q.w);
      for (let k = 3; k < 7; k++) this.v[k] = -this.v[k]!;
    }
    q.set(
      tq.x + this.next(3, q.x - tq.x, pull, dt, left),
      tq.y + this.next(4, q.y - tq.y, pull, dt, left),
      tq.z + this.next(5, q.z - tq.z, pull, dt, left),
      tq.w + this.next(6, q.w - tq.w, pull, dt, left),
    ).normalize();
    c.s = c.ts + this.next(7, c.s - c.ts, pull, dt, left);
  }
}
