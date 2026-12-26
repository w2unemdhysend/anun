import { MathUtils, Vector3, type PerspectiveCamera } from 'three';
import { solid, type FanSpot } from './fan';

/**
 * Pure placement maths: where the table, every seat, badge, pile, prompt and hand card goes for a given viewport.
 *
 * The screen is shared out from the edges inwards. First come the fixed zones (corner buttons, the player's controls,
 * the hand, the prompt strip), then the portraits of the rivals around the outside of the table. Inside its rail, in front
 * of each portrait, stands a hand of cards that looks at the middle. The camera moves back until the ring with both piles
 * fits between them.
 */

export const CARD_W = 1;
export const CARD_H = 1.5;
/** The widest and highest rail of all boards, with everything that sits on it. */
const RAIL = { wide: 0.68, high: 0.28 };
/** Free cloth between the farthest corner of a card and the rail. */
const BRIM = 0.1;
const RAD = Math.PI / 180;
/**
 * A hand looks at the middle of the table. Out at the sides it stops a little short of that: more than `SIDE` it never
 * turns, nor more than `AWAY` from the eye of the viewer, or its outer cards would be seen edge-on and nobody could count them.
 */
const SIDE = 72 * RAD;
const AWAY = 41 * RAD;
/** Size of a rival's card next to one on a pile: where the search starts, and the most it may get. */
const HELD = { from: 0.36, to: 0.86 };
/** Shares of the size of a portrait: its height, the width of the line over it. */
const FACE = 0.97;
const HEAD_W = 2.1;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Pt {
  x: number;
  y: number;
}
/** Parts of the screen under a notch, rounded corners or the home bar. */
export interface Inset {
  t: number;
  r: number;
  b: number;
  l: number;
}
export const NO_INSET: Inset = { t: 0, r: 0, b: 0, l: 0 };

/** The line with the name and the number of cards over the portrait. */
export const headOf = (badge: Rect, avatar: number): Rect => ({ ...badge, h: badge.h - avatar * FACE });

export interface SeatSpot extends FanSpot {
  /** How high over the table the middle of the hand is. */
  air: number;
  badge: Rect;
  /** The outline of the fullest hand on the screen, and the box around it. */
  fan: Pt[];
  hand: Rect;
}

export interface HandBox {
  x0: number;
  x1: number;
  bottom: number;
  budget: number;
  cardH: number;
  maxRows: number;
  minStrip: number;
  /** How far the fan may open to either side. */
  arc: number;
  /** How far a raised card may stand out above the box. Nothing else is placed there. */
  lift: number;
}

/** Somebody at the side of the table: the plate with their face and name, and the point of the rail they sit at. */
export interface Place {
  badge: Rect;
  /** -1 on the left: there the face is on the right end of the plate. */
  side: -1 | 1;
  face: number;
  at: Vector3;
}

export interface TableLayout {
  W: number;
  H: number;
  safe: Inset;
  portrait: boolean;
  short: boolean;
  compact: boolean;
  ppu: number;
  avatar: number;
  ringR: number;
  /** Half the size of the cloth, without the rail. */
  table: { x: number; z: number };
  /** The outer edge of the rail and the edge of the cloth on the screen. */
  rail: Pt[];
  felt: Pt[];
  drawPos: Vector3;
  discardPos: Vector3;
  /** How the deck is turned, and whether there is one to be seen at all. */
  drawTwist: number;
  deck: boolean;
  centre: Pt;
  seats: SeatSpot[];
  hand: HandBox;
  /** No badge, name, count or timer of a rival may touch this box: piles, colour mark, turn ring and call-outs. */
  zone: Rect;
  /** The turn ring itself, as a polygon. Rivals' cards stay outside. */
  ring: Pt[];
  /** Both piles with the colour mark under them. */
  piles: Rect;
  /** Prompts, hints and notes: between the piles and the hand. */
  strip: Rect;
  /** Corner buttons with the line of small print under them: left, right. */
  bars: [Rect, Rect];
  /** The player's own badge and buttons. One bar on an upright phone, two corners elsewhere. */
  docks: Rect[];
  /** Heights of the player's buttons, so that the page draws exactly what was reserved. `lazy` is the pair that plays for them, 0 when it has to share a row. */
  keys: { btn: number; shout: number; lazy: number; gap: number };
  /** The largest box around the piles without a badge or a control in it: colour wheel, big words, verdicts. */
  stage: Rect;
  /** Room for the sticker drawer that hides no badge and no hand card. */
  drawer: Rect;
  /** Worst remaining overlap in pixels, 0 when the solution is clean. */
  overlap: number;
  /** Where everybody sits when a picture stands on the table, the viewer included, see mesa.ts. */
  places?: Place[];
  /** A picture stands on it. */
  mesa?: true;
}

/* ----------------------------------------------------------- flat geometry */

const corners = (r: Rect): Pt[] => [
  { x: r.x, y: r.y },
  { x: r.x + r.w, y: r.y },
  { x: r.x + r.w, y: r.y + r.h },
  { x: r.x, y: r.y + r.h },
];

type Shape = Rect | Pt[] | Pt[][];
const isGroup = (s: Shape): s is Pt[][] => Array.isArray(s) && Array.isArray(s[0]);

