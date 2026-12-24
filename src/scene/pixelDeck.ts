import { DRAW2, REVERSE, SKIP } from '../games/anun/engine';
import { BACK_RIM, blend, FOUR, INK_WHITE, needsBar, noise, type Ctx } from './cardInk';
import { NIGHT } from './brushes';
import { SUITS, type SuitTone } from './palette';

/**
 * A 16-bit role-playing game on a cartridge. The whole card is one picture of 40 by 60 pixels: border, letters and
 * pattern share the same grid, so no pixel is larger than another and none sits between two others.
 */
const U = 5;
const W = 40;
const H = 60;

class Grid {
  private readonly at: (string | undefined)[] = [];
  get(i: number, j: number): string | undefined {
    return this.at[j * W + i];
  }
  set(i: number, j: number, color: string): void {
    if (i >= 0 && j >= 0 && i < W && j < H) this.at[j * W + i] = color;
  }
  box(i: number, j: number, w: number, h: number, color: string): void {
    for (let y = j; y < j + h; y++) for (let x = i; x < i + w; x++) this.set(x, y, color);
  }
  /** Only the part that is still free gets a colour. */
  fill(color: (i: number, j: number) => string): void {
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (!this.get(i, j)) this.set(i, j, color(i, j));
  }
  sprite(rows: readonly string[], i: number, j: number, color: string | ((bit: string, x: number, y: number) => string)): void {
    rows.forEach((row, y) => [...row].forEach((bit, x) => bit !== '.' && this.set(i + x, j + y, typeof color === 'string' ? color : color(bit, x, y))));
  }
  /** A sprite with a line of one pixel around it and a foot of `deep` pixels under it. */
  cut(rows: readonly string[], i: number, j: number, ink: string, side: string, line: string, deep = 1): void {
    for (let d = 0; d <= deep; d++) for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]] as const) this.sprite(rows, i + dx, j + dy + d, line);
    for (let d = deep; d > 0; d--) this.sprite(rows, i, j + d, side);
    this.sprite(rows, i, j, ink);
  }
  /** Whatever is drawn on the upper left half appears turned around on the other one. */
  twin(draw: (set: (i: number, j: number, color: string) => void) => void): void {
    draw((i, j, color) => {
      this.set(i, j, color);
      this.set(W - 1 - i, H - 1 - j, color);
    });
  }
  /** Runs of one colour are one rectangle. Each reaches a hair under its neighbour, or the seams would show as a net. */
  paint(c: Ctx): void {
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; ) {
        const color = this.get(i, j)!;
        let n = 1;
        while (i + n < W && this.get(i + n, j) === color) n++;
        c.fillStyle = color;
        c.fillRect(i * U, j * U, n * U + 0.7, U + 0.7);
        i += n;
      }
    }
  }
}

/** Twice the size with the staircases smoothed out: the well-known Scale2x rule. Every new pixel is as large as any other. */
export function twiceAsLarge(rows: readonly string[]): string[] {
  const at = (x: number, y: number): string => rows[y]?.[x] ?? '.';
  return rows.flatMap((row, y) => {
    let [top, low] = ['', ''];
    for (let x = 0; x < row.length; x++) {
      const [e, up, left, right, down] = [at(x, y), at(x, y - 1), at(x - 1, y), at(x + 1, y), at(x, y + 1)];
      const flat = up === down || left === right;
      top += (!flat && left === up ? left : e) + (!flat && up === right ? right : e);
      low += (!flat && left === down ? left : e) + (!flat && down === right ? right : e);
    }
    return [top, low];
  });
}

const rowsOf = (bits: string, w: number): string[] => Array.from({ length: bits.length / w }, (_, i) => bits.slice(i * w, i * w + w));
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
].map((bits) => rowsOf(bits, 7));
const BIG = DIGITS.map(twiceAsLarge);

