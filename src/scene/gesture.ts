/**
 * How a hand moves a card. Machines move in even arcs that all look alike; people swing back a little before they
 * throw, are fastest before the middle of the way, let go early and leave the rest to the table. Every number is a
 * share: of the way, of the height the flight asked for, or a turn in radians.
 */
export const GESTURES = ['toss', 'slap', 'pull', 'deal'] as const;
/** An easy throw onto the pile; a card brought down hard; a card taken off the pile; a flick from the dealer. */
export type GestureId = (typeof GESTURES)[number];

export interface Pose {
  /** Share of the way. */
  go: number;
  /** How far short of its place it still is, in card heights: a tossed card touches the table early and slides the rest. */
  slip: number;
  /** Swing backwards, in card heights. */
  back: number;
  lift: number;
  sway: number;
  /** Nose up or down along the way. */
  pitch: number;
  /** Tilt to one side of the way. */
  roll: number;
  /** Spin on the spot, on top of the direction it ends in. */
  turn: number;
  /** How far it has turned from how it lay to how it will lie. */
  flip: number;
  bend: number;
}

/** What makes one movement differ from the next. */
export interface Touch {
  lift: number;
  sway: number;
  wind: number;
  /** Which way and how much the wrist turns, -1 to 1. */
  wrist: number;
}

const rnd = (n: number): number => {
  const s = Math.sin(n * 91.345 + 47.853) * 24634.6345;
  return s - Math.floor(s);
};
export function touchOf(seed: number): Touch {
  const wrist = rnd(seed + 0.4) * 2 - 1;
  return {
    lift: 0.82 + rnd(seed + 0.1) * 0.36,
    sway: 0.7 + rnd(seed + 0.2) * 0.6,
    wind: 0.75 + rnd(seed + 0.3) * 0.5,
    // Never quite straight: that is what a machine does.
    wrist: Math.sign(wrist || 1) * (0.25 + 0.75 * Math.abs(wrist)),
  };
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * t * (t * (6 * t - 15) + 10);
};
/** 0 at both ends, 1 at `top`. It sets out and ends without a jerk, unless something `falls`: that gathers speed. */
const hump = (u: number, top: number, falls = false): number => {
  if (u <= 0 || u >= 1) return 0;
  const x = u < top ? u / top : (u - top) / (1 - top);
  if (u < top) return x * x * (3 - 2 * x);
  return falls ? 1 - x * x : 1 - x * x * (3 - 2 * x);
};
/** The speed of an arm: quick to start, fastest at two fifths, still moving when it lets go. */
const reach = (s: number): number => s * s * (4 - 4.5 * s + 1.5 * s * s);

const pose: Pose = { go: 0, slip: 0, back: 0, lift: 0, sway: 0, pitch: 0, roll: 0, turn: 0, flip: 0, bend: 0 };

/**
 * Somebody who thinks draws a card a little out of the hand, puts it back and tries another one.
 * Which card it is, and how far it is out, from 0 to 1.
 */
export function ponder(time: number, seat: number, n: number): { card: number; up: number } {
  const beat = time / 1.35 + seat * 0.37;
  const card = Math.floor(rnd(Math.floor(beat) * 7 + seat) * n);
  return { card, up: hump(beat % 1, 0.4) };
}

/** The same object every time: read it before you ask again. */
export function gesture(id: GestureId, u: number, t: Touch): Pose {
  const p = pose;
  if (u <= 0) {
    p.go = p.slip = p.back = p.lift = p.sway = p.pitch = p.roll = p.turn = p.flip = p.bend = 0;
    return p;
  }
  p.slip = 0;
  const s = Math.max(0, (u - 0.16) / 0.84);
  if (id === 'toss') {
    p.go = reach(s);
    p.slip = (0.16 + 0.1 * Math.abs(t.wrist)) * smooth(0.3, 0.9, u);
    p.back = 0.2 * t.wind * hump(Math.min(1, u / 0.42), 0.4);
    p.lift = hump(u, 0.42, true) * t.lift;
    p.sway = hump(u, 0.45) * t.sway;
    p.pitch = -0.3 * t.wind * hump(Math.min(1, u / 0.5), 0.36) + 0.2 * hump(s, 0.55);
    p.roll = 0.28 * t.wrist * hump(u, 0.5);
    // The wrist turns out as it lets go, and the table brings the last of the spin to rest.
    p.turn = t.wrist * (0.95 * hump(u, 0.5) + 0.2 * smooth(0.5, 1, u));
    p.flip = smooth(0.08, 0.78, u);
    p.bend = 0.75 * hump(Math.min(1, u / 0.62), 0.4);
  } else if (id === 'slap') {
    // Up high, a breath, and down.
    p.go = smooth(0.12, 0.72, u) * (0.6 + 0.4 * Math.max(0, (u - 0.6) / 0.4) ** 1.6);
    p.back = 0.26 * t.wind * hump(Math.min(1, u / 0.44), 0.42);
    p.lift = hump(u, 0.6, true) * t.lift;
    p.sway = 0.6 * hump(u, 0.5) * t.sway;
    p.pitch = -0.55 * hump(Math.min(1, u / 0.8), 0.6) + 0.25 * hump(u, 0.86);
    p.roll = 0.18 * t.wrist * hump(u, 0.5);
    p.turn = 0.5 * t.wrist * hump(u, 0.5);
    p.flip = smooth(0.06, 0.7, u);
    p.bend = 0.9 * hump(u, 0.62);
  } else if (id === 'pull') {
    // One finger drags it off the pile, then two take it.
    p.go = 0.07 * smooth(0, 0.3, u) + 0.93 * smooth(0.1, 1, u);
    p.back = 0;
    p.lift = hump(Math.max(0, (u - 0.1) / 0.9), 0.5) * t.lift;
    p.sway = hump(u, 0.5) * t.sway;
    p.pitch = -0.22 * hump(Math.min(1, u / 0.6), 0.45);
    p.roll = 0.3 * t.wrist * hump(u, 0.45);
    p.turn = 0.4 * t.wrist * hump(u, 0.4);
    p.flip = smooth(0.18, 0.94, u);
    p.bend = -0.6 * hump(Math.min(1, u / 0.45), 0.45) + 0.45 * hump(Math.max(0, (u - 0.2) / 0.8), 0.45);
  } else {
    p.go = 1 - (1 - smooth(0, 1, u ** 0.72)) ** 1.25;
    p.back = 0;
    p.lift = 0.5 * hump(u, 0.62) * t.lift;
    p.sway = 0.7 * hump(u, 0.5) * t.sway;
    p.pitch = 0.1 * hump(u, 0.3);
    p.roll = 0.14 * t.wrist * hump(u, 0.4);
    // It leaves the fingers spinning and is caught before it has turned all the way.
    p.turn = t.wrist * 2.6 * hump(u, 0.36);
    p.flip = smooth(0.34, 0.96, u);
    p.bend = 0.35 * hump(u, 0.25);
  }
  return p;
}
