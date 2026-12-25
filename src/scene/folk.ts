import { Brush, CELL, FLOOR, GRID, POSES, WIDE, type Point, type Stuff } from './brush';
import { SUITS, type ThemeId } from './palette';
import { GROUND as STREET_GROUND } from './street';

/**
 * Who lives around the tables: small sprites in the same pixels as the pictures they stand between. They watch the game and
 * are glad when something happens.
 */

export { CELL, FLOOR, FRAMES, POSES } from './brush';

export interface Figure {
  /** Draws one frame, feet at y = 0. */
  draw(b: Brush, frame: number): void;
  /** Table units in one unit of the drawing. */
  k: number;
}

export interface Someone {
  /** Which figure of the arena. */
  who: number;
  /** Place along the wall from its middle, and the height of the feet. */
  x: number;
  y: number;
  /** 0 is right behind the near picture, 1 right in front of the far ones. */
  deep: number;
  flip: boolean;
  /** How far it wanders: fish and astronauts do not stand still. */
  roam: number;
}

/** One frame on its own small sheet. */
export function sprite({ draw, k }: Figure, frame: number): Brush {
  const s = GRID * k;
  const b = new Brush(s, CELL / s, CELL / s, -CELL / 2 / s, (CELL - FLOOR) / s);
  b.thing(() => draw(b, POSES[frame]!));
  return b;
}

const INK = '#1c1018';
const P = 1 / GRID;
const glad = (f: number): boolean => f === 2 || f === 3;
const rows = (n: number): number[] => Array.from({ length: n }, (_, i) => i);
/** A block of pixels: x from the middle, y from the feet up. */
const dot = (b: Brush, x: number, y: number, w: number, h: number, tone: string, stuff: Stuff = 'smooth'): void => b.rect(x * P, y * P, w * P, h * P, tone, stuff);

/* ------------------------------------------------------------ people, about 28 pixels tall */

type Hat = (b: Brush, y: number) => void;
/** Something in the raised or lowered hand: x and y are the hand. */
type Held = (b: Brush, x: number, y: number, glad: boolean) => void;
interface Looks {
  skin: string;
  hair: string;
  cloth: string;
  trim: string;
  legs?: string;
  style?: 'short' | 'long' | 'bun' | 'curls' | 'bald' | 'beard' | 'spikes';
  wear?: 'coat' | 'shirt' | 'stripes' | 'robe' | 'apron' | 'vest';
  hat?: Hat;
  held?: Held;
  scarf?: string;
}

function person({ skin, hair, cloth, trim, legs = '#3a3048', style = 'short', wear = 'shirt', hat, held, scarf }: Looks): Figure {
  return {
    k: 1,
    draw: (b, f) => {
      const joy = glad(f);
      const u = f === 1 || f === 5 ? -1 : 0;
      /** The arm on the side of the beat goes higher. */
      const hand = (d: number): number => (joy ? 24 + ((f === 2) === d > 0 ? 3 : 0) : 7 + u);
      const arm = (d: number): void => b.thing(() => {
        const x = d < 0 ? -8 : 5;
        const h = hand(d);
        if (joy) {
          dot(b, x, 15, 3, h - 16, cloth);
          dot(b, x, h - 1, 3, 3, skin);
          dot(b, x, h - 2, 3, 1, trim, 'flat');
        } else {
          dot(b, x, 9 + u, 3, 9, cloth);
          dot(b, x, 7 + u, 3, 2, skin);
          dot(b, x, 9 + u, 3, 1, trim, 'flat');
        }
      }, true);
      if (style === 'long') dot(b, -6, 11 + u, 12, 14, hair, 'cloth');
      if (held) held(b, 6.5, hand(1) + 0.5, joy);
      if (wear === 'robe') {
        dot(b, -6, 0, 12, 12, cloth, 'cloth');
        dot(b, -6, 0, 12, 1, trim, 'flat');
      } else {
        for (const x of [-4, 1]) dot(b, x, 1, 3, 8, legs, 'cloth');
        for (const x of [-5, 1]) dot(b, x, 0, 4, 2, '#4a3030');
      }
      b.round(-5 * P, (8 + u) * P, 10 * P, 11 * P, 2 * P, cloth, 'smooth');
      if (wear === 'coat') {
        dot(b, -5, 6 + u, 10, 4, cloth);
        dot(b, -1, 9 + u, 2, 9, '#f4ecd8', 'flat');
        dot(b, -2, 13 + u, 1, 5, trim, 'flat');
        dot(b, 1, 13 + u, 1, 5, trim, 'flat');
        dot(b, -1, 15 + u, 2, 2, trim, 'flat');
        for (const y of [8, 11]) dot(b, 1, y + u, 1, 1, '#f0c868', 'flat');
      } else if (wear === 'stripes') for (const y of [10, 13, 16]) dot(b, -5, y + u, 10, 1, trim, 'flat');
      else if (wear === 'robe') {
        for (const j of rows(5)) dot(b, -3 + Math.floor(j * 0.8), 17 - j + u, 1, 1, trim, 'flat');
        for (const j of rows(5)) dot(b, 2 - Math.floor(j * 0.8), 17 - j + u, 1, 1, trim, 'flat');
        dot(b, -5, 9 + u, 10, 3, trim);
      } else if (wear === 'apron') {
        dot(b, -3, 4 + u, 6, 11, trim, 'cloth');
        dot(b, -3, 15 + u, 1, 3, trim, 'flat');
        dot(b, 2, 15 + u, 1, 3, trim, 'flat');
      } else if (wear === 'vest') {
        dot(b, -2, 9 + u, 4, 9, trim);
        dot(b, -5, 9 + u, 10, 2, '#5a3420');
        dot(b, -1, 9 + u, 2, 2, '#f0c868', 'flat');
      } else {
        dot(b, -2, 16 + u, 4, 2, trim, 'flat');
        dot(b, -5, 8 + u, 10, 1, trim, 'flat');
      }
      arm(-1);
      arm(1);
      if (scarf) {
        dot(b, -5, 16 + u, 10, 3, scarf);
        dot(b, 1, 11 + u, 3, 6, scarf);
        dot(b, 1, 11 + u, 3, 1, '#f8f0e0', 'flat');
      }
      b.thing(() => {
        const y = 18 + u + (joy ? 1 : 0);
        for (const x of [-5, 4]) dot(b, x, y + 3, 1, 2, skin);
        b.round(-4 * P, y * P, 8 * P, 9 * P, 2 * P, skin);
        if (style === 'beard') {
          dot(b, -4, y, 8, 3, hair);
          dot(b, -3, y - 2, 6, 2, hair);
        }
        for (const x of [-3, 2]) {
          if (joy) dot(b, x, y + 4, 1, 1, INK, 'flat');
          // Breathing out, they look around.
          else dot(b, x + (f === 5 ? 1 : 0), y + 3, 1, f === 1 ? 1 : 2, INK, 'flat');
        }
        if (joy) dot(b, -1, y + 1, 2, 2, '#7a1c28', 'flat');
        else if (style !== 'beard') dot(b, -1, y + 1, 2, 1, '#b06050', 'flat');
        if (style !== 'bald') {
          dot(b, -4, y + 7, 8, 3, hair);
          dot(b, -5, y + 4, 1, 5, hair);
          dot(b, 4, y + 4, 1, 5, hair);
          dot(b, -4, y + 6, 4, 1, hair);
        }
        if (style === 'bun') b.disc(0, (y + 11) * P, 2.4 * P, hair, 2 * P);
        if (style === 'curls') for (const [x, h] of [[-5, 5], [-5, 8], [-3, 10], [0, 11], [3, 10], [5, 8], [5, 5]] as const) b.disc(x * P, (y + h) * P, 1.8 * P, hair);
        if (style === 'spikes') for (const x of [-4, -2, 0, 2]) dot(b, x, y + 10, 1, 2 + (x % 4 === 0 ? 1 : 0), hair);
        hat?.(b, y + 7);
      }, true);
    },
  };
}