const SMALL: Record<string, string[]> = {
  2: ['.###.', '##.##', '...##', '..##.', '.##..', '##...', '#####'],
  4: ['##.##', '##.##', '##.##', '#####', '...##', '...##', '...##'],
};
const PLUS_SMALL = ['...', '...', '.#.', '###', '.#.', '...', '...'];
const GAP = '..........';
const PLUS_BIG = [GAP, GAP, ...Array.from({ length: 10 }, (_, y) => (y > 2 && y < 7 ? '##########' : '...####...')), GAP, GAP];
const beside = (a: readonly string[], b: readonly string[]): string[] => a.map((row, i) => `${row}.${b[i]!}`);
/** +2 and +4 for the middle (22 wide) and for the corner (9 wide). */
const plusBig = (n: number): string[] => beside(PLUS_BIG, twiceAsLarge(SMALL[n]!)).map((row) => `${row.slice(0, 10)}.${row.slice(10)}`);
const plusSmall = (n: number): string[] => beside(PLUS_SMALL, SMALL[n]!);

/** A ring with a bar across it. */
const ringOf = (n: number, inner: number, bar: number): string[] =>
  Array.from({ length: n }, (_, y) =>
    Array.from({ length: n }, (_, x) => {
      const [a, b] = [x + 0.5 - n / 2, y + 0.5 - n / 2];
      const r = Math.hypot(a, b);
      return r < n / 2 + 0.1 && (r > inner || Math.abs(a + b) < bar) ? '#' : '.';
    }).join(''),
  );
/** Two arrows, one the other turned around. */
const arrowsOf = (w: number, head: number, shaft: number): string[] => {
  const h = head * 2 + 1;
  const one = Array.from({ length: h }, (_, y) => {
    const d = Math.abs(y - head);
    const tip = Math.min(w, w - head * 2 + 1 + (head - d) * 2);
    return Array.from({ length: w }, (_, x) => ((x >= w - head * 2 && x < tip) || (d <= shaft && x < w - head * 2) ? '#' : '.')).join('');
  });
  return [...one, ...one.map((row) => [...row].reverse().join('')).reverse()];
};
const SKIP_BIG = ringOf(18, 5.4, 2.6);
const SKIP_SMALL = ringOf(9, 2.9, 1.1);
const TURN_BIG = arrowsOf(18, 4, 1);
const TURN_SMALL = arrowsOf(9, 2, 0);

/** The four suit signs, seven and five pixels wide. */
const SUIT_7 = [
  ['...#...', '...#...', '..###..', '..###..', '.#####.', '.#####.', '#######'],
  ['..###..', '.#####.', '#######', '#######', '#######', '.#####.', '..###..'],
  ['.......', '.#####.', '.#####.', '.#####.', '.#####.', '.#####.', '.......'],
  ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'],
];
const SUIT_5 = [
  ['..#..', '..#..', '.###.', '.###.', '#####'],
  ['.###.', '#####', '#####', '#####', '.###.'],
  ['#####', '#####', '#####', '#####', '#####'],
  ['..#..', '#####', '.###.', '.###.', '.#.#.'],
];
/** A gem with a field for each suit: the number is the place in FOUR, x the lead between the fields. */
const GEM_SMALL = ['..0x1..', '.00x11.', '000x111', '000x111', 'xxxxxxx', '222x333', '222x333', '.22x33.', '..2x3..'];
const GEM_BIG = Array.from({ length: 24 }, (_, y) =>
  Array.from({ length: 20 }, (_, x) => {
    const [a, b] = [x + 0.5 - 10, y + 0.5 - 12];
    if (Math.abs(b) > 12 - Math.abs(a) * 0.6) return '.';
    return Math.abs(a) < 1 || Math.abs(b) < 1 ? 'x' : String((a > 0 ? 1 : 0) + (b > 0 ? 2 : 0));
  }).join(''),
);

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Bands of colour melting into each other through a checkered pattern. `t` runs from 0 to 1. */
function dither(shades: readonly string[], t: number, i: number, j: number): string {
  // The lower half takes its pattern from the upper one, or the card would differ from end to end.
  const [x, y] = j < H / 2 ? [i, j] : [W - 1 - i, H - 1 - j];
  const v = Math.max(0, Math.min(0.999, t)) * (shades.length - 1);
  return shades[Math.floor(v) + (v % 1 > (BAYER[(y % 4) * 4 + (x % 4)]! + 0.5) / 16 ? 1 : 0)]!;
}

/** How many pixels a place lies inside the rounded edge of the card. */
function inset(i: number, j: number, r = 4): number {
  const [x, y] = [Math.min(i + 0.5, W - i - 0.5), Math.min(j + 0.5, H - j - 0.5)];
  return x < r && y < r ? r - Math.hypot(r - x, r - y) : Math.min(x, y);
}