/** How deep two shapes reach into one another, in pixels. 0 when they are apart. A shape is convex, or a group of convex pieces. */
export function bite(a: Shape, b: Shape): number {
  if (isGroup(a)) return a.reduce((most, piece) => Math.max(most, bite(piece, b)), 0);
  if (isGroup(b)) return b.reduce((most, piece) => Math.max(most, bite(a, piece)), 0);
  if (!Array.isArray(a) && !Array.isArray(b)) {
    const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return w > 1e-6 && h > 1e-6 ? Math.min(w, h) : 0;
  }
  const p = Array.isArray(a) ? a : corners(a);
  const q = Array.isArray(b) ? b : corners(b);
  // Most shapes are nowhere near each other: their boxes say so at once.
  const m = boxOf(p);
  const n = boxOf(q);
  if (m.x >= n.x + n.w || n.x >= m.x + m.w || m.y >= n.y + n.h || n.y >= m.y + m.h) return 0;
  let least = Infinity;
  for (const shape of [p, q]) {
    for (let i = 0; i < shape.length; i++) {
      const u = shape[i]!;
      const v = shape[(i + 1) % shape.length]!;
      const len = Math.hypot(v.x - u.x, v.y - u.y);
      if (len < 1e-6) continue;
      const nx = (v.y - u.y) / len;
      const ny = (u.x - v.x) / len;
      let a0 = Infinity;
      let a1 = -Infinity;
      let b0 = Infinity;
      let b1 = -Infinity;
      for (const c of p) {
        const d = c.x * nx + c.y * ny;
        a0 = Math.min(a0, d);
        a1 = Math.max(a1, d);
      }
      for (const c of q) {
        const d = c.x * nx + c.y * ny;
        b0 = Math.min(b0, d);
        b1 = Math.max(b1, d);
      }
      const reach = Math.min(a1, b1) - Math.max(a0, b0);
      if (reach <= 1e-6) return 0;
      least = Math.min(least, reach);
    }
  }
  return least === Infinity ? 0 : least;
}

