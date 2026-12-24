import { DRAW2, REVERSE, SKIP } from '../games/anun/engine';
import { SUITS, type SuitTone } from './palette';

/** Shapes, lettering and signs that every deck is drawn with, in a 200 x 300 space. */
export const DW = 200;
export const DH = 300;
export const FONT = '"Unbounded Variable", "Rubik Variable", sans-serif';
export type Ctx = CanvasRenderingContext2D;
/** Warm off-white for numerals and thin lines. Never used for large areas. */
export const INK_WHITE = '#fff6e6';

export const fontsReady = (): Promise<unknown> =>
  Promise.all([document.fonts.load(`900 80px ${FONT}`, '0123456789+ANUN'), document.fonts.load(`700 20px ${FONT}`, 'Ї')]).catch(() => null);

/* ------------------------------------------------------------ primitives */

export function poly(c: Ctx, pts: readonly (readonly [number, number])[]): void {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
}

export function linear(c: Ctx, x0: number, y0: number, x1: number, y1: number, ...stops: string[]): CanvasGradient {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}

/** Blends two #rrggbb colours: every shade on a card comes from its own suit. */
export function blend(a: string, b: string, t: number): string {
  const [x, y] = [parseInt(a.slice(1), 16), parseInt(b.slice(1), 16)];
  const ch = (shift: number) => Math.round(((x >> shift) & 255) * (1 - t) + ((y >> shift) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
}

export const hex = (cx: number, cy: number, rx: number, ry: number, turn = 0): [number, number][] =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i + turn - Math.PI / 2;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  });

/** Suit symbol: triangle, circle, square, five-point star. */
export function suitPath(c: Ctx, suit: number, x: number, y: number, r: number): void {
  c.beginPath();
  if (suit === 0) {
    c.moveTo(x, y - r);
    c.lineTo(x + r * 0.98, y + r * 0.78);
    c.lineTo(x - r * 0.98, y + r * 0.78);
  } else if (suit === 1) c.arc(x, y, r * 0.88, 0, Math.PI * 2);
  else if (suit === 2) c.rect(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6);
  else {
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI / 5) * i - Math.PI / 2;
      const q = i % 2 ? r * 0.46 : r * 1.06;
      c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
    }
  }
  c.closePath();
}

/** Deterministic pseudo random so artwork is identical on every machine. */
export const noise = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Cut glass. The lower half is the upper one turned around. */
export function shards(c: Ctx, seed: number, light: string, dark: string, alpha: number): void {
  const cols = 4;
  const rows = 6;
  const at = (i: number, j: number): [number, number] => {
    if (j * 2 === rows && i * 2 === cols) return [DW / 2, DH / 2];
    if (j * 2 > rows || (j * 2 === rows && i * 2 > cols)) {
      const [x, y] = at(cols - i, rows - j);
      return [DW - x, DH - y];
    }
    return [(i / cols) * DW + (i % cols ? (noise(seed + i * 7 + j * 13) - 0.5) * 34 : 0), (j / rows) * DH + (j % rows ? (noise(seed + i * 17 + j * 5 + 40) - 0.5) * 34 : 0)];
  };
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const a = at(i, j);
      const b = at(i + 1, j);
      const d = at(i, j + 1);
      const e = at(i + 1, j + 1);
      [
        [a, b, d],
        [b, e, d],
      ].forEach((tri, k) => {
        const v = j * 2 < rows ? noise(seed + i * 31 + j * 71 + k * 11) : noise(seed + (cols - 1 - i) * 31 + (rows - 1 - j) * 71 + (1 - k) * 11);
        c.globalAlpha = alpha * Math.abs(v - 0.5) * 2;
        c.fillStyle = v > 0.5 ? light : dark;
        poly(c, tri);
        c.fill();
      });
    }
  }
  c.globalAlpha = 1;
}

/* ------------------------------------------------------------ action glyphs, drawn around 0,0 in a ~100 unit box */

export function glyphSkip(c: Ctx): void {
  c.lineWidth = 15;
  c.lineCap = 'butt';
  for (const start of [0.32, 0.32 + Math.PI]) {
    c.beginPath();
    c.arc(0, 0, 38, start - Math.PI / 4 + 0.12, start + Math.PI * 0.75 - 0.76);
    c.stroke();
  }
  c.lineWidth = 16;
  c.beginPath();
  c.moveTo(-34, 34);
  c.lineTo(34, -34);
  c.stroke();
}

export function glyphReverse(c: Ctx): void {
  for (const flip of [1, -1]) {
    c.save();
    c.scale(flip, flip);
    c.beginPath();
    c.moveTo(-40, 6);
    c.lineTo(-40, -8);
    c.quadraticCurveTo(-40, -32, -16, -32);
    c.lineTo(8, -32);
    c.lineTo(8, -48);
    c.lineTo(42, -23);
    c.lineTo(8, 2);
    c.lineTo(8, -14);
    c.lineTo(-14, -14);
    c.quadraticCurveTo(-22, -14, -22, -6);
    c.lineTo(-22, 6);
    c.closePath();
    c.fill();
    c.restore();
  }
}

