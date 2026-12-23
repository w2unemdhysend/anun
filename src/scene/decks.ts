import { DRAW2, REVERSE, SKIP } from '../games/anun/engine';
import { BACK_RIM, blend, BODY, centre, corner, DH, DW, emblem, FONT, glyphReverse, glyphSkip, hex, INK_WHITE, labelOf, lettering, linear, miniCard, needsBar, noise, plate, poly, shell, suitPath, suitShell, wildGem, type Ctx } from './cardInk';
import { SUITS, type SuitTone } from './palette';

/**
 * Five picture decks, each with a back of its own. A deck is a handful of brushes: what fills the card, what stands
 * behind the sign, the sign itself and the border. A Wild is the same card cut into the four suits.
 */

const MID = [DW / 2, DH / 2] as const;
const TAU = Math.PI * 2;
const PINK = '#ff4f9a';
/** Stands in for a suit on the Wilds. */
const NIGHT: SuitTone = { base: '#352d3c', light: '#8d819a', dark: '#1d1822', deep: '#0b090e' };

interface Brushes {
  ground(c: Ctx, suit: number, seed: number): void;
  /** The plate behind the sign. */
  medal(c: Ctx, tone: SuitTone, suit: number): void;
  /** Rank 0 to 9, Skip, Reverse or Draw Two, in the middle of the card. */
  sign(c: Ctx, rank: number, tone: SuitTone, suit: number): void;
  frame(c: Ctx, tone: SuitTone): void;
  /** Rank and suit sign in two opposite corners. */
  index(c: Ctx, rank: number, suit: number, tone: SuitTone, symbols: boolean): void;
  /** +4 on the wild card that has one. */
  plus4(c: Ctx): void;
  back(c: Ctx): void;
}

/** The same thing twice, the second time upside down: a card has no wrong way up. */
function twice(c: Ctx, draw: () => void): void {
  draw();
  c.save();
  c.translate(DW, DH);
  c.rotate(Math.PI);
  draw();
  c.restore();
}

/** Runs a drawing at twelve small offsets to give it an even outline. */
function outline(c: Ctx, r: number, draw: () => void): void {
  for (let i = 0; i < 12; i++) {
    c.save();
    c.translate(Math.cos((i / 12) * TAU) * r, Math.sin((i / 12) * TAU) * r);
    draw();
    c.restore();
  }
}

/* ------------------------------------------------------------ manga: ink, screentone and speed lines */

const INK = '#150910';

function speedLines(c: Ctx, seed: number, n: number, near: number, colors: readonly string[]): void {
  for (let i = 0; i < n; i++) {
    const a = ((i + noise(seed + i) * 0.7) / n) * TAU;
    const w = 0.014 + noise(seed + i * 3 + 9) * 0.05;
    const r = near + noise(seed + i * 5 + 2) * 46;
    poly(c, [[MID[0] + Math.cos(a) * r, MID[1] + Math.sin(a) * r], [MID[0] + Math.cos(a - w) * 270, MID[1] + Math.sin(a - w) * 270], [MID[0] + Math.cos(a + w) * 270, MID[1] + Math.sin(a + w) * 270]]);
    c.fillStyle = colors[i % colors.length]!;
    c.fill();
  }
}

/** Printed dots that grow towards the lower left. */
function screentone(c: Ctx, color: string, most = 4.6): void {
  c.fillStyle = color;
  c.beginPath();
  for (let j = 0; j < 33; j++) {
    for (let i = 0; i < 12; i++) {
      const x = i * 18 + (j % 2 ? 9 : 0);
      const y = j * 9.2;
      const k = (y / DH) * 0.75 + (1 - x / DW) * 0.5 - 0.42;
      if (k <= 0.05) continue;
      const r = Math.min(1, k * 1.3) * most;
      c.moveTo(x + r, y);
      c.arc(x, y, r, 0, TAU);
    }
  }
  c.fill();
}

const burst = (n: number, far: number, near: number, seed: number): [number, number][] =>
  Array.from({ length: n * 2 }, (_, i) => {
    const a = (i / (n * 2)) * TAU - Math.PI / 2;
    const r = i % 2 ? near + noise(seed + i) * 8 : far - noise(seed + i * 7) * 20;
    return [MID[0] + Math.cos(a) * r * 0.94, MID[1] + Math.sin(a) * r * 1.1];
  });

