import { aimAt, project, type Lens, type Point, type Pose } from './camera';

/**
 * The room behind the shelf of games: cartridges lie on a table, and behind them stand the console and an old television.
 * Everything here is arithmetic in pixels; at the front edge of the table one of them is a pixel of the window.
 * x goes to the right, y down with the table at 0, z towards the player.
 */

/** What the camera looks at, how steeply, where in the window that is, and how large. */
export interface Shot {
  point: Point;
  tilt: number;
  at: readonly [number, number];
  zoom: number;
}
/** Where a cartridge is: the middle of its lower edge. `pitch` 90 lies on its back, 0 stands. */
export interface Hold {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
}
export interface Size {
  w: number;
  h: number;
  d: number;
}
export interface Plan {
  w: number;
  h: number;
  /** The television stands on a chest behind the console: a phone that is held upright has no room beside it. */
  tall: boolean;
  lens: Lens;
  cart: Size;
  /** Where every cartridge lies, and how high above the table. The legendary one comes last. */
  spots: { x: number; z: number; yaw: number; lift: number }[];
  /** The forged tray under the legendary cartridge, which has a size of its own. */
  tray: { x: number; z: number; w: number; h: number; d: number; cart: Size };
  /** The front of the television, its lower edge at y. */
  tv: { x: number; y: number; z: number; w: number; h: number; d: number };
  /** The middle of the glass. `share` is how large the picture of the window is on it. */
  glass: { x: number; y: number; z: number; w: number; h: number; share: number };
  /** `neck` is how wide the rim around the slot is. */
  deck: { x: number; z: number; w: number; h: number; d: number; collar: number; slot: number; neck: number };
  shots: { rest: Shot; look: Shot; screen: Shot };
}

const mix = (a: number, b: number, k: number): number => a * (1 - k) + b * k;
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
/** Starts and ends at rest, like a hand and like a camera on rails. */
export const glide = (k: number): number => k * k * k * (k * (k * 6 - 15) + 10);
const part = (t: number, from: number, to: number): number => clamp((t - from) / (to - from), 0, 1);

/** Nobody puts four cartridges down in line. */
const YAW = [-3.5, 2.5, -2, 4];
/** How much of a cartridge goes into the console. */
const DEEP = 0.36;
/** The legendary cartridge and its tray, all in widths of an ordinary cartridge. Its picture is 900 by 956. */
const CROWN = { w: 1.1, h: 1.168, side: 0.1, lip: 0.2, back: 0.08, high: 0.055, gap: 0.14 };

/** The same room for whoever carries cartridge `i`: the legendary one is not as long as the others. */
export const holding = (plan: Plan, i: number): Plan => (i < plan.spots.length - 1 ? plan : { ...plan, cart: plan.tray.cart });

export const between = (a: Shot, b: Shot, k: number): Shot => ({
  point: [mix(a.point[0], b.point[0], k), mix(a.point[1], b.point[1], k), mix(a.point[2], b.point[2], k)],
  tilt: mix(a.tilt, b.tilt, k),
  at: [mix(a.at[0], b.at[0], k), mix(a.at[1], b.at[1], k)],
  zoom: a.zoom * (b.zoom / a.zoom) ** k,
});

export const poseOf = ({ lens }: Pick<Plan, 'lens'>, s: Shot): Pose => aimAt(lens, s.point, s.tilt, s.at, s.zoom);

const LOOK = { wide: -15, tall: -25 };
const corners = (x: number, y: number, z: number, w: number, h: number, d: number): Point[] =>
  [-1, 1].flatMap((i) => [0, 1].flatMap((j) => [-1, 1].map((k): Point => [x + (i * w) / 2, y - j * h, z + (k * d) / 2])));

/** The largest value between a and b for which `fits` still holds. */
function largest(a: number, b: number, fits: (v: number) => boolean): number {
  for (let i = 0; i < 22; i++) {
    const m = (a + b) / 2;
    if (fits(m)) a = m;
    else b = m;
  }
  return a;
}