export function miniCard(c: Ctx, x: number, y: number, turn: number, fill: string, w = 40, h = 58): void {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.beginPath();
  c.roundRect(-w / 2, -h / 2, w, h, 7);
  c.fillStyle = INK_WHITE;
  c.fill();
  c.beginPath();
  c.roundRect(-w / 2 + 3.5, -h / 2 + 3.5, w - 7, h - 7, 4.5);
  c.fillStyle = fill;
  c.fill();
  c.restore();
}

/** Extruded lettering used for every numeral. */
export function lettering(c: Ctx, text: string, x: number, y: number, size: number, fill: string | CanvasGradient, side: string, depth: number, outline?: string): void {
  c.font = `900 ${size}px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  const m = c.measureText(text);
  const base = y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  c.lineJoin = 'round';
  c.fillStyle = side;
  c.strokeStyle = outline ?? side;
  c.lineWidth = size * 0.1;
  for (let d = depth; d >= 1; d -= 1) {
    c.strokeText(text, x + d * 0.7, base + d);
  }
  if (outline) c.strokeText(text, x, base);
  for (let d = depth; d >= 1; d -= 1) c.fillText(text, x + d * 0.7, base + d);
  c.fillStyle = fill;
  c.fillText(text, x, base);
}

export const labelOf = (rank: number): string => (rank <= 9 ? String(rank) : rank === DRAW2 ? '+2' : '');
/** 6 and 9 carry a bar so they cannot be misread upside down. */
export const needsBar = (rank: number): boolean => rank === 6 || rank === 9;

export function corner(c: Ctx, rank: number, suit: number, ink: string, shadow: string, symbols: boolean): void {
  const draw = () => {
    c.save();
    c.translate(31, 36);
    const label = rank === 14 ? '+4' : labelOf(rank);
    if (label) {
      lettering(c, label, 0, 0, label.length > 1 ? 25 : 33, ink, shadow, 2);
      if (needsBar(rank)) {
        c.fillStyle = ink;
        c.fillRect(-10, 17, 20, 4.5);
      }
    } else if (rank === SKIP || rank === REVERSE) {
      c.scale(0.34, 0.34);
      c.fillStyle = c.strokeStyle = shadow;
      c.translate(4, 5);
      if (rank === SKIP) glyphSkip(c);
      else glyphReverse(c);
      c.translate(-4, -5);
      c.fillStyle = c.strokeStyle = ink;
      if (rank === SKIP) glyphSkip(c);
      else glyphReverse(c);
    } else {
      // Wild: a four-colour gem.
      wildGem(c, 0, 0, 15, 17);
    }
    c.restore();
    if (symbols && suit >= 0) {
      suitPath(c, suit, 31, needsBar(rank) ? 77 : 70, 10.5);
      c.fillStyle = shadow;
      c.fill();
      c.lineWidth = 5;
      c.lineJoin = 'round';
      c.strokeStyle = shadow;
      c.stroke();
      c.fillStyle = ink;
      c.fill();
    }
  };
  draw();
  c.save();
  c.translate(DW, DH);
  c.rotate(Math.PI);
  draw();
  c.restore();
}

/** Which suit lies where on everything that shows all four: top left, top right, bottom left, bottom right. */
export const FOUR = [0, 1, 3, 2] as const;

/** A hexagon in the four colours of the game, one flat field each: no shades, or it looks as if there were more of them. */
export function wildGem(c: Ctx, x: number, y: number, rx: number, ry: number): void {
  const p = hex(x, y, rx, ry);
  const [top, right, low, foot, left, high] = p as [number, number][];
  const [w, e]: [number, number][] = [[x - (Math.sqrt(3) / 2) * rx, y], [x + (Math.sqrt(3) / 2) * rx, y]];
  const fields: [number, number][][] = [
    [top!, high!, w!, [x, y]],
    [top!, right!, e!, [x, y]],
    [foot!, left!, w!, [x, y]],
    [foot!, low!, e!, [x, y]],
  ];
  FOUR.forEach((suit, i) => {
    poly(c, fields[i]!);
    c.fillStyle = SUITS[suit]!.base;
    c.fill();
  });
}

/** The lit edge of a Wild: a quarter for every colour, cut hard, because a gradient would mix new ones. */
export function wildRim(c: Ctx): CanvasGradient {
  const rim = c.createConicGradient(0, DW / 2, DH / 2);
  [FOUR[3], FOUR[2], FOUR[0], FOUR[1]].forEach((suit, i) => {
    rim.addColorStop(i / 4, SUITS[suit]!.base);
    rim.addColorStop((i + 1) / 4, SUITS[suit]!.base);
  });
  return rim;
}

export function plate(c: Ctx, border: string, body: string | CanvasGradient, inset = 6): void {
  c.fillStyle = border;
  c.fillRect(0, 0, DW, DH);
  c.beginPath();
  c.roundRect(inset, inset, DW - inset * 2, DH - inset * 2, 14);
  c.fillStyle = body;
  c.fill();
  c.clip();
}

export const RIM = 3;
export const BODY = 7.5;

/** Dark cut edge, thin lit rim, then the coloured body. The dark edge is what keeps fanned cards apart. */
export function shell(c: Ctx, edge: string, rim: string | CanvasGradient, body: string | CanvasGradient): void {
  c.fillStyle = edge;
  c.fillRect(0, 0, DW, DH);
  c.beginPath();
  c.roundRect(RIM, RIM, DW - RIM * 2, DH - RIM * 2, 17);
  c.fillStyle = rim;
  c.fill();
  c.beginPath();
  c.roundRect(BODY, BODY, DW - BODY * 2, DH - BODY * 2, 13);
  c.fillStyle = body;
  c.fill();
  c.clip();
}

export const suitShell = (c: Ctx, tone: SuitTone, body: string | CanvasGradient): void =>
  shell(c, blend(tone.deep, '#000000', 0.35), linear(c, 0, 0, DW, DH, blend(tone.light, '#ffffff', 0.35), tone.light, tone.base), body);

/** Light from the top left: a soft sheen, a bright upper edge and a shaded lower one. */
export function bevel(c: Ctx, deep: string): void {
  c.fillStyle = linear(c, 0, 0, 0, DH, 'rgba(255,255,255,.15)', 'rgba(255,255,255,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,.2)');
  c.fillRect(0, 0, DW, DH);
  const lines: [number, CanvasGradient][] = [
    [5, linear(c, DW, DH, DW * 0.35, DH * 0.35, deep, `${deep}00`)],
    [3.5, linear(c, 0, 0, DW * 0.6, DH * 0.6, 'rgba(255,255,255,.6)', 'rgba(255,255,255,0)')],
  ];
  for (const [w, stroke] of lines) {
    c.beginPath();
    c.roundRect(BODY, BODY, DW - BODY * 2, DH - BODY * 2, 13);
    c.lineWidth = w;
    c.strokeStyle = stroke;
    c.stroke();
  }
}

export function centre(c: Ctx, rank: number, tone: SuitTone, ink: string | CanvasGradient, side: string, outline: string): void {
  if (rank === SKIP || rank === REVERSE) {
    c.save();
    // Letter and foot together sit in the middle, not the letter alone.
    c.translate(DW / 2 - 3, DH / 2 - 4.5);
    c.scale(1.18, 1.18);
    c.lineJoin = 'round';
    const paint = (color: string | CanvasGradient) => {
      c.fillStyle = c.strokeStyle = color;
      if (rank === SKIP) glyphSkip(c);
      else glyphReverse(c);
    };
    for (let d = 8; d > 0; d--) {
      c.save();
      c.translate(d * 0.7, d);
      paint(side);
      c.restore();
    }
    paint(ink);
    c.restore();
  } else if (rank === DRAW2) {
    miniCard(c, DW / 2 + 17, DH / 2 - 17, 0.16, tone.light, 62, 88);
    c.save();
    c.shadowColor = 'rgba(0,0,0,.4)';
    c.shadowBlur = 10;
    c.shadowOffsetY = 4;
    miniCard(c, DW / 2 - 17, DH / 2 + 17, 0.16, tone.dark, 62, 88);
    c.restore();
    lettering(c, '+2', DW / 2 - 2.5, DH / 2 - 3.5, 56, ink, side, 7, outline);
  } else {
    const up = needsBar(rank) ? 9 : 0;
    lettering(c, String(rank), DW / 2 - 3, DH / 2 - 4.5 - up, 118, ink, side, 9, outline);
    if (up) {
      c.fillStyle = side;
      c.fillRect(DW / 2 - 29, DH / 2 + 49, 58, 11);
      c.fillStyle = ink;
      c.fillRect(DW / 2 - 32, DH / 2 + 45, 58, 11);
    }
  }
}

/** The house mark: a cut gem whose facets read as an A. */
export function emblem(c: Ctx, x: number, y: number, r: number, light: string, mid: string, dark: string): void {
  const p = hex(x, y, r * 0.9, r);
  const top: [number, number] = [x, y - r * 0.36];
  const bl: [number, number] = [x - r * 0.33, y + r * 0.36];
  const br: [number, number] = [x + r * 0.33, y + r * 0.36];
  poly(c, p);
  c.fillStyle = mid;
  c.fill();
  poly(c, [p[0]!, top, bl, p[4]!, p[5]!]);
  c.fillStyle = light;
  c.fill();
  poly(c, [p[0]!, p[1]!, p[2]!, br, top]);
  c.fillStyle = dark;
  c.fill();
  poly(c, [p[4]!, bl, [x, y + r * 0.08], br, p[2]!, p[3]!]);
  c.fillStyle = mid;
  c.fill();
  poly(c, p);
  c.lineWidth = r * 0.07;
  c.strokeStyle = 'rgba(255,255,255,.9)';
  c.lineJoin = 'round';
  c.stroke();
}

/** Muted paper: a row of rivals' cards should not outshine the table. */
export const BACK_RIM = '#e9dac0';