const manga: Brushes = {
  ground(c, suit, seed) {
    const t = SUITS[suit]!;
    c.fillStyle = linear(c, 0, 0, DW * 0.6, DH, t.light, t.base, t.base, t.dark);
    c.fillRect(0, 0, DW, DH);
    screentone(c, `${t.deep}8c`);
    speedLines(c, seed, 46, 92, [`${t.deep}d0`, blend(t.light, '#ffffff', 0.2), t.dark]);
  },
  medal(c, tone, suit) {
    const star = burst(13, 92, 62, suit * 40 + 3);
    c.lineJoin = 'miter';
    poly(c, star.map(([x, y]) => [x + 5, y + 7] as const));
    c.fillStyle = INK;
    c.fill();
    poly(c, star);
    c.lineWidth = 9;
    c.strokeStyle = INK;
    c.stroke();
    c.fillStyle = tone.light;
    c.fill();
    c.save();
    c.clip();
    // Hard-edged shade on the lower right, like a second ink.
    c.fillStyle = tone.base;
    poly(c, [[DW, 96], [DW, DH], [40, DH]]);
    c.fill();
    c.restore();
  },
  sign: (c, rank, tone) => centre(c, rank, tone, INK_WHITE, INK, INK),
  frame(c) {
    c.beginPath();
    c.roundRect(BODY, BODY, DW - BODY * 2, DH - BODY * 2, 13);
    c.lineWidth = 9;
    c.strokeStyle = INK;
    c.stroke();
  },
  index(c, rank, suit, _tone, symbols) {
    const h = symbols && suit >= 0 ? 96 : 68;
    twice(c, () => {
      poly(c, [[0, 0], [68, 0], [48, h], [0, h]]);
      c.fillStyle = INK;
      c.fill();
    });
    corner(c, rank, suit, INK_WHITE, INK, symbols);
  },
  plus4: (c) => lettering(c, '+4', DW / 2, DH / 2 + 34, 56, INK_WHITE, INK, 7, INK),
  back(c) {
    plate(c, BACK_RIM, linear(c, 0, 0, 0, DH, '#c22a3a', '#7d1230'));
    c.save();
    poly(c, [[DW, 0], [DW, DH], [0, DH]]);
    c.fillStyle = '#2a1030';
    c.fill();
    c.restore();
    screentone(c, '#1a08188c', 5);
    speedLines(c, 71, 40, 78, [INK, '#ff8a78', '#4a1446']);
    twice(c, () => {
      c.beginPath();
      c.arc(150, 62, 22, 0, TAU);
      c.fillStyle = '#ffb48a';
      c.fill();
      c.lineWidth = 5;
      c.strokeStyle = INK;
      c.stroke();
    });
    const star = burst(12, 84, 58, 11);
    poly(c, star);
    c.lineWidth = 10;
    c.strokeStyle = INK;
    c.stroke();
    c.fillStyle = '#ffd27a';
    c.fill();
    emblem(c, ...MID, 44, '#fff0d2', '#ff6f5c', '#8c1736');
  },
};

/* ------------------------------------------------------------ pixel: a 16-bit role-playing game on a cartridge */

/** One pixel of the background and frame. Digits use pixels of 10, so everything lands on the same grid. */
const PX = 8;
const DIGITS = [
  '.#####.##...####...####...####...####...####...####...##.#####.',
  '..###...####.....##.....##.....##.....##.....##.....##...######',
  '.#####.##...##.....##....##....##....##....##.....##.....#######',
  '.#####.##...##.....##.....##..####......##.....####...##.#####.',
  '....##....###...####..##.##.##..##.#######....##.....##.....##.',
  '#########.....##.....######......##.....##.....####...##.#####.',
  '..####..##....##.....######.##...####...####...####...##.#####.',
  '#########...##.....##....##....##.....##....##.....##.....##...',
  '.#####.##...####...####...##.#####.##...####...####...##.#####.',
  '.#####.##...####...####...####...##.######.....##....##..####..',
] as const;
const PLUS = '.........###....###..#####################..###....###.........';
const GRID = 7;

function bitmap(c: Ctx, bits: string, x: number, y: number, u: number, w = GRID): void {
  // Neighbours overlap a little: at small sizes the seams between them would show as a net.
  const lap = Math.min(1.2, u * 0.2);
  for (let i = 0; i < bits.length; i++) if (bits[i] === '#') c.fillRect(x + (i % w) * u - lap / 2, y + Math.floor(i / w) * u - lap / 2, u + lap, u + lap);
}
/** The two action signs as 12 x 12 sprites. */
const SPRITE_SKIP = Array.from({ length: 144 }, (_, k) => {
  const [x, y] = [(k % 12) - 5.5, Math.floor(k / 12) - 5.5];
  const r = Math.hypot(x, y);
  return (r > 3.9 && r < 6.1) || (Math.abs(x + y) < 1.6 && r < 5) ? '#' : '.';
}).join('');
const HALF = '......##..........###...##########..###########.##########........###...';
const SPRITE_REVERSE = HALF + [...HALF].reverse().join('');