/** Aims so that all the points fill the box of the window as well as they can. */
function frame(lens: Lens, points: readonly Point[], tilt: number, box: { l: number; r: number; t: number; b: number }): Shot {
  const middle = [0, 1, 2].map((i) => (Math.min(...points.map((p) => p[i]!)) + Math.max(...points.map((p) => p[i]!))) / 2) as [number, number, number];
  const shot: Shot = { point: middle, tilt, at: [0, 0], zoom: 1 };
  const settle = (zoom: number): boolean => {
    shot.zoom = zoom;
    shot.at = [(box.l + box.r) / 2, (box.t + box.b) / 2];
    let [w, h] = [0, 0];
    for (let i = 0; i < 4; i++) {
      const seen = points.map((p) => project(lens, poseOf({ lens }, shot), p));
      const [x0, x1, y0, y1] = [Math.min(...seen.map((s) => s[0])), Math.max(...seen.map((s) => s[0])), Math.min(...seen.map((s) => s[1])), Math.max(...seen.map((s) => s[1]))];
      shot.at = [shot.at[0] + (box.l + box.r - x0 - x1) / 2, shot.at[1] + (box.t + box.b - y0 - y1) / 2];
      [w, h] = [x1 - x0, y1 - y0];
    }
    return w <= box.r - box.l && h <= box.b - box.t;
  };
  settle(largest(0.2, 2.2, settle));
  return shot;
}

/** Furnishes the room for a window: `top` is where the top bar ends, `low` what has to stay free at the bottom. `count` cartridges and the legendary one. */
export function furnish(w: number, h: number, top: number, low: number, count: number): Plan {
  const tall = w / h < 0.62 || (w <= 620 && h > w);
  // A low window shows the television only in part: there the cartridges come first.
  if (h < 560) return arrange(w, h, top, low, count, tall, 0.52)[0];
  for (let share = tall ? 0.62 : h > w ? 0.54 : 0.41; ; share -= 0.02) {
    const [plan, fits] = arrange(w, h, top, low, count, tall, share);
    if (fits || share < 0.3) return plan;
  }
}