/** A window of the game: a dark line, a light one, and corners knocked off. */
function pane(g: Grid, i: number, j: number, w: number, h: number, fill: string, light: string, dark: string): void {
  g.box(i, j - 1, w, h + 2, dark);
  g.box(i - 1, j, w + 2, h, dark);
  g.box(i + 1, j, w - 2, h, light);
  g.box(i, j + 1, w, h - 2, light);
  g.box(i + 2, j + 1, w - 4, h - 2, fill);
  g.box(i + 1, j + 2, w - 2, h - 4, fill);
}

function shellOf(g: Grid, edge: string, rim: (i: number, j: number) => string): void {
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const d = inset(i, j);
      if (d < 1) g.set(i, j, edge);
      else if (d < 2) g.set(i, j, rim(i, j));
    }
  }
}

/** Rank and suit in two opposite corners, each on a dark tab. */
function tabs(g: Grid, rank: number, suit: number, tone: SuitTone, symbols: boolean): void {
  const pit = blend(tone.deep, '#000000', 0.45);
  const signs = symbols && suit >= 0;
  const bar = needsBar(rank);
  const low = signs ? 23 : 14;
  g.twin((set) => {
    const stamp = (rows: readonly string[], i: number, j: number, color: string | ((bit: string) => string)): void =>
      rows.forEach((row, y) => [...row].forEach((bit, x) => bit !== '.' && set(i + x, j + y, typeof color === 'string' ? color : color(bit))));
    for (let j = 2; j < low; j++) for (let i = 2; i < 13; i++) if (inset(i, j) >= 2 && !(i === 12 && j === low - 1)) set(i, j, pit);
    if (rank === 13) stamp(GEM_SMALL, 4, 3, (bit) => (bit === 'x' ? pit : SUITS[FOUR[Number(bit)]!]!.base));
    else if (rank === 14 || rank === DRAW2) stamp(plusSmall(rank === 14 ? 4 : 2), 3, 4, INK_WHITE);
    else if (rank === SKIP) stamp(SKIP_SMALL, 3, 3, INK_WHITE);
    else if (rank === REVERSE) stamp(TURN_SMALL, 3, 3, INK_WHITE);
    else {
      stamp(DIGITS[rank]!, 4, 3, INK_WHITE);
      if (bar) for (let i = 5; i < 10; i++) set(i, 13, INK_WHITE);
    }
    if (signs) stamp(SUIT_7[suit]!, 4, 15, blend(tone.light, '#ffffff', 0.4));
  });
}

function sign(g: Grid, rank: number, tone: SuitTone): void {
  const pit = blend(tone.deep, '#000000', 0.6);
  const side = blend(tone.base, tone.dark, 0.35);
  if (rank === DRAW2) {
    for (const [i, j, fill] of [[19, 17, tone.light], [9, 26, tone.base]] as const) {
      g.box(i - 1, j - 1, 14, 19, pit);
      g.box(i, j, 12, 17, INK_WHITE);
      g.box(i + 1, j + 1, 10, 15, fill);
    }
    g.cut(plusBig(2), 9, 23, INK_WHITE, side, pit, 1);
  } else if (rank === SKIP || rank === REVERSE) g.cut(rank === SKIP ? SKIP_BIG : TURN_BIG, 11, 21, INK_WHITE, side, pit, 2);
  else {
    const up = needsBar(rank) ? 3 : 0;
    g.cut(BIG[rank]!, 13, 21 - up, INK_WHITE, side, pit, 2);
    if (up) {
      g.box(15, 41, 10, 2, side);
      g.box(15, 40, 10, 2, INK_WHITE);
    }
  }
}