/* ---- hats: y is the brow ---- */
const silk: Hat = (b, y) => {
  dot(b, -4, y + 1, 8, 7, '#2c2838');
  dot(b, -4, y + 2, 8, 2, '#c03040', 'flat');
  dot(b, -6, y, 12, 1, '#3c3848');
};
const hard = (tone: string): Hat => (b, y) => {
  b.round(-5 * P, y * P, 10 * P, 6 * P, 3 * P, tone);
  dot(b, -6, y, 12, 1, tone);
  dot(b, -1, y + 1, 2, 3, '#fff2c0', 'flat');
};
const wizard: Hat = (b, y) => {
  b.poly([[-5 * P, y * P], [5 * P, y * P], [2 * P, (y + 7) * P], [5 * P, (y + 12) * P], [0, (y + 10) * P]], '#5c48b8', 'cloth');
  dot(b, -7, y, 14, 1, '#4a3a9a');
  dot(b, -4, y + 1, 8, 1, '#f0c868', 'flat');
  for (const [x, h] of [[-2, 4], [1, 7]] as const) dot(b, x, y + h, 1, 1, '#ffe08a', 'flat');
};
const helm: Hat = (b, y) => {
  b.round(-5 * P, (y - 2) * P, 10 * P, 8 * P, 3 * P, '#b8c0d0', 'metal');
  dot(b, -3, y - 5, 6, 3, INK, 'flat');
  dot(b, -1, y - 6, 2, 9, '#e8eef8', 'metal');
  dot(b, 0, y + 6, 4, 2, '#e0382c');
  dot(b, 3, y + 4, 3, 3, '#e0382c');
};
const horns: Hat = (b, y) => {
  b.round(-5 * P, y * P, 10 * P, 6 * P, 3 * P, '#a8a0a0', 'metal');
  dot(b, -5, y, 10, 1, '#c89048', 'flat');
  for (const d of [-1, 1]) {
    dot(b, d < 0 ? -8 : 5, y + 1, 3, 2, '#f4ead0');
    dot(b, d < 0 ? -9 : 7, y + 3, 2, 3, '#f4ead0');
  }
};
const fur = (tone: string): Hat => (b, y) => {
  dot(b, -5, y + 2, 10, 3, tone);
  dot(b, -6, y - 6, 2, 9, '#fff6ea', 'snow');
  dot(b, 4, y - 6, 2, 9, '#fff6ea', 'snow');
  dot(b, -5, y + 1, 10, 2, '#fff6ea', 'snow');
};
const knit = (tone: string, trim: string): Hat => (b, y) => {
  b.round(-5 * P, y * P, 10 * P, 6 * P, 3 * P, tone, 'cloth');
  dot(b, -5, y, 10, 2, trim);
  b.disc(0, (y + 7) * P, 2 * P, trim);
};
const cap = (tone: string): Hat => (b, y) => {
  b.round(-5 * P, y * P, 10 * P, 5 * P, 2 * P, tone);
  dot(b, 2, y, 6, 1, tone);
};
const phones = (tone: string): Hat => (b, y) => {
  dot(b, -5, y + 3, 10, 1, '#3a3450', 'flat');
  for (const x of [-7, 5]) {
    dot(b, x, y - 5, 2, 5, tone);
    dot(b, x, y, 1, 3, '#3a3450', 'flat');
  }
};
const hood = (tone: string): Hat => (b, y) => {
  dot(b, -5, y + 1, 10, 3, tone);
  dot(b, -6, y - 7, 2, 10, tone);
  dot(b, 4, y - 7, 2, 10, tone);
};
const turban = (tone: string, gem: string): Hat => (b, y) => {
  b.round(-6 * P, y * P, 12 * P, 6 * P, 3 * P, tone, 'cloth');
  b.round(-4 * P, (y + 4) * P, 8 * P, 4 * P, 2 * P, tone, 'cloth');
  dot(b, -1, y + 2, 2, 2, gem, 'flat');
  dot(b, 0, y + 4, 1, 4, '#fff6e0', 'flat');
};
const woven = (tone: string): Hat => (b, y) => {
  b.poly([[-9 * P, y * P], [9 * P, y * P], [0, (y + 7) * P]], tone, 'planks');
};
const straw = woven('#e0b868');

