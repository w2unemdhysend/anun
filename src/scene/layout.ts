import { PerspectiveCamera, Quaternion, Vector3 } from 'three';

/**
 * Pure placement maths: where every seat, badge, pile and hand card goes for a given viewport.
 * Seats are spread along an arc in *screen* space and then projected onto the table, so 2 to 12
 * players are evenly distributed on any aspect ratio. Sizes shrink until nothing overlaps.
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
}

export interface TableLayout {
  W: number;
  H: number;
  portrait: boolean;
  compact: boolean;
  ppu: number;
  avatar: number;
  ringR: number;
  drawPos: Vector3;
  discardPos: Vector3;
  centre: { x: number; y: number };
  seats: SeatSpot[];
  hand: HandBox;
  /** Worst remaining overlap in square pixels, 0 when the solution is clean. */
  overlap: number;
}

const overlapArea = (a: Rect, b: Rect, gap = 0): number => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + gap;
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + gap;
  return w > 0 && h > 0 ? w * h : 0;
};

const outside = (r: Rect, W: number, H: number, pad: number): number => {
  const dx = Math.max(0, pad - r.x) + Math.max(0, r.x + r.w - (W - pad));
  const dy = Math.max(0, pad - r.y) + Math.max(0, r.y + r.h - (H - pad));
  return dx * r.h + dy * r.w;
};

export function placeCamera(cam: PerspectiveCamera, W: number, H: number, opponents: number): number {
  const portrait = H > W * 1.05;
  const short = H < 520;
  const fov = portrait ? 44 : 36;
  const pitch = ((portrait ? 56 : 44) * Math.PI) / 180;
  let ppu = portrait ? Math.min(W * 0.155, H * 0.1) : Math.min(H * 0.142, W * 0.083);
  if (opponents > 7) ppu *= portrait ? 0.88 : 0.9;
  const dist = H / (2 * ppu * Math.tan((fov * Math.PI) / 360));
  cam.fov = fov;
  cam.aspect = W / H;
  cam.near = dist * 0.12;
  cam.far = dist * 5;
  const target = portrait ? 0.375 : short ? 0.42 : 0.445;
  cam.position.set(0, Math.sin(pitch) * dist, Math.cos(pitch) * dist);
  cam.lookAt(0, 0, 0);
  // Slide along the view plane so the pile sits at the wanted height without changing the pitch.
  const up = new Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
  cam.position.addScaledVector(up, -((0.5 - target) * H) / ppu);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  return ppu;
}

