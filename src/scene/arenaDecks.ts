import { DRAW2, REVERSE, SKIP } from '../games/adun/engine';
import { around, MID, sized, TAU, twice, type Brushes } from './brushes';
import { BACK_RIM, blend, BODY, centre, corner, DH, DW, emblem, FONT, glyphReverse, glyphSkip, hex, INK_WHITE, lettering, linear, needsBar, noise, plate, poly, type Ctx } from './cardInk';
import { SUITS, type SuitTone } from './palette';

/** Four decks and three backs that belong to an arena: ink to the garden, ice to the frost, bolts to the foundry, tubes to the neon city. */

const line = (c: Ctx, pts: readonly (readonly [number, number])[]): void => {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
};
const disc = (c: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient): void => {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fillStyle = fill;
  c.fill();
};
/** A tab in two opposite corners with the rank on it. */
function tab(c: Ctx, w: number, h: number, r: number, fill: string, edge: string, wide = 3): void {
  twice(c, () => {
    c.beginPath();
    c.roundRect(-10, -10, w + 10, h + 10, r);
    c.fillStyle = fill;
    c.fill();
    c.lineWidth = wide;
    c.strokeStyle = edge;
    c.stroke();
  });
}

/* ------------------------------------------------------------ ink: a wide brush on washi paper */

const PAPER = '#ecdcbc';
const SUMI = '#17121c';

/** One round stroke of a wet brush: thick where it lands, thin and streaky where it lifts. */
function enso(c: Ctx, r: number, w: number, color: string, turn: number, seed: number): void {
  const n = 64;
  const thick = (t: number): number => w * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.12)));
  const at = (t: number, q: number): [number, number] => {
    const a = turn + t * TAU * 0.94;
    return [MID[0] + Math.cos(a) * q, MID[1] + Math.sin(a) * q];
  };
  const wob = (i: number, s: number): number => Math.sin(i * 0.41 + s + seed) * 1.3 + Math.sin(i * 0.93 + s * 2) * 0.6;
  const ends = Array.from({ length: n + 1 }, (_, i) => i / n);
  poly(c, [...ends.map((t, i) => at(t, r + thick(t) / 2 + wob(i, 1))), ...ends.map((t, i) => at(t, r - thick(t) / 2 + wob(i, 40))).reverse()]);
  c.fillStyle = color;
  c.fill();
  // Dry hairs at the end of the stroke.
  c.lineCap = 'round';
  c.strokeStyle = color;
  for (let k = 0; k < 6; k++) {
    c.beginPath();
    const q = r + (k / 5 - 0.5) * w * 0.8;
    for (let t = 0.9; t <= 0.965 + noise(seed + k) * 0.05; t += 0.01) c.lineTo(...at(t / 0.94, q));
    c.lineWidth = 1.2 + noise(seed + k * 9) * 1.6;
    c.stroke();
  }
}

/** Hills fading into mist, one behind the other. */
function hills(c: Ctx, seed: number, shades: readonly string[]): void {
  shades.forEach((shade, k) => {
    const base = 206 + k * 24;
    c.beginPath();
    c.moveTo(0, DH);
    for (let x = 0; x <= DW; x += 10) {
      const u = x / DW;
      const peak = Math.exp(-(((u - 0.2 - noise(seed + k) * 0.6) * 4.2) ** 2)) * (44 - k * 8);
      c.lineTo(x, base - peak - Math.sin(u * 7 + k * 2 + seed) * 5);
    }
    c.lineTo(DW, DH);
    c.closePath();
    c.fillStyle = shade;
    c.fill();
  });
}