/* ---- things in hands ---- */
const light: Held = (b, x, y) => {
  b.glow(x * P, (y + 4) * P, 0.34, '255,236,180', 0.8);
  dot(b, x - 1, y + 1, 2, 3, '#4a4458');
  b.shine(() => dot(b, x - 1, y + 4, 2, 2, '#fff6d8', 'flat'));
};
const flag = (i: number): Held => (b, x, y, joy) => {
  const tone = SUITS[i]!;
  dot(b, x, y - 3, 1, 14, '#8a5a3a');
  b.poly([[(x + 1) * P, (y + 11) * P], [(x + 9) * P, (y + (joy ? 11 : 9)) * P], [(x + 9) * P, (y + (joy ? 5 : 3)) * P], [(x + 1) * P, (y + 5) * P]], tone.base, 'cloth');
  dot(b, x + 4, y + 7, 2, 2, '#fff4dc', 'flat');
};
const mug: Held = (b, x, y) => {
  dot(b, x - 2, y + 1, 5, 5, '#b87c44', 'planks');
  dot(b, x + 3, y + 2, 1, 3, '#8a5a30', 'flat');
  dot(b, x - 2, y + 6, 5, 2, '#fff8e4', 'snow');
};
const cup: Held = (b, x, y) => {
  dot(b, x - 1, y + 1, 1, 3, '#d8e4f0', 'flat');
  dot(b, x - 2, y + 4, 3, 3, '#e0a040', 'glass');
};
const brolly = (tone: string, rib: string): Held => (b) => {
  dot(b, 0, 12, 1, 22, '#2a2030', 'flat');
  const p: Point[] = rows(13).map((i) => [Math.cos((i / 12) * Math.PI) * 13 * P, (31 + Math.sin((i / 12) * Math.PI) * 6.5) * P]);
  b.poly(p, tone, 'cloth');
  for (const x of [-8, -3, 2, 7]) dot(b, x, 31, 1, 5, rib, 'flat');
  dot(b, 0, 37, 1, 1, rib, 'flat');
};
const wrench: Held = (b, x, y) => {
  dot(b, x - 1, y, 2, 7, '#a8b0bc', 'metal');
  dot(b, x - 2, y + 7, 1, 3, '#a8b0bc');
  dot(b, x + 1, y + 7, 1, 3, '#a8b0bc');
};

/* ------------------------------------------------------------ animals and machines, drawn about one unit tall */

const dome = (b: Brush, x: number, y: number, rx: number, ry: number, fill: string, stuff: Stuff = 'smooth'): void => b.poly(rows(17).map((i): Point => [x + Math.cos((i / 16) * Math.PI) * rx, y + Math.sin((i / 16) * Math.PI) * ry]), fill, stuff);
const being = (k: number, draw: (b: Brush, f: number, joy: boolean, w: number) => void): Figure => ({
  k,
  draw: (b, f) => {
    draw(b, f, glad(f), f % 2 ? 1 : -1);
    if (f === 5) b.sink(0.24);
  },
});