/** Pixels with a hard shadow and a lit top row, like a sprite with three colours. */
function sprite(c: Ctx, bits: string, x: number, y: number, u: number, ink: string, shade: string, w = GRID): void {
  c.fillStyle = shade;
  for (const [dx, dy] of [[1, 1], [1, 0], [0, 1], [-1, 0], [0, -1], [-1, 1], [1, -1]] as const) bitmap(c, bits, x + dx * u * 0.7, y + dy * u * 0.7, u, w);
  c.fillStyle = ink;
  bitmap(c, bits, x, y, u, w);
}
function digits(c: Ctx, text: string, cx: number, cy: number, u: number, ink: string, shade: string): void {
  const step = (GRID + 1) * u;
  [...text].forEach((ch, i) => sprite(c, ch === '+' ? PLUS : DIGITS[Number(ch)]!, cx + (i - (text.length - 1) / 2) * step - (GRID * u) / 2, cy - 4.5 * u, u, ink, shade));
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Bands of colour melting into each other through a checkered pattern. */
function dither(c: Ctx, shades: readonly string[], t: (x: number, y: number) => number): void {
  for (let j = 0; j * PX < DH; j++) {
    for (let i = 0; i * PX < DW; i++) {
      const v = Math.max(0, Math.min(0.999, t((i + 0.5) * PX, (j + 0.5) * PX))) * (shades.length - 1);
      c.fillStyle = shades[Math.floor(v) + (v % 1 > (BAYER[(j % 4) * 4 + (i % 4)]! + 0.5) / 16 ? 1 : 0)]!;
      c.fillRect(i * PX, j * PX, PX + 0.8, PX + 0.8);
    }
  }
}

/** A dialogue window: dark, with a light border and its corners knocked off. */
function pixelBox(c: Ctx, x: number, y: number, w: number, h: number, fill: string, line: string, shade: string): void {
  const u = 5;
  c.fillStyle = shade;
  c.fillRect(x + u, y - u, w - u * 2, h + u * 3);
  c.fillRect(x - u, y + u, w + u * 2, h - u);
  c.fillRect(x, y, w, h + u);
  c.fillStyle = line;
  c.fillRect(x + u, y, w - u * 2, h);
  c.fillRect(x, y + u, w, h - u * 2);
  c.fillStyle = fill;
  c.fillRect(x + u * 2, y + u, w - u * 4, h - u * 2);
  c.fillRect(x + u, y + u * 2, w - u * 2, h - u * 4);
}

const pixel: Brushes = {
  ground(c, suit, seed) {
    const t = SUITS[suit]!;
    dither(c, [blend(t.light, t.base, 0.25), t.base, t.base, t.dark, blend(t.dark, t.deep, 0.35)], (_x, y) => y / DH);
    // Stars of the title screen.
    for (let i = 0; i < 7; i++) {
      const x = Math.floor((noise(seed + i * 3) * DW) / PX) * PX;
      const y = Math.floor((noise(seed + i * 11 + 4) * DH) / PX) * PX;
      c.fillStyle = blend(t.light, '#ffffff', 0.45);
      c.fillRect(x, y, PX, PX);
      c.fillStyle = `${t.light}aa`;
      c.fillRect(x - PX, y, PX * 3, PX);
      c.fillRect(x, y - PX, PX, PX * 3);
    }
  },
  medal: (c, tone) => pixelBox(c, 38, 78, 124, 144, tone.deep, tone.light, blend(tone.deep, '#000000', 0.6)),
  sign(c, rank, tone) {
    const pit = blend(tone.deep, '#000000', 0.6);
    if (rank === SKIP || rank === REVERSE) sprite(c, rank === SKIP ? SPRITE_SKIP : SPRITE_REVERSE, 52, 102, 8, INK_WHITE, blend(tone.base, tone.dark, 0.4), 12);
    else if (rank === DRAW2) {
      for (const [x, y, fill] of [[104, 92, tone.light], [60, 116, tone.base]] as const) {
        c.fillStyle = pit;
        c.fillRect(x - 5, y - 5, 50, 70);
        c.fillStyle = fill;
        c.fillRect(x, y, 40, 60);
        c.fillStyle = blend(fill, '#ffffff', 0.35);
        c.fillRect(x, y, 40, 5);
        c.fillRect(x, y, 5, 60);
      }
      digits(c, '+2', DW / 2, DH / 2 + 16, 6, INK_WHITE, pit);
    } else {
      digits(c, String(rank), DW / 2, DH / 2 - (needsBar(rank) ? 7 : 0), 10, INK_WHITE, blend(tone.base, tone.dark, 0.35));
      if (needsBar(rank)) {
        c.fillStyle = INK_WHITE;
        c.fillRect(65, 200, 70, 7);
      }
    }
  },
  frame(c, tone) {
    // The bevel of a cartridge shell, in steps.
    const [hi, lo] = [blend(tone.light, '#ffffff', 0.35), blend(tone.deep, '#000000', 0.3)];
    c.fillStyle = hi;
    c.fillRect(0, 0, DW, PX * 1.5);
    c.fillRect(0, 0, PX * 1.5, DH);
    c.fillStyle = lo;
    c.fillRect(PX * 1.5, DH - PX * 2, DW, PX * 2);
    c.fillRect(DW - PX * 1.5, PX * 1.5, PX * 1.5, DH);
    for (const [x, y] of [[PX, PX], [DW - PX * 3, PX], [PX, DH - PX * 3], [DW - PX * 3, DH - PX * 3]] as const) {
      c.fillStyle = tone.deep;
      c.fillRect(x, y, PX * 2, PX * 2);
    }
  },
  index(c, rank, suit, tone, symbols) {
    const pit = blend(tone.deep, '#000000', 0.5);
    const label = rank === 14 ? '+4' : labelOf(rank);
    const signs = symbols && suit >= 0;
    twice(c, () => {
      c.fillStyle = pit;
      c.fillRect(0, 0, 60, signs ? 96 : 66);
      c.fillRect(0, 0, 66, signs ? 90 : 60);
      if (label) digits(c, label, 34, 36, label.length > 1 ? 2.9 : 4.4, INK_WHITE, pit);
      else if (rank === 13) wildGem(c, 33, 36, 15, 17);
      else sprite(c, rank === SKIP ? SPRITE_SKIP : SPRITE_REVERSE, 15, 17, 3.2, INK_WHITE, pit, 12);
      if (needsBar(rank)) {
        c.fillStyle = INK_WHITE;
        c.fillRect(20, 59, 28, 4);
      }
      if (signs) {
        suitPath(c, suit, 33, 78, 11);
        c.fillStyle = blend(tone.light, '#ffffff', 0.4);
        c.fill();
      }
    });
  },
  plus4: (c) => digits(c, '+4', DW / 2, DH / 2 + 34, 6.5, INK_WHITE, '#0b090e'),
  back(c) {
    plate(c, BACK_RIM, '#231046');
    dither(c, ['#5c2a9a', '#3a1a70', '#231046', '#3a1a70', '#5c2a9a'], (_x, y) => y / DH);
    // A dungeon wall around the save point.
    for (let j = 0; j < 38; j++) {
      for (let i = 0; i < 25; i++) {
        const [x, y] = [i * PX, j * PX];
        const inside = Math.abs(x + 4 - MID[0]) < 60 && Math.abs(y + 4 - MID[1]) < 84;
        if (inside || (i + (Math.floor(j / 3) % 2) * 3) % 6 === 0 || j % 3 === 0) continue;
        c.fillStyle = noise(i * 7 + Math.floor(j / 3) * 13) > 0.6 ? '#7a45bd' : '#5a2f96';
        c.fillRect(x, y, PX + 0.8, PX + 0.8);
      }
    }
    pixelBox(c, 48, 76, 104, 148, '#140828', '#46d8e8', '#0b0418');
    // The gem mark, eight by nine pixels.
    const gem = ['...12...', '.111222.', '11112222', '11113322', '11333322', '13333444', '33334444', '.333444.', '...34...'];
    const paints: Record<string, string> = { 1: '#ffe9b0', 2: '#ff9a3d', 3: '#ff5d7a', 4: '#a8246e' };
    gem.forEach((row, j) =>
      [...row].forEach((k, i) => {
        if (k === '.') return;
        c.fillStyle = paints[k]!;
        c.fillRect(56 + i * 11, 100 + j * 11, 11.4, 11.4);
      }),
    );
  },
};

/* ------------------------------------------------------------ hud: carbon, traces and gauges */

function traces(c: Ctx, color: string, pad: string, seed: number): void {
  const runs: [number, number][][] = [
    [[0, 118], [22, 118], [40, 100], [40, 74]],
    [[0, 206], [30, 206], [48, 224], [48, 282], [62, 300]],
    [[78, 0], [78, 26], [96, 44], [128, 44]],
    [[DW, 96], [172, 96], [158, 82], [158, 60]],
    [[DW, 176], [176, 176], [160, 192], [160, 236], [140, 256]],
  ];
  c.lineJoin = 'miter';
  c.lineCap = 'butt';
  runs.forEach((run, i) => {
    if (noise(seed + i * 5) < 0.12) return;
    c.beginPath();
    run.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.lineWidth = 5;
    c.strokeStyle = color;
    c.stroke();
    const [x, y] = run[run.length - 1]!;
    c.fillStyle = color;
    c.fillRect(x - 7, y - 7, 14, 14);
    c.fillStyle = pad;
    c.fillRect(x - 3, y - 3, 6, 6);
  });
}

/** A rectangle with two opposite corners cut away. */
const chamfer = (x: number, y: number, w: number, h: number, q: number): [number, number][] => [
  [x + q, y], [x + w, y], [x + w, y + h - q], [x + w - q, y + h], [x, y + h], [x, y + q],
];

const hud: Brushes = {
  ground(c, suit, seed) {
    const t = SUITS[suit]!;
    c.fillStyle = linear(c, 0, 0, DW, DH, blend(t.light, t.base, 0.35), t.base, t.base, t.dark);
    c.fillRect(0, 0, DW, DH);
    // Carbon weave on a slanted half.
    c.save();
    poly(c, [[DW, 0], [DW, DH], [38, DH], [112, 0]]);
    c.fillStyle = blend(t.dark, t.deep, 0.35);
    c.fill();
    c.clip();
    c.lineWidth = 5;
    for (let i = -DH; i < DW + DH; i += 12) {
      c.strokeStyle = `${t.deep}cc`;
      c.beginPath();
      c.moveTo(i, 0);
      c.lineTo(i + DH, DH);
      c.stroke();
      c.strokeStyle = `${t.base}44`;
      c.beginPath();
      c.moveTo(i + 6, DH);
      c.lineTo(i + 6 + DH, 0);
      c.stroke();
    }
    c.restore();
    c.beginPath();
    c.moveTo(112, 0);
    c.lineTo(38, DH);
    c.lineWidth = 4;
    c.strokeStyle = t.light;
    c.stroke();
    traces(c, blend(t.deep, '#000000', 0.25), t.light, seed);
  },
  medal(c, tone) {
    const pit = blend(tone.deep, '#000000', 0.45);
    poly(c, chamfer(30, 72, 140, 156, 26));
    c.fillStyle = pit;
    c.fill();
    c.lineWidth = 4;
    c.strokeStyle = tone.light;
    c.stroke();
    // Gauge ticks and the brackets of a sight.
    c.fillStyle = tone.base;
    for (let i = 0; i < 9; i++) c.fillRect(37, 104 + i * 11, i % 4 ? 6 : 12, 3);
    for (let i = 0; i < 9; i++) c.fillRect(163 - (i % 4 ? 6 : 12), 104 + i * 11, i % 4 ? 6 : 12, 3);
    c.fillRect(62, 80, 100, 4);
    c.fillRect(38, 216, 100, 4);
  },
  sign(c, rank, tone) {
    const pit = blend(tone.deep, '#000000', 0.45);
    c.save();
    c.translate(...MID);
    c.scale(0.88, 0.88);
    c.translate(-MID[0], -MID[1]);
    centre(c, rank, tone, linear(c, 0, 90, 0, 210, '#ffffff', '#ffffff', tone.light), tone.dark, pit);
    c.restore();
  },
  frame(c, tone) {
    c.fillStyle = blend(tone.deep, '#000000', 0.3);
    for (const y of [12, DH - 17]) for (let i = 0; i < 11; i++) c.fillRect(i * 7 + (y < 99 ? 112 : 12), y, 3.5, 5);
  },
  index(c, rank, suit, tone, symbols) {
    const pit = blend(tone.deep, '#000000', 0.45);
    const h = symbols && suit >= 0 ? 94 : 66;
    twice(c, () => {
      poly(c, [[0, 0], [60, 0], [60, h - 14], [46, h], [0, h]]);
      c.fillStyle = pit;
      c.fill();
      c.beginPath();
      c.moveTo(60, 0);
      c.lineTo(60, h - 14);
      c.lineTo(46, h);
      c.lineTo(0, h);
      c.lineWidth = 3;
      c.strokeStyle = tone.light;
      c.stroke();
      // Technical small print: the same number once more, as a readout.
      c.font = `800 13px ${FONT}`;
      c.textAlign = 'left';
      c.textBaseline = 'alphabetic';
      c.fillStyle = pit;
      c.fillText(`//${String(rank).padStart(2, '0')}`, 70, 26);
    });
    corner(c, rank, suit, '#ffffff', pit, symbols);
  },
  plus4: (c) => lettering(c, '+4', DW / 2, DH / 2 + 34, 52, '#ffffff', '#0b090e', 6, '#0b090e'),
  back(c) {
    plate(c, BACK_RIM, linear(c, 0, 0, 0, DH, '#10222e', '#060d14'));
    const w = 21;
    for (let j = -1; j < 11; j++) {
      for (let i = -1; i < 7; i++) {
        const p = hex(i * w * 1.75 + (j % 2 ? w * 0.875 : 0), j * w * 1.5, w * 0.93, w * 0.93);
        poly(c, p);
        const v = noise(i * 13 + j * 7 + 5);
        c.fillStyle = v > 0.86 ? '#1f6f8c' : v > 0.6 ? '#16303e' : '#0d1c26';
        c.fill();
        c.lineWidth = 1.5;
        c.strokeStyle = '#2b5568';
        c.stroke();
      }
    }
    c.lineWidth = 6;
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.arc(...MID, 74, (i * Math.PI) / 2 + 0.2, (i * Math.PI) / 2 + 1.37);
      c.strokeStyle = i % 2 ? '#ff8a3d' : '#4fd2ee';
      c.stroke();
    }
    c.fillStyle = '#4fd2ee';
    for (const [x, y, a, b] of [[MID[0] - 2, 34, 4, 38], [MID[0] - 2, DH - 72, 4, 38], [14, MID[1] - 2, 20, 4], [DW - 34, MID[1] - 2, 20, 4]] as const) c.fillRect(x, y, a, b);
    c.beginPath();
    c.arc(...MID, 56, 0, TAU);
    c.fillStyle = '#081119';
    c.fill();
    emblem(c, ...MID, 42, '#d6f7ff', '#3fb6d8', '#125068');
  },
};

