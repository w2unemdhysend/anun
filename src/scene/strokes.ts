import { Brush, HIGH, LOW, WIDE, type Point, type Stuff } from './brush';
import { SUITS } from './palette';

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
  /**
   * How fast the far, the middle and the near picture go by, in table units a second, for a place that travels. Their ends meet.
   * Behind them is no wall but the open sky (see flight.ts), so the far one leaves it out, and all of them end in the clouds.
   */
  slide?: readonly [far: number, mid: number, near: number];
  /** A band on the near picture, from and to which height, that shows running lights in the colour in play. */
  ribbon?: readonly [number, number];
  /** The height at which it has a ground of its own. The whole place is hung so that this ground and the floor are one. */
  ground?: number;
}

export const HALF = WIDE / 2;
export const TALL = HIGH - LOW;
export const TAU = Math.PI * 2;
/** One pixel. */
export const P = 1 / 24;
export const suit = (i: number): (typeof SUITS)[number] => SUITS[((i % 4) + 4) % 4]!;
export const rows = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

/* ------------------------------------------------------------ things that stand in several places */

export function pine(b: Brush, x: number, y: number, h: number, green: string, snow?: string): void {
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

export function cloud(b: Brush, x: number, y: number, w: number, fill: string): void {
  b.live('drift', () => rows(5).forEach((k) => b.disc(x + (k - 2) * w * 0.18, y, w * (0.2 - Math.abs(k - 2) * 0.045), fill, w * (0.075 - Math.abs(k - 2) * 0.016), 0, 'flat')));
}

/** A row of books. */
export function books(b: Brush, x: number, y: number, w: number, high: number, tones: readonly string[]): void {
  let at = x;
  while (at < x + w - 3 * P) {
    const [wide, tall] = [P * Math.floor(b.rnd(2, 5)), high * b.rnd(0.68, 0.96)];
    b.rect(at, y, wide, tall, b.pick(tones));
    if (wide > 2 * P) b.rect(at, y + tall * 0.7, wide, P, '#e8cc88', 'flat');
    at += wide;
    if (b.rnd() < 0.08) at += 3 * P;
  }
}

export function bottle(b: Brush, x: number, y: number, h: number, fill: string): void {
  b.round(x - h * 0.17, y, h * 0.34, h * 0.62, h * 0.07, fill);
  b.rect(x - h * 0.06, y + h * 0.56, h * 0.12, h * 0.38, fill);
  b.rect(x - h * 0.12, y + h * 0.18, h * 0.24, h * 0.2, '#efe2c0', 'flat');
  b.rect(x - h * 0.17 + P, y + h * 0.1, P, h * 0.42, '#ffffff', 'flat');
}

export function gear(b: Brush, x: number, y: number, r: number, teeth: number, fill: string, dark: string): void {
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
export function lantern(b: Brush, x: number, y: number, r: number, body: string, rgb: string): void {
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
export function sign(b: Brush, x: number, y: number, h: number, i: number): void {
  b.round(x - h * 0.36, y - h / 2, h * 0.72, h, 2 * P, '#f4ecd8');
  b.rect(x - h * 0.36 + 2 * P, y - h / 2 + 2 * P, h * 0.72 - 4 * P, h - 4 * P, suit(i).base);
  b.disc(x, y, h * 0.2, '#f8f0de', h * 0.32, -0.5, 'flat');
  b.poly([[x, y + h * 0.17], [x + h * 0.12, y], [x, y - h * 0.17], [x - h * 0.12, y]], suit(i).base, 'flat');
}

/** `more` is what grows on it. */
export function bush(b: Brush, x: number, y: number, w: number, h: number, tones: readonly string[], more?: () => void): void {
  b.live('sway', () => {
    b.thing(() => {
  
    for (const k of rows(Math.ceil(w * 9))) b.disc(x + b.rnd(-0.5, 0.5) * w, y + b.rnd(0, 0.55) * h, b.rnd(0.24, 0.42) * h, tones[k % tones.length]!, b.rnd(0.2, 0.36) * h, 0, 'leaves');
    });
    more?.();
  }, 'foot', 0.5);
}

/** Panes in rows; some are lit, and in some of those somebody is home. */
export function panes(b: Brush, x: number, y: number, nx: number, ny: number, w: number, h: number, gx: number, gy: number, some: number, warm: readonly string[], dark: string, frame: string, rgb: string): void {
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
export function fire(b: Brush, x: number, y: number, w: number, h: number): void {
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

export function pillar(b: Brush, x: number, y: number, w: number, h: number, tone: string, stuff: Stuff = 'stone'): void {
  b.thing(() => {
    b.rect(x - w / 2, y, w, h, tone, stuff);
    b.rect(x - w * 0.68, y, w * 1.36, 0.14, tone);
    b.rect(x - w * 0.6, y + 0.14, w * 1.2, 0.07, tone);
    b.rect(x - w * 0.6, y + h - 0.2, w * 1.2, 0.08, tone);
    b.rect(x - w * 0.72, y + h - 0.12, w * 1.44, 0.14, tone);
  });
}