const cat = (coat: string, pale: string): Figure => being(1.2, (b, f, joy) => {
  const up = joy ? 0.05 : 0;
  b.line([[0.16, 0.08], [0.34, 0.14], [0.3 + (f % 2) * 0.06, joy ? 0.5 : 0.34]], 0.07, coat, true, 'smooth');
  b.disc(0, 0.17 + up * 0.5, 0.2, coat, 0.2);
  b.disc(0, 0.13 + up * 0.5, 0.1, pale, 0.12);
  b.thing(() => {
    b.disc(0, 0.43 + up, 0.18, coat, 0.15);
    for (const d of [-1, 1]) {
      b.poly([[d * 0.17, 0.46 + up], [d * 0.17, 0.66 + up], [d * 0.03, 0.55 + up]], coat);
      b.poly([[d * 0.13, 0.5 + up], [d * 0.13, 0.6 + up], [d * 0.07, 0.55 + up]], '#ff9aa8', 'flat');
      if (f === 1) b.rect(d * 0.09 - 0.035, 0.44 + up, 0.07, 0.02, INK, 'flat');
      else {
        b.rect(d * 0.09 - 0.035, 0.41 + up, 0.07, 0.07, '#ffe27a', 'flat');
        b.rect(d * 0.09 - 0.015, 0.41 + up, 0.02, 0.07, INK, 'flat');
      }
    }
    b.rect(-0.02, 0.36 + up, 0.04, 0.03, '#ff7a8a', 'flat');
  }, true);
  for (const d of [-1, 1]) {
    if (joy && (f === 2) === d > 0) b.line([[d * 0.13, 0.22], [d * 0.27, 0.42]], 0.07, coat, false, 'smooth');
    else b.disc(d * 0.08, 0.03, 0.065, pale, 0.04);
  }
});
const dog = (coat: string, pale: string, ear: string): Figure => being(1.2, (b, f, joy) => {
  const up = joy ? (f % 2) * 0.05 : 0;
  b.line([[0.15, 0.16], [0.3, 0.3 + (f % 2) * 0.1]], 0.07, coat, false, 'smooth');
  b.disc(0, 0.19 + up, 0.19, coat, 0.21);
  b.disc(0, 0.15 + up, 0.1, pale, 0.14);
  b.thing(() => {
    b.disc(0, 0.47 + up, 0.18, coat, 0.16);
    b.disc(0, 0.42 + up, 0.1, pale, 0.085);
    for (const d of [-1, 1]) {
      b.poly([[d * 0.09, 0.61 + up], [d * 0.2, 0.66 + up], [d * 0.24, 0.43 + up], [d * 0.14, 0.46 + up]], ear);
      b.rect(d * 0.08 - 0.017, 0.47 + up, 0.034, f === 1 ? 0.02 : 0.065, INK, 'flat');
    }
    b.rect(-0.035, 0.43 + up, 0.07, 0.04, INK, 'flat');
    if (joy || f) b.round(-0.03, 0.31 + up, 0.06, 0.09, 0.03, '#ff6a7a', 'flat');
  }, true);
  for (const d of [-1, 1]) b.disc(d * 0.1, 0.03, 0.065, pale, 0.04);
  b.rect(-0.12, 0.27 + up, 0.24, 0.04, '#d8322c', 'flat');
  b.rect(-0.02, 0.23 + up, 0.04, 0.04, '#ffd24a', 'flat');
});
const penguin = being(1.3, (b, f, joy) => {
  const up = joy ? (f % 2) * 0.05 : 0;
  for (const d of [-1, 1]) {
    b.disc(d * 0.09, 0.025, 0.08, '#ff9a34', 0.035);
    const a = joy ? 0.6 + (f % 2) * 0.35 : -1.15;
    b.disc(d * (0.2 + Math.cos(a) * 0.08), 0.33 + up + Math.sin(a) * 0.09, 0.16, '#2c4468', 0.055, d * a);
  }
  b.disc(0, 0.32 + up, 0.22, '#2c4468', 0.31);
  b.disc(0, 0.27 + up, 0.15, '#f6fbff', 0.23);
  for (const d of [-1, 1]) {
    b.disc(d * 0.06, 0.47 + up, 0.075, '#f6fbff');
    b.rect(d * 0.065 - 0.016, 0.45 + up, 0.033, f === 1 ? 0.03 : 0.065, INK, 'flat');
  }
  b.poly([[-0.05, 0.445 + up], [0.05, 0.445 + up], [0, joy ? 0.36 + up : 0.39 + up]], '#ffb03c', 'flat');
  b.rect(-0.19, 0.33 + up, 0.38, 0.065, '#e83a38');
  b.rect(0.07, 0.17 + up, 0.09, 0.2, '#e83a38');
});
const fox = being(1.2, (b, f, joy) => {
  const up = joy ? 0.03 + (f % 2) * 0.05 : 0;
  b.line([[0.13, 0.08], [0.34, 0.1], [0.33, 0.4 + (f % 2) * 0.05]], 0.15, '#e8702c', true, 'smooth');
  b.disc(0.33, 0.43 + (f % 2) * 0.05, 0.07, '#fff4e4');
  b.disc(0, 0.2 + up, 0.17, '#e8702c', 0.2);
  b.disc(0, 0.19 + up, 0.085, '#fff4e4', 0.15);
  b.thing(() => {
    for (const d of [-1, 1]) {
      b.poly([[d * 0.19, 0.77 + up], [d * 0.21, 0.5 + up], [d * 0.03, 0.6 + up]], '#e8702c');
      b.poly([[d * 0.17, 0.7 + up], [d * 0.17, 0.56 + up], [d * 0.09, 0.6 + up]], '#4a2018', 'flat');
    }
    b.poly([[-0.22, 0.55 + up], [0, 0.65 + up], [0.22, 0.55 + up], [0, 0.32 + up]], '#e8702c');
    b.poly([[-0.2, 0.51 + up], [-0.05, 0.47 + up], [0, 0.42 + up], [0.05, 0.47 + up], [0.2, 0.51 + up], [0, 0.32 + up]], '#fff4e4', 'flat');
    for (const d of [-1, 1]) b.rect(d * 0.09 - 0.017, 0.49 + up, 0.034, f === 1 ? 0.03 : 0.06, INK, 'flat');
    b.rect(-0.03, 0.34 + up, 0.06, 0.04, INK, 'flat');
  }, true);
  for (const d of [-1, 1]) b.disc(d * 0.08, 0.025, 0.06, '#4a2018', 0.04);
});
const snowman = being(1.3, (b, f, joy) => {
  for (const d of [-1, 1]) {
    const y = joy ? 0.6 + (f % 2) * 0.08 : 0.3;
    b.line([[d * 0.13, 0.38], [d * 0.33, y]], 0.03, '#7a4c30');
    b.line([[d * 0.29, y - 0.02], [d * 0.4, y + 0.02]], 0.03, '#7a4c30');
  }
  b.disc(0, 0.17, 0.23, '#f2f8ff', 0.19);
  b.thing(() => b.disc(0, 0.41, 0.17, '#f6fbff', 0.14), true);
  b.thing(() => b.disc(0, 0.62, 0.13, '#fbfdff', 0.13), true);
  b.rect(-0.15, 0.48, 0.3, 0.06, '#28a848');
  b.rect(0.05, 0.32, 0.08, 0.17, '#28a848');
  for (const d of [-1, 1]) b.rect(d * 0.055 - 0.016, 0.63, 0.033, f === 1 ? 0.02 : 0.075, INK, 'flat');
  b.poly([[0, 0.625], [0, 0.57], [0.15, 0.59]], '#ff8a2c', 'flat');
  for (const y of [0.4, 0.22, 0.13]) b.rect(-0.03, y, 0.035, 0.035, INK, 'flat');
  b.rect(-0.17, 0.72, 0.34, 0.035, '#3c3848');
  b.rect(-0.1, 0.74, 0.2, 0.14, '#3c3848');
  b.rect(-0.1, 0.76, 0.2, 0.035, '#2a78f0', 'flat');
});
const fish = (k: number, body: string, pale: string, fin: string): Figure => being(k, (b, _, joy, w) => {
  b.poly([[0.18, 0.4], [0.44, 0.58 + w * 0.05], [0.36, 0.4], [0.44, 0.22 + w * 0.05]], fin, 'cloth');
  b.poly([[-0.1, 0.52], [0.04, 0.7], [0.18, 0.62], [0.16, 0.48]], fin, 'cloth');
  b.poly([[-0.05, 0.28], [0.08, 0.16], [0.12, 0.3]], fin, 'cloth');
  b.disc(-0.05, 0.4, 0.29, body, 0.175);
  b.disc(-0.06, 0.32, 0.2, pale, 0.07, 0, 'flat');
  for (const x of [-0.1, 0.06]) b.line([[x, 0.54], [x + 0.035, 0.4], [x, 0.26]], 0.05, pale, true);
  for (const x of [-0.02, 0.13]) b.line([[x, 0.5], [x + 0.03, 0.4], [x, 0.3]], 0.03, fin, true);
  b.poly([[-0.02, 0.4], [0.1, 0.3 - w * 0.04], [0.08, 0.44]], fin);
  b.disc(-0.22, 0.45, 0.055, '#ffffff', 0.055, 0, 'flat');
  b.rect(-0.25, 0.43, 0.035, 0.04, INK, 'flat');
  b.rect(-0.35, 0.36, 0.06, joy ? 0.1 : 0.025, INK, 'flat');
});
const octopus = being(1.35, (b, f, joy) => {
  for (const k of rows(6)) {
    const d = (k - 2.5) / 2.5;
    const s = Math.sin(k * 2 + f * 1.6) * 0.05;
    b.thing(() => b.line([[d * 0.12, 0.36], [d * 0.25 + s, 0.18], [d * 0.32 - s, joy ? 0.3 + Math.abs(d) * 0.26 : 0.04]], 0.08, '#c04ca4', true, 'smooth'), true);
  }
  b.disc(0, 0.55, 0.23, '#e070c0', 0.24);
  for (const [x, y] of [[-0.12, 0.68], [0.06, 0.72], [0.14, 0.64]] as const) b.disc(x, y, 0.03, '#ffb0e0', 0.03, 0, 'flat');
  for (const d of [-1, 1]) {
    b.disc(d * 0.09, 0.5, 0.055, '#ffffff', 0.06, 0, 'flat');
    b.rect(d * 0.09 - 0.02, 0.47, 0.04, 0.05, INK, 'flat');
  }
  b.rect(-0.03, 0.4, 0.06, joy ? 0.05 : 0.02, '#6a1c54', 'flat');
});
const turtle = being(1.35, (b, _, joy, w) => {
  for (const [x, d] of [[-0.12, 1], [0.16, -1]] as const) b.disc(x, 0.27 + w * d * 0.035, 0.065, '#5ab070', 0.16, 0.5 + w * d * 0.2);
  const up = joy ? 0.07 : 0;
  b.disc(-0.32, 0.46 + up, 0.1, '#7cd088', 0.085);
  b.rect(-0.38, 0.47 + up, 0.035, 0.04, INK, 'flat');
  dome(b, 0.02, 0.35, 0.28, 0.26, '#3c9464', 'smooth');
  for (const [x, y] of [[-0.12, 0.44], [0.03, 0.51], [0.17, 0.43]] as const) b.thing(() => b.disc(x, y, 0.06, '#68c080', 0.045), true);
  b.rect(-0.27, 0.3, 0.58, 0.06, '#f0dc98');
});
const jelly = being(1.35, (b, f, _, w) => {
  for (const k of rows(5)) b.line(rows(6).map((j): Point => [(k - 2) * 0.085 + Math.sin(j * 1.6 + k + f * 1.5) * 0.03, 0.52 - j * 0.095]), 0.03, k % 2 ? '#c0d8ff' : '#ff9ad8', true);
  b.shine(() => dome(b, 0, 0.5, 0.24 + w * 0.02, 0.3 - w * 0.02, '#98a8ff'));
  b.disc(-0.09, 0.68, 0.05, '#e8f0ff', 0.04, 0, 'flat');
  for (const x of rows(5)) b.disc(-0.18 + x * 0.09, 0.5, 0.04, '#ff9ad8', 0.03, 0, 'flat');
  for (const d of [-1, 1]) b.rect(d * 0.08 - 0.016, 0.56, 0.033, 0.06, '#2a2a5c', 'flat');
  b.glow(0, 0.6, 0.5, '160,180,255', 0.5);
});
const robot = (body: string, plate: string, eye: string): Figure => being(1.25, (b, f, joy, w) => {
  for (const d of [-1, 1]) {
    b.rect(d * 0.1 - 0.05, 0, 0.1, 0.15, '#5a4c48', 'metal');
    b.rect(d * 0.1 - 0.07, 0, 0.14, 0.05, '#3c302c');
    const h = joy ? 0.76 + w * d * 0.06 : 0.18;
    b.thing(() => {
      b.line([[d * 0.2, 0.42], [d * 0.32, joy ? 0.54 : 0.3], [d * 0.32, h]], 0.065, '#8a7a70', false, 'smooth');
      b.disc(d * 0.32, h, 0.06, plate, 0.06, 0, 'metal');
    }, true);
  }
  b.round(-0.2, 0.12, 0.4, 0.38, 0.06, body, 'metal');
  for (const [x, y] of [[-0.17, 0.45], [0.14, 0.45], [-0.17, 0.15], [0.14, 0.15]] as const) b.rect(x, y, 0.03, 0.03, plate, 'flat');
  b.rect(-0.13, 0.2, 0.26, 0.2, '#2a2422', 'flat');
  b.shine(() => rows(4).forEach((k) => b.rect(-0.11 + k * 0.06, 0.22, 0.035, 0.035 + ((k * 2 + f) % 4) * 0.035, eye, 'flat')));
  b.thing(() => {
    b.round(-0.18, 0.52, 0.36, 0.26, 0.07, plate, 'metal');
    b.rect(-0.13, 0.57, 0.26, 0.14, '#1c1614', 'flat');
    b.shine(() => {
      for (const d of [-1, 1]) b.rect(d * 0.07 - 0.033, 0.61, 0.067, joy ? 0.03 : f === 1 ? 0.03 : 0.07, eye, 'flat');
    });
  }, true);
  b.rect(-0.015, 0.78, 0.03, 0.09, '#8a7a70', 'flat');
  b.shine(() => b.disc(0, 0.9, 0.035, joy || f ? '#ffd24a' : '#ff5040', 0.035, 0, 'flat'));
  b.glow(0, 0.64, 0.4, '120,240,255', 0.3);
});
const astronaut = (trim: string): Figure => being(1.35, (b, f, joy, w) => {
  b.round(-0.22, 0.24, 0.44, 0.36, 0.07, '#8a9ab8', 'metal');
  for (const d of [-1, 1]) {
    b.line([[d * 0.09, 0.22], [d * (0.11 + (f % 2) * 0.03), 0.04]], 0.13, '#e4ecf8', false, 'smooth');
    b.rect(d * (0.11 + (f % 2) * 0.03) - 0.07, -0.02, 0.14, 0.06, trim);
    const hand: Point = joy ? [d * 0.33, 0.72 + w * d * 0.05] : [d * 0.29, 0.24 + (f % 2) * 0.03];
    b.thing(() => {
      b.line([[d * 0.14, 0.47], [d * 0.27, joy ? 0.54 : 0.38], hand], 0.11, '#e4ecf8', true, 'smooth');
      b.disc(hand[0], hand[1], 0.06, trim);
    }, true);
  }
  b.round(-0.17, 0.18, 0.34, 0.36, 0.1, '#f6faff');
  b.rect(-0.1, 0.27, 0.2, 0.13, '#8a9ab8');
  b.shine(() => rows(3).forEach((k) => b.rect(-0.07 + k * 0.055, 0.33, 0.03, 0.03, SUITS[k]!.light, 'flat')));
  b.thing(() => {
    b.disc(0, 0.7, 0.21, '#f6faff');
    b.disc(0, 0.69, 0.155, '#24407c', 0.13, 0, 'glass');
    b.rect(-0.09, 0.74, 0.07, 0.035, '#a8dcff', 'flat');
    b.shine(() => {
      for (const d of [-1, 1]) b.rect(d * 0.06 - 0.016, 0.655, 0.033, joy || f === 1 ? 0.03 : 0.06, '#a8f0ff', 'flat');
    });
  }, true);
});
const alien = being(1.35, (b, f, joy, w) => {
  // It sits in its own small ship.
  b.disc(0, 0.56, 0.13, '#7ae06a', 0.14);
  for (const d of [-1, 1]) {
    b.disc(d * 0.06, 0.57, 0.035, INK, f === 1 ? 0.015 : 0.05, d * -0.4, 'flat');
    b.line([[d * 0.05, 0.68], [d * 0.1, 0.77]], 0.03, '#7ae06a');
    b.shine(() => b.rect(d * 0.1 - 0.02, 0.77 + (f % 2) * 0.03, 0.04, 0.04, '#ffd24a', 'flat'));
    if (joy) b.line([[d * 0.11, 0.47], [d * 0.27, 0.66 + w * 0.03]], 0.05, '#7ae06a', false, 'smooth');
  }
  b.rect(-0.03, 0.47, 0.06, joy ? 0.05 : 0.02, '#1c4a24', 'flat');
  dome(b, 0, 0.36, 0.25, 0.42, 'rgba(190,244,255,.2)', 'flat');
  b.disc(0, 0.31, 0.41, '#8a9ac4', 0.13, 0, 'metal');
  b.disc(0, 0.37, 0.33, '#d0dcf4', 0.07, 0, 'metal');
  b.shine(() => rows(5).forEach((k) => b.rect(-0.31 + k * 0.14, 0.26, 0.055, 0.055, (k + f) % 2 ? '#ffd24a' : '#ff5fa8', 'flat')));
  b.glow(0, 0.2, 0.5, '255,200,120', 0.5);
});
const crane = being(1.35, (b, f, joy, w) => {
  for (const d of [-0.03, 0.05]) b.line([[d, 0.3], [d, 0]], 0.03, '#4a3c50');
  if (joy) for (const d of [-1, 1]) b.poly([[d * 0.04, 0.42], [d * 0.26, 0.56 + w * 0.09], [d * 0.48, 0.6 + w * 0.14], [d * 0.4, 0.46 + w * 0.1], [d * 0.14, 0.32]], '#ffffff', 'cloth');
  b.disc(0.04, 0.36, 0.18, '#ffffff', 0.11, 0.2);
  b.poly([[0.14, 0.42], [0.33, 0.3], [0.16, 0.27]], '#4a3c50');
  const y = 0.78 + (joy ? 0.05 : f * 0.02);
  b.line([[-0.08, 0.42], [-0.17, 0.58], [-0.1, y - 0.08], [-0.13, y]], 0.06, '#ffffff', true, 'smooth');
  b.disc(-0.135, y, 0.055, '#ffffff', 0.05);
  b.rect(-0.16, y + 0.03, 0.065, 0.03, '#e0382c', 'flat');
  b.rect(-0.32, y - 0.02, 0.14, 0.03, '#6a5a40', 'flat');
  b.rect(-0.155, y, 0.03, 0.03, INK, 'flat');
});