/* ------------------------------------------------------------ tarot: velvet, gold thread and old geometry */

const GOLD = '#f2c65a';
const GOLD_LIGHT = '#fff0b4';
const GOLD_DARK = '#94631a';

/** A scroll of wire in the top right corner, opening towards the middle. */
function filigree(c: Ctx, color: string, w: number): void {
  c.strokeStyle = color;
  c.lineWidth = w;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(DW - 22, 84);
  c.bezierCurveTo(DW - 22, 50, DW - 50, 22, DW - 84, 22);
  c.moveTo(DW - 22, 60);
  c.bezierCurveTo(DW - 34, 66, DW - 50, 58, DW - 46, 46);
  c.bezierCurveTo(DW - 43, 38, DW - 32, 42, DW - 36, 50);
  c.moveTo(DW - 60, 22);
  c.bezierCurveTo(DW - 66, 34, DW - 58, 50, DW - 46, 46);
  c.moveTo(DW - 60, 22);
  c.bezierCurveTo(DW - 72, 38, DW - 88, 38, DW - 88, 30);
  c.moveTo(DW - 22, 60);
  c.bezierCurveTo(DW - 38, 72, DW - 38, 88, DW - 30, 88);
  c.stroke();
  c.fillStyle = color;
  c.beginPath();
  c.arc(DW - 24, 24, 5.5, 0, TAU);
  c.fill();
}