const ink: Brushes = {
  ground(c, suit) {
    const t = SUITS[suit]!;
    c.fillStyle = t.base;
    c.fillRect(0, 0, DW, DH);
    twice(c, () => hills(c, suit * 5 + 2, [blend(t.base, t.light, 0.45), blend(t.base, t.dark, 0.55), blend(t.dark, t.deep, 0.3)]));
    // Cranes far away.
    c.lineCap = 'round';
    c.strokeStyle = blend(t.deep, t.base, 0.15);
    twice(c, () => {
      for (const [x, y, s] of [[92, 46, 1], [116, 60, 0.7], [138, 42, 0.8]] as const) {
        c.beginPath();
        c.moveTo(x - 10 * s, y - 4 * s);
        c.quadraticCurveTo(x - 4 * s, y - 7 * s, x, y);
        c.quadraticCurveTo(x + 4 * s, y - 7 * s, x + 10 * s, y - 4 * s);
        c.lineWidth = 2.4 * s;
        c.stroke();
      }
    });
  },
  medal(c, _tone, suit) {
    disc(c, ...MID, 72, PAPER);
    enso(c, 72, 17, SUMI, -2.2, suit * 30 + 5);
  },
  sign(c, rank, tone, suit) {
    const night = blend(tone.deep, '#000000', 0.35);
    // On paper the sign is the dark part. Yellow has to be darker than the others to show.
    if (rank === DRAW2) sized(c, 0.78, () => centre(c, rank, tone, INK_WHITE, night, night));
    else sized(c, 0.76, () => centre(c, rank, tone, suit === 3 ? blend(tone.dark, tone.deep, 0.42) : tone.dark, night, PAPER));
  },
  frame(c, tone) {
    c.beginPath();
    c.roundRect(13, 13, DW - 26, DH - 26, 8);
    c.lineWidth = 2;
    c.strokeStyle = blend(tone.light, PAPER, 0.5);
    c.stroke();
  },
  index(c, rank, suit, tone, symbols) {
    // A carved seal.
    const pit = blend(tone.deep, '#000000', 0.3);
    tab(c, 58, symbols && suit >= 0 ? 92 : 64, 9, pit, PAPER, 2.5);
    corner(c, rank, suit, PAPER, pit, symbols);
  },
  plus4: (c) => lettering(c, '+4', DW / 2 - 2, DH / 2 + 31, 52, INK_WHITE, '#0b090e', 6, '#0b090e'),
  back(c) {
    plate(c, BACK_RIM, '#1d2140');
    // Waves like fish scales from both ends.
    twice(c, () => {
      for (let j = 0; j < 4; j++) {
        for (let i = -1; i < 6; i++) {
          const [x, y] = [i * 40 + (j % 2 ? 20 : 0), 300 - (3 - j) * 20];
          for (const [r, fill] of [[26, PAPER], [23, '#2c3566'], [16, PAPER], [13.5, '#39457f'], [7, PAPER]] as const) disc(c, x, y, r, fill);
        }
      }
    });
    disc(c, ...MID, 62, '#c8323a');
    enso(c, 76, 16, PAPER, -2.2, 3);
    emblem(c, ...MID, 40, '#fff0d2', '#ff8f6b', '#7d1230');
  },
};

/* ------------------------------------------------------------ ice: a window on a cold morning */

/** One arm of a snowflake along the x axis. */
function arm(c: Ctx, r: number): void {
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(r, 0);
  for (const [at, len] of [[0.42, 0.2], [0.62, 0.26], [0.82, 0.15]] as const) {
    for (const side of [1, -1]) {
      c.moveTo(r * at, 0);
      c.lineTo(r * (at + len * 0.6), side * r * len);
    }
  }
  c.stroke();
}
function flake(c: Ctx, r: number, w: number, color: string): void {
  c.lineCap = 'round';
  c.lineWidth = w;
  c.strokeStyle = color;
  for (let i = 0; i < 6; i++) {
    c.save();
    c.translate(...MID);
    c.rotate((i / 6) * TAU + Math.PI / 6);
    arm(c, r);
    c.restore();
  }
}
/** Needles of ice growing in from one edge of the card. */
function needles(c: Ctx, seed: number, light: string, shade: string): void {
  for (let i = 0; i < 9; i++) {
    const x = 8 + i * 23 + noise(seed + i) * 8;
    const h = 26 + noise(seed + i * 5) * 46 + Math.abs(i - 4) * 7;
    const w = 9 + noise(seed + i * 3) * 6;
    const lean = (i - 4) * -2.2;
    poly(c, [[x - w, DH], [x + lean, DH - h], [x + w, DH]]);
    c.fillStyle = shade;
    c.fill();
    poly(c, [[x - w, DH], [x + lean, DH - h], [x - w * 0.1, DH]]);
    c.fillStyle = light;
    c.fill();
  }
}

