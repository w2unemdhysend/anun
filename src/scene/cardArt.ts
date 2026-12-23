import { DRAW2, FACE_COUNT, FACE_WILD, REVERSE, SKIP } from '../games/anun/engine';
import { BACKS, SUITS, type BackId, type SkinId, type SuitTone } from './palette';

/**
 * All card artwork is drawn here with Canvas 2D, in a 200 x 300 design space.
 * The arena packs every face and back in one atlas; the UI draws single cards from the same code.
 */
export const DW = 200;
export const DH = 300;
export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 8;
export const backCell = (back: BackId): number => FACE_COUNT + BACKS.indexOf(back);

const FONT = '"Unbounded Variable", "Rubik Variable", sans-serif';
type Ctx = CanvasRenderingContext2D;
/** Warm off-white for numerals and thin lines. Never used for large areas. */
const INK_WHITE = '#fff6e6';

export const fontsReady = (): Promise<unknown> =>
  Promise.all([document.fonts.load(`900 80px ${FONT}`, '0123456789+ANUN'), document.fonts.load(`700 20px ${FONT}`, 'Ї')]).catch(() => null);

/* ------------------------------------------------------------ primitives */

function poly(c: Ctx, pts: readonly (readonly [number, number])[]): void {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
}

function linear(c: Ctx, x0: number, y0: number, x1: number, y1: number, ...stops: string[]): CanvasGradient {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}