const grown = (r: Rect, by: number): Rect => ({ x: r.x - by, y: r.y - by, w: r.w + by * 2, h: r.h + by * 2 });
const boxOf = (pts: Pt[]): Rect => {
  let x = Infinity;
  let y = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of pts) {
    x = Math.min(x, p.x);
    y = Math.min(y, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return { x, y, w: x1 - x, h: y1 - y };
};

/** The convex outline of a cloud of points. */
export function hull(pts: Pt[]): Pt[] {
  const p = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (list: Pt[]): Pt[] => {
    const out: Pt[] = [];
    for (const c of list) {
      while (out.length > 1) {
        const [a, b] = [out[out.length - 2]!, out[out.length - 1]!];
        if ((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 0) break;
        out.pop();
      }
      out.push(c);
    }
    return out.slice(0, -1);
  };
  return [...half(p), ...half(p.reverse())];
}

/* ----------------------------------------------------------- camera */

/** A camera over the middle of the table, reduced to numbers: hundreds of layouts are tried for one resize. */
export interface Eye {
  W: number;
  H: number;
  f: number;
  y: number;
  z: number;
  sin: number;
  cos: number;
  fov: number;
  dist: number;
}

/** `ppu`: pixels per card width at the middle of the table. `midY`: screen height of that point. */
/** How steeply the camera looks down. Upright a little more, but still from a chair and not from the ceiling. */
const downOf = (portrait: boolean): number => ((portrait ? 52 : 44) * Math.PI) / 180;

export function look(W: number, H: number, portrait: boolean, ppu: number, midY: number): Eye {
  // A wide lens on an upright screen would pull the near half of a round table out into an egg.
  const fov = portrait ? 34 : 36;
  const pitch = downOf(portrait);
  const sin = Math.sin(pitch);
  const cos = Math.cos(pitch);
  const f = H / 2 / Math.tan((fov * Math.PI) / 360);
  const dist = f / ppu;
  // Slide along the view plane, so the middle sits at the wanted height without changing the pitch.
  const slide = (midY - H / 2) / ppu;
  return { W, H, f, y: sin * dist + cos * slide, z: cos * dist - sin * slide, sin, cos, fov, dist };
}

export const project = (v: Eye, x: number, y: number, z: number): Pt => {
  const dy = y - v.y;
  const dz = z - v.z;
  const depth = -dy * v.sin - dz * v.cos;
  return { x: v.W / 2 + (v.f * x) / depth, y: v.H / 2 - (v.f * (dy * v.cos - dz * v.sin)) / depth };
};

export function aim(cam: PerspectiveCamera, v: Eye): void {
  cam.fov = v.fov;
  cam.aspect = v.W / v.H;
  cam.near = v.dist * 0.12;
  cam.far = v.dist * 5;
  cam.position.set(0, v.y, v.z);
  cam.rotation.set(-Math.atan2(v.sin, v.cos), 0, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
}

/* ----------------------------------------------------------- the table */

/** How the screen is held decides the plan of the controls: one bar, two low corners, or two tall corners. */
export const holdOf = (W: number, H: number): { portrait: boolean; short: boolean } => {
  const portrait = H > W * 1.05 || W < 520 || (W < 760 && H >= 480);
  return { portrait, short: !portrait && H < 520 };
};

let shape: { all: Vector3[]; foot: Pt[] } | null = null;
/** All the room a hand may need, and the same as seen from straight above. */
const bodyOf = (): { all: Vector3[]; foot: Pt[] } => {
  if (!shape) {
    const all = solid();
    shape = { all, foot: hull(all.map((p) => ({ x: p.x, y: p.z }))) };
  }
  return shape;
};

/** Which way a hand at this point of the table looks. */
function facing(v: Eye, x: number, z: number): number {
  const wish = Math.atan2(-x, -z);
  const eye = Math.abs(Math.atan2(-x, v.z - z));
  return Math.sign(wish) * Math.min(Math.abs(wish), SIDE, eye + AWAY);
}

/** `n` directions from one angle to another. The same few are needed for every table that is tried. */
const fans = new Map<string, readonly (readonly [number, number])[]>();
const raysOf = (n: number, from: number, to: number): readonly (readonly [number, number])[] => {
  const key = `${n} ${from} ${to}`;
  let rays = fans.get(key);
  if (!rays) {
    rays = Array.from({ length: n }, (_, i) => [Math.cos(from + ((to - from) * i) / n), Math.sin(from + ((to - from) * i) / n)] as const);
    fans.set(key, rays);
  }
  return rays;
};

/** A hand in the direction (`dx`, `dz`) from the middle, as far out as the cloth reaches. */
function stand(v: Eye, table: { x: number; z: number }, dx: number, dz: number, scale: number): { x: number; z: number; yaw: number } {
  const X = (table.x - BRIM) ** 2;
  const Z = (table.z - BRIM) ** 2;
  const a = (dx * dx) / X + (dz * dz) / Z;
  let far = 0.7 / Math.sqrt(a);
  let yaw = 0;
  for (let i = 0; i < 2; i++) {
    yaw = facing(v, dx * far, dz * far);
    const c = Math.cos(yaw) * scale;
    const s = Math.sin(yaw) * scale;
    far = Infinity;
    // Every corner has to stay on this side of the rail.
    for (const p of bodyOf().foot) {
      const x = p.x * c + p.y * s;
      const z = p.y * c - p.x * s;
      const b = (dx * x) / X + (dz * z) / Z;
      far = Math.min(far, (Math.sqrt(Math.max(0, b * b - a * ((x * x) / X + (z * z) / Z - 1))) - b) / a);
    }
  }
  return { x: dx * far, z: dz * far, yaw };
}

function seatAt(v: Eye, x: number, z: number, yaw: number, scale: number, badge: Rect): SeatSpot {
  const [c, s] = [Math.cos(yaw) * scale, Math.sin(yaw) * scale];
  const fan = hull(bodyOf().all.map((p) => project(v, x + p.x * c + p.z * s, p.y * scale, z + p.z * c - p.x * s)));
  return { pos: new Vector3(x, 0, z), yaw, scale, side: x < -1e-3 ? -1 : 1, air: scale * 0.95, badge, fan, hand: boxOf(fan) };
}

export function solveLayout(cam: PerspectiveCamera, W: number, H: number, opponents: number, safe: Inset = NO_INSET): TableLayout {
  const { portrait, short } = holdOf(W, H);
  const compact = portrait || short || W < 900;
  const phone = portrait && W < 600;
  const top = safe.t;
  const left = safe.l;
  const right = W - safe.r;
  const wide = right - left;
  const floor = H - safe.b;
  const gap = compact ? 3 : 8;
  const pad = compact ? 4 : 10;

  /* ---- controls and hand: fixed zones ---- */
  const cardH = portrait ? Math.min(H * 0.17, W * 0.36) : short ? H * 0.28 : Math.min(H * 0.235, 300);
  const sideW = short ? Math.max(116, wide * 0.15) : portrait ? 0 : Math.max(188, Math.min(wide * 0.185, 330));
  const lift = Math.round(portrait ? 5 : cardH * 0.26);
  const bottom = Math.round(floor - (portrait ? Math.max(6, Math.min(14, H * 0.017)) : short ? 5 : H * 0.018));
  const hand: HandBox = {
    x0: left + (portrait ? 8 : sideW),
    x1: right - (portrait ? 8 : sideW),
    bottom,
    budget: portrait ? H * 0.235 : cardH * 1.04,
    cardH,
    maxRows: 3,
    minStrip: portrait ? 25 : short ? 21 : 24,
    arc: portrait ? 0.2 : short ? 0.19 : 0.27,
    lift,
  };
  const handTop = bottom - hand.budget - lift;

  const barW = compact ? 95 : 168;
  // The line of small print hangs under the corner buttons, except where every pixel of height counts.
  const barH = !compact ? 80 : short || H < 480 ? 46 : 65;
  const bars: [Rect, Rect] = [
    { x: left, y: top, w: barW, h: barH },
    { x: right - barW, y: top, w: barW, h: barH },
  ];

  const keys = portrait
    ? { btn: 48, shout: 48, lazy: 48, gap: 6 }
    : short
      ? { btn: Math.round(MathUtils.clamp(H * 0.098, 34, 44)), shout: Math.round(MathUtils.clamp(H * 0.118, 40, 52)), lazy: H < 340 ? 0 : Math.round(MathUtils.clamp(H * 0.09, 32, 40)), gap: 5 }
      : { btn: Math.round(MathUtils.clamp(H * 0.066, 40, 56)), shout: Math.round(MathUtils.clamp(H * 0.094, 54, 78)), lazy: Math.round(MathUtils.clamp(H * 0.056, 38, 48)), gap: 8 };
  const dockH = keys.btn * 2 + keys.shout + keys.gap * 3 + 6;
  const lazyH = keys.lazy && keys.lazy + keys.gap;
  const docks: Rect[] = portrait
    ? [{ x: 0, y: handTop - 61, w: W, h: 60 }]
    : [
        { x: left, y: bottom - dockH, w: sideW - 4, h: dockH },
        { x: right - sideW + 4, y: bottom - dockH - lazyH, w: sideW - 4, h: dockH + lazyH },
      ];

  const roof = portrait ? docks[0]!.y : handTop;
  const stripH = Math.round(portrait ? MathUtils.clamp(H * 0.118, H < 480 ? 58 : 78, 104) : short ? MathUtils.clamp(H * 0.118, 42, 50) : H < 840 ? MathUtils.clamp(H * 0.078, 52, 62) : 104);
  const stripW = portrait ? W : Math.min(wide - sideW * 2, short ? 560 : 780);
  const strip: Rect = { x: (left + right - stripW) / 2, y: roof - stripH - 1, w: stripW, h: stripH };
  const handArea: Rect = { x: hand.x0, y: handTop, w: hand.x1 - hand.x0, h: floor - handTop };

  /* ---- piles ---- */
  const crowd = opponents > 6;
  const airy = !portrait && !short && opponents <= 3;
  const ringR = portrait || short ? 1.62 : airy ? 1.95 : crowd ? 1.7 : 1.8;
  const drawPos = new Vector3(airy ? -1.02 : -0.86, 0, -0.06);
  const discardPos = new Vector3(airy ? 0.78 : 0.62, 0, 0.02);
  const pileTop = crowd ? 1.2 : 0.9;

  /* ---- everything that is tried ---- */
  const unit = Math.min(wide / 1600, H / 900);
  const cap = Math.round(
    phone ? MathUtils.clamp(wide * (crowd ? 0.1 : 0.125), 30, 54) : portrait ? 80 : short ? MathUtils.clamp(H * 0.11, 27, 48) : (opponents <= 3 ? 100 : opponents <= 6 ? 88 : 76) * MathUtils.clamp(unit, 0.72, 1.5),
  );
  const tilt = Math.sin(downOf(portrait));
  const maxPpu = portrait ? Math.min(wide * 0.155, H * 0.1) : Math.min(H * 0.142, wide * 0.083);
  // On an ultrawide screen the rim follows the table instead of running off to the far corners.
  const reach = Math.min(wide, (floor - top) * 2.3);
  const field: Rect = { x: (left + right - reach) / 2 + pad, y: top + pad, w: reach - pad * 2, h: roof - top - pad - 1 };

  // On a narrow screen the sticker drawer opens under or between the last portraits. A crowd leaves that room by itself.
  const { w: dw, h: dh } = leastDrawer(W, H);
  const nook: Rect | null = phone && !crowd ? { x: W / 2 - dw / 2 - 6, y: strip.y - dh - 8, w: dw + 12, h: dh + 7 } : null;

  /**
   * `margin`: how much of a portrait fits beside the table; without one, portraits only find room in its corners.
   * `crest`: how much of one fits above it. `over`: how much of the rail they may cover. `long`: how much longer than wide it may be.
   */
  const { tall, deep } = ((): { tall: number; deep: number } => {
    const [sin, cos] = [Math.sin(downOf(portrait)), Math.cos(downOf(portrait))];
    const span = (list: number[]): number => Math.max(...list) - Math.min(...list);
    return { tall: span(bodyOf().all.map((p) => p.y * cos - p.z * sin)), deep: span(bodyOf().foot.map((p) => p.y)) };
  })();
  const least = phone && W < 360 ? 22 : short ? 25 : 29;
  // Faces and cards both have to be read. Once they can be, more of either counts for less.
  const gain = (size: number, good: number): number => Math.log(size / good) * (size < good ? 1 : 0.35);
  const worth = (size: Size, how: Try, ppu: number, x: number, z: number, fill = 0): number => {
    const read = 2.4 * gain(size.avatar, cap * 0.75) + 3 * Math.min(0, Math.log(size.avatar / least)) + 2 * gain(size.held * ppu, cap * 0.55);
    // Rather a round table than a long one: at its sides people really sit at the side.
    const long = short ? 0 : Math.max(0, Math.log(x / z / (crowd ? 1.7 : 1.35)), Math.log(z / x / 1.4));
    // The cards in the middle are what the game is about.
    const piles = 0.7 * Math.log(ppu) + 2.4 * Math.min(0, Math.log(ppu / (maxPpu * (opponents <= 3 ? 0.66 : 0.52))));
    return read + piles - fill - long * 0.8 - how.over * 0.15 - (how.margin < 0 ? 0.5 : 0);
  };
  /** On an upright screen the table is as wide as the screen if it can be, and never wider: what that costs, 0 when it fits. */
  const misfit = (ppu: number, x: number): number => {
    const wider = Math.log((2 * (x + RAIL.wide) * ppu) / (wide * 0.97));
    return portrait ? (wider > 0 ? 6 : -0.8) * wider : 0;
  };
  const free = [...bars, ...docks, strip, ...(nook ? [nook] : [])].map((q) => grown(q, gap - 1));
  const LOST = { overlap: 1e4, value: -1e4 } as Tried;
  /** How near the camera may come: as close as the corridor between the hands across the table and the prompt allows. */
  const frame = ({ avatar, zoom, held }: Size, { crest, over }: Try) => {
    const head = Math.max(short ? 14 : 16, Math.round(avatar * 0.42));
    const bh = head + avatar * FACE;
    const [sin, cos] = [Math.sin(downOf(portrait)), Math.cos(downOf(portrait))];
    const crown = field.y + bh * crest + gap;
    const behind = RAIL.wide * (1 - over);
    // From the edge of the portrait to the foot of the cards in front of it: past the rail, and past the cards themselves.
    const kerb = Math.max(tall * held, (behind + BRIM + deep * held) * sin + RAIL.high * cos) * 0.88;
    const up = Math.max(ringR * 1.08 * tilt * 0.88, pileTop * 0.72 + 0.5) + kerb;
    const down = 0.98;
    // The ring may run under the prompts, but not under the player's own hand.
    const dip = ringR * 1.08 * tilt * 1.17;
    const ceiling = crown + gap * 2;
    const ppu = Math.max(14, Math.min(maxPpu * zoom, (strip.y - 4 - ceiling) / (up + down), (roof - 2 - ceiling) / (up + dip)));
    const low = Math.min(strip.y - 4 - down * ppu, roof - 2 - dip * ppu);
    const high = Math.min(low, ceiling + up * ppu);
    return { bh, crown, behind, ppu, low, high };
  };
  /** The most a table of this kind could be worth, whatever its shape. Quick to tell. */
  const most = (size: Size, how: Try): number => worth(size, how, frame(size, how).ppu, 1, 1);
  const attempt = ({ avatar, zoom, held }: Size, how: Try, bar = -Infinity, sure = false): Tried => {
    const { margin, over, long } = how;
    const { bh, crown, behind, ppu, low, high } = frame({ avatar, zoom, held }, how);
    if (worth({ avatar, zoom, held }, how, ppu, 1, 1) <= bar) return LOST;
    const bw = Math.max(phone && W < 360 ? 40 : 46, avatar * (compact && crowd ? 1.9 : HEAD_W));
    const v = look(W, H, portrait, ppu, high + (low - high) * (portrait ? 0.65 : 0.5));

    const middle = project(v, 0, 0, 0);
    const ring: Pt[] = Array.from({ length: 20 }, (_, i) => {
      const a = (i / 20) * Math.PI * 2;
      return project(v, Math.cos(a) * ringR * 1.08, 0, Math.sin(a) * ringR * 1.08);
    });
    const centre = project(v, discardPos.x, 0, discardPos.z);
    const pileTopPx = project(v, drawPos.x, pileTop, drawPos.z - 0.62).y;
    const piles: Rect = { x: middle.x - ppu * 1.62, y: pileTopPx, w: ppu * 3.24, h: centre.y + ppu * 0.96 - pileTopPx };
    const zone = boxOf([...ring, ...corners(piles)]);

    /* the table: its far edge lies right under the portraits at the top, its sides leave the wanted margin */
    const e = (H / 2 - crown) / v.f;
    const back = v.z + ((RAIL.high - v.y) * (v.cos + e * v.sin)) / (v.sin - e * v.cos);
    const side = margin < 0 ? -0.05 : behind;
    const half = reach / 2 - 2 - margin * (bw + pad + gap);
    const deepest = Math.max(ringR + 0.9, -back - behind);
    let across = half / ppu;
    let table = { x: across, z: deepest };
    const edge = (off: number, high: number, n: number, from = 0, to = Math.PI * 2): Pt[] =>
      raysOf(n, from, to).map(([c, s]) => {
        const l = Math.sqrt((c * table.z) ** 2 + (s * table.x) ** 2);
        return project(v, c * table.x + ((c * table.z) / l) * off, high, -(s * table.z + ((s * table.x) / l) * off));
      });
    for (let i = 0; i < 3; i++) {
      // Perspective makes the near half look wider: what counts is the widest place on the screen.
      across = Math.max(ringR + 0.8, ((table.x + side) * half) / (Math.max(...edge(side, RAIL.high, 48).map((p) => p.x)) - W / 2) - side);
      table = { x: across, z: Math.min(across * long, deepest) };
    }
    table.x = Math.min(table.z * (short ? 2.8 : crowd ? 2.3 : 1.9), across);
    const { x, z } = table;
    // Nothing found further on can make it better than this.
    const value = worth({ avatar, zoom, held }, how, ppu, x, z, misfit(ppu, x));
    if (value <= bar) return LOST;
    const rail = edge(RAIL.wide, RAIL.high, 64);
    const felt = edge(0, 0, 64);
    const shut = over ? edge(behind, RAIL.high, 64) : rail;

    /* places around it, from the lower left over the top to the lower right: a hand on the cloth, a portrait outside */
    const spans = 120;
    const [from, to] = [220 * RAD, -40 * RAD];
    const kerbs = edge(behind, RAIL.high, spans + 1, from, to + (to - from) / spans);
    const lowest = (portrait ? strip.y : docks[0]!.y) - 0.35 * held * ppu;
    const rays = raysOf(spans, from, to);
    // The table is the same on the left and on the right.
    const leftOf = Array.from({ length: spans / 2 + 1 }, (_, i) => {
      const [c, s] = rays[i]!;
      const at = stand(v, table, c * x, -s * z, held);
      return { ...at, low: project(v, at.x, 0, at.z).y > lowest };
    });
    const around = kerbs.map((p, i) => {
      const own = leftOf[Math.min(i, spans - i)]!;
      const at = i <= spans / 2 ? own : { ...own, x: -own.x, yaw: -own.yaw };
      if (at.low) return { ...at, badge: null };
      const b = kerbs[Math.max(0, i - 1)]!;
      const c = kerbs[Math.min(spans, i + 1)]!;
      const l = Math.hypot(c.x - b.x, c.y - b.y);
      const nx = (c.y - b.y) / l;
      const ny = (b.x - c.x) / l;
      const off = (Math.abs(nx) * bw) / 2 + (Math.abs(ny) * bh) / 2 + gap * 0.6;
      const wx = p.x + nx * off - bw / 2;
      const wy = p.y + ny * off - bh / 2;
      const badge = { x: MathUtils.clamp(wx, field.x, field.x + field.w - bw), y: MathUtils.clamp(wy, field.y, field.y + field.h - bh), w: bw, h: bh };
      const moved = Math.abs(badge.x - wx) + Math.abs(badge.y - wy) > 0.01;
      const hits = moved && shut.some((q) => q.x > badge.x - 3 && q.x < badge.x + bw + 3 && q.y > badge.y - 3 && q.y < badge.y + bh + 3);
      return { ...at, badge: hits || free.some((q) => bite(badge, q) > 0) ? null : badge };
    });
    const path: Stand[] = [];
    // Two or three rivals cannot be mixed up, however far their portraits are from their cards.
    const stray = opponents <= 3 ? 48 : opponents <= 6 ? 20 : 11;
    around.forEach((p, i) => {
      if (p.low) return;
      // Where a portrait cannot be right behind its hand, it is a little farther up the table.
      let badge = p.badge;
      for (let k = 1; !badge && k <= stray; k++) badge = (i < spans / 2 ? around[i + k] : around[i - k])?.badge ?? null;
      if (badge) path.push({ x: p.x, z: p.z, yaw: p.yaw, bx: badge.x, by: badge.y });
    });
    if (path.length < 2) path.push(...[0, 1].map(() => ({ x: 0, z: -z * 0.7, yaw: 0, bx: W / 2 - bw / 2, by: field.y })));
    // A few rivals sit across the table and at its sides. The more there are, the farther they come round.
    const round = Math.min(120, 74 + (portrait ? 20 : 12) * Math.max(0, opponents - 3)) * RAD;
    const upper = path.filter((p) => Math.abs(Math.atan2(-p.x, -p.z)) <= round);

    /** As far from one another as they can be: `room` is 1 when neighbours just do not touch. */
    const share = (list: readonly Stand[]): { room: number; at: number[] } => {
      const last = list.length - 1;
      if (opponents <= 3) {
        const at = opponents === 1 ? [last / 2] : opponents === 2 ? [0, last] : [0, last / 2, last];
        const room = at.slice(1).map((i, k) => {
          const [p, q] = [list[Math.floor(at[k]!)]!, list[Math.floor(i)]!];
          return Math.min(Math.max(Math.abs(p.bx - q.bx) / (bw + gap), Math.abs(p.by - q.by) / (bh + gap)), Math.hypot(p.x - q.x, p.z - q.z) / (held * SPAN));
        });
        return { room: Math.min(9, ...room), at };
      }
      const step = (room: number): number[] | null => {
        const at = [0];
        for (let i = 1; i <= last && at.length < opponents; i++) {
          const [p, q] = [list[at[at.length - 1]!]!, list[i]!];
          const clear = Math.abs(p.bx - q.bx) >= room * (bw + gap) || Math.abs(p.by - q.by) >= room * (bh + gap);
          if (clear && (p.x - q.x) ** 2 + (p.z - q.z) ** 2 >= (room * held * SPAN) ** 2) at.push(i);
        }
        return at.length < opponents ? null : at;
      };
      let [no, yes] = [8, 0];
      for (let i = 0; i < 12; i++) {
        const mid = (no + yes) / 2;
        if (step(mid)) yes = mid;
        else no = mid;
      }
      const at = yes && step(yes);
      if (!at) return { room: 0, at: Array.from({ length: opponents }, (_, i) => (i / (opponents - 1)) * last) };
      return { room: yes, at: at.map((i, k) => (i + last - at[opponents - 1 - k]!) / 2) };
    };
    let list = upper.length > opponents * 2 ? upper : path;
    let plan = share(list);
    if (plan.room < 1 && list !== path) plan = share((list = path));
    // Most of what is tried ends here: no need to look at it any closer.
    if (plan.room < 1 && !sure) return { overlap: 1 + (1 - plan.room) * 1e3, value: -1e3 - (1 - plan.room) * 1e3 } as Tried;

    const seats = plan.at.map((t): SeatSpot => {
      const [p, q] = [list[Math.floor(t)]!, list[Math.ceil(t)]!];
      const mix = (k: keyof Stand): number => (p[k] + q[k]) / 2;
      const badge = { x: mix('bx'), y: mix('by'), w: bw, h: bh };
      let [hx, hz] = [mix('x'), mix('z')];
      let seat = seatAt(v, hx, hz, mix('yaw'), held, badge);
      // Cards stand up in front of the rail: across the table they may need a step back from the portrait behind them.
      for (let k = 0; k < 6; k++) {
        const deep = bite(badge, seat.fan);
        if (!deep) break;
        const less = Math.max(0.4, 1 - (deep + 1.5) / (Math.hypot(hx, hz) * ppu * 0.62));
        [hx, hz] = [hx * less, hz * less];
        seat = seatAt(v, hx, hz, facing(v, hx, hz), held, badge);
      }
      return seat;
    });

    let overlap = 0;
    const hit = (a: Shape, b: Shape, weight = 1): void => {
      const d = bite(a, b);
      // Names and faces may not touch at all; card edges may brush.
      if (d > (weight >= 4 ? 0 : 0.4)) overlap += d * weight;
    };
    seats.forEach((s, i) => {
      for (const b of [...bars, ...docks, strip]) {
        hit(s.badge, b, 4);
        hit(s.fan, b);
      }
      hit(s.badge, zone, 6);
      hit(s.badge, shut, 4);
      if (nook) hit(s.badge, nook, 4);
      hit(s.fan, ring);
      hit(s.fan, handArea);
      overlap += Math.max(0, left + 1 - s.hand.x) + Math.max(0, s.hand.x + s.hand.w - right + 1) + Math.max(0, top + 1 - s.hand.y);
      seats.forEach((o, j) => {
        if (bite(s.badge, o.hand)) hit(s.badge, o.fan, 4);
        if (j <= i) return;
        hit(s.badge, o.badge, 6);
        if (bite(s.hand, o.hand)) hit(s.fan, o.fan);
      });
    });
    // Whose cards these are has to be obvious: another portrait may not be nearer to them.
    const far = (s: SeatSpot, o: SeatSpot): number => Math.hypot(o.badge.x + bw / 2 - s.hand.x - s.hand.w / 2, o.badge.y + bh / 2 - s.hand.y - s.hand.h / 2);
    const mixed = seats.filter((s) => seats.some((o) => o !== s && far(s, o) < far(s, s) + 2)).length;
    overlap += Math.max(0, piles.y + piles.h - strip.y) + Math.max(0, 1 - plan.room) * 40;

    return {
      W, H, safe, portrait, short, compact, ppu, avatar, ringR, table, rail, felt, drawPos, discardPos, drawTwist: portrait || opponents > 7 ? 0.12 : 0.62, deck: true, centre, seats, hand,
      zone, ring, piles, strip, bars, docks, keys, stage: zone, drawer: field, overlap, value: overlap ? -1e3 - overlap : value - mixed * 0.4, view: v,
    } as Tried;
  };

  /* ---- a coarse look at every kind of table, then the best few are made as good as they get ---- */
  const full: Size = { avatar: cap, zoom: 1, held: HELD.to };
  const keys3 = ['held', 'avatar', 'zoom'] as const;
  // Upright, a table that looks round from the chair. A crowd gets a little more length to sit along.
  const long = !portrait ? 9 : opponents > 8 ? 1.25 : 1.15;
  const tries: Try[] = [0, 0.4, 0.7, 1].flatMap((margin) => (opponents === 2 ? [1, 0.5] : [1]).map((crest) => ({ margin, crest, over: 0, long })));
  // Where every pixel counts, portraits may lie over the rail. Never over the cloth.
  if (compact) tries.push(...(portrait ? [0, 0.2, 0.4, 0.7, 1] : [-1, 0, 0.5, 1]).map((margin) => ({ margin, crest: 1, over: portrait ? 0.8 : 0.9, long })));
  interface Found {
    l: Tried;
    size: Size;
    how: Try;
  }
  /** Looks no further than needed to see that it is no better than `bar`. */
  const weigh = (size: Size, how: Try, bar?: number): Found => ({ l: attempt(size, how, bar), size, how });
  // The best of each kind of table, so that what follows does not all end in the same place. The most promising come first,
  // and once three kinds are found that nothing left can beat, there is no need to look on.
  const sizes = [1, 0.75, 0.5].flatMap((a) => [1, 0.7, 0.5, 0.35].flatMap((zoom) => [HELD.to, 0.6, 0.42].map((held): Size => ({ avatar: cap * a, zoom, held }))));
  const hopes = tries.flatMap((how) => sizes.map((size) => ({ how, size, most: most(size, how) }))).sort((a, b) => b.most - a.most);
  const best3 = new Map<Try, Found>();
  let third = -Infinity;
  for (const { how, size, most } of hopes) {
    if (most <= third) break;
    const one = weigh(size, how, Math.max(third, best3.get(how)?.l.value ?? -Infinity));
    if (one.l.value <= (best3.get(how)?.l.value ?? -Infinity)) continue;
    best3.set(how, one);
    third = [...best3.values()].map((f) => f.l.value).sort((a, b) => b - a)[2] ?? -Infinity;
  }
  const found = [...best3.values()].sort((a, b) => b.l.value - a.l.value);
  const climb = (one: Found): Found => {
    let best = one;
    for (let turn = 0, from: Found | null = null; from !== best && turn < 24; turn++) {
      from = best;
      const next = (size: Partial<Size>, how: Partial<Try> = {}): void => {
        const other = weigh({ ...from!.size, ...size }, { ...from!.how, ...how }, best.l.value + 0.004);
        if (other.l.value > best.l.value + 0.004) best = other;
      };
      const more = (key: keyof Size, by: number): Partial<Size> => ({ [key]: Math.min(full[key], from!.size[key] * by) });
      for (const key of keys3) if (from.size[key] < full[key]) next(more(key, 1.07));
      if (from.how.margin >= 0) for (const step of [-0.1, 0.1]) next({}, { margin: MathUtils.clamp(from.how.margin + step, 0, 1.1) });
      if (from !== best) continue;
      // Nothing can simply grow any more: a little less of one for more of another.
      for (const less of keys3) for (const key of keys3) if (key !== less && from.size[key] < full[key]) next({ ...more(key, 1.07), [less]: from.size[less] / 1.05 });
    }
    return best;
  };
  let best = found[0]!;
  if (best.l.overlap) {
    // A window far too small for this many players: better tiny than on top of one another. Faces and their cards give way last.
    for (const how of tries) {
      const size: Size = { avatar: Math.min(cap, phone && W < 360 ? 24 : 26), zoom: 0.5, held: HELD.from };
      for (let tiny = 0; tiny < 14; tiny++) {
        const one = weigh({ ...size }, how);
        if (one.l.value > best.l.value) best = one;
        if (!one.l.overlap) break;
        if (tiny > 2) size.avatar *= 0.965;
        size.zoom *= 0.93;
        size.held *= 0.96;
      }
    }
    if (!best.l.overlap) best = climb(best);
  } else {
    best = found.slice(0, 3).filter((f) => !f.l.overlap).map(climb).reduce((a, b) => (b.l.value > a.l.value ? b : a));
  }
  const l = best.l.overlap ? attempt(best.size, best.how, undefined, true) : best.l;
  aim(cam, l.view);
  l.stage = stageIn(l);
  l.drawer = drawerIn(l);
  return l;
}

/** A layout on its way, and how good it is. */
type Tried = TableLayout & { view: Eye; value: number };
interface Size {
  avatar: number;
  zoom: number;
  held: number;
}
interface Try {
  margin: number;
  crest: number;
  over: number;
  long: number;
}
/** A place at the table: where the hand stands and which way it looks, and the corner of the portrait behind it. */
interface Stand {
  x: number;
  z: number;
  yaw: number;
  bx: number;
  by: number;
}
/** From the middle of one full hand to the middle of the next, in card widths. */
const SPAN = 4.25;

function stageIn(l: TableLayout): Rect {
  const gap = 4;
  const { zone } = l;
  const mid = zone.x + zone.w / 2;
  const roof = Math.max(zone.y + zone.h, l.hand.bottom - l.hand.budget - l.hand.lift - 1);
  const y1 = l.portrait ? l.docks[0]!.y - 1 : roof;
  const taken = [...l.bars, ...l.seats.map((s) => s.badge), ...l.docks];
  let best = zone;
  let most = 0;
  for (const y0 of [l.safe.t + gap, ...taken.map((r) => r.y + r.h + gap)]) {
    if (y0 > zone.y) continue;
    let half = Math.min(mid - l.safe.l, l.W - l.safe.r - mid) - gap;
    for (const r of taken) {
      if (r.y >= y1 || r.y + r.h <= y0) continue;
      half = Math.min(half, r.x + r.w / 2 < mid ? mid - r.x - r.w - gap : r.x - mid - gap);
    }
    // Words need width, the wheel needs both: a tall slot between two columns of badges is worth less than a wide one.
    const size = half < zone.w / 2 ? 0 : Math.min(half * 2, (y1 - y0) * 2.4) * Math.sqrt(y1 - y0);
    if (size > most) {
      most = size;
      best = { x: mid - half, y: y0, w: half * 2, h: y1 - y0 };
    }
  }
  return best;
}

/** The sticker drawer is of no use below this size. */
const leastDrawer = (W: number, H: number): { w: number; h: number } => ({ w: Math.min(180, W * 0.57), h: Math.min(90, H * 0.26) });

/** The roomiest box for the sticker drawer: beside the ring if there is width for it, otherwise over the table. */
function drawerIn(l: TableLayout): Rect {
  const gap = 5;
  const least = leastDrawer(l.W, l.H);
  const taken = [...l.bars, ...l.seats.map((s) => s.badge)];
  const y1 = l.strip.y - 2;
  const ys = [l.safe.t + gap, ...taken.map((r) => r.y + r.h + gap)];
  const x1s = [l.W - l.safe.r - gap, ...taken.map((r) => r.x - gap)];
  let best: Rect = { x: l.zone.x, y: l.zone.y, w: l.zone.w, h: Math.max(1, y1 - l.zone.y) };
  let most = 0;
  for (const beside of [true, false]) {
    const x0s = beside ? [l.zone.x + l.zone.w + gap] : [l.safe.l + gap, ...taken.map((r) => r.x + r.w + gap)];
    for (const x of x0s) {
      for (const y of ys) {
        for (const x1 of x1s) {
          const r = { x, y, w: Math.min(490, x1 - x), h: Math.min(330, y1 - y) };
          if (r.w < (beside ? 236 : least.w) || r.h < least.h) continue;
          // Hung from the right, under the button that opens it.
          r.x = x1 - r.w;
          if (taken.some((t) => bite(r, t) > 0)) continue;
          const area = r.w * r.h;
          if (area > most) {
            most = area;
            best = r;
          }
        }
      }
    }
    if (most > 236 * 140) break;
  }
  return best;
}

/* ----------------------------------------------------------- local hand */

export interface HandSlot {
  x: number;
  y: number;
  w: number;
  angle: number;
  row: number;
  /** Width of the strip that is not covered by the next card. */
  strip: number;
}

/** The arc one row of cards stands on. */
export interface RowArc {
  /** Its middle card, and how far below that the grip is. */
  x: number;
  y: number;
  radius: number;
  strip: number;
  /** Number of its first card, and how many there are. */
  first: number;
  n: number;
  /** How much wider the row may still get to either side. */
  spare: number;
}

export interface HandPlan {
  slots: HandSlot[];
  arcs: RowArc[];
  cardW: number;
  cardH: number;
  rows: number;
  top: number;
}

/** Fits any number of cards in the hand box: tighter spacing first, then a second or third row. */
export function planHand(box: HandBox, count: number, W: number): HandPlan {
  if (count === 0) return { slots: [], arcs: [], cardW: 0, cardH: box.cardH, rows: 0, top: box.bottom };
  const rowStep = 0.44;
  let pick: { rows: number; h: number; w: number; arc: Arc } | null = null;
  for (let rows = 1; rows <= box.maxRows; rows++) {
    const h = Math.min(box.cardH, box.budget / (1 + (rows - 1) * rowStep));
    const w = (h * CARD_W) / CARD_H;
    const arc = arcOf(Math.ceil(count / rows), w, h, box);
    if (!pick || arc.strip > pick.arc.strip) pick = { rows, h, w, arc };
    if (arc.strip >= box.minStrip) break;
  }
  const { rows, h, w } = pick!;
  const cx = (box.x0 + box.x1) / 2;
  const slots: HandSlot[] = [];
  const arcs: RowArc[] = [];
  const base = Math.floor(count / rows);
  const extra = count % rows;
  for (let r = 0; r < rows; r++) {
    const n = base + (r < extra ? 1 : 0);
    const { half, radius, strip, room } = arcOf(n, w, h, box);
    const y = box.bottom - h / 2 - (rows - 1 - r) * h * rowStep - Math.min(h * 0.04, box.budget - h * (1 + (rows - 1) * rowStep));
    arcs.push({ x: cx, y, radius, strip, first: slots.length, n, spare: Math.max(0, room - radius * Math.sin(half)) });
    for (let i = 0; i < n; i++) {
      const lean = n > 1 ? ((i / (n - 1)) * 2 - 1) * half : 0;
      const x = cx + radius * Math.sin(lean);
      slots.push({ x: Math.max(w / 2 + 3, Math.min(W - w / 2 - 3, x)), y: y + radius * (1 - Math.cos(lean)), w, angle: -lean, row: r, strip: i === n - 1 ? w : strip });
    }
  }
  return { slots, arcs, cardW: w, cardH: h, rows, top: box.bottom - h * (1 + (rows - 1) * rowStep) };
}

interface Arc {
  /** Angle from the middle to the outermost card, and distance to the grip far below the screen. */
  half: number;
  radius: number;
  /** Between two neighbours, along the arc. */
  strip: number;
  /** The farthest from the middle an outer card may be. */
  room: number;
}

/** The most one card leans away from its neighbour, and how much of its height the outermost card may sink. */
const TILT = 0.085;
const SINK = 0.28;

/** A row of `n` cards as a fan: the more cards, the wider it opens, until the box is full. Then the cards move closer. */
function arcOf(n: number, w: number, h: number, box: HandBox): Arc {
  if (n < 2) return { half: 0, radius: 0, strip: w, room: 0 };
  let half = Math.min(box.arc, ((n - 1) / 2) * TILT);
  for (let turn = 0; ; turn++) {
    // A leaning card is wider than an upright one.
    const room = (box.x1 - box.x0 - w * Math.cos(half) - h * Math.sin(half)) / 2;
    const wide = Math.min(room, (w * 0.33 * Math.sin(half)) / Math.sin(half / (n - 1)));
    const sunk = 2 * Math.atan((h * SINK) / wide);
    if (half <= sunk || turn > 3) {
      const radius = wide / Math.sin(half);
      return { half, radius, strip: 2 * radius * Math.sin(half / (n - 1)), room };
    }
    half = sunk;
  }
}

/** Which card is under the pointer. Later cards lie on top; front rows cover back rows. */
export function pickHand(plan: HandPlan, x: number, y: number, slack = 10): number {
  for (let row = plan.rows - 1; row >= 0; row--) {
    for (let i = plan.slots.length - 1; i >= 0; i--) {
      const s = plan.slots[i]!;
      if (s.row !== row) continue;
      // Into the card's own frame: a leaning card is touched where it is drawn.
      const [dx, dy, c, n] = [x - s.x, y - s.y, Math.cos(s.angle), Math.sin(s.angle)];
      const [u, v] = [dx * c - dy * n, dx * n + dy * c];
      if (Math.abs(u) <= s.w / 2 && v >= -plan.cardH / 2 - slack && v <= plan.cardH / 2 + slack * 3) return i;
    }
  }
  return -1;
}