/** Every suit has a figure of its own: triangles, moons, turned squares, a sun. */
function sigil(c: Ctx, suit: number, r: number): void {
  const [x, y] = MID;
  if (suit === 0) {
    for (const flip of [1, -1]) {
      poly(c, Array.from({ length: 3 }, (_, i) => [x + Math.cos((i / 3) * TAU - Math.PI / 2) * r * flip, y + Math.sin((i / 3) * TAU - Math.PI / 2) * r * flip] as const));
      c.stroke();
    }
  } else if (suit === 1) {
    for (let i = 0; i < 6; i++) {
      c.beginPath();
      c.arc(x + Math.cos((i / 6) * TAU) * r * 0.5, y + Math.sin((i / 6) * TAU) * r * 0.5, r * 0.5, 0, TAU);
      c.stroke();
    }
  } else if (suit === 2) {
    for (const turn of [0, Math.PI / 4]) {
      poly(c, Array.from({ length: 4 }, (_, i) => [x + Math.cos((i / 4) * TAU + turn) * r, y + Math.sin((i / 4) * TAU + turn) * r] as const));
      c.stroke();
    }
  } else {
    poly(c, Array.from({ length: 32 }, (_, i) => [x + Math.cos((i / 32) * TAU) * (i % 2 ? r * 0.72 : r), y + Math.sin((i / 32) * TAU) * (i % 2 ? r * 0.72 : r)] as const));
    c.stroke();
  }
}