/**
 * Somebody on a flying carpet of their own, seen a little from above like the one the game is on: border, pattern and fringe
 * show on both sides of whoever sits there with crossed legs. The cloth ripples in the wind. `more` is drawn beside the rider.
 */
const rider = ({ draw }: Figure, [cloth, lit, band]: readonly [string, string, string], robe: string, more?: (b: Brush, f: number) => void): Figure => ({
  k: 1,
  draw: (b, f) => {
    // Whoever stood until now sits down: these rows go, so what is higher up is drawn as much higher.
    const [gone, from] = [6, 2];
    const rug = (back: number, up: number): void => {
      for (let y = back; y >= -1; y--) {
        const half = 14 + Math.round((10 - y) * 0.36);
        for (let x = -half - 3; x < half + 3; x++) {
          const [u, far] = [x + 0.5, Math.abs(x + 0.5)];
          const wave = far > 8 ? Math.round(Math.sin(u * 0.42 + f * 1.7) * 0.75) : 0;
          if (y + wave < -2) continue;
          const side = half - far;
          const seam = side < 1 || y === 10 || y < 0;
          const lace = !seam && (side < 2 || y === 0);
          // A star left and right of the rider.
          const star = Math.abs(far - 11.5) + Math.abs(y - 5) < 2.6;
          const tone = side < 0 ? ((y + f) % 2 ? null : '#fff0cc') : seam ? cloth : lace || star ? band : far < 10 && y < 7 ? cloth : lit;
          if (tone) dot(b, x, y + wave < from ? y + wave : y + wave + up, 1, 1, tone, 'flat');
        }
      }
    };
    rug(10, gone);
    draw(b, f);
    more?.(b, f);
    for (let i = 0; i < gone; i++) b.sink((from + 1.5) * P);
    // The front of the carpet lies before the knees.
    rug(3, 0);
    b.thing(() => {
      b.poly([[-9, 3], [-7, 7], [7, 7], [9, 3], [5, 2], [-5, 2]].map(([x, y]): Point => [x! * P, y! * P]), robe, 'cloth');
      for (const d of [-1, 1]) dot(b, d < 0 ? -9 : 6, 3, 3, 2, '#7a4a44', 'smooth');
    }, true);
  },
});
/** A small cat that sits at the edge of the carpet and looks down. */
const kitten = (coat: string, pale: string) => (b: Brush, f: number): void => b.thing(() => {
  const [y, tail] = [10, f % 2];
  dot(b, -18, y, 7, 6, coat);
  dot(b, -16, y, 3, 3, pale, 'flat');
  dot(b, -12 + tail, y + 1, 3, 2, coat);
  dot(b, -10 + tail, y + 2, 2, 5, coat);
  b.thing(() => {
    dot(b, -19, y + 5, 8, 6, coat);
    for (const x of [-19, -13]) dot(b, x, y + 10, 2, 3, coat);
    for (const x of [-18, -14]) dot(b, x, y + 7, 1, f === 1 ? 1 : 2, f === 1 ? INK : '#ffe27a', 'flat');
    dot(b, -16, y + 6, 1, 1, '#ff8a9a', 'flat');
  }, true);
}, true);

