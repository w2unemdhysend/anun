import { DRAW2, REVERSE, SKIP } from '../games/anun/engine';
import { BACK_RIM, blend, BODY, centre, corner, DH, DW, emblem, FONT, glyphReverse, glyphSkip, hex, INK_WHITE, lettering, linear, miniCard, needsBar, noise, plate, poly, shell, suitPath, suitShell, wildGem, wildRim, type Ctx } from './cardInk';
import { arenaDecks } from './arenaDecks';
import { MID, NIGHT, outline, sized, TAU, twice, type Brushes } from './brushes';
import { SUITS } from './palette';
import { pixelDeck } from './pixelDeck';

/**
 * Five picture decks, each with a back of its own. A deck is a handful of brushes: what fills the card, what stands
 * behind the sign, the sign itself and the border. A Wild has the same border and medal over four flat fields, one per suit.
 */

const PINK = '#ff4f9a';

/* ------------------------------------------------------------ manga: ink, screentone and speed lines */

const INK = '#150910';

function speedLines(c: Ctx, seed: number, n: number, near: number, colors: readonly string[]): void {
  for (let i = 0; i < n; i++) {
    const a = ((i + noise(seed + i) * 0.7) / n) * Math.PI;
    const w = 0.014 + noise(seed + i * 3 + 9) * 0.05;
    const r = near + noise(seed + i * 5 + 2) * 46;
    poly(c, [[MID[0] + Math.cos(a) * r, MID[1] + Math.sin(a) * r], [MID[0] + Math.cos(a - w) * 270, MID[1] + Math.sin(a - w) * 270], [MID[0] + Math.cos(a + w) * 270, MID[1] + Math.sin(a + w) * 270]]);
    c.fillStyle = colors[i % colors.length]!;
    c.fill();
  }
}

/** Printed dots that grow towards two opposite corners. */
function screentone(c: Ctx, color: string, most = 4.6): void {
  c.fillStyle = color;
  c.beginPath();
  for (let j = -17; j <= 17; j++) {
    for (let i = -6; i <= 6 - Math.abs(j % 2); i++) {
      const x = MID[0] + i * 18 + (j % 2 ? 9 : 0);
      const y = MID[1] + j * 9.2;
      const k = Math.abs(y / DH - x / DW) * 1.15 - 0.2;
      if (k <= 0.05) continue;
      const r = Math.min(1, k * 1.3) * most;
      c.moveTo(x + r, y);
      c.arc(x, y, r, 0, TAU);
    }
  }
  c.fill();
}

/** A star of `n` points, an even number: the second half repeats the first, so it sits straight. */
const burst = (n: number, far: number, near: number, seed: number): [number, number][] =>
  Array.from({ length: n * 2 }, (_, i) => {
    const a = (i / (n * 2)) * TAU - Math.PI / 2;
    const k = i % n;
    const r = i % 2 ? near + noise(seed + k) * 6 : far - noise(seed + k * 7) * 15;
    return [MID[0] + Math.cos(a) * r * 0.94, MID[1] + Math.sin(a) * r * 1.1];
  });