/** `share` is the part of the free height that the cartridges may take. The second value: does the television fit, too? */
function arrange(w: number, h: number, top: number, low: number, count: number, tall: boolean, share: number): [Plan, boolean] {
  const lens: Lens = { x: w / 2, y: h / 2, far: Math.max(w, h) * 1.5 };
  const cols = w <= 860 && h > w ? 2 : count;
  const rows = Math.ceil(count / cols);
  // Beside the others in the middle of the row, or in a row of its own nearest to the thumb.
  const beside = cols === count;
  const tilt = -43;
  const steep = Math.sin((-tilt * Math.PI) / 180);
  const free = h - top - low;
  // As wide as there is room for, but the cartridges leave the console and the television their part of the window.
  const ratio = cols < count ? 1.3 : 1.2;
  const slab = { w: CROWN.w + CROWN.side * 2, d: CROWN.h + CROWN.lip + CROWN.back };
  // Far from the middle the camera sees them turned aside: there they need more room.
  const pitch = beside ? 1.2 : 1.17;
  const wide = beside ? (count - 2) * pitch + 2 + slab.w + CROWN.gap * 2 + 0.2 : Math.max(cols * pitch, slab.w) + 0.02;
  const deep = beside ? 1.06 * Math.max(ratio, slab.d) : rows * 1.06 * ratio + slab.d + 0.08;
  const cw = Math.min((w - 26) / wide, (free * share) / deep / steep, 330);
  const cart = { w: cw, h: cw * ratio, d: cw * 0.15 };
  const step = cart.h * 1.09;
  const tray = {
    x: 0,
    z: 0,
    // A row of its own is as wide as the two cartridges above it.
    w: cw * (beside ? slab.w : 2.14),
    h: cw * CROWN.high,
    d: cw * slab.d,
    cart: { w: cw * CROWN.w, h: cw * CROWN.h, d: cart.d },
  };
  /** The middle of the last row of ordinary cartridges. */
  const last = beside ? 0 : -(tray.d + cart.h) / 2 - cw * 0.08;
  const half = Math.ceil(count / 2);
  /** From the middle of the tray to the middle of the cartridge next to it. */
  const next = tray.w / 2 + cw * (CROWN.gap + 0.5);
  const spots = Array.from({ length: count }, (_, i) => ({
    x: beside ? (i < half ? -next - (half - 1 - i) * cw * pitch : next + (i - half) * cw * pitch) : ((i % cols) - (cols - 1) / 2) * cw * pitch,
    z: last + (Math.floor(i / cols) - (rows - 1)) * step,
    yaw: YAW[i % YAW.length]! * (cols < count ? 0.7 : 1),
    lift: 0,
  }));
  spots.push({ x: tray.x, z: tray.z + (cw * (CROWN.back - CROWN.lip)) / 2, yaw: 0, lift: tray.h });
  const near = Math.max(tray.d / 2, last + cart.h / 2) + cw * 0.05;
  const rest: Shot = { point: [0, 0, near], tilt, at: [w / 2, h - low], zoom: 1 };
  const pose = poseOf({ lens }, rest);

  const deck = { x: 0, z: 0, w: cw * 1.72, h: cw * 0.5, d: cw * 0.98, collar: cw * 0.07, slot: 0, neck: cw * 1.32 };
  deck.z = Math.min(last - (rows - 1) * step - cart.h / 2, -tray.d / 2) - cw * 0.2 - deck.d / 2;
  const aspect = clamp(w / h, 1.2, 1.78);

  /** The television with a glass of this width, and everything that depends on it. */
  const stand = (gw: number) => {
    const gh = gw / aspect;
    const rim = gw * 0.05;
    const chin = gw * 0.115;
    const tv = { x: 0, y: 0, z: 0, w: gw + rim * 2, h: gh + rim + chin, d: gw * 0.5 };
    if (tall) {
      // On a chest behind the console, high enough for a cartridge that stands in it.
      tv.z = deck.z - deck.d / 2 - cw * 0.12;
      deck.x = 0;
      const over = deck.h + deck.collar + cart.h * (1 - DEEP) + cw * 0.05;
      tv.y = -Math.max(cw * 0.3, over - chin - (deck.z - cart.d / 2 - tv.z) * Math.sin((-LOOK.tall * Math.PI) / 180) * 0.85);
    } else {
      const gap = cw * 0.24;
      const all = tv.w + gap + deck.w;
      tv.z = deck.z + deck.d * 0.12;
      tv.x = -all / 2 + tv.w / 2;
      deck.x = all / 2 - deck.w / 2;
    }
    deck.slot = deck.z - deck.d * 0.06;
    return { tv, glass: { x: tv.x, y: tv.y - chin - gh / 2, z: tv.z, w: gw, h: gh, share: Math.min(gw / w, gh / h) } };
  };
  const least = cw * (tall ? 1.45 : 1.35);
  const room = largest(cw * 0.5, cw * 5, (v) => {
      const { tv } = stand(v);
      const seen = [...corners(tv.x, tv.y - tv.h * 0.06, tv.z - tv.d, tv.w * 0.76, tv.h * 0.72, 0), ...corners(tv.x, tv.y, tv.z, tv.w, tv.h, 0), ...corners(deck.x, 0, deck.z, deck.w, deck.h, deck.d)].map((p) => project(lens, pose, p));
      const side = Math.min(...seen.map((s) => s[0]), ...seen.map((s) => w - s[0]));
      return side >= w * (h > w ? 0.045 : 0.1) && Math.min(...seen.map((s) => s[1])) >= top + 6;
    });
  const { tv, glass } = stand(Math.max(least, room));

  const plan: Plan = { w, h, tall, lens, cart, spots, tray, tv, glass, deck, shots: { rest, look: rest, screen: { point: [glass.x, glass.y, glass.z], tilt: 0, at: [w / 2, h / 2], zoom: 1 / glass.share } } };
  const raised = pushed(plan, 0);
  const pad = Math.min(w, h) * 0.035;
  plan.shots.look = frame(
    lens,
    [...corners(tv.x, tv.y, tv.z, tv.w, tv.h, 0), ...corners(deck.x, 0, deck.z, deck.w, deck.h, deck.d), ...corners(deck.x, raised.y, deck.slot, cart.w, cart.h, cart.d)],
    tall ? LOOK.tall : LOOK.wide,
    { l: pad, r: w - pad, t: pad, b: h - pad },
  );
  return [plan, room >= least];
}