export const pixelDeck = {
  /** The coloured part and its edge, without a sign. */
  ground(g: Grid, suit: number, rank: number): void {
    const tone = SUITS[suit]!;
    shellOf(g, blend(tone.deep, '#000000', 0.35), () => blend(tone.light, '#ffffff', 0.2));
    // Brightest around the window, as if the screen lit the card.
    const shades = [blend(tone.light, tone.base, 0.1), tone.base, tone.base, blend(tone.base, tone.dark, 0.5), tone.dark];
    g.fill((i, j) => dither(shades, Math.hypot((i + 0.5 - W / 2) / 24, (j + 0.5 - H / 2) / 34) * 1.25 - 0.45, i, j));
    // Stars of the title screen.
    const star = blend(tone.light, '#ffffff', 0.55);
    g.twin((set) => {
      for (let k = 0; k < 3; k++) {
        const i = 16 + k * 8 + Math.floor(noise(suit * 100 + rank * 7 + k) * 5);
        const j = 5 + Math.floor(noise(suit * 60 + rank * 11 + k * 5) * 5);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) set(i + dx, j + dy, tone.light);
        set(i, j, star);
      }
    });
  },
  face(c: Ctx, suit: number, rank: number, symbols: boolean): void {
    const g = new Grid();
    const tone = SUITS[suit] ?? NIGHT;
    const line = blend(tone.deep, '#000000', 0.6);
    if (suit >= 0) pixelDeck.ground(g, suit, rank);
    else {
      const field = (i: number, j: number): string => SUITS[FOUR[(i < W / 2 ? 0 : 1) + (j < H / 2 ? 0 : 2)]!]!.base;
      shellOf(g, '#08060a', field);
      g.box(W / 2 - 1, 2, 2, H - 4, NIGHT.deep);
      g.box(2, H / 2 - 1, W - 4, 2, NIGHT.deep);
      g.fill(field);
    }
    pane(g, 7, 14, 26, 32, tone.deep, tone.light, line);
    if (suit >= 0) sign(g, rank, tone);
    else {
      if (rank === 14) {
        [2, 1, 0, 3].forEach((k, n) => {
          const [i, j] = [8 + n * 6, 18 + (n % 3 ? 0 : 1)];
          g.box(i, j, 6, 10, INK_WHITE);
          g.box(i + 1, j + 1, 4, 8, SUITS[k]!.base);
        });
        g.cut(plusBig(4), 9, 29, INK_WHITE, NIGHT.base, line, 1);
      } else g.cut(GEM_BIG.map((row) => row.replaceAll(/[^.]/g, '#')), 10, 18, line, line, INK_WHITE, 0);
      if (rank === 13) g.sprite(GEM_BIG, 10, 18, (bit) => (bit === 'x' ? line : SUITS[FOUR[Number(bit)]!]!.base));
      if (symbols) {
        for (const [k, i, j] of [[0, 13, 5], [1, 27, 5], [3, 8, 50], [2, 22, 50]] as const) g.cut(SUIT_5[k]!, i, j, '#ffffff', line, line, 0);
      }
    }
    tabs(g, rank, suit, tone, symbols);
    g.paint(c);
  },
  back(c: Ctx): void {
    const g = new Grid();
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (inset(i, j) < 1) g.set(i, j, BACK_RIM);
    // A dungeon wall around the save point.
    g.fill((i, j) => {
      const [x, y] = j < H / 2 ? [i, j] : [W - 1 - i, H - 1 - j];
      const row = Math.floor(y / 3);
      const brick = Math.floor((x + (row % 2) * 3) / 6);
      if (y % 3 === 2 || (x + (row % 2) * 3) % 6 === 5) return '#1c0d3a';
      const v = noise(brick * 7 + row * 13);
      return y % 3 === 0 ? (v > 0.6 ? '#9a63dd' : '#7a45bd') : v > 0.6 ? '#7a45bd' : '#5a2f96';
    });
    pane(g, 9, 14, 22, 32, '#140828', '#46d8e8', '#0b0418');
    for (const [i, j] of [[11, 17], [28, 17], [11, 42], [28, 42]] as const) g.box(i, j, 1, 1, '#46d8e8');
    const gem = twiceAsLarge(['...12...', '.111222.', '11112222', '11113322', '11333322', '13333444', '33334444', '.333444.', '...34...']);
    const paints: Record<string, string> = { 1: '#ffe9b0', 2: '#ff9a3d', 3: '#ff5d7a', 4: '#a8246e' };
    g.cut(gem, 12, 21, '#fff', '#fff', '#fff6e6', 0);
    g.sprite(gem, 12, 21, (bit) => paints[bit]!);
    g.paint(c);
  },
  /** For the test of the pattern: only what lies under the sign. */
  picture(c: Ctx, suit: number, rank: number): void {
    const g = new Grid();
    pixelDeck.ground(g, suit, rank);
    g.paint(c);
  },
};