/* ------------------------------------------------------------ who lives where */

const SKIN = ['#f0c09a', '#c88a62', '#8a5a3c', '#e0a47c'] as const;
const p = (skin: number, hair: string, cloth: string, trim: string, looks: Partial<Looks> = {}): Figure => person({ skin: SKIN[skin]!, hair, cloth, trim, ...looks });

export const FOLK: Record<ThemeId, readonly Figure[]> = {
  arena: [
    p(0, '#4a2a1c', '#c04038', '#f0d8a8', { held: flag(0) }),
    p(1, '#3a2418', '#4a68a8', '#e8e0d0', { style: 'long', scarf: '#e0a838' }),
    p(2, '#241418', '#d8a040', '#6a3c20', { style: 'curls', wear: 'stripes' }),
    p(3, '#8a4a28', '#6a4a7c', '#f0d8a8', { style: 'bun', held: light }),
    p(1, '#2a1c1c', '#4a7a54', '#f0e4c8', { style: 'beard', wear: 'coat' }),
    p(0, '#c89a5c', '#b85a7c', '#f4e8d8', { style: 'long', held: flag(1) }),
    p(2, '#1c1418', '#8a5a3c', '#e8c890', { hat: cap('#d84a3c'), wear: 'stripes' }),
    p(3, '#b0a8a0', '#5a5a74', '#d84a4a', { style: 'beard', wear: 'coat', held: light }),
    p(0, '#2a1c20', '#3c8a94', '#f0e4c8', { style: 'spikes', scarf: '#d84a3c' }),
  ],
  neon: [
    p(0, '#ff5fa8', '#4a48a8', '#7df3ea', { hat: phones('#ff5fa8') }),
    p(1, '#3a1c58', '#d858c8', '#fff3c4', { style: 'long', held: cup }),
    p(3, '#58e090', '#2888a8', '#ffd27a', { style: 'spikes', wear: 'vest' }),
    robot('#6a58c0', '#a87ce0', '#7df3ea'),
    p(2, '#1c1430', '#8a4cc0', '#5af0e0', { hat: hood('#8a4cc0'), held: light }),
    cat('#4a4ca8', '#a87ce0'),
  ],
  club: [
    p(0, '#3a2418', '#3a3850', '#c03040', { hat: silk, wear: 'coat', held: cup }),
    p(2, '#241418', '#c03a48', '#f0c868', { style: 'bun', wear: 'robe' }),
    p(3, '#d0c8bc', '#7a5034', '#e8d8b0', { style: 'beard', wear: 'coat' }),
    p(1, '#7a3a1c', '#2c8a60', '#f0c868', { style: 'long', wear: 'robe', held: cup }),
    p(1, '#2a1c18', '#f0e8d8', '#3a3850', { wear: 'apron' }),
    cat('#5a5468', '#f0e8dc'),
  ],
  frost: [
    penguin,
    p(0, '#8a4a28', '#d84038', '#fff6ea', { hat: fur('#d84038'), scarf: '#f0c868' }),
    fox,
    snowman,
    p(2, '#241820', '#3a78e0', '#fff6ea', { hat: knit('#3a78e0', '#fff6ea'), scarf: '#e04a3c', held: light }),
    p(3, '#c8803c', '#3ca060', '#fff6ea', { style: 'long', hat: knit('#e8a838', '#fff6ea') }),
  ],
  reef: [fish(1.2, '#ff8a3c', '#fff0d8', '#e85a24'), octopus, fish(0.95, '#3a8aff', '#ffe25a', '#1c5ad0'), turtle, jelly, fish(1.05, '#ff5f9a', '#ffd0e0', '#d03c7c')],
  foundry: [
    robot('#d07c40', '#f0bc8c', '#5af0ff'),
    p(1, '#3a241c', '#4a74a8', '#e8a02c', { hat: hard('#ffc02c'), style: 'beard', wear: 'apron', held: wrench }),
    robot('#7a8a9c', '#c8d4e0', '#ffb43c'),
    p(3, '#a84a24', '#a85a30', '#f0d8a0', { hat: hard('#ff7a2c'), style: 'long', wear: 'vest' }),
    p(2, '#241818', '#6a7060', '#e8a02c', { hat: hard('#e8e0d0'), held: light }),
  ],
  // One stick of ink for all of them.
  ink: [
    p(0, '#1c1b24', '#5a5c66', '#d8d0bf', { style: 'bun', wear: 'robe', held: brolly('#8e8e8d', '#e2d9c5') }),
    crane,
    p(3, '#282832', '#33343d', '#a9a599', { wear: 'robe', hat: woven('#b9b4a6') }),
    p(1, '#c9c4b8', '#8e8e8d', '#33343d', { style: 'beard', wear: 'robe' }),
    cat('#3a3a44', '#d8d0bf'),
  ],
  sakura: [
    p(0, '#2a2028', '#c04a80', '#ffd8a0', { style: 'bun', wear: 'robe', held: brolly('#e0503c', '#ffd8a0') }),
    crane,
    p(3, '#3a2830', '#4a60a8', '#f4e8d8', { wear: 'robe', hat: straw }),
    dog('#e8a05a', '#fff4e4', '#c87a3a'),
    p(1, '#241c24', '#4a9470', '#ffe0b0', { style: 'long', wear: 'robe', held: brolly('#7a58b8', '#ffc2d2') }),
    cat('#f4ece0', '#ffffff'),
  ],
  arcade: [
    p(0, '#3a2c60', '#f05040', '#ffffff', { hat: cap('#f05040'), wear: 'stripes' }),
    p(3, '#ff8ad0', '#8a58e0', '#ffd23c', { style: 'long', held: cup }),
    robot('#48c880', '#a0f0e0', '#ff4fb4'),
    p(1, '#ffd23c', '#38b0f0', '#ffffff', { style: 'spikes', wear: 'vest' }),
    p(2, '#1c1030', '#48c870', '#3a3464', { hat: phones('#ff4fb4') }),
  ],
  tavern: [
    p(0, '#a07a44', '#8a94a8', '#c8d0dc', { hat: helm, wear: 'vest', held: mug }),
    p(3, '#e0dcd4', '#5c48b8', '#ffd86a', { hat: wizard, style: 'beard', wear: 'robe' }),
    p(0, '#d8703c', '#7a5634', '#e8c878', { hat: horns, style: 'beard', wear: 'vest', held: mug }),
    p(1, '#4a6a44', '#4a9058', '#d8c890', { style: 'long', hat: hood('#4a9058') }),
    p(3, '#8a3a24', '#e8dcc4', '#c04a38', { style: 'bun', wear: 'apron', held: mug }),
    dog('#b87440', '#f4e4cc', '#7a4826'),
  ],
  orbital: [astronaut('#ff7a3c'), alien, astronaut('#3a8aff'), robot('#8a9ab8', '#dfe8f6', '#5affc0')],
  rain: [
    p(0, '#3c2420', '#5a7894', '#d8e4e8', { wear: 'coat', held: brolly('#d85040', '#ffb0a0') }),
    p(1, '#5a3428', '#e8a850', '#fff0c0', { hat: hood('#e8a850') }),
    cat('#4a5c74', '#d8e4e8'),
    p(3, '#20283a', '#a83c38', '#f0b8b0', { style: 'long', wear: 'coat', held: brolly('#4a8a6c', '#b0e0c4') }),
    p(2, '#1c1820', '#6a5a8a', '#f0d8a0', { scarf: '#e0a040', held: brolly('#e0b040', '#fff0c0') }),
    cat('#e09c54', '#fff0c0'),
  ],
  glade: [
    p(0, '#a85a2c', '#3c8a54', '#fff0c8', { hat: straw, style: 'long' }),
    fox,
    p(2, '#241418', '#d85a3c', '#fff0d8', { style: 'curls', wear: 'stripes', held: flag(3) }),
    dog('#c88a4c', '#fff4e4', '#8a5228'),
    p(3, '#5a3420', '#4a78b8', '#f4e8d0', { style: 'bun', wear: 'apron' }),
    p(1, '#2a1c18', '#e0a83c', '#6a4420', { hat: hood('#c03a34') }),
  ],
  camp: [
    p(0, '#8a4a28', '#3c6a4c', '#f0d8a0', { hat: knit('#c84a34', '#f0e0c0'), wear: 'vest', held: mug }),
    dog('#6a5a50', '#e8dccc', '#3c302c'),
    p(3, '#c8b8a8', '#7a4a34', '#e8c890', { style: 'beard', wear: 'coat', held: light }),
    p(2, '#1c1418', '#c87a34', '#fff0c8', { hat: hood('#c87a34') }),
    p(1, '#3a2418', '#4a608a', '#f0d8a8', { style: 'long', scarf: '#d85a3c', held: mug }),
    fox,
  ],
  raft: [
    p(0, '#c8803c', '#e8dcc0', '#c05a3c', { hat: straw, wear: 'vest' }),
    crane,
    p(1, '#241c24', '#4a8a8c', '#ffe0b0', { style: 'long', held: brolly('#f0a04c', '#fff0c8') }),
    p(3, '#e0d8cc', '#5a6a8a', '#f0d8a8', { style: 'beard', hat: cap('#e8dcc0') }),
    cat('#e0a058', '#fff0dc'),
    p(2, '#2a1a1c', '#c85a6c', '#ffe8c8', { hat: straw, style: 'bun', held: light }),
  ],
  carpet: [
    rider(p(3, '#3a2820', '#f0a040', '#fff0c8', { hat: turban('#fff6e4', '#e0485c'), style: 'beard', wear: 'robe' }), ['#a82c48', '#d84a58', '#ffd27c'], '#f0a040'),
    rider(p(1, '#3a2430', '#38b8b4', '#ffe6a8', { style: 'long', wear: 'robe', scarf: '#ff9a7c' }), ['#b85a34', '#ec8c4c', '#fff0c8'], '#38b8b4', kitten('#f0ece4', '#ffffff')),
    rider(p(2, '#2a1c20', '#f06a5c', '#ffe6a8', { hat: turban('#ffcc58', '#5ce0d8'), wear: 'robe' }), ['#1c7c80', '#34aca4', '#ffe2a0'], '#f06a5c'),
    rider(p(0, '#8a4a2c', '#f4e6c8', '#e0a040', { style: 'bun', wear: 'robe', held: flag(3) }), ['#2c5cb4', '#4c8ce0', '#ffe2a0'], '#f4e6c8'),
  ],
};