/** Straight over the slot at 0, all the way in at 1. */
export function pushed({ deck, cart }: Pick<Plan, 'deck' | 'cart'>, k: number): Hold {
  const lip = -(deck.h + deck.collar);
  return { x: deck.x, y: mix(lip - cart.h * 0.1, lip + cart.h * DEEP, k), z: deck.slot, yaw: 0, pitch: 0 };
}

/** The moves of the hand that puts it in, t from 0 to 1: down to the slot, a short search for it, and then the push. */
export const SEATED = 0.84;
export function seat(plan: Pick<Plan, 'deck' | 'cart'>, t: number): Hold {
  const touch = 0.1 / (0.1 + DEEP);
  const k = t < 0.34 ? touch * glide(t / 0.34) : t < 0.46 ? touch : t < SEATED ? mix(touch, 1.03, part(t, 0.46, SEATED) ** 1.8) : mix(1.03, 1, glide(part(t, SEATED, 1)));
  const search = Math.sin(Math.PI * 2 * part(t, 0.16, 0.5)) * (1 - part(t, 0.3, 0.5));
  return { ...pushed(plan, k), yaw: search * 1.6 };
}

/** Where cartridge `i` lies. */
export function lies({ spots, cart }: Pick<Plan, 'spots' | 'cart'>, i: number): Hold {
  const { x, z, yaw, lift } = spots[i]!;
  const a = (yaw * Math.PI) / 180;
  return { x: x + (Math.sin(a) * cart.h) / 2, y: -cart.d / 2 - lift, z: z + (Math.cos(a) * cart.h) / 2, yaw, pitch: 90 };
}

/** From the table over the slot, as a hand would do it: up first, turned on the way, and still for a moment at the end. */
export function flight(plan: Plan, i: number, t: number, a = lies(plan, i)): Hold {
  const b = pushed(plan, 0);
  if (t <= 0) return a;
  if (t >= 1) return b;
  const over = Math.sin(Math.PI * glide(part(t, 0, 1)));
  return {
    x: mix(a.x, b.x, glide(part(t, 0.1, 0.92))),
    y: mix(a.y, b.y, glide(part(t, 0, 0.72))) - over * plan.cart.h * 0.16,
    z: mix(a.z, b.z, glide(part(t, 0.28, 1))),
    // It swings after the hand.
    yaw: mix(a.yaw, b.yaw, glide(part(t, 0.1, 0.8))) + Math.sin(Math.PI * part(t, 0.15, 0.95)) ** 2 * clamp((a.x - b.x) / plan.cart.w, -1, 1) * 13,
    pitch: mix(a.pitch, b.pitch, glide(part(t, 0.06, 0.8))) - Math.sin(Math.PI * part(t, 0.7, 1)) ** 2 * 5,
  };
}

/** How far the table and the wall go, so that no shot ever looks past them. */
export function reach({ w, h, tv, deck, cart, tall }: Plan) {
  const back = Math.min(tv.z - tv.d, deck.z - deck.d / 2) - cart.w * (tall ? 0.1 : 0.2);
  return { table: { back, front: cart.h / 2 + cart.w * 0.3 + h * 0.7, w: Math.max(w, h) * 2.6 }, wall: { w: Math.max(w, h) * 2.6, h: Math.max(w * 0.9, h * 2.2) } };
}