const tarot: Brushes = {
  ground(c, suit, seed) {
    const t = SUITS[suit]!;
    const velvet = c.createRadialGradient(MID[0], MID[1] - 30, 10, ...MID, 190);
    velvet.addColorStop(0, blend(t.light, t.base, 0.4));
    velvet.addColorStop(0.5, t.base);
    velvet.addColorStop(1, blend(t.dark, t.deep, 0.4));
    c.fillStyle = velvet;
    c.fillRect(0, 0, DW, DH);
    c.lineWidth = 1.6;
    c.strokeStyle = `${t.deep}80`;
    c.beginPath();
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * TAU;
      c.moveTo(MID[0] + Math.cos(a) * 80, MID[1] + Math.sin(a) * 80);
      c.lineTo(MID[0] + Math.cos(a) * 210, MID[1] + Math.sin(a) * 210);
    }
    c.stroke();
    c.fillStyle = suit === 3 ? t.deep : GOLD_LIGHT;
    for (let i = 0; i < 9; i++) {
      const [x, y, r] = [24 + noise(seed + i) * 152, 24 + noise(seed + i * 9 + 3) * 252, 1.6 + noise(seed + i * 5) * 2.4];
      poly(c, [[x, y - r * 2.4], [x + r * 0.7, y - r * 0.7], [x + r * 2.4, y], [x + r * 0.7, y + r * 0.7], [x, y + r * 2.4], [x - r * 0.7, y + r * 0.7], [x - r * 2.4, y], [x - r * 0.7, y - r * 0.7]]);
      c.fill();
    }
  },
  medal(c, tone, suit) {
    c.save();
    c.shadowColor = 'rgba(0,0,0,.5)';
    c.shadowBlur = 12;
    c.beginPath();
    c.arc(...MID, 76, 0, TAU);
    c.fillStyle = linear(c, 40, 80, 160, 220, GOLD_LIGHT, GOLD, GOLD_DARK);
    c.fill();
    c.restore();
    c.beginPath();
    c.arc(...MID, 71, 0, TAU);
    c.fillStyle = blend(tone.deep, '#000000', 0.25);
    c.fill();
    c.save();
    c.clip();
    c.lineJoin = 'round';
    c.lineWidth = 2.6;
    c.strokeStyle = `${GOLD}a6`;
    if (suit >= 0) sigil(c, suit, 68);
    c.restore();
    c.fillStyle = GOLD_LIGHT;
    for (let i = 0; i < 12; i++) {
      c.beginPath();
      c.arc(MID[0] + Math.cos((i / 12) * TAU) * 73.5, MID[1] + Math.sin((i / 12) * TAU) * 73.5, i % 3 ? 2.4 : 4.6, 0, TAU);
      c.fill();
    }
  },
  sign(c, rank, tone) {
    const pit = blend(tone.deep, '#000000', 0.45);
    c.save();
    c.translate(...MID);
    c.scale(0.86, 0.86);
    c.translate(-MID[0], -MID[1]);
    centre(c, rank, tone, linear(c, 0, 95, 0, 205, '#fffdf0', GOLD_LIGHT, GOLD), pit, pit);
    c.restore();
  },
  frame(c, tone) {
    for (const [inset, w, color] of [[13, 5, blend(tone.deep, '#000000', 0.2)], [13, 2.6, GOLD], [19, 1.4, GOLD]] as const) {
      c.beginPath();
      c.roundRect(inset, inset, DW - inset * 2, DH - inset * 2, 8);
      c.lineWidth = w;
      c.strokeStyle = color;
      c.stroke();
    }
    twice(c, () => {
      filigree(c, blend(tone.deep, '#000000', 0.2), 6.5);
      filigree(c, GOLD, 3);
    });
  },
  index(c, rank, suit, tone, symbols) {
    const pit = blend(tone.deep, '#000000', 0.35);
    const h = symbols && suit >= 0 ? 92 : 62;
    twice(c, () => {
      c.beginPath();
      c.roundRect(-10, -10, 68, h + 12, 26);
      c.fillStyle = pit;
      c.fill();
      c.lineWidth = 3;
      c.strokeStyle = GOLD;
      c.stroke();
    });
    corner(c, rank, suit, GOLD_LIGHT, pit, symbols);
  },
  plus4: (c) => lettering(c, '+4', DW / 2, DH / 2 + 34, 52, GOLD_LIGHT, '#0b090e', 6, '#0b090e'),
  back(c) {
    plate(c, BACK_RIM, linear(c, 0, 0, 0, DH, '#2c1552', '#120828'));
    const glow = c.createRadialGradient(...MID, 20, ...MID, 150);
    glow.addColorStop(0, '#6a35a8');
    glow.addColorStop(1, '#6a35a800');
    c.fillStyle = glow;
    c.fillRect(0, 0, DW, DH);
    c.fillStyle = GOLD;
    // A sun whose rays are straight and wavy in turn.
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      const [far, w] = i % 2 ? [92, 0.05] : [116, 0.075];
      poly(c, [[MID[0] + Math.cos(a) * far, MID[1] + Math.sin(a) * far], [MID[0] + Math.cos(a + w * 2) * 62, MID[1] + Math.sin(a + w * 2) * 62], [MID[0] + Math.cos(a - w * 2) * 62, MID[1] + Math.sin(a - w * 2) * 62]]);
      c.fill();
    }
    tarot.frame(c, { ...NIGHT, deep: '#120828' });
    c.save();
    c.scale(-1, 1);
    c.translate(-DW, 0);
    twice(c, () => filigree(c, GOLD, 3));
    c.restore();
    c.beginPath();
    c.arc(...MID, 60, 0, TAU);
    c.fillStyle = '#1a0c36';
    c.fill();
    c.lineWidth = 4;
    c.strokeStyle = GOLD_LIGHT;
    c.stroke();
    // An eye: two arcs and the mark for a pupil.
    c.beginPath();
    c.moveTo(MID[0] - 52, MID[1]);
    c.quadraticCurveTo(MID[0], MID[1] - 56, MID[0] + 52, MID[1]);
    c.quadraticCurveTo(MID[0], MID[1] + 56, MID[0] - 52, MID[1]);
    c.fillStyle = '#3d1f70';
    c.fill();
    c.lineWidth = 3;
    c.stroke();
    emblem(c, ...MID, 26, '#fff6d8', '#f2b34a', '#8a3f9c');
  },
};

/* ------------------------------------------------------------ pop: stickers over wet paint */