const rnd = (n: number): number => {
  const s = Math.sin(n * 127.1 + 31.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Those who fly about on their own are few, and each has a place: along the wall, how high, how deep. They keep clear of the portraits. */
const ALOFT: Partial<Record<ThemeId, readonly (readonly [x: number, y: number, deep: number])[]>> = {
  carpet: [[-11, -1.2, 0.5], [-5.3, -0.7, 1], [2.3, -1, 0.1], [10.6, -0.85, -0.2]],
};
/** Who swims or floats, at what height the others stand, how closely together, and how far from the edge; `at` is for those who have places of their own. */
const PLACE: Partial<Record<ThemeId, { y?: number; step?: number; roam?: number; deep?: number; at?: readonly number[] }>> = {
  arena: { y: -1.72, step: 0.78 },
  neon: { y: -1.8 },
  frost: { y: -1.72 },
  reef: { roam: 1, step: 1.5 },
  orbital: { roam: 0.4, step: 3.1 },
  arcade: { y: -1.95 },
  rain: { y: STREET_GROUND, deep: 0.5 },
  tavern: { y: -1.8 },
  club: { y: -1.75 },
  // The grass there is as high as a knee.
  glade: { y: 0.08 },
  // Nobody where the tent may stand: behind the table on the right, or beside it (see `pitchOf` in tent.ts).
  camp: { y: -1.74, at: [-14.9, -13.85, -10.29, -9.11, -6.37, -5.32, -2.16, -1.05, 3.9, 4.95, 12.95, 14.05] },
  // On the floor of a boat, see `puntBlocks` in pond.ts.
  raft: { y: -1.28 },
  carpet: { roam: 0.35 },
};

/** Everybody around one table, always in the same places. */
export function crowd(theme: ThemeId): Someone[] {
  const { y = -1.74, step = 1.7, roam = 0, deep = 0.2, at } = PLACE[theme] ?? {};
  const kinds = FOLK[theme].length;
  const out: Someone[] = [];
  const add = (x: number, up: number, deep: number, i: number): void => {
    const last = out.at(-1);
    let who = Math.floor(rnd(i + 0.3) * kinds);
    if (last?.who === who) who = (who + 1) % kinds;
    out.push({ who, x, y: up, deep, flip: rnd(i + 0.8) < 0.5, roam });
  };
  const aloft = ALOFT[theme];
  if (aloft) return aloft.map(([x, y, deep], who) => ({ who, x, y, deep, flip: false, roam }));
  if (theme === 'arena') {
    // Two rows of the stand right behind the rail.
    for (const row of [1, 0]) for (let x = -WIDE / 2 + 0.6 + row * step * 0.5, i = 0; x < WIDE / 2 - 0.4; x += step, i++) add(x + (rnd(i + row * 50) - 0.5) * 0.16, y + row * 0.46, 0.15 + row * 0.35, i + row * 100);
    return out;
  }
  if (at) {
    at.forEach((x, i) => add(x, y, deep + rnd(i + 0.55) * 0.4, i));
    return out;
  }
  for (let x = -WIDE / 2 + 1.1, i = 0; x < WIDE / 2 - 0.8; x += step * (i % 2 ? 1.5 + rnd(i) * 0.6 : 0.6 + rnd(i) * 0.15) * (roam ? 0.9 : 1), i++) {
    if (roam) add(x, -1.75 + rnd(i + 0.15) * 1.4, rnd(i + 0.25), i);
    // In pairs, with room between them.
    else add(x, y, deep + rnd(i + 0.55) * 0.4, i);
  }
  return out;
}
