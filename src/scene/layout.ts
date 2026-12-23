import { MathUtils, Vector3, type PerspectiveCamera } from 'three';

/**
 * Pure placement maths: where every seat, badge, pile, prompt and hand card goes for a given viewport.
 *
 * The screen is shared out from the edges inwards. First come the fixed zones (corner buttons, the player's controls,
 * the hand, the prompt strip), then the rivals' badges along the rim, then each rival's cards on the inner side of
 * their badge. The camera moves back until the ring with both piles fits into what is left in the middle, so a badge
 * can never end up between its cards and the centre.
 */

export const CARD_W = 1;
export const CARD_H = 1.5;
export const LEAN = 0.17;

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

/** full: face and count side by side. tall: the count sits on the face. flat: one low line for screens without height. */
export type BadgeShape = 'full' | 'tall' | 'flat';
const SHAPES: Record<BadgeShape, { w: number; h: number }> = { full: { w: 1.72, h: 1.34 }, tall: { w: 1.4, h: 1.34 }, flat: { w: 2.5, h: 1.04 } };

export interface SeatSpot {
  /** Bottom centre of the hand, on the table plane. */
  pos: Vector3;
  yaw: number;
  scale: number;
  /** Widest the row of cards may get, in card widths. */
  row: number;
  /** -1 left, 1 right: decides which end of the row is in front. */
  side: number;
  badge: Rect;
  /** Outline of the widest row of cards on the screen, and the box around it. */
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
  /** How far a raised card may stand out above the box. Nothing else is placed there. */
  lift: number;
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
  shape: BadgeShape;
  ringR: number;
  drawPos: Vector3;
  discardPos: Vector3;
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
  /** Heights of the player's buttons, so that the page draws exactly what was reserved. */
  keys: { btn: number; shout: number; gap: number };
  /** The largest box around the piles without a badge or a control in it: colour wheel, big words, verdicts. */
  stage: Rect;
  /** Room for the sticker drawer that hides no badge and no hand card. */
  drawer: Rect;
  /** Worst remaining overlap in pixels, 0 when the solution is clean. */
  overlap: number;
}

/* ----------------------------------------------------------- flat geometry */

const corners = (r: Rect): Pt[] => [
  { x: r.x, y: r.y },
  { x: r.x + r.w, y: r.y },
  { x: r.x + r.w, y: r.y + r.h },
  { x: r.x, y: r.y + r.h },
];