const ice: Brushes = {
  ground(c, suit, seed) {
    const t = SUITS[suit]!;
    const frost = c.createRadialGradient(...MID, 20, ...MID, 185);
    frost.addColorStop(0, blend(t.light, '#ffffff', 0.3));
    frost.addColorStop(0.45, t.base);
    frost.addColorStop(1, t.dark);
    c.fillStyle = frost;
    c.fillRect(0, 0, DW, DH);
    flake(c, 150, 6, blend(t.light, '#ffffff', 0.25));
    twice(c, () => needles(c, seed, blend(t.light, '#ffffff', 0.55), blend(t.light, t.base, 0.35)));
  },
  medal(c, tone) {
    const gem = (r: number): void => poly(c, hex(...MID, r * 0.92, r));
    c.lineJoin = 'round';
    gem(86);
    c.fillStyle = linear(c, 40, 60, 160, 240, '#ffffff', blend(tone.light, '#ffffff', 0.55), tone.light);
    c.fill();
    gem(77);
    c.fillStyle = linear(c, 60, 80, 140, 220, tone.dark, tone.deep);
    c.fill();
    // Two reflections in the pane.
    c.save();
    c.clip();
    c.globalAlpha = 0.16;
    c.fillStyle = '#ffffff';
    for (const [x, w] of [[52, 22], [86, 8]] as const) {
      poly(c, [[x + 40, 60], [x + 40 + w, 60], [x - 40 + w, 240], [x - 40, 240]]);
      c.fill();
    }
    c.restore();
  },
  sign: (c, rank, tone) => sized(c, 0.86, () => centre(c, rank, tone, linear(c, 0, 90, 0, 210, '#ffffff', '#ffffff', blend(tone.light, '#ffffff', 0.45)), blend(tone.deep, '#000000', 0.2), blend(tone.deep, '#000000', 0.2))),
  frame(c, tone) {
    c.beginPath();
    c.roundRect(BODY + 4, BODY + 4, DW - BODY * 2 - 8, DH - BODY * 2 - 8, 10);
    c.lineWidth = 2;
    c.strokeStyle = blend(tone.light, '#ffffff', 0.65);
    c.stroke();
  },
  index(c, rank, suit, tone, symbols) {
    const pit = blend(tone.deep, '#000000', 0.15);
    tab(c, 60, symbols && suit >= 0 ? 92 : 64, 18, pit, blend(tone.light, '#ffffff', 0.65));
    corner(c, rank, suit, '#ffffff', pit, symbols);
  },
  plus4: (c) => lettering(c, '+4', DW / 2 - 2, DH / 2 + 31, 52, '#ffffff', '#0b090e', 6, '#0b090e'),
  back(c) {
    plate(c, BACK_RIM, '#1b4a86');
    const glow = c.createRadialGradient(...MID, 10, ...MID, 170);
    glow.addColorStop(0, '#6db7ea');
    glow.addColorStop(1, '#123566');
    c.fillStyle = glow;
    c.fillRect(0, 0, DW, DH);
    twice(c, () => needles(c, 12, '#d8f2ff', '#7fb8e4'));
    flake(c, 116, 9, '#e9f8ff');
    flake(c, 116, 3, '#5fa6da');
    poly(c, hex(...MID, 52, 58));
    c.fillStyle = '#143c70';
    c.fill();
    c.lineWidth = 4;
    c.strokeStyle = '#e9f8ff';
    c.stroke();
    emblem(c, ...MID, 41, '#ffffff', '#7fd0ff', '#2a6cb5');
  },
};

/* ------------------------------------------------------------ bolt: painted steel off the line */

function gear(c: Ctx, teeth: number, far: number, near: number): void {
  poly(c, around(teeth * 4, (i) => (i % 4 === 1 || i % 4 === 2 ? far : near), -(1.5 / (teeth * 4)) * TAU));
}
/** Two warning stripes in a band across the card. */
function hazard(c: Ctx, y: number, h: number, dark: string, light: string): void {
  c.save();
  c.beginPath();
  c.rect(0, y, DW, h);
  c.clip();
  c.fillStyle = light;
  c.fillRect(0, y, DW, h);
  c.fillStyle = dark;
  for (let i = -2; i < 9; i++) {
    const x = i * 28;
    poly(c, [[x, y + h], [x + h, y], [x + h + 14, y], [x + 14, y + h]]);
    c.fill();
  }
  c.restore();
}
function rivet(c: Ctx, x: number, y: number, r: number, light: string, dark: string): void {
  disc(c, x, y + 1, r + 1.6, dark);
  disc(c, x, y, r, light);
}