/** One swipe of a wide brush, ragged at both ends. */
function swipe(c: Ctx, seed: number, x: number, y: number, len: number, w: number, turn: number, color: string): void {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  const n = 9;
  c.beginPath();
  for (let i = 0; i <= n; i++) c.lineTo(-len / 2 - noise(seed + i) * 34, -w / 2 + (i / n) * w);
  for (let i = n; i >= 0; i--) c.lineTo(len / 2 + noise(seed + i * 3 + 50) * 40, -w / 2 + (i / n) * w);
  c.closePath();
  c.fillStyle = color;
  c.fill();
  c.restore();
}
function blob(c: Ctx, seed: number, x: number, y: number, r: number, color: string): void {
  c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < 20; i++) {
    const at = (k: number): [number, number] => {
      const a = (k / 20) * TAU;
      const q = r * (k % 2 ? 0.86 : 1 + noise(seed + (k % 20) * 3) * 0.24);
      return [x + Math.cos(a) * q, y + Math.sin(a) * q * 1.08];
    };
    const [p, q] = [at(i), at(i + 1)];
    if (!i) c.moveTo((p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
    const s = at(i + 2);
    c.quadraticCurveTo(...q, (q[0] + s[0]) / 2, (q[1] + s[1]) / 2);
  }
  c.closePath();
  c.fill();
  for (let i = 0; i < 6; i++) {
    const a = noise(seed + i * 17) * TAU;
    const d = r * (1.2 + noise(seed + i * 5) * 0.35);
    c.beginPath();
    c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 2.5 + noise(seed + i * 23) * 6, 0, TAU);
    c.fill();
  }
}