/** How deep two convex shapes reach into one another, in pixels. 0 when they are apart. */
export function bite(a: Rect | Pt[], b: Rect | Pt[]): number {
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

/**
 * Pushes boxes apart, out of blocked areas and into the field. Always the same steps in the same order,
 * so equal input gives equal output and a badge does not wander between two redraws.
 */
export function relax(boxes: readonly Rect[], blocks: readonly Rect[], field: Rect, gap: number): Rect[] {
  const out = boxes.map((r) => ({ ...r }));
  const clamp = (r: Rect): void => {
    r.x = Math.max(field.x, Math.min(field.x + field.w - r.w, r.x));
    r.y = Math.max(field.y, Math.min(field.y + field.h - r.h, r.y));
  };
  for (let turn = 0; turn < 90; turn++) {
    let moved = false;
    for (let i = 0; i < out.length; i++) {
      const a = out[i]!;
      for (let j = i + 1; j < out.length; j++) {
        const b = out[j]!;
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + gap;
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + gap;
        if (ox <= 0.01 || oy <= 0.01) continue;
        moved = true;
        if (ox < oy) {
          const way = a.x + a.w / 2 <= b.x + b.w / 2 ? 1 : -1;
          a.x -= (way * ox) / 2;
          b.x += (way * ox) / 2;
        } else {
          const way = a.y + a.h / 2 <= b.y + b.h / 2 ? 1 : -1;
          a.y -= (way * oy) / 2;
          b.y += (way * oy) / 2;
        }
      }
      for (const block of blocks) {
        const q = grown(block, gap);
        if (bite(a, q) <= 0.01) continue;
        moved = true;
        // The nearest way out that does not lead off the field.
        const ways = [
          { x: q.x - a.w, y: a.y },
          { x: q.x + q.w, y: a.y },
          { x: a.x, y: q.y - a.h },
          { x: a.x, y: q.y + q.h },
        ].filter((w) => w.x >= field.x - 0.01 && w.y >= field.y - 0.01 && w.x + a.w <= field.x + field.w + 0.01 && w.y + a.h <= field.y + field.h + 0.01);
        const best = ways.sort((v, w) => Math.hypot(v.x - a.x, v.y - a.y) - Math.hypot(w.x - a.x, w.y - a.y))[0];
        if (best) Object.assign(a, best);
      }
    }
    out.forEach(clamp);
    if (!moved) break;
  }
  return out;
}

/* ----------------------------------------------------------- camera */

/** A camera over the middle of the table, reduced to numbers: hundreds of layouts are tried for one resize. */
interface View {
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
function look(W: number, H: number, portrait: boolean, ppu: number, midY: number): View {
  const fov = portrait ? 44 : 36;
  const pitch = ((portrait ? 56 : 44) * Math.PI) / 180;
  const sin = Math.sin(pitch);
  const cos = Math.cos(pitch);
  const f = H / 2 / Math.tan((fov * Math.PI) / 360);
  const dist = f / ppu;
  // Slide along the view plane, so the middle sits at the wanted height without changing the pitch.
  const slide = (midY - H / 2) / ppu;
  return { W, H, f, y: sin * dist + cos * slide, z: cos * dist - sin * slide, sin, cos, fov, dist };
}

const project = (v: View, x: number, y: number, z: number): Pt => {
  const dy = y - v.y;
  const dz = z - v.z;
  const depth = -dy * v.sin - dz * v.cos;
  return { x: v.W / 2 + (v.f * x) / depth, y: v.H / 2 - (v.f * (dy * v.cos - dz * v.sin)) / depth };
};

const ground = (v: View, sx: number, sy: number): { x: number; z: number } => {
  const up = v.H / 2 - sy;
  const t = v.y / Math.max(1e-3, v.sin * v.f - v.cos * up);
  return { x: t * (sx - v.W / 2), z: v.z + t * (-v.cos * v.f - v.sin * up) };
};

function aim(cam: PerspectiveCamera, v: View): void {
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

/** The outline of a rival's row of cards, standing at (x, z) and turned by `yaw`. */
const fanAt = (v: View, x: number, z: number, yaw: number, scale: number, row: number): Pt[] => {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const at = (side: number, up: number): Pt => {
    const lx = side * 0.5 * row * CARD_W * scale;
    const ly = up * (CARD_H + 0.05) * scale * Math.cos(LEAN);
    const lz = -up * (CARD_H + 0.05) * scale * Math.sin(LEAN);
    return project(v, x + lx * c + lz * s, ly, z - lx * s + lz * c);
  };
  return [at(-1, 0), at(1, 0), at(1, 1), at(-1, 1)];
};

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
    ? { btn: 48, shout: 48, gap: 6 }
    : short
      ? { btn: Math.round(MathUtils.clamp(H * 0.098, 34, 44)), shout: Math.round(MathUtils.clamp(H * 0.118, 40, 52)), gap: 5 }
      : { btn: Math.round(MathUtils.clamp(H * 0.066, 40, 56)), shout: Math.round(MathUtils.clamp(H * 0.094, 54, 78)), gap: 8 };
  const dockH = keys.btn * 2 + keys.shout + keys.gap * 3 + 6;
  const docks: Rect[] = portrait
    ? [{ x: 0, y: handTop - 61, w: W, h: 60 }]
    : [
        { x: left, y: bottom - dockH, w: sideW - 4, h: dockH },
        { x: right - sideW + 4, y: bottom - dockH, w: sideW - 4, h: dockH },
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
  const shape: BadgeShape = phone ? 'tall' : short ? 'flat' : 'full';
  const row = airy ? 2.6 : portrait ? (opponents <= 4 ? 1.9 : 1.55) : short ? 1.7 : opponents <= 6 ? 2.3 : 1.9;
  const cap = Math.round(
    phone ? MathUtils.clamp(wide * 0.125, 30, 54) : portrait ? 66 : short ? MathUtils.clamp(H * 0.1, 27, 44) : (opponents <= 3 ? 88 : opponents <= 6 ? 74 : 64) * MathUtils.clamp(unit, 0.72, 1.5),
  );
  const far = portrait ? 0.66 : 0.72;
  const tilt = portrait ? 0.829 : 0.695;
  const maxPpu = portrait ? Math.min(wide * 0.155, H * 0.1) : Math.min(H * 0.142, wide * 0.083);
  // On an ultrawide screen the rim follows the table instead of running off to the far corners.
  const reach = Math.min(wide, (floor - top) * 2.3);
  const field: Rect = { x: (left + right - reach) / 2 + pad, y: top + pad, w: reach - pad * 2, h: roof - top - pad - 1 };

  const attempt = (avatar: number, k: number, zoom: number, bulge: number): TableLayout => {
    const bw = avatar * SHAPES[shape].w;
    const bh = avatar * SHAPES[shape].h;
    /* camera: as close as the corridor between the top hands and the prompt allows */
    const up = Math.max(ringR * 1.08 * tilt * 0.88, pileTop * 0.72 + 0.5);
    const down = 0.98;
    const farH = 1.55 * k * (portrait ? 0.62 : 0.68);
    const ceiling = top + pad + bh + gap;
    const tallFit = (strip.y - 4 - ceiling - gap) / (farH + up + down);
    const ppu = Math.max(14, Math.min(maxPpu * zoom, tallFit));
    const low = strip.y - 4 - down * ppu;
    const high = Math.min(low, ceiling + (farH + up) * ppu + gap);
    const v = look(W, H, portrait, ppu, high + (low - high) * 0.5);

    const middle = project(v, 0, 0, 0);
    const ring: Pt[] = Array.from({ length: 20 }, (_, i) => {
      const a = (i / 20) * Math.PI * 2;
      return project(v, Math.cos(a) * ringR * 1.08, 0, Math.sin(a) * ringR * 1.08);
    });
    const centre = project(v, discardPos.x, 0, discardPos.z);
    const pileTopPx = project(v, drawPos.x, pileTop, drawPos.z - 0.62).y;
    const piles: Rect = { x: middle.x - ppu * 1.62, y: pileTopPx, w: ppu * 3.24, h: centre.y + ppu * 0.96 - pileTopPx };
    const zone = boxOf([...ring, ...corners(piles)]);

    /* rim: up the left edge, over the top, down the right edge */
    const x0 = field.x + bw / 2;
    const x1 = field.x + field.w - bw / 2;
    const cx = (x0 + x1) / 2;
    const rx = (x1 - x0) / 2;
    const y0 = field.y + bh / 2;
    const sideFloor = Math.min(field.y + field.h, portrait ? strip.y - gap : docks[0]!.y - gap) - bh / 2;
    const scale = 0.98 * k;
    const cy = Math.max(y0 + 1, Math.min(middle.y, sideFloor));
    const ry = cy - y0;
    const fanH = 1.55 * k * ppu * (portrait ? 0.7 : 0.8);
    const fanW = row * k * ppu * far;
    // Neighbours need room twice: for the badges on the rim, and for the cards on a tighter curve inside it.
    const path: { x: number; y: number; ix: number; iy: number; ox: number; oy: number; s: number }[] = [];
    const put = (x: number, y: number, ox: number, oy: number): void => {
      const d = Math.min(((bw + fanW) / 2 + gap) / Math.max(1e-3, Math.abs(ox)), ((bh + fanH) / 2 + gap) / Math.max(1e-3, Math.abs(oy)));
      const ix = x - ox * d;
      const iy = y - oy * d;
      const prev = path[path.length - 1];
      const step = prev
        ? Math.max(Math.abs(x - prev.x) / (bw + gap), Math.abs(y - prev.y) / (bh + gap), Math.abs(ix - prev.ix) / (fanW + gap), Math.abs(iy - prev.iy) / (fanH + gap))
        : 0;
      path.push({ x, y, ix, iy, ox, oy, s: prev ? prev.s + step : 0 });
    };
    for (let i = 0; i < 16; i++) put(x0, sideFloor + ((cy - sideFloor) * i) / 16, -1, 0);
    const steep = 2 / bulge - 1;
    for (let i = 0; i <= 96; i++) {
      const a = Math.PI * (1 - i / 96);
      const c = Math.cos(a);
      const s = Math.sin(a);
      const px = Math.sign(c) * Math.abs(c) ** bulge;
      const py = Math.abs(s) ** bulge;
      const gx = (Math.sign(px) * Math.abs(px) ** steep) / rx;
      const gy = -(py ** steep) / Math.max(1, ry);
      const g = Math.hypot(gx, gy) || 1;
      put(cx + rx * px, cy - ry * py, gx / g, gy / g);
    }
    for (let i = 1; i <= 16; i++) put(x1, cy + ((sideFloor - cy) * i) / 16, 1, 0);
    const length = path[path.length - 1]!.s;

    const markAt = (at: number): { x: number; y: number; ox: number; oy: number } => {
      const j = Math.max(1, path.findIndex((q) => q.s >= at));
      const [p, q] = [path[j - 1]!, path[j]!];
      const u = q.s > p.s ? (at - p.s) / (q.s - p.s) : 0;
      const mix = (a: number, b: number): number => a + (b - a) * u;
      return { x: mix(p.x, q.x), y: mix(p.y, q.y), ox: mix(p.ox, q.ox), oy: mix(p.oy, q.oy) };
    };
    const settle = (at: readonly number[]): SeatSpot[] => {
    const marks = at.map(markAt);
    const badges = relax(
      marks.map((m) => ({ x: m.x - bw / 2, y: m.y - bh / 2, w: bw, h: bh })),
      [...bars, ...docks, strip, zone],
      field,
      gap,
    );

    /* cards: on the inner side of the badge */
    return badges.map((badge, i): SeatSpot => {
      const m = marks[i]!;
      const b = { x: badge.x + bw / 2, y: badge.y + bh / 2 };
      const side = b.x < W * 0.46 ? -1 : 1;
      let pos = ground(v, b.x - m.ox * bw, b.y - m.oy * bh + fanH / 2);
      let yaw = 0;
      let fan: Pt[] = [];
      let hand = badge;
      for (let step = 0; step < 6; step++) {
        const toCentre = Math.atan2(-pos.x, -pos.z);
        const away = Math.abs(toCentre) > Math.PI / 2 ? Math.sign(toCentre) * (Math.PI - Math.abs(toCentre)) : toCentre;
        yaw = MathUtils.clamp(away * 0.62, -0.95, 0.95);
        fan = fanAt(v, pos.x, pos.z, yaw, scale, row);
        hand = boxOf(fan);
        const d = Math.min((bw / 2 + hand.w / 2 + gap) / Math.max(1e-3, Math.abs(m.ox)), (bh / 2 + hand.h / 2 + gap) / Math.max(1e-3, Math.abs(m.oy)));
        const foot = project(v, pos.x, 0, pos.z);
        pos = ground(v, foot.x + b.x - m.ox * d - (hand.x + hand.w / 2), foot.y + b.y - m.oy * d - (hand.y + hand.h / 2));
      }
      fan = fanAt(v, pos.x, pos.z, yaw, scale, row);
      return { pos: new Vector3(pos.x, 0, pos.z), yaw, scale, row, side, badge, fan, hand: boxOf(fan) };
    });
    };

    // An even start, then neighbours that still touch move apart along the rim and take up the slack of the others.
    const at = Array.from({ length: opponents }, (_, i) => ((i + 0.5) / opponents) * length);
    let seats = settle(at);
    for (let turn = 0; turn < 5; turn++) {
      let tight = false;
      for (let i = 0; i + 1 < opponents; i++) {
        const [a, b] = [seats[i]!, seats[i + 1]!];
        const deep = Math.max(bite(a.fan, b.fan), bite(a.badge, b.fan), bite(a.fan, b.badge));
        if (deep <= 0.4) continue;
        tight = true;
        const push = (deep + 2) / (fanW + fanH);
        at[i]! -= push;
        at[i + 1]! += push;
      }
      if (!tight) break;
      const even = 0.3 * (length / opponents);
      at.forEach((v, i) => (at[i] = MathUtils.clamp(v, even, length - even)));
      seats = settle(at);
    }

    let overlap = 0;
    const hit = (a: Rect | Pt[], b: Rect | Pt[], weight = 1): void => {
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
      hit(s.fan, ring);
      hit(s.fan, handArea);
      overlap += Math.max(0, left + 1 - s.hand.x) + Math.max(0, s.hand.x + s.hand.w - right + 1) + Math.max(0, top + 1 - s.hand.y);
      seats.forEach((o, j) => {
        hit(s.badge, o.fan, i === j ? 2 : 1.5);
        if (j <= i) return;
        hit(s.badge, o.badge, 6);
        hit(s.fan, o.fan);
      });
    });
    overlap += Math.max(0, piles.y + piles.h - strip.y);

    return {
      W, H, safe, portrait, short, compact, ppu, avatar, shape, ringR, drawPos, discardPos, centre, seats, hand,
      zone, ring, piles, strip, bars, docks, keys, stage: zone, drawer: field, overlap, view: v,
    } as TableLayout & { view: View };
  };

  /* ---- grow faces, cards and the table in turns for as long as nothing touches ---- */
  const least = phone && W < 360 ? 24 : short ? 26 : 28;
  let best: TableLayout | null = null;
  let score = -Infinity;
  for (const bulge of [0.8, 0.62, 0.46, 0.34]) {
    const size = { avatar: Math.min(cap, least), k: 0.5, zoom: 0.5 };
    const full = { avatar: cap, k: 1, zoom: 1 };
    const pace = { avatar: 1.07, k: 1.07, zoom: 1.05 };
    let l = attempt(size.avatar, size.k, size.zoom, bulge);
    // A window far too small for this many players: better tiny than on top of one another.
    for (let tiny = 0; tiny < 4 && l.overlap > 0; tiny++) {
      size.avatar *= 0.9;
      size.k *= 0.86;
      size.zoom *= 0.86;
      l = attempt(size.avatar, size.k, size.zoom, bulge);
    }
    const open = new Set(['zoom', 'k', 'avatar'] as const);
    while (open.size && l.overlap === 0) {
      for (const key of [...open]) {
        const next = { ...size, [key]: Math.min(full[key], size[key] * pace[key]) };
        const bigger = size[key] < full[key] ? attempt(next.avatar, next.k, next.zoom, bulge) : null;
        if (bigger?.overlap === 0) {
          Object.assign(size, next);
          l = bigger;
        } else open.delete(key);
      }
    }
    const value = l.overlap ? -1e3 - l.overlap : Math.log(l.avatar) + Math.log(size.k * l.ppu) + 0.8 * Math.log(l.ppu) + bulge * 0.1;
    if (value > score) {
      score = value;
      best = l;
    }
  }
  const l = best as TableLayout & { view: View };
  aim(cam, l.view);
  l.stage = stageIn(l);
  l.drawer = drawerIn(l);
  return l;
}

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

/** The roomiest box for the sticker drawer: beside the ring if there is width for it, otherwise over the table. */
function drawerIn(l: TableLayout): Rect {
  const gap = 5;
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
          if (r.w < (beside ? 236 : 180) || r.h < 90) continue;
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

export interface HandPlan {
  slots: HandSlot[];
  cardW: number;
  cardH: number;
  rows: number;
  top: number;
}

/** Fits any number of cards in the hand box: tighter spacing first, then a second or third row. */
export function planHand(box: HandBox, count: number, W: number): HandPlan {
  if (count === 0) return { slots: [], cardW: 0, cardH: box.cardH, rows: 0, top: box.bottom };
  const avail = box.x1 - box.x0;
  const rowStep = 0.44;
  let pick = { rows: 1, h: box.cardH, w: (box.cardH * 2) / 3, strip: 0 };
  for (let rows = 1; rows <= box.maxRows; rows++) {
    const h = Math.min(box.cardH, box.budget / (1 + (rows - 1) * rowStep));
    const w = (h * CARD_W) / CARD_H;
    const per = Math.ceil(count / rows);
    const strip = per > 1 ? Math.min(w * 0.66, (avail - w) / (per - 1)) : w;
    if (rows === 1 || strip > pick.strip) pick = { rows, h, w, strip };
    if (strip >= box.minStrip) break;
  }
  const { rows, h, w, strip } = pick;
  const cx = (box.x0 + box.x1) / 2;
  const slots: HandSlot[] = [];
  const base = Math.floor(count / rows);
  const extra = count % rows;
  for (let r = 0; r < rows; r++) {
    const n = base + (r < extra ? 1 : 0);
    const step = n > 1 ? Math.min(strip, (avail - w) / (n - 1)) : 0;
    const curve = rows === 1 ? Math.min(1, 8 / n) : 0.15;
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? i / (n - 1) - 0.5 : 0;
      const x = cx + (i - (n - 1) / 2) * step;
      const drop = u * u * 4 * h * 0.045 * curve;
      slots.push({
        x: Math.max(w / 2 + 3, Math.min(W - w / 2 - 3, x)),
        y: box.bottom - h / 2 - (rows - 1 - r) * h * rowStep - h * 0.045 * curve + drop,
        w,
        angle: -u * 0.2 * curve * Math.min(1, n / 5),
        row: r,
        strip: i === n - 1 ? w : step,
      });
    }
  }
  return { slots, cardW: w, cardH: h, rows, top: box.bottom - h * (1 + (rows - 1) * rowStep) };
}

/** Which card is under the pointer. Later cards lie on top; front rows cover back rows. */
export function pickHand(plan: HandPlan, x: number, y: number, slack = 10): number {
  for (let row = plan.rows - 1; row >= 0; row--) {
    let best = -1;
    for (let i = plan.slots.length - 1; i >= 0; i--) {
      const s = plan.slots[i]!;
      if (s.row !== row) continue;
      if (y < s.y - plan.cardH / 2 - slack || y > s.y + plan.cardH / 2 + slack * 3) continue;
      if (x >= s.x - s.w / 2 && x <= s.x + s.w / 2) {
        best = i;
        break;
      }
    }
    if (best >= 0) return best;
  }
  return -1;
}