const bolt: Brushes = {
  ground(c, suit, seed) {
    const t = SUITS[suit]!;
    c.fillStyle = t.base;
    c.fillRect(0, 0, DW, DH);
    // Brushed paint, worn thin in places.
    twice(c, () => {
      for (let i = 0; i < 26; i++) {
        const [x, y, w] = [noise(seed + i) * DW - 20, noise(seed + i * 7) * 150, 24 + noise(seed + i * 3) * 80];
        c.fillStyle = i % 2 ? blend(t.base, t.light, 0.4) : blend(t.base, t.dark, 0.5);
        c.fillRect(x, y, w, 1.6);
      }
    });
    twice(c, () => {
      hazard(c, 0, 26, blend(t.deep, '#000000', 0.3), blend(t.base, t.light, 0.6));
      c.fillStyle = blend(t.dark, t.deep, 0.4);
      c.fillRect(0, 26, DW, 5);
      c.fillStyle = blend(t.light, '#ffffff', 0.2);
      c.fillRect(0, 31, DW, 1.6);
      for (const [x, y] of [[180, 46], [20, 92], [180, 92]] as const) rivet(c, x, y, 5, blend(t.light, '#ffffff', 0.35), blend(t.deep, '#000000', 0.2));
    });
  },
  medal(c, tone) {
    c.save();
    c.translate(0, 4);
    gear(c, 12, 92, 78);
    c.fillStyle = blend(tone.deep, '#000000', 0.5);
    c.fill();
    c.restore();
    gear(c, 12, 90, 77);
    c.fillStyle = linear(c, 30, 60, 170, 240, '#e6e2dc', '#a29c98', '#6f6a6c');
    c.fill();
    disc(c, ...MID, 70, blend(tone.deep, '#000000', 0.45));
    disc(c, ...MID, 65, linear(c, 60, 90, 140, 210, blend(tone.dark, tone.deep, 0.5), tone.deep));
  },
  sign: (c, rank, tone) => sized(c, 0.8, () => centre(c, rank, tone, linear(c, 0, 90, 0, 210, '#ffffff', '#ffffff', '#cfc8c2'), blend(tone.deep, '#000000', 0.5), blend(tone.deep, '#000000', 0.5))),
  frame: () => undefined,
  index(c, rank, suit, tone, symbols) {
    const pit = blend(tone.deep, '#000000', 0.45);
    tab(c, 60, symbols && suit >= 0 ? 94 : 66, 7, pit, '#bcb5b0', 3.5);
    corner(c, rank, suit, '#ffffff', pit, symbols);
  },
  plus4: (c) => lettering(c, '+4', DW / 2 - 2, DH / 2 + 31, 52, '#ffffff', '#0b090e', 6, '#0b090e'),
  back(c) {
    plate(c, BACK_RIM, linear(c, 0, 0, DW, DH, '#4b4a55', '#2a2932'));
    twice(c, () => {
      hazard(c, 0, 40, '#1d1a20', '#f0a020');
      c.fillStyle = '#15131a';
      c.fillRect(0, 40, DW, 5);
      for (const x of [24, 62, 100, 138, 176]) rivet(c, x, 58, 5, '#c9c3bd', '#15131a');
    });
    c.save();
    gear(c, 12, 84, 71);
    c.fillStyle = '#c56a1c';
    c.fill();
    c.restore();
    disc(c, ...MID, 63, '#1d1a20');
    c.beginPath();
    c.arc(...MID, 54, 0, TAU);
    c.lineWidth = 4;
    c.strokeStyle = '#f0a020';
    c.stroke();
    emblem(c, ...MID, 41, '#ffe0a0', '#ff9a2e', '#a83d10');
  },
};

/* ------------------------------------------------------------ glow: glass tubes on a wall at night */

/** A bent glass tube: a wide haze, the colour, and the gas in the middle. */
function tube(c: Ctx, color: string, w: number, path: () => void, core = '#ffffff'): void {
  c.lineJoin = 'round';
  c.lineCap = 'round';
  for (const [k, alpha, paint] of [[4.4, 0.16, color], [2.6, 0.3, color], [1, 1, color], [0.36, 1, core]] as const) {
    c.globalAlpha = alpha;
    c.lineWidth = w * k;
    c.strokeStyle = paint;
    path();
    c.stroke();
  }
  c.globalAlpha = 1;
}
const lit = (tone: SuitTone): string => blend(tone.base, tone.light, 0.45);

