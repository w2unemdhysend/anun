import { Brush, HIGH, LOW, WIDE, type Point, type Stuff } from './brush';
import { SUITS, type ThemeId } from './palette';

/**
 * What lies around the table, in pixels: three pictures behind each other. Players look down at them past their rivals' cards,
 * so everything that matters happens between y = -1.6 and 0.6. The middle stays calmer than the sides: somebody sits there.
 */
export interface Vista {
  far?: (b: Brush) => void;
  mid?: (b: Brush) => void;
  near: (b: Brush) => void;
  /** Light there is without any lamp, in the far, the middle and the near picture. */
  dusk: readonly [far: number, mid: number, near: number];
  /** How much of the air lies over the far picture. */
  air?: number;
  /** Strength of the slow swell that water gives a picture. */
  swell?: number;
  /** Searchlights that wander through the air. */
  beams?: number;
  /** A band on the near picture, from and to which height, that shows running lights in the colour in play. */
  ribbon?: readonly [number, number];
}

const HALF = WIDE / 2;
const TALL = HIGH - LOW;
const TAU = Math.PI * 2;
/** One pixel. */
const P = 1 / 24;
const suit = (i: number): (typeof SUITS)[number] => SUITS[((i % 4) + 4) % 4]!;
const rows = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

/* ------------------------------------------------------------ things that stand in several places */

function pine(b: Brush, x: number, y: number, h: number, green: string, snow?: string): void {
  b.live('sway', () => b.thing(() => {
    b.rect(x - h * 0.04, y, h * 0.08, h * 0.2, '#4a2c1c', 'wood');
    for (const k of rows(6)) {
      const at = y + h * (0.1 + k * 0.14);
      const w = h * (0.31 - k * 0.045);
      b.poly([[x - w, at], [x - w * 0.55, at + h * 0.06], [x - w * 0.3, at + h * 0.11], [x, at + h * 0.27], [x + w * 0.3, at + h * 0.11], [x + w * 0.55, at + h * 0.06], [x + w, at], [x + w * 0.5, at + h * 0.03], [x, at - h * 0.015], [x - w * 0.5, at + h * 0.03]], green, 'leaves');
      if (snow) b.poly([[x - w * 0.95, at + h * 0.02], [x - w * 0.5, at + h * 0.09], [x, at + h * 0.27], [x + w * 0.36, at + h * 0.12], [x + w * 0.1, at + h * 0.13], [x - w * 0.12, at + h * 0.07], [x - w * 0.4, at + h * 0.055]], snow, 'snow');
    }
  }), 'foot', 0.42);
}

function cloud(b: Brush, x: number, y: number, w: number, fill: string): void {
  b.live('drift', () => rows(5).forEach((k) => b.disc(x + (k - 2) * w * 0.18, y, w * (0.2 - Math.abs(k - 2) * 0.045), fill, w * (0.075 - Math.abs(k - 2) * 0.016), 0, 'flat')));
}

/** A row of books. */
function books(b: Brush, x: number, y: number, w: number, high: number, tones: readonly string[]): void {
  let at = x;
  while (at < x + w - 3 * P) {
    const [wide, tall] = [P * Math.floor(b.rnd(2, 5)), high * b.rnd(0.68, 0.96)];
    b.rect(at, y, wide, tall, b.pick(tones));
    if (wide > 2 * P) b.rect(at, y + tall * 0.7, wide, P, '#e8cc88', 'flat');
    at += wide;
    if (b.rnd() < 0.08) at += 3 * P;
  }
}

function bottle(b: Brush, x: number, y: number, h: number, fill: string): void {
  b.round(x - h * 0.17, y, h * 0.34, h * 0.62, h * 0.07, fill);
  b.rect(x - h * 0.06, y + h * 0.56, h * 0.12, h * 0.38, fill);
  b.rect(x - h * 0.12, y + h * 0.18, h * 0.24, h * 0.2, '#efe2c0', 'flat');
  b.rect(x - h * 0.17 + P, y + h * 0.1, P, h * 0.42, '#ffffff', 'flat');
}

function gear(b: Brush, x: number, y: number, r: number, teeth: number, fill: string, dark: string): void {
  b.thing(() => {
    const p: Point[] = rows(teeth * 4).map((i) => {
      const a = ((i - 0.5) / (teeth * 4)) * TAU;
      const k = i % 4 < 2 ? r : r * 0.84;
      return [x + Math.cos(a) * k, y + Math.sin(a) * k];
    });
    b.poly(p, fill, 'metal');
    b.ring(x, y, r * 0.66, P, dark);
    for (const i of rows(5)) b.disc(x + Math.cos((i / 5) * TAU) * r * 0.42, y + Math.sin((i / 5) * TAU) * r * 0.42, r * 0.15, dark, r * 0.15, 0, 'flat');
    b.disc(x, y, r * 0.2, fill, r * 0.2, 0, 'metal');
    b.disc(x, y, r * 0.08, dark, r * 0.08, 0, 'flat');
  });
}

/** A hanging lamp with a warm heart. */
function lantern(b: Brush, x: number, y: number, r: number, body: string, rgb: string): void {
  b.glow(x, y, r * 7, rgb, 0.8);
  b.live('sway', () => b.thing(() => {
    b.shine(() => {
      b.disc(x, y, r, body, r * 1.1);
      b.disc(x, y - r * 0.12, r * 0.52, '#ffe9ac', r * 0.66, 0, 'flat');
      for (const k of [-0.5, 0, 0.5]) b.rect(x - r * 0.85, y + r * k, r * 1.7, P, body, 'flat');
    });
    b.rect(x - r * 0.5, y + r, r, 2 * P, '#2a1410');
    b.rect(x - r * 0.5, y - r * 1.2, r, 2 * P, '#2a1410');
  }), 'top', 0.5);
}

/** One of the game's own cards in a frame. */
function sign(b: Brush, x: number, y: number, h: number, i: number): void {
  b.round(x - h * 0.36, y - h / 2, h * 0.72, h, 2 * P, '#f4ecd8');
  b.rect(x - h * 0.36 + 2 * P, y - h / 2 + 2 * P, h * 0.72 - 4 * P, h - 4 * P, suit(i).base);
  b.disc(x, y, h * 0.2, '#f8f0de', h * 0.32, -0.5, 'flat');
  b.poly([[x, y + h * 0.17], [x + h * 0.12, y], [x, y - h * 0.17], [x - h * 0.12, y]], suit(i).base, 'flat');
}

/** `more` is what grows on it. */
function bush(b: Brush, x: number, y: number, w: number, h: number, tones: readonly string[], more?: () => void): void {
  b.live('sway', () => {
    b.thing(() => {
  
    for (const k of rows(Math.ceil(w * 9))) b.disc(x + b.rnd(-0.5, 0.5) * w, y + b.rnd(0, 0.55) * h, b.rnd(0.24, 0.42) * h, tones[k % tones.length]!, b.rnd(0.2, 0.36) * h, 0, 'leaves');
    });
    more?.();
  }, 'foot', 0.5);
}

/** Panes in rows; some are lit, and in some of those somebody is home. */
function panes(b: Brush, x: number, y: number, nx: number, ny: number, w: number, h: number, gx: number, gy: number, some: number, warm: readonly string[], dark: string, frame: string, rgb: string): void {
  for (const j of rows(ny)) {
    for (const i of rows(nx)) {
      const [px, py] = [x + i * gx, y + j * gy];
      b.rect(px - P, py - P, w + 2 * P, h + 2 * P, frame, 'flat');
      if (b.rnd() > some) {
        b.rect(px, py, w, h, dark, 'glass');
        continue;
      }
      const tone = b.pick(warm);
      b.shine(() => {
        b.rect(px, py, w, h, tone, 'flat');
        b.rect(px, py + h * 0.55, w, h * 0.45, '#fff2c0', 'flat');
      }, 'window');
      const who = b.rnd();
      if (who < 0.22) {
        b.disc(px + w * 0.5, py + h * 0.42, 2.2 * P, '#3a1c24', 2.4 * P, 0, 'flat');
        b.rect(px + w * 0.5 - 3 * P, py, 6 * P, h * 0.28, '#3a1c24', 'flat');
      } else if (who < 0.45) b.rect(px, py, w * 0.34, h, '#b85a3c', 'cloth');
      if (w > 7 * P) b.rect(px + w / 2 - P / 2, py, P, h, frame, 'flat');
      b.glow(px + w / 2, py + h / 2, w * 2.6, rgb, 0.24);
    }
  }
}

/** Fire in three tones. */
function fire(b: Brush, x: number, y: number, w: number, h: number): void {
  b.shine(() => {
    for (const [k, [tone, size]] of ([['#d8401c', 1], ['#ff8a24', 0.74], ['#ffe07a', 0.44]] as const).entries()) {
      const n = 7 - k;
      const p: Point[] = [[x - (w / 2) * size, y]];
      for (const i of rows(n)) {
        const at = x - (w / 2) * size + ((i + 0.5) / n) * w * size;
        p.push([at, y + h * size * (0.55 + 0.45 * Math.sin(i * 2.4 + k)) * (1 - Math.abs(i / (n - 1) - 0.5) * 0.9)], [at + (w * size) / n / 2, y + h * size * 0.22]);
      }
      p.push([x + (w / 2) * size, y]);
      b.poly(p, tone, 'flat');
    }
  }, 'fire');
}

function pillar(b: Brush, x: number, y: number, w: number, h: number, tone: string, stuff: Stuff = 'stone'): void {
  b.thing(() => {
    b.rect(x - w / 2, y, w, h, tone, stuff);
    b.rect(x - w * 0.68, y, w * 1.36, 0.14, tone);
    b.rect(x - w * 0.6, y + 0.14, w * 1.2, 0.07, tone);
    b.rect(x - w * 0.6, y + h - 0.2, w * 1.2, 0.08, tone);
    b.rect(x - w * 0.72, y + h - 0.12, w * 1.44, 0.14, tone);
  });
}

/* ------------------------------------------------------------ the places */