/** Die-cut lettering: white paper around the ink line, a hard shadow under both. */
function sticker(c: Ctx, text: string, x: number, y: number, size: number, turn: number, fill: string | CanvasGradient, ink: string): void {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.font = `900 ${size}px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  const m = c.measureText(text);
  const base = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  c.lineJoin = 'round';
  const pass = (w: number, color: string, dx = 0, dy = 0): void => {
    c.lineWidth = w;
    c.strokeStyle = color;
    c.strokeText(text, dx, base + dy);
  };
  pass(size * 0.3, blend(ink, '#000000', 0.5), size * 0.05, size * 0.075);
  pass(size * 0.3, '#ffffff');
  pass(size * 0.13, ink);
  c.fillStyle = fill;
  c.fillText(text, 0, base);
  c.restore();
}

const pop: Brushes = {
  ground(c, suit, seed) {
    const t = SUITS[suit]!;
    c.fillStyle = t.base;
    c.fillRect(0, 0, DW, DH);
    swipe(c, seed, 128, 62, 150, 74, -0.5, t.light);
    swipe(c, seed + 9, 62, 236, 170, 66, -0.42, t.dark);
    swipe(c, seed + 31, 150, 196, 120, 26, -0.55, blend(t.light, '#ffffff', 0.3));
    // Paint running down from the top edge.
    c.fillStyle = blend(t.dark, t.deep, 0.5);
    c.fillRect(0, 0, DW, 15);
    for (let i = 0; i < 9; i++) {
      const [x, w, h] = [60 + i * 17, 8 + noise(seed + i) * 6, 18 + noise(seed + i * 7 + 1) * 44];
      c.beginPath();
      c.roundRect(x, -10, w, h + 10, w / 2);
      c.fill();
    }
    // Spray.
    for (let i = 0; i < 34; i++) {
      c.beginPath();
      c.arc(noise(seed + i * 3) * DW, 150 + noise(seed + i * 13) * 150, 1 + noise(seed + i * 29) * 2.4, 0, TAU);
      c.fill();
    }
  },
  medal: (c, tone, suit) => blob(c, suit * 60 + 7, ...MID, 72, blend(tone.deep, '#000000', 0.15)),
  sign(c, rank, tone) {
    const fill = linear(c, 0, -50, 0, 50, blend(tone.light, '#ffffff', 0.15), tone.base);
    const ink = blend(tone.deep, '#000000', 0.2);
    if (rank === SKIP || rank === REVERSE) {
      c.save();
      c.translate(...MID);
      c.rotate(-0.14);
      c.scale(1.1, 1.1);
      const paint = (color: string | CanvasGradient) => {
        c.fillStyle = c.strokeStyle = color;
        if (rank === SKIP) glyphSkip(c);
        else glyphReverse(c);
      };
      c.save();
      c.translate(4, 7);
      outline(c, 13, () => paint(blend(ink, '#000000', 0.5)));
      c.restore();
      outline(c, 13, () => paint('#ffffff'));
      outline(c, 6, () => paint(ink));
      paint(fill);
      c.restore();
    } else if (rank === DRAW2) {
      miniCard(c, DW / 2 + 24, DH / 2 - 22, 0.32, tone.light, 62, 88);
      miniCard(c, DW / 2 - 22, DH / 2 + 14, -0.24, tone.base, 62, 88);
      sticker(c, '+2', DW / 2, DH / 2 + 6, 58, -0.14, fill, ink);
    } else {
      sticker(c, String(rank), DW / 2, DH / 2 - (needsBar(rank) ? 6 : 0), 108, -0.14, fill, ink);
      if (needsBar(rank)) {
        c.save();
        c.translate(DW / 2 + 8, DH / 2 + 63);
        c.rotate(-0.14);
        c.fillStyle = '#ffffff';
        c.fillRect(-36, -10, 72, 20);
        c.fillStyle = ink;
        c.fillRect(-29, -4.5, 58, 9);
        c.restore();
      }
    }
  },
  frame(c, tone) {
    // A scribble of marker along the lower edge.
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.beginPath();
    for (let i = 0; i < 9; i++) c.lineTo(24 + i * 12, i % 2 ? 268 : 284);
    c.lineWidth = 5;
    c.strokeStyle = blend(tone.light, '#ffffff', 0.4);
    c.stroke();
  },
  index(c, rank, suit, tone, symbols) {
    const ink = blend(tone.deep, '#000000', 0.2);
    const h = symbols && suit >= 0 ? 92 : 64;
    twice(c, () => {
      poly(c, [[0, 0], [66, 0], [54, h - 6], [0, h + 6]]);
      c.fillStyle = '#ffffff';
      c.fill();
      poly(c, [[0, 0], [60, 0], [49, h - 11], [0, h]]);
      c.fillStyle = ink;
      c.fill();
    });
    corner(c, rank, suit, '#ffffff', ink, symbols);
  },
  plus4: (c) => sticker(c, '+4', DW / 2, DH / 2 + 32, 58, -0.12, linear(c, 0, -24, 0, 24, '#ffe15a', '#ff8a3d'), '#17141a'),
  back(c) {
    plate(c, BACK_RIM, '#1b1622');
    swipe(c, 3, 60, 60, 180, 66, -0.6, '#0fa3b1');
    swipe(c, 23, 150, 130, 170, 58, -0.5, PINK);
    swipe(c, 43, 48, 176, 160, 52, -0.55, '#fccb12');
    swipe(c, 63, 140, 252, 190, 66, -0.6, '#7a3df0');
    c.fillStyle = '#1b1622';
    for (let i = 0; i < 40; i++) {
      c.beginPath();
      c.arc(noise(i * 3 + 1) * DW, noise(i * 13 + 2) * DH, 1.2 + noise(i * 29) * 3, 0, TAU);
      c.fill();
    }
    blob(c, 5, ...MID, 60, '#1b1622');
    c.save();
    c.translate(...MID);
    c.rotate(-0.16);
    const cut = (r: number): void => poly(c, hex(0, 0, r * 0.9, r));
    cut(58);
    c.fillStyle = '#ffffff';
    c.fill();
    emblem(c, 0, 0, 47, '#ffe15a', '#ff6a3d', '#c81f5e');
    c.restore();
  },
};

/* ------------------------------------------------------------ putting a card together */

const BRUSHES = { manga, pixel, hud, tarot, pop };
type DeckId = keyof typeof BRUSHES;
export const isDeck = (id: string): id is DeckId => Object.hasOwn(BRUSHES, id);

export interface Deck {
  /** `suit` is -1 for the two wild cards: rank 13 and 14. */
  face(c: Ctx, suit: number, rank: number, symbols: boolean): void;
  back(c: Ctx): void;
}

function suited(b: Brushes, c: Ctx, suit: number, rank: number, symbols: boolean): void {
  const tone = SUITS[suit]!;
  suitShell(c, tone, tone.base);
  b.ground(c, suit, suit * 100 + rank * 7);
  b.frame(c, tone);
  b.medal(c, tone, suit);
  b.sign(c, rank, tone, suit);
  b.index(c, rank, suit, tone, symbols);
}

function wild(b: Brushes, c: Ctx, four: boolean, symbols: boolean): void {
  const rim = c.createConicGradient(-Math.PI / 2 - 0.6, ...MID);
  [1, 3, 2, 0, 1].forEach((suit, i) => rim.addColorStop(i / 4, SUITS[suit]!.light));
  shell(c, '#08060a', rim, NIGHT.dark);
  // The four grounds meet on two slanted cuts.
  const cuts: [number, [number, number][]][] = [
    [0, [[0, 0], [118, 0], MID as unknown as [number, number], [0, 168]]],
    [1, [[118, 0], [DW, 0], [DW, 132], MID as unknown as [number, number]]],
    [3, [[0, 168], MID as unknown as [number, number], [82, DH], [0, DH]]],
    [2, [MID as unknown as [number, number], [DW, 132], [DW, DH], [82, DH]]],
  ];
  for (const [suit, area] of cuts) {
    c.save();
    poly(c, area);
    c.clip();
    b.ground(c, suit, 900 + suit * 11);
    c.restore();
  }
  c.beginPath();
  c.moveTo(118, 0);
  c.lineTo(82, DH);
  c.moveTo(0, 168);
  c.lineTo(DW, 132);
  c.lineWidth = 7;
  c.strokeStyle = NIGHT.deep;
  c.stroke();
  b.frame(c, NIGHT);
  b.medal(c, NIGHT, -1);
  if (four) {
    for (const [x, y, r, suit] of [[-33, 10, -0.42, 2], [-12, -6, -0.15, 1], [11, -7, 0.13, 0], [33, 8, 0.4, 3]] as const) miniCard(c, DW / 2 + x, DH / 2 + y - 10, r, SUITS[suit]!.base, 46, 68);
    b.plus4(c);
  } else {
    poly(c, hex(...MID, 47, 56));
    c.fillStyle = INK_WHITE;
    c.fill();
    wildGem(c, ...MID, 42, 50);
  }
  if (symbols) {
    for (const [suit, x, y] of [[0, 88, 48], [1, 146, 46], [3, 54, 254], [2, 112, 252]] as const) {
      suitPath(c, suit, x, y, 12);
      c.lineWidth = 6;
      c.lineJoin = 'round';
      c.strokeStyle = NIGHT.deep;
      c.stroke();
      c.fillStyle = '#ffffff';
      c.fill();
    }
  }
  b.index(c, four ? 14 : 13, -1, NIGHT, false);
}

export const DECKS = Object.fromEntries(
  Object.entries(BRUSHES).map(([id, b]) => [id, { face: (c, suit, rank, symbols) => (suit < 0 ? wild(b, c, rank === 14, symbols) : suited(b, c, suit, rank, symbols)), back: b.back } satisfies Deck]),
) as Record<DeckId, Deck>;