const glow: Brushes = {
  ground(c, suit) {
    const t = SUITS[suit]!;
    c.fillStyle = blend(t.dark, t.deep, 0.45);
    c.fillRect(0, 0, DW, DH);
    // Bricks, mirrored at the middle.
    twice(c, () => {
      for (let j = 0; j < 10; j++) {
        for (let i = -1; i < 6; i++) {
          c.fillStyle = blend(t.dark, t.deep, 0.12 + noise(suit * 9 + i * 7 + j * 13) * 0.42);
          c.fillRect(i * 40 + (j % 2 ? 20 : 0) + 1.5, j * 15 + 1.5, 37, 12);
        }
      }
    });
    const halo = c.createRadialGradient(...MID, 40, ...MID, 175);
    halo.addColorStop(0, `${t.base}d0`);
    halo.addColorStop(1, `${t.base}00`);
    c.fillStyle = halo;
    c.fillRect(0, 0, DW, DH);
  },
  medal(c, tone, suit) {
    const color = suit < 0 ? '#d9cfe6' : lit(tone);
    disc(c, ...MID, 74, blend(tone.deep, '#000000', 0.55));
    tube(c, color, 6, () => {
      c.beginPath();
      c.arc(...MID, 74, 0, TAU);
    }, blend(color, '#ffffff', 0.75));
  },
  sign(c, rank, tone) {
    const color = lit(tone);
    const core = blend(color, '#ffffff', 0.85);
    if (rank === SKIP || rank === REVERSE || rank === DRAW2) {
      if (rank === DRAW2) {
        sized(c, 0.76, () => centre(c, rank, { ...tone, light: tone.base, dark: tone.dark }, core, blend(tone.deep, '#000000', 0.4), blend(tone.deep, '#000000', 0.5)));
        return;
      }
      c.save();
      c.translate(...MID);
      c.fillStyle = c.strokeStyle = core;
      c.shadowColor = color;
      c.shadowBlur = 22;
      if (rank === SKIP) glyphSkip(c);
      else glyphReverse(c);
      c.restore();
      return;
    }
    const up = needsBar(rank) ? 8 : 0;
    c.font = `900 96px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    const m = c.measureText(String(rank));
    const y = MID[1] - up + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    // The letters lie over their own outline: drawn the other way round, the seams inside the letters show.
    c.save();
    c.shadowColor = color;
    c.shadowBlur = 26;
    c.lineJoin = 'round';
    c.lineWidth = 9;
    c.strokeStyle = color;
    c.strokeText(String(rank), MID[0], y);
    c.restore();
    c.fillStyle = core;
    c.fillText(String(rank), MID[0], y);
    if (up) {
      c.fillStyle = core;
      c.fillRect(MID[0] - 24, MID[1] + 37, 48, 8);
    }
  },
  frame(c, tone) {
    const color = SUITS.includes(tone) ? lit(tone) : '#d9cfe6';
    // One tube along two opposite corners, with the brackets that hold it.
    twice(c, () => {
      const path = (): void => {
        line(c, [[92, 18], [170, 18]]);
        c.quadraticCurveTo(182, 18, 182, 30);
        c.lineTo(182, 118);
      };
      tube(c, color, 4.5, path, blend(color, '#ffffff', 0.7));
      c.fillStyle = '#0d0a10';
      for (const [x, y, w, h] of [[112, 13, 5, 10], [150, 13, 5, 10], [177, 62, 10, 5], [177, 98, 10, 5]] as const) c.fillRect(x, y, w, h);
    });
  },
  index(c, rank, suit, tone, symbols) {
    const pit = blend(tone.deep, '#000000', 0.55);
    const color = suit < 0 ? '#d9cfe6' : lit(tone);
    tab(c, 60, symbols && suit >= 0 ? 92 : 64, 14, pit, color);
    corner(c, rank, suit, blend(color, '#ffffff', 0.8), pit, symbols);
  },
  plus4: (c) => lettering(c, '+4', DW / 2 - 2, DH / 2 + 31, 52, '#ffffff', '#0b090e', 6, '#0b090e'),
  back(c) {
    plate(c, BACK_RIM, '#120a20');
    twice(c, () => {
      for (let j = 0; j < 10; j++) {
        for (let i = -1; i < 6; i++) {
          c.fillStyle = noise(i * 5 + j * 11) > 0.5 ? '#22123a' : '#1b0f30';
          c.fillRect(i * 40 + (j % 2 ? 20 : 0) + 1.5, j * 15 + 1.5, 37, 12);
        }
      }
    });
    twice(c, () => {
      tube(c, '#ff3f9a', 6, () => {
        line(c, [[22, 128], [22, 34]]);
        c.quadraticCurveTo(22, 22, 34, 22);
        c.lineTo(166, 22);
        c.quadraticCurveTo(178, 22, 178, 34);
        c.lineTo(178, 128);
      }, '#ffd3e8');
      tube(c, '#38e1ff', 5, () => line(c, [[42, 96], [42, 44], [158, 44], [158, 96]]), '#dcfaff');
    });
    tube(c, '#ffd23e', 6, () => poly(c, hex(...MID, 62, 70)), '#fff6cf');
    poly(c, hex(...MID, 54, 61));
    c.fillStyle = '#120a20';
    c.fill();
    emblem(c, ...MID, 42, '#e8fbff', '#ff5fae', '#6d2bd0');
  },
};

export const arenaDecks = { ink, ice, bolt, glow };

/* ------------------------------------------------------------ backs without a deck */

const GOLD = '#dcb25a';

/** Damask in the club: leaves around a diamond, on green velvet. */
function velvet(c: Ctx): void {
  plate(c, BACK_RIM, '#0c3a28');
  const motif = (x: number, y: number, color: string): void => {
    c.save();
    c.translate(x, y);
    c.fillStyle = color;
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.moveTo(0, -5);
      c.bezierCurveTo(12, -12, 11, -24, 0, -32);
      c.bezierCurveTo(-11, -24, -12, -12, 0, -5);
      c.fill();
      c.rotate(Math.PI / 2);
    }
    c.restore();
  };
  for (let j = -4; j <= 4; j++) for (let i = -2; i <= 2 - Math.abs(j % 2); i++) motif(MID[0] + i * 60 + (j % 2 ? 30 : 0), MID[1] + j * 38, j % 2 ? '#15553b' : '#114a33');
  for (const [r, w] of [[17, 5], [27, 2]] as const) {
    c.beginPath();
    c.roundRect(r, r, DW - r * 2, DH - r * 2, 10);
    c.lineWidth = w;
    c.strokeStyle = GOLD;
    c.stroke();
  }
  // Fans in all four corners.
  twice(c, () => {
    for (const side of [0, 1]) {
      c.save();
      if (side) {
        c.translate(DW, 0);
        c.scale(-1, 1);
      }
      for (const [r, fill] of [[46, GOLD], [42, '#7c1a26'], [30, GOLD], [27, '#0c3a28'], [15, GOLD]] as const) {
        c.beginPath();
        c.moveTo(17, 17);
        c.arc(17, 17, r, 0, Math.PI / 2);
        c.closePath();
        c.fillStyle = fill;
        c.fill();
      }
      c.restore();
    }
  });
  const star = (n: number, far: number, near: number): void => poly(c, around(n * 2, (i) => (i % 2 ? near : far)));
  star(16, 82, 70);
  c.fillStyle = GOLD;
  c.fill();
  star(16, 76, 65);
  c.fillStyle = '#7c1a26';
  c.fill();
  disc(c, ...MID, 55, GOLD);
  disc(c, ...MID, 51, '#0a2f20');
  emblem(c, ...MID, 40, '#fff0b8', '#dfae4b', '#8c2230');
}

/** An oak door with iron bands, and runes glowing around the mark. */
function hearth(c: Ctx): void {
  plate(c, BACK_RIM, '#4a2a16');
  for (let i = 0; i < 5; i++) {
    const [x, k] = [i * 40, Math.min(i, 4 - i)];
    c.fillStyle = ['#6b3f1f', '#5d3519', '#744824'][k]!;
    c.fillRect(x + 1.5, 0, 37, DH);
  }
  c.lineCap = 'round';
  twice(c, () => {
    for (let i = 0; i < 26; i++) {
      const [x, y] = [6 + Math.floor(noise(i) * 5) * 40 + noise(i * 3) * 28, noise(i * 7) * 130];
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + 3, y + 12, x, y + 20 + noise(i * 5) * 22);
      c.lineWidth = 1.6;
      c.strokeStyle = i % 2 ? '#3f2310' : '#8a5a30';
      c.stroke();
    }
    c.fillStyle = '#1d1a20';
    c.fillRect(0, 34, DW, 24);
    c.fillStyle = '#4a464f';
    c.fillRect(0, 34, DW, 3);
    for (const x of [20, 60, 100, 140, 180]) rivet(c, x, 46, 5, '#8d8790', '#0e0c10');
  });
  disc(c, ...MID, 84, '#17120f');
  c.beginPath();
  c.arc(...MID, 81, 0, TAU);
  c.lineWidth = 3;
  c.strokeStyle = '#8d8790';
  c.stroke();
  // Twelve runes, each made of straight cuts, as they are in wood.
  const RUNES = [[[0, 8], [0, -8], [6, -3]], [[-4, 8], [-4, -8], [4, 0], [4, 8]], [[0, 8], [0, -8], [-6, -2]], [[-5, -8], [5, 8], [5, -8]], [[0, 8], [0, -8], [6, -8]], [[-5, 0], [0, -8], [5, 0], [0, 8]]];
  for (let i = 0; i < 12; i++) {
    c.save();
    c.translate(...MID);
    c.rotate((i / 12) * TAU);
    c.translate(0, -67);
    tube(c, '#ff9a2e', 2.6, () => line(c, RUNES[i % 6] as [number, number][]), '#fff0c0');
    c.restore();
  }
  disc(c, ...MID, 51, '#2e1a0e');
  emblem(c, ...MID, 42, '#ffe9b0', '#ff9a2e', '#a8351a');
}

/** Two arms of stars around the mark. */
function cosmos(c: Ctx): void {
  plate(c, BACK_RIM, '#0b0a26');
  const cloud = c.createRadialGradient(...MID, 20, ...MID, 165);
  cloud.addColorStop(0, '#6a3fc0');
  cloud.addColorStop(0.5, '#2a2370');
  cloud.addColorStop(1, '#0b0a26');
  c.fillStyle = cloud;
  c.fillRect(0, 0, DW, DH);
  twice(c, () => {
    for (let i = 0; i < 190; i++) {
      const t = i / 190;
      const a = t * 4.6 + 0.4 + (noise(i * 3) - 0.5) * 0.75;
      const r = 50 + t * 128 + (noise(i * 7) - 0.5) * 20;
      disc(c, MID[0] + Math.cos(a) * r * 0.86, MID[1] + Math.sin(a) * r, 1 + noise(i * 11) * 2.6 * (1.15 - t * 0.6), i % 5 === 0 ? '#ffffff' : i % 3 ? '#9fb6ff' : '#ff9fd6');
    }
  });
  twice(c, () => {
    // A ringed planet and its moon.
    const [x, y] = [48, 62];
    disc(c, x, y, 21, '#ff9a5c');
    c.save();
    c.beginPath();
    c.arc(x, y, 21, 0, TAU);
    c.clip();
    c.fillStyle = '#d9603f';
    for (const k of [-10, 2, 13]) c.fillRect(x - 24, y + k, 48, 5);
    c.restore();
    c.save();
    c.translate(x, y);
    c.rotate(-0.4);
    c.beginPath();
    c.ellipse(0, 0, 34, 9, 0, 0.15, Math.PI - 0.15);
    c.lineWidth = 5;
    c.strokeStyle = '#ffe0a8';
    c.stroke();
    c.restore();
    disc(c, 156, 40, 8, '#cfd8ff');
  });
  disc(c, ...MID, 52, '#0b0a26');
  c.beginPath();
  c.arc(...MID, 52, 0, TAU);
  c.lineWidth = 4;
  c.strokeStyle = '#c9d4ff';
  c.stroke();
  emblem(c, ...MID, 40, '#f2ecff', '#a58bff', '#4a2aa8');
}

/** Jagged runs from the middle to the edge of the card: the cracks in an iron plate. */
const CRACKS: readonly (readonly (readonly [number, number])[])[] = [
  [[136, 92], [146, 72], [141, 58], [160, 38], [158, 24], [172, 6]],
  [[141, 58], [124, 46], [122, 30]],
  [[160, 38], [180, 44], [194, 36]],
  [[62, 94], [50, 78], [56, 62], [36, 46], [38, 30], [22, 6]],
  [[56, 62], [76, 50], [78, 34], [90, 24], [88, 6]],
  [[36, 46], [18, 56], [6, 52]],
  [[150, 122], [166, 112], [172, 96], [194, 88]],
  [[50, 124], [36, 116], [30, 100], [6, 94]],
];

/** A black iron plate, cracked by the heat behind it, with the mark caught in a drop of amber. */
function vatra(c: Ctx): void {
  plate(c, BACK_RIM, linear(c, 0, 0, DW, DH, '#383341', '#1c1922', '#383341'));
  c.lineCap = c.lineJoin = 'round';
  twice(c, () => {
    // Every blow of the hammer left a flat spot.
    for (let i = 0; i < 46; i++) {
      const [x, y, r] = [noise(i * 3 + 1) * DW, noise(i * 7 + 2) * 150, 9 + noise(i * 5) * 13];
      poly(c, Array.from({ length: 6 }, (_, k): [number, number] => [x + Math.cos((k / 6) * TAU + i) * r, y + Math.sin((k / 6) * TAU + i) * r * 0.72]));
      c.fillStyle = i % 2 ? 'rgba(120,112,136,.13)' : 'rgba(8,6,12,.2)';
      c.fill();
    }
  });
  const heat = c.createRadialGradient(...MID, 40, ...MID, 150);
  heat.addColorStop(0, 'rgba(255,110,20,.75)');
  heat.addColorStop(0.55, 'rgba(190,50,16,.28)');
  heat.addColorStop(1, 'rgba(120,20,10,0)');
  c.fillStyle = heat;
  c.fillRect(0, 0, DW, DH);
  twice(c, () => {
    for (const [w, tone] of [[11, 'rgba(255,96,20,.22)'], [7.5, '#120a0c'], [4.6, '#d8481a'], [2.6, '#ffa52e'], [1.1, '#fff0b4']] as const)
      CRACKS.forEach((path, i) => {
        line(c, path);
        c.lineWidth = w * (i % 3 === 1 ? 0.72 : 1);
        c.strokeStyle = tone;
        c.stroke();
      });
  });
  // A forged edge that holds the plate together, with a bracket over every corner.
  for (const [r, w, tone] of [[11.5, 11, '#0c0a10'], [11.5, 7.5, '#575163'], [10, 2, '#aba5b8']] as const) {
    c.beginPath();
    c.roundRect(r, r, DW - r * 2, DH - r * 2, 9);
    c.lineWidth = w;
    c.strokeStyle = tone;
    c.stroke();
  }
  twice(c, () => {
    for (const side of [0, 1]) {
      c.save();
      if (side) {
        c.translate(DW, 0);
        c.scale(-1, 1);
      }
      poly(c, [[7, 7], [62, 7], [54, 25], [36, 28], [28, 36], [25, 54], [7, 62]]);
      c.fillStyle = linear(c, 8, 8, 50, 50, '#a8a2b4', '#5c5668', '#38333f');
      c.fill();
      c.lineWidth = 3.4;
      c.strokeStyle = '#0c0a10';
      c.stroke();
      for (const [x, y] of [[47, 16.5], [16.5, 47]] as const) rivet(c, x, y, 3.2, '#d8d3e0', '#17131b');
      rivet(c, 21, 21, 7, '#ff9a24', '#17131b');
      disc(c, 19.4, 19, 2.6, '#ffe9a6');
      c.restore();
    }
  });
  // The setting, and the drop in it. Light goes through amber and comes out on the far side.
  const oval = (k: number, fill: string | CanvasGradient): void => {
    c.beginPath();
    c.ellipse(...MID, 62 + k, 74 + k, 0, 0, TAU);
    c.fillStyle = fill;
    c.fill();
  };
  oval(13, '#0c0a10');
  oval(10, linear(c, 50, 70, 150, 230, '#bdb7c9', '#5c5668', '#3a3542', '#77718a'));
  oval(2.5, '#120a0c');
  const amber = c.createRadialGradient(118, 184, 6, ...MID, 78);
  amber.addColorStop(0, '#ffe27a');
  amber.addColorStop(0.4, '#ffab2c');
  amber.addColorStop(0.75, '#e8681a');
  amber.addColorStop(1, '#8c2a0c');
  oval(-1, amber);
  c.save();
  c.beginPath();
  c.ellipse(...MID, 61, 73, 0, 0, TAU);
  c.clip();
  for (let i = 0; i < 22; i++) disc(c, 45 + noise(i * 13) * 110, 85 + noise(i * 17) * 130, 1 + noise(i * 19) * 2.2, i % 3 ? 'rgba(120,36,8,.5)' : 'rgba(255,240,180,.8)');
  c.beginPath();
  c.ellipse(82, 104, 30, 13, -0.62, 0, TAU);
  c.fillStyle = 'rgba(255,246,214,.34)';
  c.fill();
  c.restore();
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    const [ax, ay] = [MID[0] + x * 52, MID[1] + y * 60];
    poly(c, [[ax + x * 8, ay - y * 5], [ax - x * 14, ay - y * 13], [ax - x * 5, ay + y * 8]]);
    c.fillStyle = y < 0 ? '#a8a2b4' : '#66607a';
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = '#0c0a10';
    c.stroke();
  }
  emblem(c, ...MID, 40, '#4a3a40', '#2c2026', '#170e13');
}

export const arenaBacks = { velvet, hearth, cosmos, vatra };
export const isArenaBack = (id: string): id is keyof typeof arenaBacks => Object.hasOwn(arenaBacks, id);