export const VISTAS: Record<ThemeId, Vista> = {
  /** A hall full of people: tiers between stone pillars, long flags, a ribbon of light in the colour in play. */
  arena: {
    dusk: [0.44, 0.6, 0.8],
    air: 0.16,
    beams: 5,
    ribbon: [-1.42, -1.17],
    far: (b) => {
      b.rect(-HALF, LOW, WIDE, TALL, '#4a2420', 'stone');
      b.across(3.2, (x) => {
        b.arch(x + 0.35, 0.62, 2.5, 2.1, '#6a3626', 'stone');
        b.arch(x + 0.55, 0.62, 2.1, 1.85, b.fade(2.4, 0.6, '#1c0c10', '#4a1a14', '#a8481c'), 'flat');
        for (const k of rows(3)) b.rect(x + 1.02 + k * 0.52, 0.62, 2 * P, 1.75, '#1c0c10', 'flat');
        b.glow(x + 1.6, 0.55, 1.7, '255,140,60', 0.8);
      });
      // Tiers full of people, each row a step lower and nearer.
      const cloth = ['#7a2c28', '#3c4a78', '#8a6a34', '#3c6a4a', '#6a3a62', '#8a4a30', '#5c5a68', '#a08a6a'];
      for (const k of rows(5)) {
        const y = 0.36 - k * 0.42;
        b.rect(-HALF, y - 0.42, WIDE, 0.5, '#3a1a18', 'planks');
        b.across(0.3, (x, i) => {
          const at = Math.round((x + b.rnd(-0.05, 0.05)) / P) * P;
          const up = y + Math.round(b.rnd(-1, 2)) * P;
          b.round(at - 4 * P, up - 0.36, 8 * P, 0.34, 3 * P, b.pick(cloth), 'cloth');
          const skin = b.pick(['#d89a72', '#a86a48', '#7a4a34', '#e8b48c']);
          const hair = b.pick(['#2a1614', '#4a2a1c', '#8a5a30', '#1c1218', '#b8b0a4']);
          b.rect(at - 2 * P, up - 0.02, 4 * P, 5 * P, skin);
          b.rect(at - 2 * P, up + 2 * P, 4 * P, 2 * P, hair);
          b.rect(at - 3 * P, up + P, P, 3 * P, hair);
          if ((i + k * 3) % 11 === 0) for (const d of [-1, 1]) {
            b.rect(at + d * 4 * P, up - 2 * P, P, 6 * P, skin);
          }
          if ((i * 7 + k * 5) % 19 === 0) {
            b.shine(() => b.rect(at + 4 * P, up + 2 * P, 2 * P, 2 * P, '#fff6dc', 'flat'), 'twinkle');
            b.glow(at + 5 * P, up + 3 * P, 0.4, '255,240,200', 0.6);
          }
        });
        b.rect(-HALF, y - 0.42, WIDE, 2 * P, '#c08a44', 'metal');
      }
    },
    mid: (b) => {
      b.across(6.4, (x, i) => {
        pillar(b, x + 3.2, -1.8, 0.62, 4.7, '#8a5a48');
        b.thing(() => {
          b.rect(x + 3.2 - 0.16, 0.18, 0.32, 0.06, '#d8a050', 'metal');
          b.rect(x + 3.2 - 0.1, 0.02, 0.2, 0.18, '#8a5a2c', 'metal');
          fire(b, x + 3.2, 0.22, 0.3, 0.42);
        });
        b.glow(x + 3.2, 0.4, 2.2, '255,150,60', 0.95);
        const tone = suit(i);
        b.live('sway', () => b.thing(() => {
          b.poly([[x - 0.72, HIGH], [x + 0.72, HIGH], [x + 0.72, 0.3], [x, -0.12], [x - 0.72, 0.3]], tone.base, 'cloth');
          for (const d of [-1, 1]) b.rect(x + d * 0.64 - P, 0.3, 2 * P, 2.6, '#f0c868', 'flat');
          b.disc(x, 1.05, 0.44, '#f8ecd0');
          b.disc(x, 1.05, 0.36, tone.dark);
          b.poly([[x, 1.35], [x + 0.2, 1.05], [x, 0.75], [x - 0.2, 1.05]], '#f8ecd0', 'flat');
          b.poly([[x - 0.72, 0.3], [x, -0.12], [x + 0.72, 0.3], [x + 0.72, 0.36], [x, -0.04], [x - 0.72, 0.36]], '#f0c868', 'flat');
        }), 'top', 0.6);
      });
    },
    near: (b) => {
      b.rect(-HALF, LOW, WIDE, 1.5, '#6a3228', 'planks');
      b.across(1.6, (x) => {
        b.round(x + 0.14, -2.5, 1.32, 0.92, 0.06, '#4a201c');
        b.round(x + 0.24, -2.42, 1.12, 0.76, 0.06, '#7a3a2c', 'wood');
      });
      b.rect(-HALF, -1.45, WIDE, 0.32, '#160a0c', 'flat');
      b.rect(-HALF, -1.15, WIDE, 0.1, '#d8a050', 'metal');
      b.rect(-HALF, -1.5, WIDE, 0.07, '#a87434', 'metal');
    },
  },

  /** A city at night, seen from a roof: brick, windows with people, signs that colour the walls. */
  neon: {
    dusk: [0.8, 0.5, 0.62],
    air: 0.16,
    far: (b) => {
      b.rect(-HALF, LOW, WIDE, TALL, b.fade(HIGH, -1.6, '#0a0a24', '#151640', '#2c2468', '#5c3a94', '#b0509c', '#ff8a8a'), 'flat');
      for (const i of rows(90)) b.shine(() => b.rect(b.rnd(-HALF, HALF), b.rnd(0.9, HIGH), P, P, i % 5 ? '#b8b0f0' : '#ffffff', 'flat'), 'twinkle');
      b.shine(() => {
        b.disc(4.9, 0.85, 0.82, '#ffe9b8', 0.82, 0, 'plaster');
        for (const [x, y, r] of [[4.6, 1.05, 0.16], [5.2, 0.7, 0.21], [4.9, 0.4, 0.1], [5.3, 1.2, 0.09]] as const) b.disc(x, y, r, '#e8c490', r, 0, 'flat');
      });
      for (const [x, y, w] of [[-9, 1.05, 4], [-1, 1.35, 3.2], [8.4, 0.75, 4.6], [13.4, 1.3, 3]] as const) cloud(b, x, y, w, 'rgba(176,100,176,.5)');
      for (const [tone, y0, y1, seed] of [['#4a3484', 0.1, 1.1, 3], ['#2e2464', -0.35, 0.7, 9]] as const) {
        b.sow(seed);
        for (let x = -HALF; x < HALF; ) {
          const [w, top] = [b.rnd(0.6, 1.4), b.rnd(y0, y1)];
          b.rect(x, LOW, w, top - LOW, tone, 'plaster');
          if (b.rnd() < 0.4) b.rect(x + w * 0.3, top, w * 0.4, 0.14, tone);
          if (b.rnd() < 0.35) b.rect(x + w * 0.5, top, P, b.rnd(0.2, 0.5), tone, 'flat');
          for (let wy = top - 6 * P; wy > -1.8; wy -= 5 * P) for (let wx = x + 3 * P; wx < x + w - 3 * P; wx += 4 * P) if (b.rnd() < 0.24) b.shine(() => b.rect(wx, wy, 2 * P, 2 * P, b.pick(['#ffc27a', '#ff8ab0', '#8ae8f0', '#c88af0']), 'flat'), 'window');
          x += w;
        }
      }
    },
    mid: (b) => {
      b.sow(77);
      const walls = ['#5a3a6a', '#3c4478', '#6a3c58', '#34507a', '#54407c'];
      let x = -HALF - 0.4;
      for (let i = 0; x < HALF; i++) {
        const w = [2.7, 2.1, 3.2, 2.4, 2.9][i % 5]!;
        const top = [0.35, -0.25, 0.62, 0.05, -0.4, 0.5, 0.2][i % 7]! - (Math.abs(x + w / 2) < 3 ? 0.35 : 0);
        const wall = walls[i % walls.length]!;
        b.thing(() => {
          b.rect(x, LOW, w, top - LOW, wall, i % 2 ? 'plaster' : 'brick');
          b.rect(x - 0.06, top - 0.04, w + 0.12, 0.12, '#8a78b0');
          for (const j of rows(Math.floor(w / 0.24))) b.rect(x + 0.08 + j * 0.24, top - 0.13, 0.1, 0.09, '#8a78b0');
        });
        const n = Math.floor((w - 0.3) / 0.62);
        panes(b, x + (w - n * 0.62 + 0.26) / 2, -1.45, n, Math.max(1, Math.floor((top + 1.15) / 0.62)), 0.36, 0.4, 0.62, 0.62, 0.55, ['#ffb45a', '#ff9a70', '#7ad8e8'], '#201c48', '#1c1638', '255,170,90');
        // What people hang out of their walls.
        if (i % 2) b.thing(() => {
          b.rect(x + 0.3, top - 0.62, 0.42, 0.28, '#a8a4c4', 'metal');
          b.disc(x + 0.51, top - 0.48, 0.1, '#3a3458', 0.1, 0, 'flat');
        });
        b.line([[x + w - 0.16, top - 0.1], [x + w - 0.16, LOW]], 2 * P, '#6a5a8a', false, 'metal');
        if (i % 3 === 0) {
          // A tank on the roof.
          b.thing(() => {
            for (const d of [-0.28, 0.24]) b.rect(x + w / 2 + d, top + 0.06, P * 1.5, 0.3, '#3a2c50', 'flat');
            b.rect(x + w / 2 - 0.36, top + 0.34, 0.72, 0.56, '#8a5a5a', 'planks');
            b.poly([[x + w / 2 - 0.44, top + 0.88], [x + w / 2 + 0.44, top + 0.88], [x + w / 2, top + 1.16]], '#6a4460');
            for (const y of [0.44, 0.74]) b.rect(x + w / 2 - 0.36, top + y, 0.72, P, '#3a2c50', 'flat');
          });
        } else if (i % 3 === 1) {
          b.line([[x + w * 0.4, top], [x + w * 0.4, top + 0.85]], P, '#a8a0d0');
          for (const k of rows(4)) b.line([[x + w * 0.4 - 0.2 + k * 0.03, top + 0.44 + k * 0.1], [x + w * 0.4 + 0.2 - k * 0.03, top + 0.44 + k * 0.1]], P, '#a8a0d0');
          b.shine(() => b.rect(x + w * 0.4 - P, top + 0.86, 2 * P, 2 * P, '#ff4a5a', 'flat'), 'twinkle');
          b.glow(x + w * 0.4, top + 0.88, 0.5, '255,70,90', 0.8);
        }
        x += w + 0.04;
      }
      // Signs: they colour the walls they hang on.
      const signs: [number, number, string, string][] = [[-13.1, -0.35, '#ff5fa8', '255,95,168'], [-9.2, -0.1, '#5af0e0', '90,240,224'], [-5.7, -0.45, '#ffc84a', '255,200,74'], [5.5, -0.3, '#ff5fa8', '255,95,168'], [9, -0.05, '#5af0e0', '90,240,224'], [12.7, -0.4, '#ffc84a', '255,200,74']];
      signs.forEach(([sx, y, tone, rgb], i) => {
        b.glow(sx, y, 2.1, rgb, 0.95);
        b.thing(() => {
          b.round(sx - 0.44, y - 0.5, 0.88, 1, 0.1, '#1a1236');
          b.shine(() => {
            for (const [w, h] of [[0.76, 0.88]] as const) {
              b.rect(sx - w / 2, y - h / 2, w, P, tone, 'flat');
              b.rect(sx - w / 2, y + h / 2 - P, w, P, tone, 'flat');
              b.rect(sx - w / 2, y - h / 2, P, h, tone, 'flat');
              b.rect(sx + w / 2 - P, y - h / 2, P, h, tone, 'flat');
            }
            if (i % 3 === 0) b.poly([[sx, y - 0.28], [sx + 0.27, y + 0.03], [sx + 0.24, y + 0.18], [sx + 0.12, y + 0.24], [sx, y + 0.13], [sx - 0.12, y + 0.24], [sx - 0.24, y + 0.18], [sx - 0.27, y + 0.03]], tone, 'flat');
            else if (i % 3 === 1) {
              b.poly([[sx, y + 0.32], [sx + 0.23, y], [sx, y - 0.32], [sx - 0.23, y]], tone, 'flat');
              b.poly([[sx, y + 0.17], [sx + 0.11, y], [sx, y - 0.17], [sx - 0.11, y]], '#1a1236', 'flat');
            } else {
              b.poly([[sx - 0.28, y - 0.02], [sx + 0.28, y - 0.02], [sx + 0.14, y - 0.26], [sx - 0.14, y - 0.26]], tone, 'flat');
              for (const k of [-0.15, 0, 0.15]) b.line([[sx + k, y + 0.06], [sx + k + 0.05, y + 0.16], [sx + k, y + 0.28]], P, '#ffffff');
            }
          }, 'neon');
        });
      });
    },
    near: (b) => {
      b.rect(-HALF, LOW, WIDE, 1.1, '#4a3a68', 'brick');
      b.thing(() => b.rect(-HALF, -1.52, WIDE, 0.14, '#8a7ab0', 'plaster'));
      const place = [-14.4, -11.8, -8.4, -5.2, 5, 8.2, 11.6, 14.3];
      place.forEach((x, i) => {
        if (i % 4 === 0) b.thing(() => {
          b.rect(x - 0.5, -1.4, 1, 0.62, '#8a88a8', 'metal');
          b.disc(x - 0.16, -1.09, 0.24, '#2a2444', 0.24, 0, 'flat');
          b.ring(x - 0.16, -1.09, 0.14, P, '#6a6488');
          b.line([[x - 0.32, -1.09], [x, -1.09]], P, '#6a6488');
          for (const k of rows(5)) b.rect(x + 0.18, -1.32 + k * 0.1, 0.24, P, '#4a4468', 'flat');
        });
        else if (i % 4 === 1) {
          b.thing(() => b.poly([[x - 0.3, -1.1], [x + 0.3, -1.1], [x + 0.22, -1.42], [x - 0.22, -1.42]], '#b05a48', 'plaster'));
          bush(b, x, -1.04, 0.8, 0.5, ['#2c6a5c', '#3c8a62'], () => {
            for (const _ of rows(6)) b.rect(x + b.rnd(-0.36, 0.36), -0.95 + b.rnd(0, 0.32), 2 * P, 2 * P, '#ff8ab0', 'flat');
          });
        } else if (i % 4 === 2) b.thing(() => {
          b.rect(x - 0.14, -1.4, 0.28, 0.5, '#6a6488', 'metal');
          b.rect(x - 0.22, -0.92, 0.44, 0.12, '#8a88a8', 'metal');
          b.poly([[x - 0.3, -0.7], [x + 0.3, -0.7], [x + 0.2, -0.56], [x - 0.2, -0.56]], '#8a88a8', 'metal');
          for (const d of [-1, 1]) b.rect(x + d * 0.14 - P, -0.8, P, 0.1, '#6a6488', 'flat');
        });
        else b.thing(() => {
          b.rect(x - 0.36, -1.4, 0.72, 0.34, '#a8643c', 'planks');
          b.rect(x - 0.2, -1.08, 0.34, 0.3, '#c8844c', 'planks');
        });
      });
      const wire = (k: number): number => -0.36 - 0.26 * Math.sin((((k % 4) + 4) % 4) * (Math.PI / 4));
      b.line(rows(129).map((k): Point => [-HALF + k * 0.25, wire(-HALF + k * 0.25)]), P, '#1c1638');
      b.across(0.75, (x, i) => {
        b.shine(() => b.rect(x - P, wire(x) - 4 * P, 3 * P, 3 * P, ['#ffd27a', '#ff8ab0', '#8ae8f0'][i % 3]!, 'flat'), 'twinkle');
        b.glow(x, wire(x) - 0.1, 0.55, '255,190,130', 0.5);
      });
    },
  },

  /** A quiet club: panelling, books, portraits of cards, a fire. */
  club: {
    dusk: [0.5, 0.56, 0.62],
    air: 0.05,
    far: (b) => {
      b.rect(-HALF, LOW, WIDE, TALL, '#2c6248', 'cloth');
      b.across(0.6, (x, i) => rows(9).forEach((k) => b.poly([[x, -0.7 + k * 0.42 + (i % 2) * 0.21], [x + 0.07, -0.62 + k * 0.42 + (i % 2) * 0.21], [x, -0.54 + k * 0.42 + (i % 2) * 0.21], [x - 0.07, -0.62 + k * 0.42 + (i % 2) * 0.21]], '#4a8862', 'flat')));
      b.rect(-HALF, LOW, WIDE, 1.62, '#6a3e26', 'planks');
      b.across(1.35, (x) => {
        b.round(x + 0.12, -2.45, 1.11, 1.28, 0.04, '#4a2818');
        b.round(x + 0.2, -2.37, 0.95, 1.12, 0.04, '#7a4a2c', 'wood');
      });
      b.rect(-HALF, -1.02, WIDE, 0.1, '#d0a050', 'metal');
      for (const x of [-5.7, 3.7, 10]) {
        b.thing(() => b.arch(x - 0.14, -0.86, 1.88, 2.96, '#7a4a2c', 'wood'));
        b.arch(x, -0.76, 1.6, 2.72, b.fade(1.9, -0.8, '#0c1838', '#203c74', '#4a6a9c', '#c88a72'), 'flat');
        for (const _ of rows(16)) b.shine(() => b.rect(x + b.rnd(0.1, 1.5), b.rnd(0.3, 1.6), P, P, '#fff6da', 'flat'), 'twinkle');
        b.shine(() => b.disc(x + 1.12, 0.9, 0.18, '#fff2c8', 0.18, 0, 'flat'));
        b.poly([[x + 0.05, -0.76], [x + 0.3, -0.3], [x + 0.55, -0.5], [x + 0.9, -0.12], [x + 1.25, -0.44], [x + 1.55, -0.76]], '#1c3058', 'rock');
        b.rect(x + 0.77, -0.76, 2 * P, 2.7, '#7a4a2c');
        for (const y of [0, 0.8]) b.rect(x, y, 1.6, 2 * P, '#7a4a2c');
        for (const d of [0, 1]) b.live('sway', () => b.thing(() => b.poly(d ? [[x + 2, 2.3], [x + 1.02, 2.3], [x + 1.42, 0.9], [x + 1.72, 0.3], [x + 1.56, -0.9], [x + 2, -0.9]] : [[x - 0.4, 2.3], [x + 0.58, 2.3], [x + 0.18, 0.9], [x - 0.12, 0.3], [x + 0.04, -0.9], [x - 0.4, -0.9]], '#a02c3c', 'cloth')), 'top', 0.5);
        for (const d of [-0.12, 1.72]) b.rect(x + d - 0.18, 0.26, 0.36, 2 * P, '#e0b050', 'metal');
      }
    },
    mid: (b) => {
      b.sow(5);
      const tones = ['#a83a30', '#2c6490', '#3c7a4c', '#c8902c', '#6a3a62', '#d8c8a0', '#5a4438', '#8a5a2c'];
      for (const x of [-14.6, -9.4, 6.6, 12.2]) {
        b.thing(() => {
          b.rect(x - 0.12, -1.5, 2.84, 3.4, '#6a3c20', 'wood');
          b.rect(x, -1.4, 2.6, 3.1, '#24120c', 'flat');
          for (const k of rows(6)) {
            const y = -1.32 + k * 0.52;
            if (k === 3) {
              bottle(b, x + 0.4, y, 0.36, '#4a8a6a');
              b.disc(x + 0.95, y + 0.16, 0.16, '#5a8ab8', 0.16);
              b.rect(x + 0.9, y, 0.1, 0.05, '#d0a050');
              books(b, x + 1.3, y, 1.24, 0.42, tones);
            } else books(b, x + 0.04, y, 2.54, 0.42, tones);
            b.rect(x, y - 2 * P, 2.6, 2 * P, '#8a5430', 'wood');
          }
          b.rect(x - 0.2, 1.72, 3, 0.18, '#8a5430', 'wood');
        });
      }
      // The fireplace.
      b.thing(() => {
        b.rect(-1.85, LOW, 3.7, 2.62, '#b8a48c', 'stone');
        b.rect(-2.05, 0, 4.1, 0.2, '#e0d0b0', 'plaster');
        for (const d of [-1, 1]) b.rect(d * 1.45 - 0.2, LOW, 0.4, 2.62, '#d0bc9c', 'plaster');
      });
      b.arch(-1.05, LOW, 2.1, 2.45, '#2c1410', 'brick');
      for (const [x, y, t] of [[-0.6, -1.12, 0.1], [-0.2, -1.04, -0.1], [0.24, -1.1, 0.12]] as const) b.line([[x - 0.3, y], [x + 0.4, y + t]], 0.16, '#5a3018', false, 'wood');
      fire(b, 0, -1.08, 1.4, 0.95);
      b.glow(0, -0.8, 4.2, '255,140,50', 1.15);
      for (const [x, h] of [[-1.6, 0.36], [-1.3, 0.48], [1.36, 0.42]] as const) {
        b.rect(x - P, 0.2, 2.5 * P, h * 0.7, '#f0e4c8');
        b.shine(() => b.poly([[x - P, 0.2 + h * 0.72], [x + 0.5 * P, 0.2 + h * 1.1], [x + 2 * P, 0.2 + h * 0.72]], '#ffd05a', 'flat'), 'fire');
        b.glow(x, 0.2 + h, 0.9, '255,190,90', 0.7);
      }
      const frames: [number, number, number, number][] = [[0, 1.02, 1.2, 0], [-3.1, 0.3, 0.86, 1], [2.7, 0.3, 0.86, 2], [-6.6, 0.4, 0.86, 3], [6, 0.4, 0.86, 0]];
      for (const [x, y, h, i] of frames) {
        b.thing(() => b.rect(x - h * 0.5, y - h * 0.66, h, h * 1.32, '#d0a048', 'metal'));
        b.rect(x - h * 0.4, y - h * 0.56, h * 0.8, h * 1.12, '#2a1a14', 'flat');
        sign(b, x, y, h * 0.96, i);
      }
      for (const x of [-11.9, -7.4, -4.1, 5.2, 9.7]) {
        b.rect(x - P, -0.12, 2 * P, 0.4, '#d0a050', 'metal');
        b.shine(() => b.poly([[x - 0.22, 0.26], [x + 0.22, 0.26], [x + 0.13, 0.6], [x - 0.13, 0.6]], '#ffe2a0', 'cloth'));
        b.glow(x, 0.36, 2.1, '255,196,110', 0.95);
      }
    },
    near: (b) => {
      const seat = (x: number, w: number, tone: string): void => b.thing(() => {
        b.round(x - w / 2, LOW - 0.2, w, 1.5, 0.28, tone, 'cloth');
        for (const d of [-1, 1]) b.round(x + d * (w / 2 - 0.06) - 0.2, LOW - 0.2, 0.4, 1.08, 0.18, tone, 'cloth');
        for (let k = 0.45; k < w - 0.35; k += 0.4) for (const j of [0, 1]) b.rect(x - w / 2 + k + j * 0.2, -1.62 - j * 0.26, 2 * P, 2 * P, '#f0c868', 'flat');
        b.rect(x - w / 2 + 0.26, -1.38, w - 0.52, P, '#f0c868', 'flat');
      });
      b.rect(-HALF, LOW, WIDE, 0.6, '#2c1810', 'planks');
      [-14.2, -9.5, -4.9, 4.9, 9.4, 14].forEach((x, i) => seat(x, i % 2 ? 2.8 : 1.8, i % 2 ? '#8a2434' : '#8a5a34'));
      b.sow(8);
      for (const x of [-11.9, -7, 7, 11.8]) {
        b.live('sway', () => b.thing(() => {
          for (const k of rows(13)) {
            const a = 0.3 + (k / 12) * 2.54;
            b.line([[x, -1.55], [x + Math.cos(a) * 0.36, -1.2 + Math.sin(a) * 0.4], [x + Math.cos(a) * 0.92, -1.3 + Math.sin(a) * 0.66]], 0.09, k % 2 ? '#2c7a4c' : '#48a064', true, 'leaves');
          }
          b.poly([[x - 0.32, -1.56], [x + 0.32, -1.56], [x + 0.22, LOW], [x - 0.22, LOW]], '#c89048', 'metal');
        }), 'foot', 0.6);
      }
      b.thing(() => {
        b.rect(-1.8, LOW, 3.6, 1.28, '#7a4626', 'planks');
        b.rect(-1.95, -1.38, 3.9, 0.12, '#a8683a', 'wood');
      });
      b.thing(() => ([[-1.45, 0.52, '#3a8a5c'], [-1.16, 0.62, '#a85a2c'], [-0.88, 0.48, '#d0a850'], [0.9, 0.58, '#7a3040'], [1.2, 0.48, '#4a7098'], [1.48, 0.6, '#b8702c']] as const).forEach(([x, h, tone]) => bottle(b, x, -1.26, h, tone)));
    },
  },

  /** Snow, firs, a warm hut and the northern lights. */
  frost: {
    dusk: [0.92, 0.78, 0.92],
    air: 0.12,
    far: (b) => {
      b.rect(-HALF, LOW, WIDE, TALL, b.fade(HIGH, -1.2, '#081434', '#12285c', '#24508c', '#5088b8', '#a8cce0'), 'flat');
      for (const i of rows(130)) b.shine(() => b.rect(b.rnd(-HALF, HALF), b.rnd(0.4, HIGH), P, P, i % 4 ? '#a8c8f0' : '#ffffff', 'flat'), 'twinkle');
      // The lights: curtains of dithered colour.
      b.shine(() => {
        for (const [j, [hot, cold]] of ([['90,255,180', '40,180,170'], ['120,220,255', '60,120,220'], ['200,130,255', '110,70,200']] as const).entries()) {
          for (let x = -HALF; x < HALF; x += 2 * P) {
            const y = 0.55 + j * 0.42 + Math.sin(x * 0.42 + j * 2) * 0.38 + Math.sin(x * 1.13 + j) * 0.14;
            const h = 0.62 + 0.42 * Math.sin(x * 0.9 + j * 3) * Math.sin(x * 3.1);
            b.rect(x, y, 2 * P, h, b.fade(y, y + h, `rgba(${hot},.75)`, `rgba(${cold},.35)`, `rgba(${cold},0)`), 'flat');
          }
        }
      }, 'aurora');
      const peaks: Point[] = [[-16.6, -0.1], [-14.2, 1], [-11.6, 0.1], [-9, 1.25], [-6.6, 0.2], [-4.2, 0.95], [-1.4, 0], [1.4, 0.85], [4, 0.15], [6.6, 1.3], [9.4, 0.2], [12, 1.05], [14.4, 0.15], [16.8, 0.9]];
      const range = (dy: number, tone: string, snow: string, dx: number): void => {
        for (const [i, [px, py]] of peaks.entries()) {
          if (i % 2 === 0) continue;
          const [x, top] = [px + dx, py + dy];
          const w = 2.9;
          b.poly([[x - w, -1.6], [x - w * 0.52, top - 1.2], [x - w * 0.3, top - 0.72], [x, top], [x + w * 0.24, top - 0.5], [x + w * 0.5, top - 1.02], [x + w, -1.6]], tone, 'rock');
          // Snow lies on the side the moon sees.
          b.poly([[x, top], [x - w * 0.3, top - 0.72], [x - w * 0.34, top - 1], [x - w * 0.2, top - 0.86], [x - w * 0.12, top - 1.12], [x - w * 0.03, top - 0.66], [x + w * 0.08, top - 0.9], [x + w * 0.1, top - 0.42], [x + w * 0.2, top - 0.6], [x + w * 0.16, top - 0.32]], snow, 'snow');
        }
      };
      range(0, '#5a84b0', '#dcecfa', 0);
      range(-0.55, '#3c6490', '#c4dcf0', 2.4);
      b.sow(3).ridge(-1.35, 0.14, 0.5, '#a8c8e4', false, 'snow');
    },
    mid: (b) => {
      b.sow(11);
      for (const _ of rows(46)) pine(b, b.rnd(-HALF, HALF), -1.55 + b.rnd(-0.08, 0.08), b.rnd(0.6, 1), '#1c4a5c', '#c8dcee');
      for (const [x, k] of [[-6.4, 1.12], [7.5, 1], [-13, 0.92]] as const) {
        b.thing(() => {
          b.rect(x + 0.5 * k, -0.4, 0.26 * k, 0.86 * k, '#9a7a6a', 'brick');
          b.rect(x + 0.46 * k, 0.44 * k, 0.34 * k, 0.07, '#f4faff', 'snow');
          b.rect(x - 1 * k, -1.75, 2 * k, 1 * k, '#8a5030', 'planks');
          for (const j of rows(5)) b.rect(x - 1 * k, -1.75 + j * 0.2 * k, 2 * k, P, '#4a2418', 'flat');
          b.poly([[x - 1.28 * k, -0.84 * k - 0.02], [x, 0.18 * k - 0.02], [x + 1.28 * k, -0.84 * k - 0.02], [x + 1.02 * k, -0.86 * k - 0.02], [x, -0.12 * k], [x - 1.02 * k, -0.86 * k - 0.02]], '#5a3424', 'wood');
          b.poly([[x - 1.34 * k, -0.76 * k], [x, 0.32 * k], [x + 1.34 * k, -0.76 * k], [x + 1.2 * k, -0.82 * k], [x + 0.6 * k, -0.4 * k], [x + 0.2 * k, -0.06 * k], [x, 0.08 * k], [x - 0.5 * k, -0.3 * k], [x - 1.2 * k, -0.82 * k]], '#f4faff', 'snow');
        });
        b.rect(x - 0.16 * k, -1.75, 0.36 * k, 0.62 * k, '#5a2c1c', 'planks');
        for (const d of [-0.74, 0.42]) {
          b.rect(x + d * k - P, -1.42 - P, 0.36 * k + 2 * P, 0.36 * k + 2 * P, '#f0e0c8', 'flat');
          b.shine(() => b.rect(x + d * k, -1.42, 0.36 * k, 0.36 * k, '#ffc860', 'flat'));
          b.rect(x + (d + 0.17) * k, -1.42, P, 0.36 * k, '#f0e0c8', 'flat');
          b.rect(x + d * k, -1.42 + 0.17 * k, 0.36 * k, P, '#f0e0c8', 'flat');
          b.glow(x + (d + 0.18) * k, -1.3, 1.4, '255,190,90', 0.9);
        }
        b.live('sway', () => rows(5).forEach((j) => b.disc(x + 0.62 * k + j * 0.14, 0.62 * k + j * 0.2, 0.09 + j * 0.04, `rgba(220,232,246,${0.7 - j * 0.12})`, 0.07 + j * 0.03, 0, 'flat')));
      }
      b.sow(8).ridge(-1.62, 0.12, 0.7, '#dcebf8', false, 'snow');
    },
    near: (b) => {
      b.sow(12).ridge(-1.62, 0.12, 0.9, '#f0f8ff', false, 'snow');
      b.rect(-HALF, LOW, WIDE, 0.6, 'rgba(120,160,210,.5)', 'flat');
      [-14.6, -10.6, -7.9, 7.6, 11, 14.4].forEach((x, i) => {
        pine(b, x, -1.72, 1.72 + (i % 3) * 0.2, '#1c5a54', '#f4faff');
        if (i % 2) for (const k of rows(9)) {
          const [at, y] = [x + Math.sin(k * 2.4) * (0.46 - k * 0.042), -1.42 + k * 0.15];
          b.shine(() => b.rect(at, y, 2 * P, 2 * P, suit(k).light, 'flat'), 'twinkle');
          b.glow(at, y, 0.36, '255,220,160', 0.7);
        }
      });
      for (const x of [-12.5, -5.4, 5.5, 12.8]) {
        b.thing(() => {
          b.rect(x - 0.05, -1.7, 0.1, 1.05, '#5a3420', 'wood');
          b.rect(x - 0.05, -0.68, 0.46, 0.08, '#5a3420', 'wood');
          b.rect(x - 0.08, -0.6, 0.52, 0.08, '#f4faff', 'snow');
          b.rect(x + 0.2, -1.06, 0.26, 0.3, '#3a2820');
          b.shine(() => b.rect(x + 0.2 + P, -1.06 + P, 0.26 - 2 * P, 0.3 - 2 * P, '#ffd070', 'flat'));
          b.rect(x + 0.16, -0.78, 0.34, 0.05, '#f4faff', 'snow');
        });
        b.glow(x + 0.33, -0.92, 1.7, '255,186,90', 1);
      }
      // A fence, half snowed in.
      b.thing(() => {
        for (const from of [-10, 8.6]) for (const k of rows(7)) {
          b.rect(from + k * 0.36, -1.72, 0.13, 0.5, '#7a4c30', 'wood');
          b.rect(from + k * 0.36, -1.24, 0.13, 0.06, '#f4faff', 'snow');
        }
      });
    },
  },

  /** A sunken town with corals in front of it. */
  reef: {
    dusk: [0.9, 0.72, 0.85],
    air: 0.22,
    swell: 1,
    beams: 4,
    far: (b) => {
      b.rect(-HALF, LOW, WIDE, TALL, b.fade(HIGH, -1.8, '#8af0e0', '#3cc4c4', '#1c8ca0', '#0e5a7c', '#0a3458'), 'flat');
      for (const _ of rows(14)) {
        const x = b.rnd(-HALF, HALF);
        const w = b.rnd(0.3, 0.8);
        b.poly([[x, HIGH], [x + w, HIGH], [x + w + 2.1, -1], [x + 1.4, -1]], b.fade(HIGH, -1, 'rgba(210,255,240,.4)', 'rgba(150,240,230,0)'), 'flat');
      }
      b.sow(4).ridge(-0.7, 0.5, 0.4, '#1a7488');
      // Towers of the old town, far off.
      for (const x of [-10.2, -4.4, 1.2, 9.2, 14]) {
        const h = 1.5 + ((x * 7) % 1.1);
        b.rect(x - 0.3, -1.7, 0.6, h, '#1c7a90', 'stone');
        b.disc(x, -1.7 + h, 0.3, '#1c7a90', 0.34);
        b.rect(x - P, -1.4 + h, 2 * P, 0.24, '#2c94a4', 'flat');
        b.arch(x - 0.08, -1.2 + h * 0.4, 0.16, 0.3, '#0e5068', 'flat');
      }
      b.sow(6).ridge(-1.25, 0.26, 0.6, '#125a74');
    },
    mid: (b) => {
      const stone = '#4aa098';
      for (const x of [-12.8, 3.4]) {
        b.thing(() => {
          for (const k of rows(6)) {
            const broken = k === 3;
            const px = x + 0.3 + k * 0.94;
            b.rect(px - 0.2, -1.8, 0.4, broken ? 0.95 : 1.95, stone, 'stone');
            for (const j of [-0.1, 0.02, 0.12]) b.rect(px + j, -1.7, P, broken ? 0.75 : 1.75, '#2c7078', 'flat');
            b.rect(px - 0.3, -1.86, 0.6, 0.12, stone, 'plaster');
            if (!broken) b.rect(px - 0.3, 0.06, 0.6, 0.14, stone, 'plaster');
          }
          b.rect(x - 0.2, 0.18, 5.7, 0.2, stone, 'stone');
          b.poly([[x - 0.3, 0.38], [x + 2.65, 1.2], [x + 5.6, 0.38]], stone, 'stone');
          b.poly([[x + 0.6, 0.46], [x + 2.65, 1.02], [x + 4.7, 0.46]], '#2c7078', 'plaster');
          b.disc(x + 2.65, 0.66, 0.22, '#f0c868', 0.22, 0, 'metal');
          b.poly([[x + 2.65, 0.8], [x + 2.74, 0.66], [x + 2.65, 0.52], [x + 2.56, 0.66]], '#a87434', 'flat');
        });
        b.thing(() => bush(b, x + 1.1, 0.34, 0.9, 0.24, ['#2c8a5c', '#48b070']));
        for (const k of rows(5)) b.live('sway', () => b.line([[x + 0.8 + k * 0.17, 0.3], [x + 0.76 + k * 0.17, 0.3 - 0.2 - (k % 3) * 0.18]], P * 1.4, '#48b070'), 'top', 0.7);
      }
      // A ship that never arrived.
      b.thing(() => {
        b.line([[-3.1, -1], [-2.7, 1.05]], 0.1, '#6a5040', false, 'wood');
        b.line([[-3.6, 0.32], [-2.2, 0.56]], 0.07, '#6a5040');
        b.live('sway', () => b.poly([[-3.4, 0.32], [-2.3, 0.52], [-2.1, -0.24], [-2.5, -0.1], [-2.8, -0.42], [-3.2, -0.3]], '#a8c0a8', 'cloth'), 'top');
        b.poly([[-5, -1.7], [-1.2, -1.75], [-0.5, -0.62], [-0.9, -0.66], [-1.2, -0.92], [-4.6, -0.98], [-5.3, -0.7]], '#6a4a3c', 'planks');
        b.line([[-5.1, -1.04], [-0.8, -0.92]], 2 * P, '#a87a4c');
      });
      for (const k of rows(5)) {
        b.disc(-4.4 + k * 0.72, -1.28 + k * 0.03, 0.1, '#c89a54', 0.1, 0, 'metal');
        b.disc(-4.4 + k * 0.72, -1.28 + k * 0.03, 0.06, '#0a2c40', 0.06, 0, 'flat');
      }
      b.sow(9);
      for (const i of rows(40)) {
        const [x, h] = [b.rnd(-HALF, HALF), b.rnd(0.7, 1.9)];
        b.live('sway', () => {
          b.line(rows(8).map((k): Point => [x + Math.sin(k * 1.1 + i) * 0.12, -1.8 + (k / 7) * h]), 0.1, i % 2 ? '#1c7a58' : '#2c9a68', true, 'leaves');
          for (const k of rows(5)) b.poly([[x, -1.6 + k * h * 0.17], [x + (k % 2 ? 0.17 : -0.17), -1.5 + k * h * 0.17], [x, -1.5 + k * h * 0.17]], '#3cb078', 'flat');
        });
      }
      for (const _ of rows(50)) b.shine(() => b.ring(b.rnd(-HALF, HALF), b.rnd(-1.4, HIGH), b.rnd(0.04, 0.09), P, '#a4dcd8'), 'twinkle');
      b.sow(2).ridge(-1.72, 0.14, 0.7, '#2c6a78');
    },
    near: (b) => {
      b.sow(9).ridge(-1.78, 0.17, 0.8, '#4a7c80');
      const branch = (x: number, y: number, a: number, l: number, w: number, hue: string, n: number): void => {
        const [ex, ey] = [x + Math.cos(a) * l, y + Math.sin(a) * l];
        b.line([[x, y], [ex, ey]], w, hue, false, 'smooth');
        if (!n) return b.rect(ex - P, ey, 2 * P, 2 * P, '#ffe8d8', 'flat');
        for (const d of [-0.5, 0.08, 0.62]) branch(ex, ey, a + d + b.rnd(-0.12, 0.12), l * 0.7, w * 0.74, hue, n - 1);
      };
      b.sow(31);
      [-14.8, -12.5, -10.2, -7.9, -5.4, -3.1, 2.8, 5.1, 7.4, 9.8, 12.1, 14.6].forEach((x, i) => {
        const y = -1.95;
        if (i % 4 === 0) b.live('sway', () => b.thing(() => branch(x, y, Math.PI / 2, 0.44, 0.17, i % 8 ? '#f0584c' : '#ff9a3c', 3)), 'foot', 0.4);
        else if (i % 4 === 1) b.thing(() => {
          for (const k of rows(6)) {
            const [dx, h] = [(k - 2.5) * 0.2, 0.44 + Math.abs(Math.sin(k * 2.2)) * 0.56];
            b.round(x + dx - 0.1, y, 0.2, h, 0.1, k % 2 ? '#a04cc0' : '#d070d8', 'plaster');
            b.disc(x + dx, y + h - 0.06, 0.06, '#3c1450', 0.035, 0, 'flat');
          }
        });
        else if (i % 4 === 2) b.live('sway', () => b.thing(() => {
          for (const k of rows(15)) b.line([[x, y], [x + Math.cos(0.3 + k * 0.181) * 0.84, y + 0.15 + Math.sin(0.3 + k * 0.181) * 1.04]], P * 1.2, '#f0b040');
          for (const r of [0.3, 0.52, 0.74]) b.line(rows(13).map((k): Point => [x + Math.cos(0.3 + k * 0.211) * r, y + 0.15 + Math.sin(0.3 + k * 0.211) * r * 1.24]), P, '#ffd878');
        }), 'foot', 0.7);
        else b.thing(() => {
          b.disc(x, y + 0.22, 0.6, '#e04880', 0.46, 0, 'plaster');
          for (const k of rows(6)) b.line(rows(9).map((j): Point => [x - 0.52 + j * 0.13, y + 0.02 + k * 0.12 + Math.sin(j * 1.6 + k) * 0.05]), P, '#ff9ac0');
        });
      });
      for (const i of rows(44)) {
        const [x, h] = [b.rnd(-HALF, HALF), b.rnd(0.25, 0.62)];
        b.live('sway', () => b.line([[x, -1.95], [x + b.rnd(-0.12, 0.12), -1.95 + h * 0.6], [x + b.rnd(-0.2, 0.2), -1.95 + h]], P * 1.8, ['#3cd0a0', '#24a07c', '#90e060'][i % 3]!, true));
      }
      b.thing(() => {
        for (const [x, tone] of [[-9, '#ff8a4c'], [6.3, '#ffc84a'], [13.3, '#ff6a7c']] as const) b.poly(rows(10).map((k): Point => [x + Math.cos((k / 10) * TAU + 0.3) * (k % 2 ? 0.11 : 0.26), -1.78 + Math.sin((k / 10) * TAU + 0.3) * (k % 2 ? 0.08 : 0.2)]), tone, 'plaster');
      });
    },
  },

  /** A works hall at night: furnaces, wheels, pipes. */
  foundry: {
    dusk: [0.6, 0.55, 0.6],
    air: 0.12,
    far: (b) => {
      b.rect(-HALF, LOW, WIDE, TALL, '#6a3626', 'brick');
      b.across(4, (x) => {
        b.arch(x + 0.42, -0.45, 3.16, 2.9, '#8a5a44', 'stone');
        b.shine(() => b.arch(x + 0.6, -0.35, 2.8, 2.62, b.fade(2.3, -0.4, '#5a1c14', '#b8441c', '#f08a34', '#ffd07a'), 'flat'));
        // Chimneys of the works outside.
        for (const [d, h] of [[0.9, 1], [1.5, 1.5], [2.5, 0.8]] as const) {
          b.rect(x + d, -0.35, 0.26, h, '#6a2418', 'brick');
          cloud(b, x + d + 0.3, -0.2 + h, 0.9, 'rgba(110,40,30,.7)');
        }
        b.rect(x + 0.6, -0.35, 2.8, 0.36, '#4a1a14', 'flat');
        for (const k of rows(7)) b.rect(x + 0.6 + k * 0.46, -0.35, 2 * P, 2.7, '#2c1410', 'flat');
        for (const k of rows(6)) b.rect(x + 0.6, -0.35 + k * 0.46, 2.8, P, '#2c1410', 'flat');
        b.glow(x + 2, 0, 2.4, '255,130,50', 0.5);
      });
    },
    mid: (b) => {
      b.across(4, (x) => b.thing(() => {
        b.rect(x - 0.22, LOW, 0.44, TALL, '#5a4038', 'metal');
        b.rect(x - 0.32, LOW, 0.1, TALL, '#7a5848', 'metal');
        b.rect(x + 0.22, LOW, 0.1, TALL, '#4a3430', 'metal');
        for (const k of rows(13)) for (const d of [-0.12, 0.1]) b.rect(x + d, -2.3 + k * 0.42, 2 * P, 2 * P, '#a87a5c', 'flat');
      }));
      for (const [y, r, tone] of [[1.42, 0.16, '#9a5a3c'], [1.02, 0.1, '#7a6a60'], [-1.28, 0.14, '#6a4a40']] as const) {
        b.thing(() => b.rect(-HALF, y - r, WIDE, r * 2, tone, 'metal'));
        b.across(2, (x) => b.thing(() => b.rect(x + 0.9, y - r * 1.4, 0.2, r * 2.8, tone, 'metal')));
      }
      const wheels: [number, number, number, number][] = [[-13.6, 0.1, 1.02, 14], [-12.15, -0.92, 0.68, 10], [-4.5, 0.05, 0.96, 13], [-3.1, -0.85, 0.64, 9], [5.3, -0.65, 0.84, 11], [6.7, 0.25, 0.74, 10], [12.9, -0.25, 1.08, 15]];
      // Neighbours run against each other, and the one with fewer teeth is faster.
      wheels.forEach(([x, y, r, n], i) => b.turn(x, y, r, ((i % 2 ? -1 : 1) * 3.4) / n, () => gear(b, x, y, r, n, n % 2 ? '#c87a3c' : '#8a7a74', '#2c1814')));
      for (const x of [-8, 1.4, 9.5]) {
        for (const k of rows(15)) b.ring(x, HIGH - 0.1 - k * 0.15, 0.06, P, '#8a7a74');
        b.thing(() => {
          b.poly([[x - 0.8, 0.72], [x + 0.8, 0.72], [x + 0.6, -0.2], [x - 0.6, -0.2]], '#6a5048', 'metal');
          b.rect(x - 0.9, 0.62, 1.8, 0.16, '#9a7a6a', 'metal');
          for (const k of rows(6)) b.rect(x - 0.72 + k * 0.28, 0.67, 2 * P, 2 * P, '#d0a88c', 'flat');
        });
        b.shine(() => {
          b.rect(x - 0.66, 0.78, 1.32, 0.06, '#ffd060', 'flat');
          b.rect(x + 0.62, -1.9, 0.2, 2.6, b.fade(0.7, -1.9, '#fff4c0', '#ffc048', '#ff7a24'), 'flat');
          b.rect(x + 0.68, -1.9, 2 * P, 2.6, '#fff8dc', 'flat');
          for (const _ of rows(26)) b.rect(x + 0.72 + b.rnd(-0.9, 0.9), -1.9 + b.rnd(0, 1.1), P, P, b.pick(['#fff0b0', '#ffb040']), 'flat');
        }, 'flow');
        b.glow(x + 0.7, -0.2, 2, '255,150,60', 0.9);
        b.glow(x + 0.7, -1.8, 2.6, '255,140,50', 1.2);
        // The mould it runs into.
        b.thing(() => b.poly([[x + 0.1, -1.7], [x + 1.4, -1.7], [x + 1.25, LOW], [x + 0.25, LOW]], '#5a4038', 'metal'));
        b.shine(() => b.rect(x + 0.2, -1.74, 1.1, 0.07, '#ffd060', 'flat'), 'flow');
      }
    },
    near: (b) => {
      b.rect(-HALF, LOW, WIDE, 0.92, '#5a4640', 'metal');
      b.across(0.9, (x) => {
        b.rect(x, LOW, P, 0.9, '#2c1c18', 'flat');
        for (const [dx, dy] of [[0.1, -1.98], [0.78, -1.98], [0.1, -2.46], [0.78, -2.46]] as const) b.rect(x + dx, dy, 2 * P, 2 * P, '#a08070', 'flat');
      });
      b.rect(-HALF, -1.86, WIDE, 0.22, '#e8a82c', 'metal');
      b.across(0.5, (x) => b.poly([[x, -1.64], [x + 0.25, -1.64], [x + 0.03, -1.86], [x - 0.22, -1.86]], '#2a1c18', 'metal'));
      b.thing(() => {
        b.across(1.6, (x) => b.rect(x - 0.05, -1.64, 0.1, 0.66, '#9a6a4c', 'metal'));
        b.rect(-HALF, -1.02, WIDE, 0.1, '#c88a5c', 'metal');
        b.rect(-HALF, -1.36, WIDE, 0.06, '#8a5a40', 'metal');
      });
      [-13.4, -9, -5.2, 5, 8.8, 13].forEach((x, i) => b.thing(() => {
        if (i % 2) {
          b.ring(x, -1.16, 0.32, 0.09, '#d84030');
          for (const k of rows(3)) b.line([[x - Math.cos(k * 1.047) * 0.3, -1.16 - Math.sin(k * 1.047) * 0.3], [x + Math.cos(k * 1.047) * 0.3, -1.16 + Math.sin(k * 1.047) * 0.3]], 1.4 * P, '#d84030');
          b.disc(x, -1.16, 0.08, '#ffb090');
        } else {
          b.rect(x - 0.1, -1.64, 0.2, 0.5, '#9a6a4c', 'metal');
          b.disc(x, -0.96, 0.33, '#c89058', 0.33, 0, 'metal');
          b.disc(x, -0.96, 0.25, '#f4e8cc', 0.25, 0, 'flat');
          for (const k of rows(7)) b.rect(x + Math.cos(0.2 + k * 0.46) * 0.18 - P / 2, -0.98 + Math.sin(0.2 + k * 0.46) * 0.18, P, P, k > 4 ? '#3a2418' : '#d84030', 'flat');
          b.line([[x, -0.98], [x + 0.13, -0.86]], P, '#d84030');
        }
      }));
    },
  },

  /** Mountains at sundown, a red gate and a garden veranda. */
  sakura: {
    dusk: [0.92, 0.8, 0.7],
    air: 0.12,
    far: (b) => {
      b.rect(-HALF, LOW, WIDE, TALL, b.fade(HIGH, -0.9, '#2c1c54', '#5c2c70', '#a84878', '#f07c78', '#ffb888', '#ffe0a8'), 'flat');
      b.shine(() => {
        b.disc(-3.4, 0.3, 1.02, '#ffe6b0', 1.02, 0, 'flat');
        for (const [y, w] of [[0.02, 2.4], [-0.16, 2], [0.24, 1.2]] as const) b.rect(-3.4 - w / 2, y, w, P, '#ffb888', 'flat');
      });
      for (const [x, y, w] of [[-10.6, 0.95, 4.4], [-6.4, 0.6, 3], [2, 1, 5], [8.6, 0.7, 3.6], [13.6, 1.1, 3.8]] as const) {
        cloud(b, x, y, w, '#d0688c');
        cloud(b, x - 0.1, y + 0.07, w * 0.8, '#ffa8a0');
      }
      const hill = (x: number, top: number, w: number, body: string, cap: string): void => {
        b.poly([[x - w, -1.6], [x - w * 0.5, top - (top + 1.6) * 0.42], [x - w * 0.16, top - 0.06], [x + w * 0.12, top], [x + w * 0.46, top - (top + 1.6) * 0.4], [x + w, -1.6]], body, 'rock');
        b.poly([[x - w * 0.16, top - 0.06], [x + w * 0.12, top], [x + w * 0.27, top - 0.36], [x + w * 0.16, top - 0.28], [x + w * 0.06, top - 0.46], [x - w * 0.05, top - 0.28], [x - w * 0.17, top - 0.5], [x - w * 0.29, top - 0.38]], cap, 'snow');
      };
      hill(7.4, 1.35, 6.4, '#7a4480', '#ffd8d0');
      hill(-12.4, 0.75, 5, '#7a4480', '#ffc8c8');
      b.sow(37).ridge(-0.55, 0.42, 0.5, '#5c3470');
      for (const k of rows(7)) cloud(b, -14 + k * 4.7, -0.86, 4.6, 'rgba(255,196,184,.62)');
      b.sow(44).ridge(-1.05, 0.26, 0.7, '#46285c');
    },
    mid: (b) => {
      b.rect(-HALF, LOW, WIDE, 0.92, b.fade(-1.68, LOW, '#f09a90', '#b05a84', '#5c3470'), 'water');
      for (const _ of rows(46)) b.shine(() => b.rect(b.rnd(-HALF, HALF), b.rnd(-2.1, -1.72), b.rnd(0.2, 0.8), P, '#ffe0b8', 'flat'), 'twinkle');
      const pagoda = (x: number, y: number, k: number): void => b.thing(() => {
        for (const j of rows(5)) {
          const w = (1.1 - j * 0.15) * k;
          const at = y + j * 0.54 * k;
          b.rect(x - w * 0.55, at, w * 1.1, 0.36 * k, '#b0343c', 'planks');
          b.shine(() => rows(3).forEach((d) => b.rect(x - w * 0.42 + d * w * 0.32, at + 0.07 * k, w * 0.2, 0.2 * k, '#ffd074', 'flat')), 'twinkle');
          b.glow(x, at + 0.12 * k, 0.9 * k, '255,180,90', 0.45);
          b.poly([[x - w * 1.2, at + 0.34 * k], [x - w * 0.74, at + 0.42 * k], [x - w * 0.42, at + 0.6 * k], [x + w * 0.42, at + 0.6 * k], [x + w * 0.74, at + 0.42 * k], [x + w * 1.2, at + 0.34 * k], [x + w * 0.9, at + 0.3 * k], [x - w * 0.9, at + 0.3 * k]], '#3c4878', 'tiles');
        }
        b.rect(x - P, y + 2.76 * k, 2 * P, 0.7 * k, '#f0c060', 'flat');
        for (const j of rows(4)) b.rect(x - 2 * P, y + (2.86 + j * 0.14) * k, 4 * P, P, '#f0c060', 'flat');
      });
      pagoda(6.5, -1.72, 0.9);
      pagoda(-11.6, -1.7, 0.7);
      const gate = (x: number, y: number, k: number): void => b.thing(() => {
        for (const d of [-1, 1]) {
          b.poly([[x + d * 0.95 * k - 0.11 * k, y], [x + d * 0.95 * k + 0.11 * k, y], [x + d * 0.82 * k + 0.09 * k, y + 1.74 * k], [x + d * 0.82 * k - 0.09 * k, y + 1.74 * k]], '#e04a30', 'wood');
          b.rect(x + d * 0.95 * k - 0.15 * k, y, 0.3 * k, 0.16 * k, '#2c1c34');
        }
        b.rect(x - 1.12 * k, y + 1.16 * k, 2.24 * k, 0.15 * k, '#e04a30', 'wood');
        b.rect(x - 0.1 * k, y + 1.3 * k, 0.2 * k, 0.34 * k, '#3c2c4c');
        b.poly([[x - 1.4 * k, y + 1.74 * k], [x - 1.28 * k, y + 1.6 * k], [x + 1.28 * k, y + 1.6 * k], [x + 1.4 * k, y + 1.74 * k], [x, y + 1.7 * k]], '#e04a30', 'wood');
        b.poly([[x - 1.56 * k, y + 2 * k], [x - 1.44 * k, y + 1.76 * k], [x, y + 1.7 * k], [x + 1.44 * k, y + 1.76 * k], [x + 1.56 * k, y + 2 * k], [x, y + 1.88 * k]], '#3c2c4c', 'tiles');
      });
      gate(0.7, -1.95, 1);
      gate(12.4, -1.86, 0.74);
      const tree = (x: number, y: number, k: number): void => {
        b.thing(() => {
          b.line([[x, y], [x + 0.12 * k, y + 0.6 * k], [x - 0.15 * k, y + 1.1 * k], [x + 0.3 * k, y + 1.6 * k]], 0.2 * k, '#5c3040', true, 'wood');
          b.line([[x, y + 0.7 * k], [x - 0.5 * k, y + 1.1 * k], [x - 0.7 * k, y + 1.5 * k]], 0.1 * k, '#5c3040', true, 'wood');
        });
        b.live('sway', () => b.thing(() => rows(34).forEach((i) => {
          const [a, r] = [b.rnd(0, TAU), Math.sqrt(b.rnd()) * 0.95 * k];
          const up = Math.sin(a) * r * 0.6;
          b.disc(x + Math.cos(a) * r * 1.25, y + 1.6 * k + up, b.rnd(0.18, 0.3) * k, up > 0.12 ? '#ffb0c8' : i % 3 ? '#f07ca0' : '#d85a8c', b.rnd(0.14, 0.22) * k, 0, 'leaves');
        })), 'foot', 0.55);
      };
      b.sow(19);
      for (const [x, k] of [[-14.6, 1.05], [-7.7, 0.9], [3.7, 0.76], [9.7, 1], [15, 1.05]] as const) {
        b.disc(x, -1.98, 1.1 * k, '#5a7a4c', 0.17, 0, 'leaves');
        tree(x, -1.95, k);
      }
    },
    near: (b) => {
      b.rect(-HALF, LOW, WIDE, 0.96, '#8a4438', 'planks');
      b.thing(() => {
        b.rect(-HALF, -1.7, WIDE, 0.12, '#b05a44', 'wood');
        b.rect(-HALF, -1.12, WIDE, 0.1, '#d8604c', 'wood');
        b.rect(-HALF, -1.4, WIDE, 0.05, '#a04438');
        b.across(1.6, (x) => b.rect(x - 0.08, -1.66, 0.16, 0.7, '#c04c3c', 'wood'));
      });
      b.across(1.6, (x) => b.thing(() => b.disc(x, -0.92, 0.11, '#f0c060', 0.09, 0, 'metal')));
      for (const x of [-12.8, -8, 8, 12.8]) {
        b.glow(x, -0.94, 1.7, '255,190,110', 1);
        b.thing(() => {
          b.rect(x - 0.11, -1.58, 0.22, 0.42, '#a8a0b4', 'plaster');
          b.rect(x - 0.3, -1.18, 0.6, 0.1, '#b8b0c4', 'plaster');
          b.rect(x - 0.21, -1.08, 0.42, 0.32, '#8a8298', 'plaster');
          b.shine(() => b.rect(x - 0.13, -1.04, 0.26, 0.22, '#ffd070', 'flat'), 'fire');
          b.rect(x - P / 2, -1.04, P, 0.22, '#6a6278', 'flat');
          b.poly([[x - 0.46, -0.78], [x + 0.46, -0.78], [x + 0.14, -0.54], [x - 0.14, -0.54]], '#b8b0c4', 'plaster');
          b.disc(x, -0.5, 0.06, '#b8b0c4');
        });
      }
      b.sow(23);
      for (const x of [-15.2, -10.4, -5.4, 5.4, 10.4, 15.2]) {
        bush(b, x, -1.66, 1.2, 0.5, ['#4a7a50', '#5c9460']);
        for (const _ of rows(16)) b.rect(x + b.rnd(-0.62, 0.62), -1.6 + b.rnd(0, 0.4), 2 * P, 2 * P, b.pick(['#ff9ab8', '#ffd0dc', '#f0708c']), 'flat');
      }
      for (const [x, d] of [[-HALF, 1], [HALF, -1], [-9.2, 1], [9.2, -1]] as const) {
        const stem: Point[] = [[x, 2.6], [x + d * 1.4, 1.85], [x + d * 2.6, 1.8], [x + d * 3.8, 1.1]];
        b.thing(() => b.line(stem, 0.12, '#4a2434', true, 'wood'));
        b.thing(() => rows(38).forEach(() => {
          const k = b.rnd(0, 2.99);
          const [p, q] = [stem[Math.floor(k)]!, stem[Math.floor(k) + 1]!];
          const [px, py] = [p[0] + (q[0] - p[0]) * (k % 1) + b.rnd(-0.24, 0.24), p[1] + (q[1] - p[1]) * (k % 1) + b.rnd(-0.26, 0.16)];
          b.disc(px, py, b.rnd(0.09, 0.15), b.pick(['#ffc2d2', '#ff9ab8', '#f080a4']), b.rnd(0.08, 0.13), 0, 'smooth');
          b.rect(px, py, P, P, '#fff4d8', 'flat');
        }));
      }
    },
  },

  /** An arcade from the old days: rows of machines and a wall of prizes. */
  arcade: {
    dusk: [0.6, 0.62, 0.66],
    air: 0.1,
    far: (b) => {
      b.rect(-HALF, LOW, WIDE, TALL, '#3c2478', 'plaster');
      // The pattern every such hall had on its walls.
      b.sow(88);
      for (const i of rows(120)) {
        const [x, y] = [b.rnd(-HALF, HALF), b.rnd(-0.8, HIGH)];
        const hue = ['#ff5cb0', '#40c8f0', '#ffd048', '#8a5ae0'][i % 4]!;
        if (i % 3 === 0) b.line([[x, y], [x + 0.12, y + 0.1], [x + 0.24, y], [x + 0.36, y + 0.1]], P, hue);
        else if (i % 3 === 1) b.poly([[x, y], [x + 0.2, y], [x + 0.1, y + 0.17]], hue, 'flat');
        else b.ring(x, y, 0.08, P, hue);
      }
      for (const [y, hue, rgb] of [[1.4, '#ff5cb0', '255,92,176'], [1.62, '#40d0ff', '64,208,255']] as const) {
        b.shine(() => b.rect(-HALF, y, WIDE, 2 * P, hue, 'flat'), 'chase');
        b.across(1.6, (x) => b.glow(x, y, 1.5, rgb, 0.4));
      }
      for (const x of [-12.9, -4.3, 4.6, 12.4]) {
        b.thing(() => {
          b.rect(x - 1.4, -1.2, 2.8, 2.5, '#6a3a24', 'wood');
          b.rect(x - 1.3, -1.1, 2.6, 2.3, '#1c1238', 'flat');
        });
        for (const k of rows(4)) {
          const y = -1.04 + k * 0.58;
          for (const j of rows(6)) {
            const [px, hue] = [x - 1.06 + j * 0.42, b.pick(['#ff5cb0', '#ffd048', '#48d880', '#40c8f0', '#ff8a5c', '#e8503c', '#f0e8ff'])];
            b.thing(() => {
              const bear = (j + k) % 3;
              b.disc(px, y + 0.12, 0.14, hue, 0.13);
              b.disc(px, y + 0.31, 0.12, hue, 0.11);
              if (bear === 0) for (const d of [-1, 1]) b.disc(px + d * 0.09, y + 0.41, 0.05, hue);
              else if (bear === 1) for (const d of [-1, 1]) b.rect(px + d * 0.07 - P, y + 0.38, 2 * P, 5 * P, hue);
              else b.poly([[px - 0.1, y + 0.38], [px + 0.1, y + 0.38], [px, y + 0.52]], '#ffd048', 'flat');
              for (const d of [-1, 1]) b.rect(px + d * 0.05 - P / 2, y + 0.31, P, P, '#1c1238', 'flat');
            });
          }
          b.rect(x - 1.3, y - 2 * P, 2.6, 2 * P, '#a8643c', 'wood');
        }
        b.glow(x, 0.9, 2, '255,200,140', 0.8);
      }
    },
    mid: (b) => {
      const skins = ['#e0402c', '#2c90d8', '#f0b828', '#7c48c8', '#30b868', '#e84c9c'];
      b.across(1.22, (x, i) => {
        const y = -2.3;
        const body = skins[(i * 5) % 6]!;
        const screen = i % 5;
        const rgb = ['90,230,140', '255,190,80', '255,120,200', '120,210,255', '190,150,255'][screen]!;
        b.glow(x, y + 1.5, 1.35, rgb, 0.95);
        b.thing(() => {
          b.poly([[x - 0.5, y], [x + 0.5, y], [x + 0.5, y + 0.95], [x + 0.44, y + 1.15], [x + 0.44, y + 1.9], [x + 0.5, y + 1.95], [x + 0.5, y + 2.4], [x - 0.5, y + 2.4], [x - 0.5, y + 1.95], [x - 0.44, y + 1.9], [x - 0.44, y + 1.15], [x - 0.5, y + 0.95]], body, 'plaster');
          b.poly([[x - 0.5, y + 0.1], [x + 0.5, y + 0.62], [x + 0.5, y + 0.76], [x - 0.5, y + 0.24]], '#f4ecff', 'flat');
          b.rect(x - 0.36, y + 1.22, 0.72, 0.66, '#141024', 'flat');
          b.poly([[x - 0.46, y + 1.16], [x + 0.46, y + 1.16], [x + 0.5, y + 0.92], [x - 0.5, y + 0.92]], '#3a3450', 'metal');
        });
        b.shine(() => {
          b.rect(x - 0.44, y + 2.02, 0.88, 0.3, '#fff0b8', 'flat');
          for (const k of rows(5)) b.rect(x - 0.34 + k * 0.15, y + 2.09 + (k % 2) * 0.05, 0.09, 0.12, body, 'flat');
          const [sx, sy] = [x - 0.3, y + 1.27];
          b.rect(sx, sy, 0.6, 0.55, ['#0c2a20', '#2c1c40', '#38103c', '#0c2448', '#241448'][screen]!, 'flat');
          if (screen === 0) {
            for (const j of rows(3)) for (const k of rows(4)) b.rect(sx + 0.04 + k * 0.14, sy + 0.26 + j * 0.09, 2 * P, P, ['#ff6a8a', '#ffe070', '#70f0a0'][j]!, 'flat');
            b.rect(sx + 0.25, sy + 0.05, 0.12, 2 * P, '#ffffff', 'flat');
          } else if (screen === 1) {
            b.rect(sx, sy, 0.6, 0.1, '#48c060', 'flat');
            b.rect(sx + 0.34, sy + 0.1, 0.12, 0.16, '#30a048', 'flat');
            b.rect(sx + 0.1, sy + 0.1, 3 * P, 4 * P, '#e84c3c', 'flat');
            for (const k of rows(3)) b.rect(sx + 0.16 + k * 0.12, sy + 0.4, 2 * P, 2 * P, '#ffd048', 'flat');
          } else if (screen === 2) for (const k of rows(9)) b.rect(sx + (k % 5) * 0.12, sy + Math.floor(k / 5) * 0.12, 0.11, 0.11, ['#ff5cb0', '#40c8f0', '#ffd048', '#48d880'][(k * 3) % 4]!);
          else if (screen === 3) {
            b.poly([[sx + 0.02, sy], [sx + 0.24, sy + 0.32], [sx + 0.36, sy + 0.32], [sx + 0.58, sy]], '#6a6a80', 'flat');
            for (const k of rows(3)) b.rect(sx + 0.29, sy + k * 0.11, P, 2 * P, '#ffffff', 'flat');
            b.rect(sx + 0.36, sy + 0.05, 0.14, 0.1, '#ff5c4c', 'flat');
          } else {
            b.poly([[sx + 0.3, sy + 0.44], [sx + 0.5, sy + 0.2], [sx + 0.3, sy + 0.06], [sx + 0.1, sy + 0.2]], '#ff8ad0', 'flat');
            b.poly([[sx + 0.3, sy + 0.36], [sx + 0.42, sy + 0.22], [sx + 0.3, sy + 0.13], [sx + 0.18, sy + 0.22]], '#ffffff', 'flat');
          }
        }, 'screen');
        b.rect(x - 0.27, y + 1.04, P, 5 * P, '#e8e0f4', 'flat');
        b.disc(x - 0.25, y + 1.28, 0.06, '#e8402c');
        for (const k of rows(3)) b.disc(x + 0.02 + k * 0.14, y + 1.05, 0.04, ['#ffd048', '#48d880', '#40c8f0'][k]!, 0.04, 0, 'flat');
        for (const d of [-0.12, 0.08]) b.shine(() => b.rect(x + d, y + 0.72, 2 * P, 3 * P, '#ff9a5c', 'flat'), 'twinkle');
      });
    },
    near: (b) => {
      b.rect(-HALF, LOW, WIDE, 1.08, '#4a2c84', 'plaster');
      b.across(0.8, (x, i) => {
        b.round(x + 0.05, -2.5, 0.7, 0.74, 0.05, i % 2 ? '#5c389c' : '#40267a');
        b.poly([[x + 0.4, -1.9], [x + 0.58, -2.13], [x + 0.4, -2.36], [x + 0.22, -2.13]], ['#ff5cb0', '#40c8f0', '#ffd048', '#48d880'][i % 4]!);
      });
      b.thing(() => b.rect(-HALF, -1.58, WIDE, 0.12, '#e8d8ff', 'metal'));
      b.shine(() => b.rect(-HALF, -1.68, WIDE, 2 * P, '#ff5cb0', 'flat'), 'chase');
      b.across(1.4, (x) => b.glow(x, -1.68, 1, '255,92,176', 0.6));
      [-14.2, -9.8, -6.1, 5.8, 9.4, 13.8].forEach((x, i) => {
        if (i % 2) b.thing(() => {
          for (const [j, n] of [[0, 5], [0.3, 3], [-0.3, 4]] as const) for (const k of rows(n)) b.round(x + j - 0.13, -1.46 + k * 3 * P, 0.26, 3 * P, P, k % 2 ? '#ffd048' : '#f0a030', 'metal');
        });
        else b.thing(() => {
          for (const k of rows(9)) b.disc(x - 0.28 + (k % 5) * 0.14, -0.72 + (k % 3) * 0.08, 0.1, k % 2 ? '#fff4c8' : '#ffe08a', 0.09);
          b.poly([[x - 0.34, -0.74], [x + 0.34, -0.74], [x + 0.26, -1.46], [x - 0.26, -1.46]], '#e8402c');
          for (const k of [-0.2, 0, 0.2]) b.poly([[x + k - 0.05, -0.74], [x + k + 0.05, -0.74], [x + k * 0.78 + 0.04, -1.46], [x + k * 0.78 - 0.04, -1.46]], '#fff8f0', 'flat');
        });
      });
    },
  },

  /** The long evening in a tavern of adventurers. */
  tavern: {
    dusk: [0.52, 0.52, 0.6],
    air: 0.06,
    far: (b) => {
      b.rect(-HALF, LOW, WIDE, TALL, '#c89a64', 'plaster');
      b.rect(-HALF, LOW, WIDE, 1.72, '#8a5a3a', 'planks');
      const beam = '#5a3620';
      b.across(3.2, (x, i) => {
        const d = i % 2 ? 1 : -1;
        b.thing(() => b.poly([[x, d > 0 ? 0 : 1.7], [x, d > 0 ? 0.32 : 2.02], [x + 3.2, d > 0 ? 2.02 : 0.32], [x + 3.2, d > 0 ? 1.7 : 0]], beam, 'wood'));
        b.thing(() => b.rect(x - 0.18, LOW, 0.36, TALL, beam, 'wood'));
      });
      b.thing(() => b.rect(-HALF, 1.7, WIDE, 0.34, beam, 'wood'));
      b.thing(() => b.rect(-HALF, -0.96, WIDE, 0.22, beam, 'wood'));
      for (const x of [-7.6, 8]) {
        b.thing(() => b.arch(x - 0.14, -0.72, 1.98, 2.42, '#6a4a3c', 'stone'));
        b.shine(() => {
          b.arch(x, -0.6, 1.7, 2.16, '#f0a040', 'flat');
          for (const j of rows(4)) for (const k of rows(5)) if ((j + k) % 2 && !(k === 4 && (j === 0 || j === 3))) b.poly([[x + 0.21 + j * 0.42, -0.5 + k * 0.4], [x + 0.42 + j * 0.42, -0.3 + k * 0.4], [x + 0.21 + j * 0.42, -0.1 + k * 0.4], [x + j * 0.42, -0.3 + k * 0.4]], suit(j + k * 2).light, 'glass');
        });
        for (const k of rows(6)) b.line([[x + 0.02 + Math.max(0, k - 4) * 0.2, -0.3 + k * 0.4 - 0.2], [x + 1.68 - Math.max(0, k - 4) * 0.2, -0.3 + k * 0.4 - 0.2]], P, '#3a2010');
        b.rect(x + 0.83, -0.6, 2 * P, 2.14, '#3a2010', 'flat');
        b.glow(x + 0.85, 0.2, 2.6, '255,180,80', 0.8);
      }
    },
    mid: (b) => {
      b.sow(44);
      const glass = ['#48a070', '#b04838', '#e0a838', '#4870b8', '#9048a0', '#f0dc98'];
      for (const x of [-11.6, 4.2]) b.thing(() => {
        b.rect(x - 0.12, -0.95, 2.94, 2.35, '#6a4028', 'wood');
        b.rect(x, -0.84, 2.7, 2.14, '#2a1810', 'flat');
        for (const k of rows(3)) {
          for (const j of rows(9)) if (b.rnd() < 0.9) bottle(b, x + 0.18 + j * 0.29, -0.78 + k * 0.72, b.rnd(0.42, 0.6), b.pick(glass));
          b.rect(x, -0.86 + k * 0.72, 2.7, 2 * P, '#a0683c', 'wood');
        }
      });
      for (const [i, x] of [-14.6, -13.2, 11, 12.4, 13.8].entries()) {
        const y = -0.35 + (i % 2) * 0.04;
        b.thing(() => {
          b.disc(x, y, 0.62, '#8a5430', 0.62, 0, 'planks');
          b.disc(x, y, 0.5, '#b87a44', 0.5, 0, 'planks');
          b.ring(x, y, 0.57, 0.07, '#8a8488');
          b.rect(x - 0.07, y - 0.36, 0.14, 0.14, '#e0b050', 'metal');
          b.rect(x - 0.03, y - 0.46, 0.06, 0.12, '#e0b050', 'metal');
        });
        b.thing(() => b.rect(x - 0.6, y - 0.74, 1.2, 0.16, '#5a3620', 'wood'));
      }
      // The hearth.
      b.thing(() => {
        b.rect(-2.5, LOW, 4.2, 3.4, '#9a8674', 'stone');
        b.poly([[-2.2, 0.8], [1.4, 0.8], [0.9, 2.9], [-1.7, 2.9]], '#8a7664', 'stone');
        b.rect(-2.75, 0.62, 4.7, 0.22, '#7a4a28', 'wood');
      });
      b.arch(-1.65, LOW, 2.5, 2.7, '#2c1610', 'brick');
      b.thing(() => rows(9).forEach((k) => {
        const a = (k / 8) * Math.PI;
        b.disc(-0.4 + Math.cos(a) * 1.36, -1.15 + Math.sin(a) * 1.36, 0.2, '#b8a490', 0.17, a, 'plaster');
      }));
      b.line([[-0.4, 0.05], [-0.4, -0.3]], P, '#6a6468');
      b.thing(() => {
        b.disc(-0.4, -0.5, 0.36, '#6a646c', 0.24, 0, 'metal');
        b.rect(-0.76, -0.4, 0.72, 0.07, '#6a6468', 'metal');
      });
      fire(b, -0.4, -1.44, 1.7, 0.86);
      b.glow(-0.4, -0.95, 4.6, '255,140,50', 1.2);
      ([[-1.75, 0], [-0.4, 3], [0.95, 1]] as const).forEach(([x, i]) => {
        b.thing(() => b.poly([[x - 0.36, 1.72], [x + 0.36, 1.72], [x + 0.36, 1.26], [x, 0.9], [x - 0.36, 1.26]], '#e0b858', 'metal'));
        b.poly([[x - 0.28, 1.64], [x + 0.28, 1.64], [x + 0.28, 1.3], [x, 1.02], [x - 0.28, 1.3]], suit(i).base, 'plaster');
        b.poly([[x, 1.54], [x + 0.12, 1.36], [x, 1.18], [x - 0.12, 1.36]], '#fff0d0', 'flat');
      });
      for (const x of [-9.8, -4.3, 3.4, 9.7]) {
        b.line([[x, 1.7], [x, 1.16]], P, '#2a150a');
        b.glow(x, 0.9, 2.6, '255,176,80', 1);
        b.thing(() => {
          b.shine(() => b.round(x - 0.19, 0.68, 0.38, 0.44, 0.05, '#ffd070', 'flat'), 'twinkle');
          b.rect(x - 0.24, 1.1, 0.48, 0.08, '#4a3020', 'metal');
          b.rect(x - 0.24, 0.62, 0.48, 0.08, '#4a3020', 'metal');
          b.rect(x - P / 2, 0.68, P, 0.44, '#4a3020', 'flat');
        });
      }
    },
    near: (b) => {
      b.rect(-HALF, LOW, WIDE, 1.1, '#7a4a2a', 'planks');
      b.across(1.3, (x) => {
        b.round(x + 0.08, -2.52, 1.14, 0.8, 0.04, '#5a3018');
        b.round(x + 0.16, -2.44, 0.98, 0.64, 0.04, '#94602f', 'wood');
      });
      b.thing(() => b.rect(-HALF, -1.62, WIDE, 0.17, '#c88a48', 'wood'));
      b.sow(45);
      [-14.5, -12.6, -10.7, -8.9, -6.7, -4.8, 4.5, 6.3, 8.2, 10.3, 12.2, 14.3].forEach((x, i) => {
        const y = -1.45;
        if (i % 3 === 0) b.thing(() => {
          b.ring(x + 0.24, y + 0.22, 0.12, 0.06, '#a8703a');
          b.rect(x - 0.2, y, 0.4, 0.44, '#b87c44', 'planks');
          for (const k of [0.06, 0.32]) b.rect(x - 0.21, y + k, 0.42, 0.06, '#9a949c', 'metal');
          for (const k of rows(6)) b.disc(x - 0.18 + k * 0.075, y + 0.46 + (k % 2) * 0.04, 0.08, '#fff8e4');
        });
        else if (i % 3 === 1) {
          b.glow(x, y + 0.5, 1.5, '255,186,90', 0.95);
          b.thing(() => {
            b.disc(x, y + 0.03, 0.3, '#c89048', 0.06, 0, 'metal');
            for (const k of rows(3)) {
              const [px, h] = [x - 0.17 + k * 0.15, 0.26 + (k % 2) * 0.15];
              b.rect(px, y + 0.03, 0.1, h, '#f8ecc8', 'plaster');
              b.shine(() => {
                b.disc(px + 0.05, y + h + 0.13, 0.05, '#ffa030', 0.09, 0, 'flat');
                b.rect(px + 0.03, y + h + 0.08, P, 2 * P, '#fff4c0', 'flat');
              }, 'fire');
            }
          });
        } else b.thing(() => {
          b.disc(x, y + 0.05, 0.38, '#a8a0a8', 0.07, 0, 'metal');
          b.disc(x, y + 0.21, 0.27, '#c87038', 0.18, 0, 'plaster');
          b.disc(x - 0.07, y + 0.28, 0.1, '#f0a860', 0.05, 0, 'flat');
          b.disc(x + 0.27, y + 0.13, 0.08, '#7ab04c');
        });
      });
    },
  },

  /** A dock in orbit. The planet and the stars behind it are not painted. */
  orbital: {
    dusk: [1, 0.86, 0.95],
    mid: (b) => {
      // A station farther out, slowly passing.
      for (const [x, y, k] of [[-9.6, 0.05, 1], [8.8, 0.2, 0.86]] as const) {
        b.turn(x, y, 1.02 * k, 0.16 / k, () => {
          b.thing(() => {
            b.ring(x, y, 0.92 * k, 0.17 * k, '#a8b4d0');
            for (const a of [0, 1.57]) b.line([[x - Math.cos(a) * 0.9 * k, y - Math.sin(a) * 0.9 * k], [x + Math.cos(a) * 0.9 * k, y + Math.sin(a) * 0.9 * k]], 0.08, '#8a98b8', false, 'metal');
            b.disc(x, y, 0.3 * k, '#d0daf0', 0.3 * k, 0, 'metal');
          });
          for (const i of rows(20)) if (i % 5) b.shine(() => b.rect(x + Math.cos((i / 20) * TAU) * 0.92 * k - P, y + Math.sin((i / 20) * TAU) * 0.92 * k, 2 * P, P, '#ffe6a0', 'flat'));
        });
        b.shine(() => b.disc(x, y, 0.11, '#8af0ff', 0.11, 0, 'flat'), 'twinkle');
        b.glow(x, y, 1, '120,230,255', 0.8);
      }
    },
    near: (b) => {
      b.thing(() => {
        for (const y of [-1.78, -1.4]) b.rect(-HALF, y, WIDE, 0.09, '#c8d4ea', 'metal');
        b.across(0.5, (x, i) => b.line([[x, i % 2 ? -1.72 : -1.36], [x + 0.5, i % 2 ? -1.36 : -1.72]], 1.6 * P, '#8a9cc0'));
      });
      for (const x of [-13.7, -7.4, 7.3, 13.5]) {
        b.thing(() => {
          b.round(x - 1.2, -2.1, 2.4, 1, 0.14, '#d8e0f0', 'metal');
          for (const d of [-0.62, 0.62]) b.rect(x + d - P / 2, -2.1, P, 1, '#6a7898', 'flat');
          b.rect(x - 1.2, -1.24, 2.4, 0.1, '#f0803c', 'metal');
          b.rect(x - 1.3, -1.9, 0.12, 0.6, '#8a98b8', 'metal');
          b.rect(x + 1.18, -1.9, 0.12, 0.6, '#8a98b8', 'metal');
        });
        for (const k of rows(3)) {
          b.disc(x - 0.9 + k * 0.9, -1.62, 0.21, '#5a6888', 0.21, 0, 'metal');
          b.shine(() => b.disc(x - 0.9 + k * 0.9, -1.62, 0.14, '#ffe6a0', 0.14, 0, 'glass'), 'twinkle');
          b.glow(x - 0.9 + k * 0.9, -1.62, 0.9, '255,220,150', 0.7);
        }
        b.thing(() => {
          b.line([[x + 0.75, -1.14], [x + 0.75, -0.5]], 1.6 * P, '#c8d4ea');
          b.disc(x + 0.75, -0.42, 0.4, '#e4ecf8', 0.16, 0.4, 'metal');
          b.disc(x + 0.73, -0.37, 0.3, '#8a9cc0', 0.09, 0.4, 'flat');
          b.line([[x + 0.72, -0.38], [x + 0.62, -0.12]], P, '#e4ecf8');
        });
        b.shine(() => b.rect(x + 0.6, -0.12, 2 * P, 2 * P, '#ff5a4a', 'flat'), 'twinkle');
        b.glow(x + 0.62, -0.1, 0.5, '255,80,70', 0.8);
      }
      for (const x of [-10.5, -4.4, 4.3, 10.3]) {
        b.thing(() => b.rect(x - 0.06, -1.7, 0.12, 1.66, '#c8d4ea', 'metal'));
        for (const y of [-1.1, -0.5]) for (const d of [-1.36, 0.14]) b.thing(() => {
          b.rect(x + d, y, 1.22, 0.48, '#e0c070', 'metal');
          for (const i of rows(5)) for (const j of rows(2)) b.rect(x + d + P + i * 0.24, y + P + j * 0.22, 0.2, 0.18, (i + j) % 2 ? '#2448a0' : '#3868d0', 'glass');
        });
        b.shine(() => b.rect(x - P, -0.04, 2 * P, 2 * P, '#5affc0', 'flat'), 'twinkle');
        b.glow(x, 0, 0.6, '90,255,190', 0.8);
      }
    },
  },

  /** The street behind the terrace on a wet evening. */
  rain: {
    dusk: [0.85, 0.5, 0.56],
    air: 0.16,
    far: (b) => {
      b.rect(-HALF, LOW, WIDE, TALL, b.fade(HIGH, -0.8, '#1c2a40', '#2c4460', '#4a6a88', '#7a98ac'), 'flat');
      for (const [x, y, w] of [[-12, 1.6, 6], [-4.5, 1.9, 5], [3, 1.5, 6.5], [11, 1.8, 6]] as const) {
        cloud(b, x, y, w, '#26384e');
        cloud(b, x, y + 0.1, w * 0.8, '#3a5470');
      }
      b.sow(14);
      for (const [tone, y0, y1] of [['#44607c', 0.5, 1.2], ['#304a64', 0.1, 0.8]] as const) for (let x = -HALF; x < HALF; ) {
        const [w, top] = [b.rnd(0.7, 1.6), b.rnd(y0, y1)];
        b.rect(x, LOW, w, top - LOW, tone, 'plaster');
        for (let wy = top - 6 * P; wy > -0.4; wy -= 6 * P) for (let wx = x + 3 * P; wx < x + w - 3 * P; wx += 5 * P) if (b.rnd() < 0.2) b.shine(() => b.rect(wx, wy, 2 * P, 3 * P, b.pick(['#ffc878', '#e8a060']), 'flat'), 'window');
        x += w;
      }
    },
    mid: (b) => {
      b.sow(52);
      const walls: [string, Stuff][] = [['#a86444', 'brick'], ['#6a88a0', 'plaster'], ['#8a4c3c', 'brick'], ['#c8a878', 'plaster'], ['#4a7a68', 'planks']];
      let x = -HALF - 0.5;
      for (let i = 0; x < HALF; i++) {
        const w = [3.1, 2.5, 3.4, 2.8][i % 4]!;
        const [wall, stuff] = walls[i % 5]!;
        const top = 0.62 + ((i * 7) % 5) * 0.12;
        b.thing(() => {
          b.rect(x, LOW, w, top - LOW, wall, stuff);
          if (i % 2) b.poly([[x - 0.12, top - 0.04], [x + 0.2, top + 0.42], [x + w - 0.2, top + 0.42], [x + w + 0.12, top - 0.04]], '#5a6478', 'tiles');
          else b.rect(x - 0.06, top - 0.04, w + 0.12, 0.14, '#d8ccb8', 'plaster');
        });
        if (i % 2) b.thing(() => {
          b.rect(x + w * 0.66, top + 0.2, 0.26, 0.42, '#8a5a4c', 'brick');
          b.rect(x + w * 0.66 - P, top + 0.6, 0.26 + 2 * P, 0.07, '#a8988c');
        });
        const n = Math.floor((w - 0.4) / 0.82);
        const from = x + (w - (n - 1) * 0.82 - 0.46) / 2;
        panes(b, from, -0.32, n, 1, 0.46, 0.66, 0.82, 1, 0.66, ['#ffc060', '#ffa85a'], '#28405c', '#e8dcc8', '255,180,90');
        for (const k of rows(n)) {
          b.rect(from + k * 0.82 - 0.08, -0.4, 0.62, 0.07, '#e8dcc8', 'plaster');
          if ((i + k) % 2) {
            bush(b, from + k * 0.82 + 0.23, -0.36, 0.5, 0.2, ['#3c7a54', '#58a068'], () => {
              for (const j of rows(4)) b.rect(from + k * 0.82 + j * 0.13, -0.26 + (j % 2) * 0.05, 2 * P, 2 * P, j % 2 ? '#ff8a8a' : '#ffe0a0', 'flat');
            });
          }
        }
        // The shop below: a bright window, an awning, wares.
        const kind = i % 4;
        b.thing(() => b.rect(x + 0.18, -2.25, w - 0.36, 1.3, '#5a3a2c', 'wood'));
        b.shine(() => b.rect(x + 0.28, -2.15, w - 0.56, 1.1, b.fade(-1.05, -2.15, '#ffe6a8', '#ffc468', '#f09a48'), 'flat'));
        b.glow(x + w / 2, -1.7, 2, '255,186,100', 1);
        if (kind === 0) {
          for (const k of rows(5)) b.rect(x + 0.34 + k * 0.5, -1.4, 0.4, 0.32, '#c83c34', 'cloth');
          b.thing(() => b.rect(x + 0.3, -2.15, w - 0.6, 0.3, '#8a5030', 'planks'));
          for (const k of rows(4)) b.thing(() => {
            b.disc(x + 0.6 + k * 0.62, -1.83, 0.13, '#f4ecdc', 0.07);
            b.rect(x + 0.56 + k * 0.62, -1.74, P, 3 * P, 'rgba(255,255,255,.6)', 'flat');
          });
        } else if (kind === 1) for (const k of rows(3)) b.thing(() => {
          b.rect(x + 0.36 + k * 0.62, -2.12, 0.54, 0.78, '#d8e4ea', 'metal');
          b.disc(x + 0.63 + k * 0.62, -1.76, 0.2, '#6a8098', 0.2, 0, 'metal');
          b.disc(x + 0.63 + k * 0.62, -1.76, 0.13, '#3c6a90', 0.13, 0, 'glass');
          b.shine(() => b.rect(x + 0.42 + k * 0.62, -1.42, 2 * P, P, '#5affa0', 'flat'), 'twinkle');
        });
        else if (kind === 2) for (const k of rows(3)) {
          books(b, x + 0.34, -2.1 + k * 0.36, w - 0.7, 0.32, ['#b03c34', '#3c6a50', '#3c5a88', '#d89048', '#8a4c34', '#e8d8a8']);
          b.rect(x + 0.3, -2.14 + k * 0.36, w - 0.6, P, '#7a4a30', 'flat');
        } else for (const k of rows(5)) b.thing(() => {
          b.poly([[x + 0.42 + k * 0.42, -1.86], [x + 0.7 + k * 0.42, -1.86], [x + 0.65 + k * 0.42, -2.14], [x + 0.47 + k * 0.42, -2.14]], '#8a98a8', 'metal');
          for (const j of rows(5)) b.disc(x + 0.46 + k * 0.42 + (j % 3) * 0.1, -1.76 + Math.floor(j / 3) * 0.13, 0.08, ['#ff8a9c', '#ffd070', '#f4f0ff', '#e85a5a', '#c890e0'][k]!);
        });
        const awning = ['#d04438', '#3c7a68', '#d88a3c', '#5a7ab0'][kind]!;
        b.thing(() => {
          const m = Math.floor((w + 0.1) / 0.25);
          for (const k of rows(m)) b.poly([[x + k * 0.25, -0.78], [x + (k + 1) * 0.25, -0.78], [x + (k + 1) * 0.25, -1.1], [x + (k + 0.5) * 0.25, -1.17], [x + k * 0.25, -1.1]], k % 2 ? awning : '#f0e8dc', 'smooth');
        });
        if (kind === 0) for (const k of rows(3)) lantern(b, x + 0.5 + k * 1.05, -0.62, 0.16, '#e8482c', '255,130,70');
        x += w + 0.06;
      }
      b.rect(-HALF, LOW, WIDE, 0.32, b.fade(-2.28, LOW, '#5a6a80', '#2c3a50'), 'water');
      for (const _ of rows(80)) b.shine(() => b.rect(b.rnd(-HALF, HALF), b.rnd(LOW, -2.34), b.rnd(0.1, 0.5), P, b.pick(['#ffb860', '#8ab0d0', '#e86a4c']), 'flat'), 'twinkle');
    },
    near: (b) => {
      const wire = (px: number, y: number, deep: number): number => y - deep * Math.sin((((px + HALF) % 5.3) / 5.3) * Math.PI);
      b.across(5.3, (px) => b.thing(() => {
        b.rect(px - 0.07, LOW, 0.14, 4.1, '#4a4048', 'wood');
        b.rect(px - 0.5, 1.2, 1, 0.09, '#4a4048', 'wood');
        for (const d of [-0.42, -0.2, 0.18, 0.4]) b.rect(px + d, 1.29, 2 * P, 3 * P, '#a8c0c8', 'flat');
        b.rect(px + 0.1, 0.5, 0.26, 0.42, '#6a7484', 'metal');
      }));
      for (const [y, deep] of [[1.32, 0.2], [1.14, 0.3]] as const) b.line(rows(129).map((k): Point => [-HALF + k * 0.25, wire(-HALF + k * 0.25, y, deep)]), P, '#141c28');
      // The railing of the terrace with its boxes of flowers.
      b.thing(() => {
        b.across(0.45, (x, i) => {
          b.rect(x, LOW, 2 * P, 1.16, '#3c4a5c', 'metal');
          if (i % 2) b.ring(x + P, -1.74, 0.1, P, '#3c4a5c');
        });
        b.rect(-HALF, -1.46, WIDE, 0.11, '#6a7c90', 'metal');
        b.rect(-HALF, -2.3, WIDE, 0.07, '#4a5a6c', 'metal');
      });
      b.sow(53);
      for (const x of [-14.2, -11, -8.2, 8, 10.9, 14]) {
        b.thing(() => b.rect(x - 0.66, -1.8, 1.32, 0.36, '#a05c38', 'planks'));
        bush(b, x, -1.46, 1.1, 0.46, ['#2c6a4c', '#48905c'], () => {
          for (const i of rows(12)) b.rect(x + b.rnd(-0.6, 0.6), -1.42 + b.rnd(0, 0.36), 2 * P, 2 * P, ['#ff8a9c', '#ffe08a', '#f4f0ff'][i % 3]!, 'flat');
        });
      }
      const string = (px: number): number => 0.02 - 0.32 * Math.sin((((px + HALF) % 4) / 4) * Math.PI);
      b.line(rows(129).map((k): Point => [-HALF + k * 0.25, string(-HALF + k * 0.25)]), P, '#141c28');
      b.across(0.66, (x) => {
        b.shine(() => {
          b.rect(x - P, string(x) - 5 * P, 3 * P, 4 * P, '#ffe6a0', 'flat');
          b.rect(x, string(x) - 4 * P, P, 2 * P, '#ffffff', 'flat');
        }, 'twinkle');
        b.glow(x, string(x) - 0.12, 0.7, '255,200,120', 0.7);
      });
    },
  },
  /** Deep in the woods in the morning: rows of trunks, sun between them, a stream over stones. */
  glade: {
    dusk: [1, 0.86, 0.78],
    air: 0.16,
    far: (b) => {
      b.rect(-HALF, LOW, WIDE, TALL, b.fade(HIGH, -1.6, '#5c9c54', '#8cc468', '#d8e890', '#f8f4b8', '#c8dc84'), 'flat');
      b.sow(5);
      for (const [n, y, tones] of [[46, -1.4, ['#a8c878', '#98bc70', '#b8d488']], [34, -1.5, ['#6c9c54', '#7cac5c', '#5c8c4c']]] as const) {
        for (const i of rows(n)) {
          const [x, w] = [-HALF + ((i + b.rnd(0.1, 0.9)) / n) * WIDE, b.rnd(0.06, 0.16)];
          b.rect(x, y, w, HIGH - y, tones[i % 3]!, 'wood');
          if (i % 3 === 0) b.line([[x + w / 2, b.rnd(-0.2, 1)], [x + b.rnd(-0.6, 0.6), b.rnd(1.2, 2)]], P * 1.5, tones[i % 3]!);
        }
        for (const k of rows(40)) b.disc(-HALF + ((k + b.rnd()) / 40) * WIDE, y + b.rnd(-0.1, 0.22), b.rnd(0.3, 0.6), tones[k % 3]!, b.rnd(0.16, 0.3), 0, 'leaves');
      }
      // Morning light in long bars.
      b.shine(() => {
        for (const [x, w] of [[-11, 0.5], [-7.6, 0.28], [-2, 0.5], [3.6, 0.34], [8.2, 0.6], [12.6, 0.3]] as const) b.poly([[x, HIGH], [x + w, HIGH], [x + w - 1.5, -1.5], [x - 1.5 - w * 0.6, -1.5]], 'rgba(255,248,196,.34)', 'flat');
      }, 'aurora');
      for (const x of [-8, 0.5, 9]) b.glow(x, 0.4, 4.4, '255,244,180', 0.34);
    },
    mid: (b) => {
      b.sow(17);
      const oak = (x: number, w: number): void => {
        b.thing(() => {
          b.poly([[x - w * 1.9, -1.75], [x - w * 0.7, -1.1], [x - w * 0.55, HIGH], [x + w * 0.55, HIGH], [x + w * 0.75, -1.1], [x + w * 2, -1.75]], '#6a4a30', 'wood');
          for (const k of rows(7)) b.line([[x - w * 0.4 + k * w * 0.13, -1.3 + b.rnd(0, 0.5)], [x - w * 0.36 + k * w * 0.13, 0.4 + b.rnd(0, 1.4)]], P, '#442c1c', true);
          b.line([[x, 0.7], [x + w * 2.2, 1.6], [x + w * 3.4, 2.5]], w * 0.5, '#6a4a30', true, 'wood');
          b.line([[x, 1], [x - w * 2.4, 1.8], [x - w * 3.2, 2.7]], w * 0.42, '#5c4028', true, 'wood');
          b.disc(x - w * 0.05, -0.1, w * 0.26, '#2c1a10', w * 0.36, 0, 'flat');
        });
        for (const k of rows(9)) b.disc(x - w * 0.75 + b.rnd(0, w * 1.5), -1.5 + b.rnd(0, 0.7), b.rnd(0.05, 0.12), k % 2 ? '#6c9a38' : '#88b444', 0.05, 0, 'leaves');
      };
      for (const [x, w] of [[-13.6, 0.42], [-9.2, 0.34], [-5.4, 0.46], [5.6, 0.4], [9.8, 0.48], [14, 0.36]] as const) oak(x, w);
      // Crowns hang into the picture from above.
      for (const x of rows(15)) bush(b, -14.4 + x * 2.06, 1.9 + b.rnd(0, 0.4), 2.4, 1.3, ['#4c8434', '#6ca43c', '#3c6c2c']);
      // Owls in the hollow, toadstools at the foot.
      b.live('window', () => {
        for (const x of [-5.42, 9.78]) {
          b.disc(x, -0.12, 0.09, '#a87a4c', 0.12);
          for (const d of [-0.035, 0.035]) b.rect(x + d - P / 2, -0.1, P, P, '#ffe070', 'flat');
        }
      });
      for (const [x, s] of [[-8.3, 0.16], [-8, 0.1], [6.6, 0.18], [6.95, 0.11], [12.7, 0.14]] as const) b.thing(() => {
        b.rect(x - s * 0.25, -1.75, s * 0.5, s * 1.3, '#f4e8d0');
        b.disc(x, -1.75 + s * 1.4, s, '#d8382c', s * 0.7);
        for (const d of [-0.5, 0.1, 0.55]) b.rect(x + d * s, -1.75 + s * (1.5 + 0.3 * Math.abs(d)), P, P, '#fff4e4', 'flat');
      });
    },
    near: (b) => {
      b.sow(29);
      b.ridge(-1.86, 0.16, 0.8, '#4c7c2c', false, 'leaves');
      b.rect(-HALF, LOW, WIDE, 0.72, b.fade(-1.88, LOW, '#5c9234', '#2c5420'), 'leaves');
      for (const x of [-12.6, -8.4, 7.2, 11.6]) bush(b, x, -1.9, 1.7, 0.9, ['#3c7430', '#5c9a38', '#2c5c28'], () => {
        for (const k of rows(7)) b.disc(x + b.rnd(-0.7, 0.7), -1.75 + b.rnd(0, 0.5), P * 1.4, k % 2 ? '#e8486c' : '#ffd0dc', P * 1.4, 0, 'flat');
      });
      // A signpost for those who got lost.
      b.thing(() => {
        b.rect(-5.7, -1.95, 0.12, 1.2, '#7a5434', 'wood');
        b.poly([[-6.2, -0.98], [-5.2, -0.98], [-5, -1.11], [-5.2, -1.24], [-6.2, -1.24]], '#a87a4c', 'planks');
        b.poly([[-5.1, -1.34], [-6, -1.34], [-6.2, -1.46], [-6, -1.58], [-5.1, -1.58]], '#946a40', 'planks');
      });
      for (const i of rows(70)) {
        const [x, h] = [b.rnd(-HALF, HALF), b.rnd(0.14, 0.4)];
        b.live('sway', () => {
          b.line([[x, -1.98], [x + b.rnd(-0.06, 0.06), -1.98 + h]], P, i % 2 ? '#7cb444' : '#5c9434');
          if (i % 5 === 0) b.disc(x, -1.98 + h, P * 2, ['#fff8e8', '#ffd84c', '#a88cf0'][i % 3]!, P * 2, 0, 'flat');
        });
      }
    },
  },

  /** A camp by a mountain lake, under more stars than anybody can count. */
  camp: {
    dusk: [0.72, 0.42, 0.44],
    air: 0.1,
    far: (b) => {
      b.rect(-HALF, LOW, WIDE, TALL, b.fade(HIGH, -1.2, '#0c1434', '#142450', '#24407c', '#3c6494', '#5c88a4'), 'flat');
      b.sow(3);
      b.shine(() => rows(230).forEach((i) => b.rect(b.rnd(-HALF, HALF), b.rnd(-0.4, HIGH), P, P, i % 7 ? '#c8dcf8' : '#ffe8b8', 'flat')), 'twinkle');
      // The Milky Way.
      for (const _ of rows(90)) {
        const k = b.rnd();
        b.disc(-9 + k * 15 + b.rnd(-0.5, 0.5), -0.1 + k * 2.6 + b.rnd(-0.4, 0.4), b.rnd(0.12, 0.5), 'rgba(150,170,226,.1)', b.rnd(0.08, 0.3), 0.3, 'flat');
      }
      b.shine(() => {
        b.disc(9.6, 1.25, 0.58, '#f8f0d0', 0.58, 0, 'flat');
        for (const [x, y, r] of [[9.42, 1.4, 0.13], [9.8, 1.1, 0.17], [9.7, 1.5, 0.08]] as const) b.disc(x, y, r, '#dcd0ac', r, 0, 'flat');
      });
      b.glow(9.6, 1.25, 4.6, '190,210,255', 0.5);
      const peak = (x: number, top: number, w: number, body: string, cap: string): void => {
        b.poly([[x - w, -1.4], [x - w * 0.42, top - (top + 1.4) * 0.44], [x, top], [x + w * 0.38, top - (top + 1.4) * 0.36], [x + w, -1.4]], body, 'rock');
        b.poly([[x - w * 0.2, top - (top + 1.4) * 0.2], [x, top], [x + w * 0.22, top - (top + 1.4) * 0.2], [x + w * 0.1, top - (top + 1.4) * 0.15], [x + w * 0.02, top - (top + 1.4) * 0.26], [x - w * 0.09, top - (top + 1.4) * 0.15]], cap, 'snow');
      };
      peak(-10.5, 1.15, 5.4, '#2c4470', '#a8c4e8');
      peak(-3.4, 0.85, 4.6, '#243a64', '#98b4dc');
      peak(4.6, 1.3, 5.6, '#2c4470', '#a8c4e8');
      peak(13, 0.7, 4.4, '#243a64', '#98b4dc');
      b.sow(9).ridge(-0.95, 0.24, 0.8, '#182c4c');
    },
    mid: (b) => {
      b.rect(-HALF, LOW, WIDE, 1.25, b.fade(-1.35, LOW, '#5c88b0', '#2c4c78', '#142440'), 'water');
      b.sow(12);
      for (const _ of rows(60)) b.shine(() => b.rect(b.rnd(6.8, 12.4), b.rnd(-1.9, -1.38), b.rnd(0.12, 0.6), P, '#f0ecd0', 'flat'), 'twinkle');
      for (const [x, h] of [[-15, 2.5], [-13.2, 3], [-11.7, 2.2], [-9.9, 2.7], [-6.2, 2.1], [5.2, 2.3], [7, 2.9], [12.2, 2.6], [13.8, 3.1], [15.4, 2.4]] as const) pine(b, x, -1.66, h, h > 2.55 ? '#1c4438' : '#245044');
      // A bridge of planks out into the water, a boat tied to it.
      b.thing(() => {
        b.rect(-4.4, -1.5, 2.6, 0.1, '#7a5a40', 'planks');
        for (const x of [-4.2, -3.2, -2.1]) b.rect(x, -1.8, 0.09, 0.4, '#5a402c', 'wood');
      });
      b.live('sway', () => b.thing(() => b.poly([[-1.3, -1.5], [0.6, -1.5], [0.3, -1.74], [-1, -1.74]], '#a84c34', 'planks')), 'foot', 0.3);
    },
    near: (b) => {
      b.sow(31);
      b.ridge(-1.9, 0.12, 0.8, '#1c3820', false, 'leaves');
      b.rect(-HALF, LOW, WIDE, 0.7, b.fade(-1.9, LOW, '#24482a', '#0c1c14'), 'leaves');
      const tent = (x: number, w: number, h: number, body: string, dark: string): void => {
        b.thing(() => {
          b.poly([[x - w, -1.92], [x, -1.92 + h], [x + w, -1.92]], body, 'cloth');
          b.poly([[x + w * 0.3, -1.92], [x, -1.92 + h], [x + w, -1.92]], dark, 'cloth');
        });
        b.shine(() => b.poly([[x - w * 0.5, -1.92], [x - w * 0.12, -1.92 + h * 0.74], [x + w * 0.16, -1.92]], b.fade(-1, -1.92, '#ffb84c', '#ffe89c'), 'flat'), 'fire');
        b.glow(x - w * 0.1, -1.6, 2.4, '255,170,80', 0.9);
        b.line([[x - w, -1.92], [x - w - 0.3, -2.02]], P, '#e8dcc0');
      };
      tent(-9.6, 1.1, 1.24, '#c8643c', '#8a3c28');
      tent(11.2, 1, 1.12, '#3c8a80', '#245c58');
      // Fires with a pot, and lights on a string.
      for (const x of [-6, 7.4]) {
        b.thing(() => {
          for (const d of [-1, 1]) b.line([[x + d * 0.34, -1.95], [x, -1.18]], 2 * P, '#5a402c');
          b.disc(x, -1.44, 0.14, '#3c4450', 0.12, 0, 'metal');
          b.line([[x - 0.3, -1.93], [x + 0.3, -1.85]], 3 * P, '#5a3820');
          b.line([[x + 0.3, -1.93], [x - 0.3, -1.85]], 3 * P, '#6a4428');
        });
        b.shine(() => {
          b.poly([[x - 0.16, -1.86], [x - 0.1, -1.68], [x - 0.03, -1.76], [x + 0.04, -1.6], [x + 0.1, -1.72], [x + 0.17, -1.86]], '#ff8a2c', 'flat');
          b.poly([[x - 0.08, -1.86], [x, -1.72], [x + 0.09, -1.86]], '#ffe080', 'flat');
        }, 'fire');
        b.glow(x, -1.7, 3, '255,140,60', 1.2);
      }
      const row = (from: number, to: number, y: number): void => {
        const pts = rows(13).map((k): Point => [from + ((to - from) * k) / 12, y - Math.sin((k / 12) * Math.PI) * 0.34]);
        b.line(pts, P, '#0c1410');
        pts.forEach(([x, py], k) => k % 2 && (b.shine(() => b.disc(x, py - 0.06, 0.05, ['#ffd86c', '#ff8a6c', '#8ce0c0'][k % 3]!, 0.06, 0, 'flat'), 'twinkle'), b.glow(x, py - 0.06, 0.7, '255,200,120', 0.5)));
      };
      row(-14.6, -10, 0.72);
      row(9.4, 14.8, 0.66);
    },
  },

  /** A lake at sundown: hills, a village on stilts, boats and herons in the reeds. */
  raft: {
    dusk: [0.95, 0.72, 0.62],
    air: 0.12,
    swell: 0.5,
    far: (b) => {
      b.rect(-HALF, LOW, WIDE, TALL, b.fade(HIGH, -0.8, '#3c2c6c', '#7a3c80', '#c85c74', '#f48a5c', '#ffc474', '#ffe8a4'), 'flat');
      b.sow(8);
      for (const [x, y, w] of [[-12, 1.5, 4.4], [-7, 0.95, 3.4], [-0.5, 1.7, 5], [6, 1.05, 4.2], [12.6, 1.6, 4.6]] as const) {
        cloud(b, x, y, w, '#b84c74');
        cloud(b, x, y + 0.08, w * 0.76, '#ff9470');
      }
      b.shine(() => {
        b.disc(3.8, -0.3, 0.86, '#fff4c0', 0.86, 0, 'flat');
        for (const [y, w] of [[-0.42, 2], [-0.6, 1.8], [-0.24, 1.9]] as const) b.rect(3.8 - w / 2, y, w, P, '#ffb06c', 'flat');
      });
      b.glow(3.8, -0.3, 6, '255,200,130', 0.7);
      b.sow(14).ridge(-0.42, 0.44, 0.5, '#8a4070');
      b.sow(22).ridge(-0.78, 0.28, 0.6, '#5c2c5c');
      // Geese on their way home.
      b.live('drift', () => rows(7).forEach((k) => {
        const [x, y] = [-5.4 + Math.abs(k - 3) * 0.44 + k * 0.1, 0.62 + (k - 3) * 0.16];
        b.line([[x - 0.12, y + 0.05], [x, y], [x + 0.12, y + 0.06]], P, '#3c1c40');
      }));
    },
    mid: (b) => {
      b.rect(-HALF, LOW, WIDE, 1.55, b.fade(-1.05, LOW, '#ffb478', '#d86c70', '#6c3c74', '#2c2450'), 'water');
      b.sow(19);
      for (const _ of rows(80)) b.shine(() => b.rect(3.8 + b.rnd(-1.4, 1.4) * b.rnd(0.3, 1), b.rnd(-2.2, -1.08), b.rnd(0.14, 0.7), P, '#fff0b8', 'flat'), 'twinkle');
      for (const _ of rows(60)) b.rect(b.rnd(-HALF, HALF), b.rnd(-2.3, -1.12), b.rnd(0.3, 1.2), P, 'rgba(255,190,150,.4)', 'flat');
      const hut = (x: number, k: number): void => {
        b.thing(() => {
          for (const d of [-0.6, -0.2, 0.2, 0.6]) b.rect(x + d * k, -1.6, 0.07, 0.8 * k, '#4c2c2c', 'wood');
          b.rect(x - 0.85 * k, -0.86, 1.7 * k, 0.09, '#7a4c38', 'planks');
          b.rect(x - 0.6 * k, -0.78, 1.2 * k, 0.66 * k, '#a86848', 'planks');
          b.poly([[x - 0.95 * k, -0.78 + 0.6 * k], [x, -0.78 + 1.36 * k], [x + 0.95 * k, -0.78 + 0.6 * k]], '#5c3044', 'tiles');
        });
        b.shine(() => {
          b.rect(x - 0.42 * k, -0.6, 0.26 * k, 0.28 * k, '#ffe08c', 'flat');
          b.rect(x + 0.16 * k, -0.6, 0.26 * k, 0.28 * k, '#ffd070', 'flat');
        }, 'twinkle');
        b.glow(x, -0.4, 1.8 * k, '255,190,100', 0.8);
      };
      hut(-10.8, 1.1);
      hut(-8.3, 0.8);
      hut(10.4, 1);
      hut(13.2, 1.2);
      for (const [x, sail] of [[-4.6, '#f4e0c0'], [7.2, '#e8785c']] as const) b.live('sway', () => b.thing(() => {
        b.poly([[x - 0.75, -1.2], [x + 0.8, -1.2], [x + 0.5, -1.45], [x - 0.5, -1.45]], '#7a4030', 'planks');
        b.rect(x - P, -1.2, 2 * P, 1.5, '#5a3428', 'wood');
        b.poly([[x + 0.06, 0.26], [x + 0.72, -1.02], [x + 0.06, -1.02]], sail, 'cloth');
      }), 'foot', 0.4);
    },
    near: (b) => {
      b.sow(33);
      b.rect(-HALF, LOW, WIDE, 0.62, b.fade(-1.98, LOW, '#8a5a40', '#4c2c2c'), 'planks');
      b.across(0.7, (x) => b.rect(x, LOW, P, 0.6, '#2c1a1c', 'flat'));
      b.across(3.2, (x) => b.thing(() => {
        b.rect(x + 0.5, LOW, 0.16, 1.16, '#7a5038', 'wood');
        b.rect(x + 0.46, -1.5, 0.24, 0.07, '#a87850', 'wood');
      }));
      b.line(rows(65).map((k): Point => [-HALF + k * 0.5, -1.56 - 0.13 * Math.abs(Math.sin((k / 6.4) * Math.PI))]), P * 2, '#d8b070');
      for (const i of [-4, -2, 1, 3]) lantern(b, i * 3.2 + 2.18, -0.86, 0.15, '#f0683c', '255,170,90');
      for (const x of [-14, -7, 6.6, 12]) for (const i of rows(17)) {
        const [dx, h] = [b.rnd(-0.8, 0.8), b.rnd(0.7, 1.5)];
        b.live('sway', () => {
          b.line([[x + dx, -2.1], [x + dx * 1.06, -2.1 + h * 0.6], [x + dx * 1.18, -2.1 + h]], P * 1.4, i % 2 ? '#5c6c3c' : '#7a8444', true);
          if (i % 3 === 0) b.round(x + dx * 1.16 - 0.045, -2.1 + h - 0.16, 0.09, 0.3, 0.04, '#6c3c28');
        });
      }
    },
  },

  /** Roof gardens and domes above the clouds, on a night with a crescent moon. */
  carpet: {
    dusk: [0.8, 0.52, 0.5],
    air: 0.12,
    far: (b) => {
      b.rect(-HALF, LOW, WIDE, TALL, b.fade(HIGH, -1.4, '#140c3c', '#24185c', '#44287c', '#7a3c8c', '#b85c8c'), 'flat');
      b.sow(6);
      b.shine(() => rows(190).forEach((i) => b.rect(b.rnd(-HALF, HALF), b.rnd(-0.3, HIGH), P, P, i % 6 ? '#dcd0ff' : '#ffe0a0', 'flat')), 'twinkle');
      b.shine(() => b.disc(-7.6, 1.1, 0.9, '#fff0c0', 0.9, 0, 'flat'));
      b.disc(-7.24, 1.24, 0.78, '#2c1c64', 0.78, 0, 'flat');
      b.glow(-7.8, 1, 5, '220,200,255', 0.5);
      // A palace far away.
      const dome = (x: number, y: number, r: number, body: string): void => {
        b.rect(x - r * 0.8, -1.6, r * 1.6, y + 1.6, body, 'plaster');
        b.disc(x, y + r * 0.3, r, body, r * 1.05);
        b.poly([[x - r * 0.34, y + r * 1.2], [x, y + r * 1.9], [x + r * 0.34, y + r * 1.2]], body);
        b.rect(x - P / 2, y + r * 1.8, P, 0.2, '#ffd880', 'flat');
      };
      for (const [x, y, r] of [[1.2, -0.1, 0.72], [-0.2, -0.5, 0.42], [2.7, -0.45, 0.46], [6.5, -0.4, 0.5], [9.8, -0.2, 0.62], [12, -0.6, 0.4], [-11.8, -0.4, 0.52], [-14, -0.55, 0.4]] as const) dome(x, y, r, '#6a3c8a');
      for (const [x, h] of [[-1.2, 1.7], [3.8, 1.9], [8.2, 1.6], [11, 1.8], [-12.9, 1.7], [-10.4, 1.5]] as const) {
        b.rect(x - 0.1, -1.6, 0.2, h, '#7a4898', 'plaster');
        b.rect(x - 0.17, -1.6 + h * 0.86, 0.34, 0.07, '#a868b0');
        b.poly([[x - 0.12, -1.6 + h], [x, -1.6 + h + 0.34], [x + 0.12, -1.6 + h]], '#ffd080', 'flat');
      }
      for (const _ of rows(70)) b.shine(() => b.rect(b.rnd(-15, 13), b.rnd(-1.4, -0.35), P, 2 * P, '#ffd87c', 'flat'), 'twinkle');
    },
    mid: (b) => {
      b.sow(15);
      const tower = (x: number, w: number, top: number, roof: string): void => {
        b.thing(() => {
          b.rect(x - w, -2, w * 2, top + 2, '#a8587c', 'brick');
          b.rect(x - w * 1.15, top - 0.12, w * 2.3, 0.12, '#e8a470');
          b.disc(x, top + w * 0.5, w * 0.98, roof, w, 0, 'tiles');
          b.poly([[x - w * 0.36, top + w * 1.36], [x, top + w * 2.05], [x + w * 0.36, top + w * 1.36]], roof);
          b.rect(x - P, top + w * 1.96, 2 * P, 0.24, '#ffe09c', 'flat');
        });
        for (const y of rows(3)) for (const d of [-0.5, 0.5]) {
          b.shine(() => b.arch(x + d * w - w * 0.2, -1.4 + y * 0.62, w * 0.4, 0.4, b.fade(-0.8 + y * 0.6, -1.4 + y * 0.6, '#ffb050', '#ffe8a0'), 'flat'), 'twinkle');
        }
        b.glow(x, -0.6, 2.6, '255,180,100', 0.7);
      };
      tower(-12.6, 0.74, 0.5, '#3c8a9c');
      tower(-8.8, 0.56, 0.14, '#d8a03c');
      tower(-5.8, 0.44, -0.2, '#3c8a9c');
      tower(5.6, 0.5, 0, '#d8a03c');
      tower(9.2, 0.78, 0.46, '#3c8a9c');
      tower(13.4, 0.6, 0.2, '#d8a03c');
      // Clouds that lie between the houses.
      for (const k of rows(13)) cloud(b, -15 + k * 2.5, -1.62 + b.rnd(-0.1, 0.12), b.rnd(2.6, 3.8), k % 2 ? '#b49ce0' : '#d4c0f4');
      for (const [x, y] of [[-10.6, 1.4], [-3.4, 0.7], [3.4, 1.1], [7.4, 1.6], [11.6, 1.35]] as const) lantern(b, x, y, 0.13, '#ff8a3c', '255,180,90');
    },
    near: (b) => {
      b.sow(37);
      // The parapet of a roof garden.
      b.rect(-HALF, LOW, WIDE, 0.94, '#c87c70', 'plaster');
      b.rect(-HALF, -1.72, WIDE, 0.12, '#f0b484');
      b.across(1, (x, i) => {
        b.poly([[x + 0.5, -1.86], [x + 0.74, -2.12], [x + 0.5, -2.38], [x + 0.26, -2.12]], i % 2 ? '#3c7a9c' : '#e0a840', 'tiles');
        b.disc(x + 0.5, -2.12, 0.08, '#fff0cc', 0.08, 0, 'flat');
      });
      b.across(2, (x) => b.thing(() => {
        b.rect(x + 0.1, -1.62, 0.18, 0.34, '#e09c78', 'plaster');
        b.disc(x + 0.19, -1.2, 0.13, '#f0c080', 0.14, 0, 'metal');
      }));
      const palm = (x: number, h: number): void => {
        b.thing(() => {
          b.poly([[x - 0.3, -1.62], [x - 0.36, -1.16], [x + 0.36, -1.16], [x + 0.3, -1.62]], '#3c7a9c', 'tiles');
          b.line([[x, -1.2], [x + 0.1, -1.2 + h * 0.5], [x + 0.04, -1.2 + h]], 0.12, '#8a5c40', true, 'wood');
        });
        b.live('sway', () => b.thing(() => {
          for (const k of rows(9)) {
            const a = 0.2 + (k / 8) * 2.74;
            b.line([[x + 0.04, -1.2 + h], [x + 0.04 + Math.cos(a) * 0.5, -1.14 + h + Math.sin(a) * 0.32], [x + 0.04 + Math.cos(a) * 0.98, -1.28 + h + Math.sin(a) * 0.16]], P * 2.6, k % 2 ? '#3c9458' : '#2c7848', true, 'leaves');
          }
        }), 'foot', 0.4);
      };
      palm(-10.5, 1.2);
      palm(-6.4, 0.9);
      palm(7.4, 1.1);
      palm(11.9, 1.3);
      for (const x of [-12.9, -8.2, 5.2, 9.7, 14.2]) {
        b.shine(() => b.disc(x, -1.46, 0.1, '#ffe090', 0.13, 0, 'flat'), 'fire');
        b.glow(x, -1.44, 1.7, '255,190,100', 0.9);
      }
    },
  },
};