/** Blends two #rrggbb colours: every shade on a card comes from its own suit. */
function blend(a: string, b: string, t: number): string {
  const [x, y] = [parseInt(a.slice(1), 16), parseInt(b.slice(1), 16)];
  const ch = (shift: number) => Math.round(((x >> shift) & 255) * (1 - t) + ((y >> shift) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
}

const hex = (cx: number, cy: number, rx: number, ry: number, turn = 0): [number, number][] =>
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
const noise = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

function shards(c: Ctx, seed: number, light: string, dark: string, alpha: number): void {
  const cols = 4;
  const rows = 6;
  const at = (i: number, j: number): [number, number] => [
    (i / cols) * DW + (i % cols ? (noise(seed + i * 7 + j * 13) - 0.5) * 34 : 0),
    (j / rows) * DH + (j % rows ? (noise(seed + i * 17 + j * 5 + 40) - 0.5) * 34 : 0),
  ];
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
        const v = noise(seed + i * 31 + j * 71 + k * 11);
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

function glyphSkip(c: Ctx): void {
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

function glyphReverse(c: Ctx): void {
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

function miniCard(c: Ctx, x: number, y: number, turn: number, fill: string, w = 40, h = 58): void {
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
function lettering(c: Ctx, text: string, x: number, y: number, size: number, fill: string | CanvasGradient, side: string, depth: number, outline?: string): void {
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

const labelOf = (rank: number): string => (rank <= 9 ? String(rank) : rank === DRAW2 ? '+2' : '');
/** 6 and 9 carry a bar so they cannot be misread upside down. */
const needsBar = (rank: number): boolean => rank === 6 || rank === 9;

function corner(c: Ctx, rank: number, suit: number, ink: string, shadow: string, symbols: boolean): void {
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

function wildGem(c: Ctx, x: number, y: number, rx: number, ry: number): void {
  const pts = hex(x, y, rx, ry);
  const mid: [number, number] = [x, y];
  // Four suits over six facets: two facets are split into light and dark halves of their neighbours.
  const plan = [
    [0, 'base'],
    [1, 'light'],
    [1, 'base'],
    [2, 'base'],
    [3, 'light'],
    [3, 'base'],
  ] as const;
  plan.forEach(([suit, tone], i) => {
    poly(c, [mid, pts[i]!, pts[(i + 1) % 6]!]);
    c.fillStyle = SUITS[suit]![tone];
    c.fill();
  });
}

/* ------------------------------------------------------------ faces */

function plate(c: Ctx, border: string, body: string | CanvasGradient, inset = 6): void {
  c.fillStyle = border;
  c.fillRect(0, 0, DW, DH);
  c.beginPath();
  c.roundRect(inset, inset, DW - inset * 2, DH - inset * 2, 14);
  c.fillStyle = body;
  c.fill();
  c.clip();
}

const RIM = 3;
const BODY = 7.5;

/** Dark cut edge, thin lit rim, then the coloured body. The dark edge is what keeps fanned cards apart. */
function shell(c: Ctx, edge: string, rim: string | CanvasGradient, body: string | CanvasGradient): void {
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

const suitShell = (c: Ctx, tone: SuitTone, body: string | CanvasGradient): void =>
  shell(c, blend(tone.deep, '#000000', 0.35), linear(c, 0, 0, DW, DH, blend(tone.light, '#ffffff', 0.35), tone.light, tone.base), body);

/** Light from the top left: a soft sheen, a bright upper edge and a shaded lower one. */
function bevel(c: Ctx, deep: string): void {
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

function centre(c: Ctx, rank: number, tone: SuitTone, ink: string | CanvasGradient, side: string, outline: string): void {
  if (rank === SKIP || rank === REVERSE) {
    c.save();
    c.translate(DW / 2, DH / 2);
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
    miniCard(c, DW / 2 + 17, DH / 2 - 19, 0.2, tone.light, 62, 88);
    c.save();
    c.shadowColor = 'rgba(0,0,0,.4)';
    c.shadowBlur = 10;
    c.shadowOffsetY = 4;
    miniCard(c, DW / 2 - 17, DH / 2 + 17, -0.12, tone.dark, 62, 88);
    c.restore();
    lettering(c, '+2', DW / 2, DH / 2 + 6, 56, ink, side, 7, outline);
  } else {
    lettering(c, String(rank), DW / 2, DH / 2 - 2, 118, ink, side, 9, outline);
    if (needsBar(rank)) {
      c.fillStyle = side;
      c.fillRect(DW / 2 - 29 + 3, DH / 2 + 56 + 5, 58, 11);
      c.fillStyle = ink;
      c.fillRect(DW / 2 - 29, DH / 2 + 56, 58, 11);
    }
  }
}

function facePrism(c: Ctx, suit: number, rank: number, symbols: boolean): void {
  const tone = SUITS[suit]!;
  suitShell(c, tone, linear(c, 0, 0, DW, DH, blend(tone.base, tone.light, 0.45), tone.base, tone.dark));
  shards(c, suit * 100 + rank * 7, tone.light, tone.deep, 0.42);
  bevel(c, tone.deep);
  // Brilliant-cut gem behind the numeral.
  const outer = hex(DW / 2, DH / 2, 84, 98);
  const inner = hex(DW / 2, DH / 2, 60, 70);
  outer.forEach((p, i) => {
    const q = outer[(i + 1) % 6]!;
    poly(c, [p, q, inner[(i + 1) % 6]!, inner[i]!]);
    c.fillStyle = i === 5 || i === 0 ? tone.light : i === 1 || i === 4 ? tone.base : tone.dark;
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,.3)';
    c.lineWidth = 1.5;
    c.stroke();
  });
  poly(c, inner);
  c.fillStyle = linear(c, 60, 80, 150, 230, tone.dark, tone.deep);
  c.fill();
  poly(c, [inner[5]!, inner[0]!, inner[1]!, [DW / 2 + 20, DH / 2 - 8]]);
  c.fillStyle = 'rgba(255,255,255,.1)';
  c.fill();
  centre(c, rank, tone, linear(c, 0, 90, 0, 210, '#ffffff', '#ffeed4'), tone.deep, tone.deep);
  corner(c, rank, suit, INK_WHITE, tone.deep, symbols);
}

/** Poster blocks that fill the whole card. One figure per suit, the same four shades and weight for all. */
function blocks(c: Ctx, suit: number, shades: readonly string[]): void {
  const shade = (i: number): string => shades[((i % 4) + 4) % 4]!;
  if (suit === 0) {
    // Red: stacked peaks.
    for (let i = 0; i < 12; i++) {
      const y = -96 + i * 38;
      poly(c, [[0, y + 96], [DW / 2, y], [DW, y + 96], [DW, DH + 60], [0, DH + 60]]);
      c.fillStyle = shade(i);
      c.fill();
    }
  } else if (suit === 1) {
    // Blue: rings spreading from the corner.
    for (let i = 9; i >= 0; i--) {
      c.beginPath();
      c.arc(DW, DH, 44 + i * 37, 0, Math.PI * 2);
      c.fillStyle = shade(i);
      c.fill();
    }
  } else if (suit === 2) {
    // Green: a staircase of square tiles.
    for (let j = 0; j < 8; j++) {
      for (let i = 0; i < 5; i++) {
        c.fillStyle = shade(i + j);
        c.fillRect(i * 40, j * 38 - 2, 40.5, 38.5);
      }
    }
  } else {
    // Yellow: rays from the corner.
    for (let i = 0; i < 11; i++) {
      const a = Math.PI + (i * Math.PI) / 20 - 0.05;
      c.beginPath();
      c.moveTo(DW, DH);
      c.arc(DW, DH, 380, a, a + Math.PI / 20 + 0.004);
      c.fillStyle = shade(i);
      c.fill();
    }
  }
}

function faceBloc(c: Ctx, suit: number, rank: number, symbols: boolean): void {
  const tone = SUITS[suit]!;
  suitShell(c, tone, tone.base);
  blocks(c, suit, [blend(tone.base, tone.light, 0.24), tone.base, blend(tone.base, tone.dark, 0.6), blend(tone.base, tone.dark, 0.2)]);
  bevel(c, tone.deep);
  // Compact dark medallion: the numeral is the only light thing on the card.
  const mid = [DW / 2, DH / 2] as const;
  c.save();
  c.shadowColor = `${tone.deep}cc`;
  c.shadowBlur = 14;
  c.shadowOffsetY = 5;
  c.beginPath();
  c.arc(...mid, 70, 0, Math.PI * 2);
  c.fillStyle = linear(c, 50, 80, 150, 220, blend(tone.light, '#ffffff', 0.25), tone.light, tone.base);
  c.fill();
  c.restore();
  c.beginPath();
  c.arc(...mid, 65, 0, Math.PI * 2);
  c.fillStyle = linear(c, 60, 85, 140, 215, blend(tone.dark, tone.deep, 0.35), tone.deep);
  c.fill();
  c.save();
  c.translate(...mid);
  c.scale(0.8, 0.8);
  c.translate(-mid[0], -mid[1]);
  const pit = blend(tone.deep, '#000000', 0.45);
  centre(c, rank, tone, linear(c, 0, 90, 0, 210, '#ffffff', '#ffeed4'), pit, pit);
  c.restore();
  // Corner tabs keep the index readable over any block.
  for (const flip of [false, true]) {
    c.save();
    if (flip) {
      c.translate(DW, DH);
      c.rotate(Math.PI);
    }
    c.fillStyle = blend(tone.dark, tone.deep, 0.55);
    c.beginPath();
    c.roundRect(0, 0, 58, symbols ? 92 : 64, [0, 0, 16, 0]);
    c.fill();
    c.restore();
  }
  corner(c, rank, suit, INK_WHITE, pit, symbols);
}

function faceNoir(c: Ctx, suit: number, rank: number, symbols: boolean): void {
  const tone = SUITS[suit]!;
  const night = blend(tone.deep, '#000000', 0.5);
  suitShell(c, tone, linear(c, 0, 0, DW, DH, blend(tone.dark, tone.base, 0.55), tone.dark, blend(tone.dark, tone.deep, 0.75)));
  const drop = suit === 0 ? 10 : 0;
  // Echoes of the suit mark running off the card.
  for (let i = 8; i >= 1; i--) {
    c.globalAlpha = 0.62 - i * 0.05;
    c.strokeStyle = i % 2 ? tone.light : night;
    c.lineWidth = i % 2 ? 2.5 : 7;
    suitPath(c, suit, DW / 2, DH / 2 + drop, 82 + i * 16);
    c.stroke();
  }
  c.globalAlpha = 1;
  bevel(c, tone.deep);
  suitPath(c, suit, DW / 2, DH / 2 + drop, 80);
  c.fillStyle = linear(c, 60, 80, 140, 220, blend(tone.deep, '#000000', 0.2), night);
  c.fill();
  c.lineJoin = 'round';
  c.lineWidth = 5;
  c.strokeStyle = tone.light;
  c.stroke();
  centre(c, rank, tone, linear(c, 0, 90, 0, 210, '#ffffff', blend(tone.light, '#ffffff', 0.35)), blend(tone.dark, tone.deep, 0.3), night);
  corner(c, rank, suit, blend(tone.light, '#ffffff', 0.55), night, symbols);
}

function faceWild(c: Ctx, skin: SkinId, four: boolean, symbols: boolean): void {
  // The rim runs through all four suits, so a Wild is recognisable even when only its edge shows.
  const rim = c.createConicGradient(-Math.PI / 2 - 0.6, DW / 2, DH / 2);
  [1, 3, 2, 0, 1].forEach((suit, i) => rim.addColorStop(i / 4, SUITS[suit]!.light));
  shell(c, '#08060a', rim, linear(c, 0, 0, DW, DH, '#3b3442', '#231e29', '#131017'));
  if (skin !== 'bloc') shards(c, 900 + (four ? 1 : 0), '#7a7084', '#000000', skin === 'noir' ? 0.18 : 0.35);
  bevel(c, '#000000');
  const quads: [number, number][][] = [
    [[0, 0], [DW / 2, 0], [DW / 2, DH / 2], [0, DH / 2]],
    [[DW / 2, 0], [DW, 0], [DW, DH / 2], [DW / 2, DH / 2]],
    [[0, DH / 2], [DW / 2, DH / 2], [DW / 2, DH], [0, DH]],
    [[DW / 2, DH / 2], [DW, DH / 2], [DW, DH], [DW / 2, DH]],
  ];
  const outer = hex(DW / 2, DH / 2, 86, 102);
  c.save();
  poly(c, outer);
  c.clip();
  [0, 1, 3, 2].forEach((suit, q) => {
    const tone = SUITS[suit]!;
    poly(c, quads[q]!);
    c.fillStyle = tone.base;
    c.fill();
    const [cx, cy] = [q % 2 ? DW : 0, q > 1 ? DH : 0];
    poly(c, [[DW / 2, DH / 2], [cx, DH / 2], [cx, cy]]);
    c.fillStyle = tone.dark;
    c.globalAlpha = 0.55;
    c.fill();
    c.globalAlpha = 1;
    if (symbols) {
      suitPath(c, suit, DW / 2 + (q % 2 ? 44 : -44), DH / 2 + (q > 1 ? 58 : -58), 12);
      c.fillStyle = 'rgba(255,255,255,.92)';
      c.fill();
    }
  });
  c.strokeStyle = '#17141a';
  c.lineWidth = 5;
  c.beginPath();
  c.moveTo(DW / 2, 0);
  c.lineTo(DW / 2, DH);
  c.moveTo(0, DH / 2);
  c.lineTo(DW, DH / 2);
  c.stroke();
  c.restore();
  poly(c, outer);
  c.strokeStyle = INK_WHITE;
  c.lineWidth = 3.5;
  c.stroke();
  if (four) {
    const spread: [number, number, number, number][] = [
      [-33, 10, -0.42, 2],
      [-12, -6, -0.15, 1],
      [11, -7, 0.13, 0],
      [33, 8, 0.4, 3],
    ];
    c.save();
    c.shadowColor = 'rgba(0,0,0,.55)';
    c.shadowBlur = 9;
    c.shadowOffsetY = 3;
    for (const [x, y, r, suit] of spread) miniCard(c, DW / 2 + x, DH / 2 + y - 10, r, SUITS[suit]!.base, 46, 68);
    c.restore();
    lettering(c, '+4', DW / 2, DH / 2 + 34, 52, '#ffffff', '#17141a', 6, '#17141a');
  } else {
    const core = hex(DW / 2, DH / 2, 33, 39);
    poly(c, core);
    c.fillStyle = '#17141a';
    c.fill();
    c.strokeStyle = INK_WHITE;
    c.lineWidth = 3.5;
    c.stroke();
    wildGem(c, DW / 2, DH / 2, 23, 28);
  }
  corner(c, four ? 14 : 13, -1, INK_WHITE, '#000000', false);
}

export function drawFace(c: Ctx, face: number, skin: SkinId, symbols: boolean): void {
  c.save();
  if (face >= FACE_WILD) faceWild(c, skin, face !== FACE_WILD, symbols);
  else {
    const paint = skin === 'prism' ? facePrism : skin === 'bloc' ? faceBloc : faceNoir;
    paint(c, Math.floor(face / 13), face % 13, symbols);
  }
  c.restore();
}

/* ------------------------------------------------------------ backs */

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
const BACK_RIM = '#e9dac0';

export function drawBack(c: Ctx, back: BackId): void {
  c.save();
  const cx = DW / 2;
  const cy = DH / 2;
  if (back === 'ember') {
    plate(c, BACK_RIM, linear(c, 0, 0, DW, DH, '#2a1216', '#14080b'));
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const b = a + Math.PI / 24;
      poly(c, [[cx, cy], [cx + Math.cos(a) * 260, cy + Math.sin(a) * 260], [cx + Math.cos(b) * 260, cy + Math.sin(b) * 260]]);
      c.fillStyle = i % 2 ? '#7c1420' : '#b3231f';
      c.fill();
    }
    const veil = c.createRadialGradient(cx, cy, 30, cx, cy, 175);
    veil.addColorStop(0, 'rgba(255,150,50,.75)');
    veil.addColorStop(0.45, 'rgba(190,40,20,.2)');
    veil.addColorStop(1, 'rgba(20,4,8,.88)');
    c.fillStyle = veil;
    c.fillRect(0, 0, DW, DH);
    emblem(c, cx, cy, 58, '#ffd27a', '#f77f2a', '#a3121f');
  } else if (back === 'orbit') {
    plate(c, BACK_RIM, linear(c, 0, 0, DW, DH, '#10225c', '#060b26'));
    for (let i = 0; i < 9; i++) {
      c.beginPath();
      c.ellipse(cx, cy, 46 + i * 20, 46 + i * 20, 0, i * 0.7, i * 0.7 + Math.PI * 1.55);
      c.strokeStyle = i % 3 === 0 ? '#6fd3ff' : '#2b55c4';
      c.lineWidth = i % 3 === 0 ? 4 : 7;
      c.stroke();
      const a = i * 0.7;
      c.beginPath();
      c.arc(cx + Math.cos(a) * (46 + i * 20), cy + Math.sin(a) * (46 + i * 20), 6, 0, 7);
      c.fillStyle = i % 2 ? '#ffe15a' : '#ffffff';
      c.fill();
    }
    emblem(c, cx, cy, 36, '#c8f1ff', '#4aa5ff', '#173a9e');
  } else if (back === 'lattice') {
    plate(c, BACK_RIM, '#06402c');
    for (let y = -1; y < 9; y++) {
      for (let x = -1; x < 6; x++) {
        const px = x * 40 + (y % 2 ? 20 : 0);
        const py = y * 38;
        poly(c, [[px, py - 34], [px + 20, py], [px, py + 34], [px - 20, py]]);
        c.fillStyle = (x + y) % 2 ? '#0b6243' : '#094d36';
        c.fill();
        c.strokeStyle = '#d9b15a';
        c.lineWidth = 1.8;
        c.stroke();
      }
    }
    c.beginPath();
    c.roundRect(20, 20, DW - 40, DH - 40, 8);
    c.strokeStyle = '#d9b15a';
    c.lineWidth = 4;
    c.stroke();
    poly(c, hex(cx, cy, 62, 70));
    c.fillStyle = '#042b1e';
    c.fill();
    c.strokeStyle = '#f0d083';
    c.lineWidth = 4;
    c.stroke();
    emblem(c, cx, cy, 42, '#fff0b8', '#dfae4b', '#8a5a14');
  } else if (back === 'petals') {
    plate(c, BACK_RIM, linear(c, 0, 0, DW, DH, '#7a1f45', '#3a0b2a'));
    // Five-petal blossoms on a loose diagonal, the big one behind the mark.
    const bloom = (x: number, y: number, r: number, turn: number, fill: string, heart: string): void => {
      for (let i = 0; i < 5; i++) {
        c.save();
        c.translate(x, y);
        c.rotate(turn + (i / 5) * Math.PI * 2);
        c.beginPath();
        c.moveTo(0, 0);
        c.bezierCurveTo(-r * 0.75, -r * 0.35, -r * 0.55, -r * 1.05, -r * 0.13, -r);
        c.lineTo(0, -r * 0.84);
        c.lineTo(r * 0.13, -r);
        c.bezierCurveTo(r * 0.55, -r * 1.05, r * 0.75, -r * 0.35, 0, 0);
        c.fillStyle = fill;
        c.fill();
        c.restore();
      }
      c.beginPath();
      c.arc(x, y, r * 0.17, 0, 7);
      c.fillStyle = heart;
      c.fill();
    };
    const small: [number, number, number, number][] = [[42, 50, 27, 0.2], [158, 74, 21, 0.9], [92, 26, 15, 0.5], [30, 142, 17, 0.4], [172, 168, 23, 0.1], [48, 238, 23, 0.7], [152, 254, 29, 0.3], [100, 278, 14, 1.1]];
    for (const [x, y, r, turn] of small) bloom(x, y, r, turn, r > 20 ? '#ff9fb8' : '#d9587f', '#ffe3a1');
    bloom(cx, cy, 78, 0, '#ffc9d4', '#ffe3a1');
    emblem(c, cx, cy, 34, '#fff3d6', '#ff8f6b', '#a81f4c');
  } else if (back === 'signal') {
    plate(c, BACK_RIM, linear(c, 0, 0, 0, DH, '#04252b', '#021015'));
    c.lineCap = 'round';
    c.lineJoin = 'round';
    // Traces leave the chip in the middle and end in solder points. Mirrored, so the card has no wrong way up.
    const traces: [number, number][][] = [[[100, 104], [100, 60], [72, 32], [72, 18]], [[116, 108], [116, 72], [150, 38], [150, 18]], [[84, 108], [84, 84], [44, 44], [44, 18]], [[64, 134], [36, 134], [18, 116], [18, 70]], [[136, 134], [160, 134], [182, 112], [182, 60]], [[64, 150], [14, 150]]];
    for (const flip of [false, true]) {
      traces.forEach((pts, i) => {
        c.save();
        if (flip) {
          c.translate(DW, DH);
          c.rotate(Math.PI);
        }
        c.beginPath();
        pts.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y)));
        c.strokeStyle = i % 3 === 0 ? '#ffb347' : '#17a08e';
        c.lineWidth = 6;
        c.stroke();
        const [x, y] = pts[pts.length - 1]!;
        c.beginPath();
        c.arc(x, y, 8, 0, 7);
        c.fillStyle = '#021015';
        c.fill();
        c.lineWidth = 5;
        c.stroke();
        c.restore();
      });
    }
    c.fillStyle = '#0b5b54';
    c.fillRect(cx - 42, cy - 46, 84, 92);
    c.strokeStyle = '#7ff0d0';
    c.lineWidth = 4;
    c.strokeRect(cx - 42, cy - 46, 84, 92);
    emblem(c, cx, cy, 34, '#d8fff2', '#2fd6b4', '#0b6f66');
  } else {
    plate(c, BACK_RIM, linear(c, 0, 0, 0, DH, '#fff0dc', '#ffd9c0'));
    const bands = ['#ffb48a', '#ff7f66', '#e8455a', '#a82a5e', '#5b2160'];
    bands.forEach((fill, i) => {
      c.beginPath();
      c.moveTo(0, DH);
      const y = 96 + i * 42;
      c.lineTo(0, y);
      for (let x = 0; x <= DW; x += 8) c.lineTo(x, y + Math.sin(x * 0.032 + i * 1.3) * 17);
      c.lineTo(DW, DH);
      c.closePath();
      c.fillStyle = fill;
      c.fill();
    });
    c.beginPath();
    c.arc(cx, 84, 38, 0, 7);
    c.fillStyle = '#ff6a4d';
    c.fill();
    emblem(c, cx, cy + 40, 40, '#fff6e6', '#ffb35c', '#c4304f');
  }
  c.restore();
}

/* ------------------------------------------------------------ outputs */

/** Paints a few cards at a time. Between them the page gets to breathe, so a repaint in the middle of a match never freezes it. */
export async function drawAtlas(canvas: HTMLCanvasElement, skin: SkinId, symbols: boolean, cellW: number, stale: () => boolean): Promise<void> {
  const cellH = (cellW * DH) / DW;
  canvas.width = cellW * ATLAS_COLS;
  canvas.height = cellH * ATLAS_ROWS;
  const c = canvas.getContext('2d')!;
  const cells = FACE_COUNT + BACKS.length;
  let since = performance.now();
  for (let i = 0; i < cells; i++) {
    if (performance.now() - since > 7) {
      await new Promise((go) => setTimeout(go));
      if (stale()) return;
      since = performance.now();
    }
    c.save();
    c.beginPath();
    c.rect((i % ATLAS_COLS) * cellW, Math.floor(i / ATLAS_COLS) * cellH, cellW, cellH);
    c.clip();
    c.translate((i % ATLAS_COLS) * cellW, Math.floor(i / ATLAS_COLS) * cellH);
    c.scale(cellW / DW, cellH / DH);
    if (i < FACE_COUNT) drawFace(c, i, skin, symbols);
    else drawBack(c, BACKS[i - FACE_COUNT]!);
    c.restore();
  }
}

/** Paints one card on a UI canvas with rounded corners. */
export function paintCard(canvas: HTMLCanvasElement, what: { face: number; skin: SkinId; symbols: boolean } | { back: BackId }, width: number): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round((width * dpr * DH) / DW);
  const c = canvas.getContext('2d')!;
  c.scale(canvas.width / DW, canvas.height / DH);
  c.beginPath();
  c.roundRect(0, 0, DW, DH, 18);
  c.clip();
  if ('back' in what) drawBack(c, what.back);
  else drawFace(c, what.face, what.skin, what.symbols);
}