export function solveLayout(cam: PerspectiveCamera, W: number, H: number, opponents: number): TableLayout {
  const portrait = H > W * 1.05;
  const short = !portrait && H < 520;
  const compact = portrait || short || W < 900;
  const ppu = placeCamera(cam, W, H, opponents);

  const tmp = new Vector3();
  const project = (v: Vector3): { x: number; y: number } => {
    tmp.copy(v).project(cam);
    return { x: ((tmp.x + 1) / 2) * W, y: ((1 - tmp.y) / 2) * H };
  };
  const ground = (x: number, y: number): Vector3 => {
    const dir = new Vector3((x / W) * 2 - 1, 1 - (y / H) * 2, 0.5).unproject(cam).sub(cam.position).normalize();
    return cam.position.clone().addScaledVector(dir, -cam.position.y / dir.y);
  };

  /* ---- fixed zones ---- */
  const cardH = portrait ? Math.min(H * 0.17, W * 0.36) : short ? H * 0.29 : Math.min(H * 0.25, 300);
  const sideW = short ? Math.max(118, W * 0.15) : portrait ? 0 : Math.max(196, Math.min(W * 0.185, 330));
  const hand: HandBox = {
    x0: portrait ? 8 : sideW,
    x1: portrait ? W - 8 : W - sideW,
    bottom: H - (portrait ? 14 : short ? 6 : H * 0.018),
    budget: portrait ? H * 0.235 : cardH * 1.04,
    cardH,
    maxRows: portrait ? 3 : 2,
    minStrip: portrait ? 25 : short ? 21 : 24,
  };
  const handTop = hand.bottom - hand.budget;
  const barH = portrait ? 62 : 0;
  const floor = handTop - barH - (short ? 4 : 14);

  const tightCentre = portrait || opponents > 3 || short;
  const ringR = portrait ? 1.62 : opponents > 3 ? 1.95 : 2.15;
  const drawPos = tightCentre ? new Vector3(-0.86, 0, -0.06) : new Vector3(-3.05, 0, -1.75);
  const discardPos = tightCentre ? new Vector3(0.62, 0, 0.02) : new Vector3(0, 0, 0);
  const centre = project(discardPos);
  const mid = project(new Vector3());

  const hud = portrait || short ? { w: 98, h: 46 } : { w: 178, h: 62 };
  const blocked: Rect[] = [
    { x: 0, y: 0, w: hud.w, h: hud.h },
    { x: W - hud.w, y: 0, w: hud.w, h: hud.h },
    { x: 0, y: floor, w: W, h: H - floor },
  ];
  const core = tightCentre ? 1.55 : 1.0;
  blocked.push({ x: mid.x - ppu * core, y: mid.y - ppu * 0.75, w: ppu * core * 2, h: ppu * 1.45 });
  if (!tightCentre) {
    const d = project(drawPos);
    blocked.push({ x: d.x - ppu * 0.6, y: d.y - ppu * 0.85, w: ppu * 1.2, h: ppu * 1.35 });
  }

  /* ---- seats ---- */
  const cornersOf = (pos: Vector3, yaw: number, scale: number, row: number): Rect => {
    const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw);
    let x0 = 1e9;
    let y0 = 1e9;
    let x1 = -1e9;
    let y1 = -1e9;
    for (const sx of [-0.5, 0.5]) {
      for (const up of [0, 1]) {
        const p = new Vector3(sx * row * CARD_W * scale, up * CARD_H * scale * Math.cos(LEAN), -up * CARD_H * scale * Math.sin(LEAN));
        const s = project(p.applyQuaternion(q).add(pos));
        x0 = Math.min(x0, s.x);
        x1 = Math.max(x1, s.x);
        y0 = Math.min(y0, s.y);
        y1 = Math.max(y1, s.y);
      }
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };

  const roomy = opponents <= 4 && !compact;
  const attempt = (k: number, bulge: number, lift: number, sinkBy: number, outer: boolean): TableLayout => {
    const unit = Math.min(W / 1600, H / 900);
    // Badges hold text, so they give way more slowly than the cards.
    const kb = roomy ? k : k ** 0.5;
    const avatar = Math.round(
      portrait
        ? Math.max(30, Math.min(W * 0.125, 58) * kb)
        : short
          ? Math.max(28, H * 0.115 * kb)
          : Math.max(36, (roomy ? 92 : opponents <= 7 ? 74 : 66) * Math.max(unit, 0.62) * kb),
    );
    const badgeW = avatar * 1.72;
    const badgeH = avatar * 1.34;
    const scale = (portrait ? 0.98 : short ? 0.86 : 0.98) * k;
    const row = roomy ? 2.6 : portrait ? (opponents <= 4 ? 2.1 : 1.7) : opponents <= 7 ? 2.3 : 1.9;
    const pad = compact ? 5 : 10;

    // Rough pixel size of a hand at the far edge and at the sides.
    const farH = CARD_H * scale * ppu * (portrait ? 0.62 : 0.68);
    const topY = pad + farH + (roomy ? 26 : badgeH + 6);
    const sidePad = pad + (roomy ? badgeW * 0.62 + ppu * 0.5 : badgeW + ppu * scale * row * 0.36);
    const cy = Math.min(mid.y + ppu * ((portrait ? 0.9 : 0.6) - lift), floor - 20);
    const rx = W / 2 - sidePad;
    const ry = cy - topY;
    const sink = sinkBy * Math.min(0.62, Math.asin(Math.min(0.9, Math.max(0, (floor - badgeH * 0.35 - cy) / Math.max(ry, 1)))));
    const needX = Math.max(badgeW, ppu * scale * row * 0.8) + 10;
    const needY = (roomy ? badgeH : Math.max(badgeH, farH)) + 8;

    const path: { x: number; y: number; s: number }[] = [];
    const from = Math.PI + sink;
    const to = -sink;
    for (let i = 0; i <= 360; i++) {
      const a = from + ((to - from) * i) / 360;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const x = W / 2 + rx * Math.sign(c) * Math.abs(c) ** bulge;
      const y = cy - ry * Math.sign(s) * Math.abs(s) ** bulge;
      const prev = path[i - 1];
      path.push({ x, y, s: prev ? prev.s + Math.hypot((x - prev.x) / needX, (y - prev.y) / needY) : 0 });
    }
    const length = path[360]!.s;

    const seats: SeatSpot[] = [];
    for (let i = 0; i < opponents; i++) {
      const at = ((i + 0.5) / opponents) * length;
      const p = { ...(path.find((q) => q.s >= at) ?? path[360]!) };
      const side = p.x < W * 0.42 ? -1 : 1;
      let pos = ground(p.x, p.y);
      const toCentre = Math.atan2(-pos.x, -pos.z);
      const away = Math.abs(toCentre) > Math.PI / 2 ? Math.sign(toCentre) * (Math.PI - Math.abs(toCentre)) : toCentre;
      const yaw = Math.max(-0.95, Math.min(0.95, away * 0.62));
      let box = cornersOf(pos, yaw, scale, row);
      // Pull side seats in until the hand (and its badge, when that sits outside) is fully on screen.
      const lateral = Math.abs(p.x - W / 2) / (W / 2);
      const margin = pad + (outer && !roomy && lateral > 0.55 ? badgeW + (compact ? 3 : 8) : 2);
      const dx = Math.max(0, margin - box.x) - Math.max(0, box.x + box.w - (W - margin));
      const dy = Math.max(0, pad - box.y);
      if (dx || dy) {
        pos = ground(p.x + dx, p.y + dy);
        box = cornersOf(pos, yaw, scale, row);
      }
      seats.push({ pos, yaw, scale, row, side, hand: box, badge: { x: 0, y: 0, w: badgeW, h: badgeH } });
    }

    let overlap = 0;
    const hands = seats.map((s) => s.hand);
    const placed: Rect[] = [];
    seats.forEach((s, i) => {
      const h = s.hand;
      const gx = compact ? 3 : 8;
      const mx = h.x + h.w / 2 - badgeW / 2;
      const my = h.y + h.h / 2 - badgeH / 2;
      const left = { x: h.x - badgeW - gx, y: my };
      const right = { x: h.x + h.w + gx, y: my };
      const above = { x: mx, y: h.y - badgeH - gx };
      const outward = s.side < 0 ? left : right;
      const inner = s.side < 0 ? right : left;
      const lateral = Math.abs(h.x + h.w / 2 - W / 2) / (W / 2);
      const diag = { x: s.side < 0 ? h.x - badgeW * 0.62 : h.x + h.w - badgeW * 0.38, y: h.y - badgeH * 0.86 };
      const below = { x: mx, y: h.y + h.h + gx };
      const options = roomy
        ? lateral < 0.3
          ? [right, left, above]
          : [diag, above, outward, below, inner]
        : lateral > 0.62
          ? [outward, above, diag, inner]
          : [above, diag, outward, inner];
      options.push(below);
      let best: Rect | null = null;
      let bestCost = Infinity;
      let bestHit = 0;
      options.forEach((o, rank) => {
        const r = {
          x: Math.max(pad, Math.min(W - pad - badgeW, o.x)),
          y: Math.max(pad, Math.min(floor - badgeH, o.y)),
          w: badgeW,
          h: badgeH,
        };
        let hit = 0;
        for (const b of blocked) hit += overlapArea(r, b, 2);
        for (const b of placed) hit += overlapArea(r, b, 3);
        hands.forEach((b, j) => (hit += j === i ? 0 : overlapArea(r, b, 2)));
        // A side hand is a slanted shape: its box has an empty corner a badge may lean into.
        const own = Math.max(0, overlapArea(r, h) - (lateral >= 0.3 ? badgeW * badgeH * 0.12 : 0));
        hit += own;
        const cost = hit * 4 + rank * 40;
        if (cost < bestCost) {
          bestCost = cost;
          bestHit = hit;
          best = r;
        }
      });
      s.badge = best!;
      placed.push(best!);
      overlap += bestHit;
    });
    hands.forEach((a, i) => {
      for (let j = i + 1; j < hands.length; j++) overlap += overlapArea(a, hands[j]!, 1) * 1.5;
      for (const b of blocked) overlap += overlapArea(a, b);
      overlap += outside(a, W, H, 2);
    });

    return { W, H, portrait, compact, ppu, avatar, ringR, drawPos, discardPos, centre, seats, hand, overlap };
  };

  /** Names and faces matter more than empty table: use whatever room is left around each badge. */
  const growBadges = (l: TableLayout): TableLayout => {
    const cap = portrait ? 52 : short ? 50 : 74;
    for (let g = Math.min(1.7, cap / l.avatar); g > 1.04; g -= 0.06) {
      const avatar = Math.round(l.avatar * g);
      const w = avatar * 1.72;
      const h = avatar * 1.34;
      const placed: Rect[] = [];
      for (const s of l.seats) {
        const b = s.badge;
        const own = overlapArea(b, s.hand);
        let spot: Rect | null = null;
        for (const [ax, ay] of [[0.5, 0.5], [1, 0.5], [0, 0.5], [0.5, 1], [0, 1], [1, 1], [0.5, 0], [0, 0], [1, 0]] as const) {
          const r = { x: b.x - (w - b.w) * ax, y: b.y - (h - b.h) * ay, w, h };
          if (outside(r, W, H, 4) > 0 || r.y + h > floor) continue;
          if (overlapArea(r, s.hand) > own + 1) continue;
          if (blocked.some((q) => overlapArea(r, q, 1) > 0) || placed.some((q) => overlapArea(r, q, 3) > 0)) continue;
          if (l.seats.some((o) => o !== s && overlapArea(r, o.hand, 1) > 0)) continue;
          spot = r;
          break;
        }
        if (!spot) break;
        placed.push(spot);
      }
      if (placed.length === l.seats.length) {
        return { ...l, avatar, seats: l.seats.map((s, i) => ({ ...s, badge: placed[i]! })) };
      }
    }
    return l;
  };

  let best: TableLayout | null = null;
  for (let k = 1; k >= 0.5; k -= 0.04) {
    for (const outer of [true, false]) {
      for (const bulge of [0.82, 0.62, 1]) {
        for (const lift of [0, 0.7, 1.5, -0.6]) {
          for (const sink of [1, 0.45, 0]) {
            const l = attempt(k, bulge, lift, sink, outer);
            if (!best || l.overlap < best.overlap - 1) best = l;
            if (best.overlap === 0) return growBadges(best);
          }
        }
      }
    }
  }
  return growBadges(best!);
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