const manga: Brushes = {
  ground(c, suit, seed) {
    const t = SUITS[suit]!;
    c.fillStyle = linear(c, 0, 0, DW * 0.6, DH, t.light, t.base, t.base, t.dark);
    c.fillRect(0, 0, DW, DH);
    screentone(c, `${t.deep}8c`);
    twice(c, () => speedLines(c, seed, 24, 92, [`${t.deep}d0`, blend(t.light, '#ffffff', 0.2), t.dark]));
  },
  medal(c, tone, suit) {
    const star = burst(14, 92, 64, suit * 40 + 3);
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
    plate(c, BACK_RIM, '#ab2237');
    twice(c, () => {
      poly(c, [[DW, 0], [DW, 176], [54, 0]]);
      c.fillStyle = '#2a1030';
      c.fill();
    });
    screentone(c, '#1a08188c', 5);
    twice(c, () => speedLines(c, 71, 20, 78, [INK, '#ff8a78', '#4a1446']));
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

/* ------------------------------------------------------------ hud: carbon, traces and gauges */

function traces(c: Ctx, color: string, pad: string, seed: number): void {
  const runs: [number, number][][] = [
    [[0, 118], [20, 118], [32, 106], [32, 84]],
    [[0, 206], [22, 206], [38, 222], [38, 262]],
    [[78, 0], [78, 26], [96, 44], [128, 44]],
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
    // Carbon weave on both sides of a slanted racing stripe.
    twice(c, () => {
      c.save();
      poly(c, [[DW, 0], [DW, DH], [102, DH], [152, 0]]);
      c.fillStyle = blend(t.dark, t.deep, 0.35);
      c.fill();
      c.clip();
      c.lineWidth = 5;
      for (let i = -DH; i < DW; i += 12) {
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
      c.moveTo(152, 0);
      c.lineTo(102, DH);
      c.lineWidth = 4;
      c.strokeStyle = t.light;
      c.stroke();
      traces(c, blend(t.deep, '#000000', 0.25), t.light, seed);
    });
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
    twice(c, () => {
      for (let i = 0; i < 9; i++) c.fillRect(37, 104.5 + i * 11, i % 4 ? 6 : 12, 3);
      c.fillRect(62, 80, 100, 4);
    });
  },
  sign(c, rank, tone) {
    const pit = blend(tone.deep, '#000000', 0.45);
    sized(c, 0.88, () => centre(c, rank, tone, linear(c, 0, 90, 0, 210, '#ffffff', '#ffffff', tone.light), tone.dark, pit));
  },
  frame(c, tone) {
    c.fillStyle = blend(tone.deep, '#000000', 0.3);
    twice(c, () => {
      for (let i = 0; i < 11; i++) c.fillRect(i * 7 + 112, 12, 3.5, 5);
    });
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
    for (let j = -5; j <= 5; j++) {
      for (let i = -3; i <= 3 - Math.abs(j % 2); i++) {
        const [x, y] = [i * w * 1.75 + (j % 2 ? w * 0.875 : 0), j * w * 1.5];
        poly(c, hex(MID[0] + x, MID[1] + y, w * 0.93, w * 0.93));
        const v = noise(Math.abs(Math.round(x * 13 + y * 7)) + 5);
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
    const velvet = c.createRadialGradient(...MID, 10, ...MID, 190);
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
    twice(c, () => {
      for (let i = 0; i < 5; i++) {
        const [x, y, r] = [24 + noise(seed + i) * 152, 24 + noise(seed + i * 9 + 3) * 110, 1.6 + noise(seed + i * 5) * 2.4];
        poly(c, [[x, y - r * 2.4], [x + r * 0.7, y - r * 0.7], [x + r * 2.4, y], [x + r * 0.7, y + r * 0.7], [x, y + r * 2.4], [x - r * 0.7, y + r * 0.7], [x - r * 2.4, y], [x - r * 0.7, y - r * 0.7]]);
        c.fill();
      }
    });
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
    sized(c, 0.86, () => centre(c, rank, tone, linear(c, 0, 95, 0, 205, '#fffdf0', GOLD_LIGHT, GOLD), pit, pit));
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
      const q = r * (k % 2 ? 0.86 : 1 + noise(seed + (k % 10) * 3) * 0.2);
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
    const k = i % 3;
    const a = noise(seed + k * 17) * Math.PI + (i > 2 ? Math.PI : 0);
    const d = r * (1.2 + noise(seed + k * 5) * 0.3);
    c.beginPath();
    c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 2.5 + noise(seed + k * 23) * 5, 0, TAU);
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
    twice(c, () => {
      swipe(c, seed + 9, 62, 226, 176, 70, -0.45, t.dark);
      swipe(c, seed, 150, 104, 150, 40, -0.45, t.light);
      swipe(c, seed + 31, 158, 142, 90, 16, -0.45, blend(t.light, '#ffffff', 0.3));
    });
    twice(c, () => {
      // Paint running down from the edge.
      c.fillStyle = blend(t.dark, t.deep, 0.5);
      c.fillRect(0, 0, DW, 14);
      for (let i = 0; i < 8; i++) {
        const [x, w, h] = [64 + i * 16.5, 8 + noise(seed + i) * 5, 18 + noise(seed + i * 7 + 1) * 30];
        c.beginPath();
        c.roundRect(x, -10, w, h + 10, w / 2);
        c.fill();
      }
      // Spray.
      for (let i = 0; i < 16; i++) {
        c.beginPath();
        c.arc(noise(seed + i * 3) * DW, 40 + noise(seed + i * 13) * 100, 1 + noise(seed + i * 29) * 2.4, 0, TAU);
        c.fill();
      }
    });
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
    // A scribble of marker beside the picture.
    twice(c, () => {
      c.lineJoin = 'round';
      c.lineCap = 'round';
      c.beginPath();
      for (let i = 0; i < 8; i++) c.lineTo(i % 2 ? 16 : 28, 226 - i * 9);
      c.lineWidth = 4;
      c.strokeStyle = blend(tone.light, '#ffffff', 0.4);
      c.stroke();
    });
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
  plus4: (c) => sticker(c, '+4', DW / 2, DH / 2 + 32, 58, -0.12, INK_WHITE, '#17141a'),
  back(c) {
    plate(c, BACK_RIM, '#1b1622');
    twice(c, () => {
      swipe(c, 3, 58, 52, 190, 62, -0.55, '#0fa3b1');
      swipe(c, 23, 66, 118, 200, 50, -0.55, PINK);
      swipe(c, 43, 40, 168, 120, 26, -0.55, '#fccb12');
      c.fillStyle = '#1b1622';
      for (let i = 0; i < 20; i++) {
        c.beginPath();
        c.arc(noise(i * 3 + 1) * DW, noise(i * 13 + 2) * 150, 1.2 + noise(i * 29) * 3, 0, TAU);
        c.fill();
      }
    });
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

const BRUSHES = { manga, hud, tarot, pop, ...arenaDecks };
type DeckId = keyof typeof BRUSHES | 'pixel';
export const isDeck = (id: string): id is DeckId => id === 'pixel' || Object.hasOwn(BRUSHES, id);

export interface Deck {
  /** `suit` is -1 for the two wild cards: rank 13 and 14. */
  face(c: Ctx, suit: number, rank: number, symbols: boolean): void;
  /** The coloured part of a face alone, without its sign. */
  picture(c: Ctx, suit: number, rank: number): void;
  back(c: Ctx): void;
}

function picture(b: Brushes, c: Ctx, suit: number, rank: number): void {
  const tone = SUITS[suit]!;
  suitShell(c, tone, tone.base);
  b.ground(c, suit, suit * 100 + rank * 7);
  b.frame(c, tone);
}

function suited(b: Brushes, c: Ctx, suit: number, rank: number, symbols: boolean): void {
  const tone = SUITS[suit]!;
  picture(b, c, suit, rank);
  b.medal(c, tone, suit);
  b.sign(c, rank, tone, suit);
  b.index(c, rank, suit, tone, symbols);
}

function wild(b: Brushes, c: Ctx, four: boolean, symbols: boolean): void {
  shell(c, '#08060a', wildRim(c), NIGHT.dark);
  // Four flat fields meet on two slanted cuts. The pattern of the deck stays off them: its shades would look like more suits.
  const cuts: [number, [number, number][]][] = [
    [0, [[0, 0], [118, 0], MID as unknown as [number, number], [0, 168]]],
    [1, [[118, 0], [DW, 0], [DW, 132], MID as unknown as [number, number]]],
    [3, [[0, 168], MID as unknown as [number, number], [82, DH], [0, DH]]],
    [2, [MID as unknown as [number, number], [DW, 132], [DW, DH], [82, DH]]],
  ];
  for (const [suit, area] of cuts) {
    poly(c, area);
    c.fillStyle = SUITS[suit]!.base;
    c.fill();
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

const brushed = Object.fromEntries(
  Object.entries(BRUSHES).map(([id, b]) => [
    id,
    { face: (c, suit, rank, symbols) => (suit < 0 ? wild(b, c, rank === 14, symbols) : suited(b, c, suit, rank, symbols)), picture: (c, suit, rank) => picture(b, c, suit, rank), back: b.back } satisfies Deck,
  ]),
) as Record<keyof typeof BRUSHES, Deck>;
export const DECKS: Record<DeckId, Deck> = { ...brushed, pixel: pixelDeck };
