import { chalk } from './fonts/chalk';
import { charsOf, inkOf, type Face } from './fonts/face';
import { forged } from './fonts/forged';
import { hand } from './fonts/hand';
import { pixel } from './fonts/pixel';
import { chance, type Contour } from './fonts/strokes';
import { SIZES, type FontId, type TextBox } from './meme';

export type Pen = CanvasRenderingContext2D;

export interface Line {
  s: string;
  /** Its left end and the line it stands on. */
  x: number;
  y: number;
  /** Its width, already narrowed. */
  w: number;
  /** Below 1: a long word that had to be made narrower. */
  k: number;
}

/** Where the lines of a piece of text lie around its middle, in the units of the sheet, before it is turned. */
export interface Laid {
  lines: Line[];
  /** The frame around the middle that holds everything drawn, with outlines and plates. It is as wide as the box where the text keeps to one side, or where there is none yet. */
  w: number;
  h: number;
  /** The same without the empty side. x and y are its left upper corner. */
  ink: { x: number; y: number; w: number; h: number };
  /** A word was too long for the box and had to be broken. */
  broken: boolean;
}

/* ------------------------------------------------------------ typefaces */

/** Everything about letters is counted in hundredths of their size. */
const EM = 100;

interface Style {
  /** A cut of the two installed typefaces, at 100 px. Our own faces take the characters they do not have from it. */
  font: string;
  face?: Face;
  line: number;
  /** Height of a capital, and the room between words. */
  cap: number;
  space: number;
  /** How narrow the letters are, and how much air is between them. */
  narrow?: number;
  air?: number;
  /** How thick the outline is. */
  rim: number;
}
const own = (face: Face, rim: number, weight = 700): Style => ({ font: `${weight} 100px 'Rubik Variable'`, face, line: face.line, cap: 70, space: face.space, rim });
const STYLES: Record<FontId, Style> = {
  classic: { font: "900 100px 'Rubik Variable'", line: 0.98, cap: 70, space: 23, narrow: 0.76, rim: 7.5 },
  plain: { font: "600 100px 'Rubik Variable'", line: 1.08, cap: 70, space: 25, rim: 6.5 },
  slant: { font: "italic 800 100px 'Rubik Variable'", line: 1.04, cap: 70, space: 25, rim: 7 },
  wide: { font: "900 100px 'Unbounded Variable'", line: 1.12, cap: 75, space: 30, rim: 7.5 },
  thin: { font: "300 100px 'Unbounded Variable'", line: 1.18, cap: 75, space: 34, air: 5, rim: 5.5 },
  hand: own(hand, 6.5),
  chalk: own(chalk, 6.5),
  pixel: own(pixel, 10, 600),
  forged: own(forged, 6, 900),
};

interface Row {
  s: string;
  w: number;
  up: number;
  down: number;
  shape?: Contour[];
  detail?: { tone: number; shape: Contour[] }[];
  /** Characters from the installed typefaces. */
  rest: { s: string; x: number }[];
  path?: Path2D;
  layers?: { tone: number; path: Path2D }[];
}
/** A line is measured once. The editor asks for the same ones with every movement of a finger. */
const rows = new Map<string, Row>();
const FULL = 1500;

const spaced = (g: Pen, px: number): void => {
  if ('letterSpacing' in g) g.letterSpacing = `${px}px`;
};

function rowOf(g: Pen, font: FontId, s: string): Row {
  const key = `${font} ${s}`;
  const known = rows.get(key);
  if (known) return known;
  if (rows.size > FULL) rows.clear();
  const { font: css, face, narrow = 1, air = 0, cap, space } = STYLES[font];
  g.font = css;
  let row: Row;
  if (face) {
    const { shape, detail, rest, w, up, down } = inkOf(face, s, (t) => g.measureText(t).width);
    row = { s, w, up, down, shape, detail, rest };
  } else {
    row = { s, w: 0, up: 0, down: 0, rest: [] };
    spaced(g, air);
    // Word by word: the room between them is ours.
    for (const word of s.split(' ')) {
      if (row.w || row.rest.length) row.w += space;
      if (!word) continue;
      const m = g.measureText(word);
      row.rest.push({ s: word, x: row.w / narrow });
      row.w += (m.width - air) * narrow;
      [row.up, row.down] = [Math.max(row.up, m.actualBoundingBoxAscent ?? cap), Math.max(row.down, m.actualBoundingBoxDescent ?? 0)];
    }
    spaced(g, 0);
  }
  rows.set(key, row);
  return row;
}

/** Everything measured or drawn with a stand-in for a typeface. */
function forget(): void {
  for (const kept of [rows, halos, prints, once]) kept.clear();
  room = 0;
}

let loading: Promise<void> | null = null;
/** Waits for the typefaces, so that nothing is measured with a stand-in. Never fails: with a stand-in one can still write. */
export const lettersReady = (): Promise<void> =>
  (loading ??= (async () => {
    // A part of a typeface that comes later, for rare characters, changes widths once more.
    document.fonts.addEventListener?.('loadingdone', forget);
    // The slanted cut is a file of its own, which nothing else in the game uses.
    await import('@fontsource-variable/rubik/wght-italic.css').catch(() => null);
    await Promise.all([...new Set(Object.values(STYLES).map((s) => s.font))].map((f) => document.fonts.load(f, 'Aя₴').catch(() => null)));
    forget();
  })());

/* -------------------------------------------------------------- layout */

/** What a look adds around the letters: left, top, right, bottom. */
function around({ k, f }: TextBox): readonly [number, number, number, number] {
  const { rim } = STYLES[f];
  switch (k) {
    case 'outline':
      return [rim, rim, rim, rim];
    case 'shadow':
      return [0, 0, DROP, DROP];
    case 'plate':
      return [PAD, 14, PAD, 14];
    case 'sticker':
      return [RIM + 2, RIM + 2, RIM + 2, RIM + 5];
    case 'glow':
      return [3, 3, 3, 3];
    case 'hot':
      return [6, 6, 6, 6];
    default:
      return [0, 0, 0, 0];
  }
}

const NARROWEST = 0.7;

/** Breaks a text into lines no wider than `max`. */
function breakUp(g: Pen, font: FontId, text: string, max: number): { lines: { row: Row; k: number }[]; broken: boolean } {
  const width = (s: string): number => rowOf(g, font, s).w;
  const { space } = STYLES[font];
  let broken = false;
  /** Parts of a word that is too long even when it is narrow. */
  const cut = (word: string): string[] => {
    if (width(word) * NARROWEST <= max) return [word];
    const parts = word.split(/(?<=[-–—/])(?=.)/u);
    if (parts.length > 1) {
      const out: string[] = [];
      for (const p of parts) {
        if (out.length && width(out.at(-1)! + p) * NARROWEST <= max) out[out.length - 1] += p;
        else out.push(p);
      }
      return out.flatMap(cut);
    }
    broken = true;
    const chars = charsOf(word);
    const size = chars.map(width);
    const share = size.reduce((a, b) => a + b, 0) / Math.min(chars.length, Math.ceil((width(word) * NARROWEST) / max));
    const out = [''];
    let used = 0;
    chars.forEach((ch, i) => {
      // A letter belongs to the part its middle lies in.
      if (out.at(-1) && used + size[i]! / 2 > share * out.length) out.push('');
      out[out.length - 1] += ch;
      used += size[i]!;
    });
    return out;
  };
  const lines = text.split('\n').flatMap((par) => {
    const out: { s: string; w: number }[] = [];
    const words = par.split(/ +/).filter(Boolean);
    // A word of one letter does not stay behind at the end of a line.
    for (let i = words.length - 2; i >= 0; i--) if (/^\p{L}$/u.test(words[i]!) && width(`${words[i]} ${words[i + 1]}`) <= max) words.splice(i, 2, `${words[i]} ${words[i + 1]}`);
    for (const word of words)
      for (const [i, s] of (width(word) > max ? cut(word) : [word]).entries()) {
        const last = out.at(-1);
        const w = width(s);
        if (last && !i && last.w + space + w <= max) [last.s, last.w] = [`${last.s} ${s}`, last.w + space + w];
        else out.push({ s, w });
      }
    return out.length ? out.map((l) => l.s) : [''];
  });
  return {
    broken,
    lines: lines.map((s) => {
      const row = rowOf(g, font, s);
      return { row, k: Math.min(1, max / (row.w || 1)) };
    }),
  };
}

export function lay(g: Pen, box: TextBox, sheetW: number): Laid {
  const { line, cap } = STYLES[box.f];
  const u = (box.z * sheetW) / EM;
  const [left, top, right, bottom] = around(box);
  const full = (box.w * sheetW) / u;
  const text = box.s.normalize('NFC');
  const { lines, broken } = breakUp(g, box.f, box.up ? text.toLocaleUpperCase('uk') : text, Math.max(EM * 0.3, full - left - right));
  const lead = line * EM * (box.k === 'sticker' || box.k === 'outline' ? 1.04 : box.k === 'plate' ? 1.12 : 1);
  // The middle is the middle of the capitals, whatever hangs below: the line stays where it is while somebody types.
  const base = (i: number): number => (i - (lines.length - 1) / 2) * lead + cap / 2;
  const out = lines.map(({ row, k }, i): Line => {
    const w = row.w * k;
    const x = box.al === 'l' ? left - full / 2 : box.al === 'r' ? full / 2 - right - w : (left - right - w) / 2;
    return { s: row.s, x: x * u, y: base(i) * u, w: w * u, k };
  });
  const seen = lines.flatMap(({ row }, i) => (row.w ? [{ row, l: out[i]!, y: base(i) }] : []));
  if (!seen.length) return { lines: out, w: full * u, h: lines.length * lead * u, ink: { x: 0, y: 0, w: 0, h: 0 }, broken };
  const [x1, x2] = [Math.min(...seen.map(({ l }) => l.x)) - left * u, Math.max(...seen.map(({ l }) => l.x + l.w)) + right * u];
  const [y1, y2] = [Math.min(...seen.map(({ row, y }) => y - Math.max(row.up, box.k === 'plate' ? cap : 0))) - top, Math.max(...seen.map(({ row, y }) => y + row.down)) + bottom].map((v) => v * u) as [number, number];
  return { lines: out, w: 2 * Math.max(-x1, x2), h: 2 * Math.max(-y1, y2), ink: { x: x1, y: y1, w: x2 - x1, h: y2 - y1 }, broken };
}

/** The largest size of letters, up to `most`, at which the text stays within the width of its box and within `maxH` (in the sheet's units). */
export function fit(g: Pen, box: TextBox, sheetW: number, maxH: number, most: number): number {
  const largest = (good: (l: Laid) => boolean): number => {
    const works = (z: number): boolean => {
      const l = lay(g, { ...box, z }, sheetW);
      return l.h <= maxH && l.w <= box.w * sheetW + 0.01 && good(l);
    };
    if (works(most)) return most;
    let [low, high]: [number, number] = [SIZES.min, most];
    for (let i = 0; i < 11; i++) {
      const z = (low + high) / 2;
      if (works(z)) low = z;
      else high = z;
    }
    return low;
  };
  const whole = largest((l) => !l.broken && l.lines.every((x) => x.k > 0.84));
  const any = largest(() => true);
  // One endless word must not make everything tiny: then it may be broken.
  return whole > any * 0.4 ? whole : any;
}

/* ------------------------------------------------------------- colours */

type Rgb = readonly [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb;
const css = (c: Rgb, a = 1): string => `rgb(${c.map((v) => Math.round(Math.max(0, Math.min(255, v)))).join(' ')} / ${a})`;
const mixed = (a: Rgb, b: Rgb, k: number): Rgb => a.map((v, i) => v + (b[i]! - v) * k) as unknown as Rgb;
/** How bright it looks, 0..1. */
const bright = (c: Rgb): number => c.reduce((sum, v, i) => sum + (v / 255 <= 0.04 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i]!, 0);
const NIGHT: Rgb = [20, 16, 20];
const SNOW: Rgb = [255, 255, 255];
/** What stands out behind letters of this colour: dark, unless they are dark themselves. */
const against = (c: Rgb, dark = 0.17): Rgb => (bright(c) > dark ? NIGHT : SNOW);

/* ------------------------------------------------------------- drawing */

/** Lengths of the looks, in hundredths of the size. */
const DROP = 7;
const PAD = 22;
const RIM = 11.5;

function pathOf(shapes: readonly Contour[]): Path2D {
  const path = new Path2D();
  for (const { p, soft } of shapes) {
    const n = p.length;
    if (soft) {
      path.moveTo((p[n - 2]! + p[0]!) / 2, (p[n - 1]! + p[1]!) / 2);
      for (let i = 0; i < n; i += 2) path.quadraticCurveTo(p[i]!, p[i + 1]!, (p[i]! + p[(i + 2) % n]!) / 2, (p[i + 1]! + p[(i + 3) % n]!) / 2);
    } else for (let i = 0; i < n; i += 2) path[i ? 'lineTo' : 'moveTo'](p[i]!, p[i + 1]!);
    path.closePath();
  }
  return path;
}

/** Paths are made when a line is drawn for the first time. The points are not needed after that. */
function ready(row: Row): void {
  if (!row.shape) return;
  row.path = pathOf(row.shape);
  row.layers = row.detail!.map((d) => ({ tone: d.tone, path: pathOf(d.shape) }));
  delete row.shape;
  delete row.detail;
}

/** One line, ready to be drawn in hundredths of its size. */
interface Run {
  g: Pen;
  row: Row;
  font: FontId;
  /** How much narrower than usual. */
  k: number;
}

function letters({ g, row, font }: Run, how: 'fill' | 'stroke'): void {
  ready(row);
  if (row.path) g[how](row.path);
  if (!row.rest.length) return;
  const { font: face, narrow = 1, air = 0 } = STYLES[font];
  g.font = face;
  spaced(g, air);
  if (narrow !== 1) {
    g.save();
    g.scale(narrow, 1);
  }
  for (const { s, x } of row.rest) g[how === 'fill' ? 'fillText' : 'strokeText'](s, x, 0);
  if (narrow !== 1) g.restore();
  spaced(g, 0);
}

/** Letters grown by r on all sides. `rough`: it will be blurred anyway. */
function grown(run: Run, r: number, color: string, rough = false): void {
  const { g, font, k } = run;
  g.strokeStyle = color;
  g.lineWidth = r * 2;
  // Squares stay square.
  g.lineJoin = font === 'pixel' ? 'miter' : 'round';
  const narrow = k * (STYLES[font].narrow ?? 1);
  if (rough || narrow > 0.97) return letters(run, 'stroke');
  // The pen is narrowed together with the letters. Two strokes side by side make it round again.
  const shift = (r * (1 - narrow)) / k;
  for (const x of [-shift, shift]) {
    g.save();
    g.translate(x, 0);
    letters(run, 'stroke');
    g.restore();
  }
}

/** Chalk lets the ground through. */
const grains = new Map<string, CanvasPattern | null>();
const TILE = 256;
function grain(g: Pen, color: string): CanvasPattern | string {
  let p = grains.get(color);
  if (p === undefined) {
    if (grains.size > 24) grains.clear();
    const c = document.createElement('canvas');
    c.width = c.height = TILE;
    const q = c.getContext('2d')!;
    q.fillStyle = color;
    q.fillRect(0, 0, TILE, TILE);
    q.globalCompositeOperation = 'destination-out';
    const at = (i: number, s: number): number => chance(i, s) * TILE;
    q.lineCap = 'round';
    // Lines from the grain of the board, then holes that lie closer together in some places.
    for (let i = 0; i < 90; i++) {
      const [x, y, l] = [at(i, 1), at(i, 2), 14 + chance(i, 3) * 44];
      q.strokeStyle = `rgb(0 0 0 / ${0.12 + chance(i, 4) * 0.3})`;
      q.lineWidth = 0.7 + chance(i, 5) * 1.5;
      for (const [dx, dy] of [[0, 0], [-TILE, 0], [0, TILE], [-TILE, TILE]] as const) {
        q.beginPath();
        q.moveTo(x + dx, y + dy);
        q.lineTo(x + dx + l, y + dy - l * 0.55);
        q.stroke();
      }
    }
    for (let i = 0; i < 3400; i++) {
      const [x, y] = [at(i, 6), at(i, 7)];
      const thick = 0.5 + 0.5 * Math.sin((x / TILE) * 12.566 + Math.sin((y / TILE) * 6.283) * 1.6) * Math.cos((y / TILE) * 18.85);
      if (chance(i, 8) > 0.25 + thick * 0.75) continue;
      const r = 0.5 + chance(i, 9) ** 3 * 2.1;
      q.fillStyle = `rgb(0 0 0 / ${0.5 + chance(i, 10) * 0.5})`;
      q.fillRect(x, y, r * 1.6, r);
    }
    p = g.createPattern(c, 'repeat');
    p?.setTransform(new DOMMatrix().scale(0.62));
    grains.set(color, p);
  }
  return p ?? color;
}

/** The letters themselves. What they are made of depends on the typeface. */
function body(run: Run, c: Rgb, paint?: CanvasGradient | string): void {
  const { g, row, font } = run;
  if (paint) g.fillStyle = paint;
  else if (font === 'chalk') g.fillStyle = grain(g, css(c));
  else if (font === 'forged') {
    // Iron: a sky above and a floor below are mirrored in it.
    const iron = bright(c) > 0.75 ? mixed(c, [120, 128, 142], 0.3) : bright(c) < 0.03 ? mixed(c, [110, 112, 124], 0.3) : c;
    const f = g.createLinearGradient(0, -74, 0, 4);
    f.addColorStop(0, css(mixed(iron, SNOW, 0.3)));
    f.addColorStop(0.5, css(mixed(iron, SNOW, 0.05)));
    f.addColorStop(0.56, css(mixed(iron, NIGHT, 0.14)));
    f.addColorStop(1, css(mixed(iron, NIGHT, 0.3)));
    g.fillStyle = f;
  } else g.fillStyle = css(c);
  letters(run, 'fill');
  for (const { tone, path } of row.layers ?? []) {
    // Dust has the colour of the letters. Edges are lighter or darker than whatever they lie on.
    const t = paint ? tone * 0.6 : tone;
    if (tone) g.fillStyle = t > 0 ? `rgb(255 255 255 / ${t})` : `rgb(10 6 14 / ${-t})`;
    else if (!paint) g.fillStyle = css(c);
    g.fill(path);
  }
}

/** Light or shade around a line, softer than any stroke. Made small once and drawn large. */
interface Halo {
  at: HTMLCanvasElement;
  x: number;
  y: number;
  w: number;
  h: number;
}
const halos = new Map<string, Halo>();
const SMALL = 0.36;
/** `rings`: how far each one reaches and how strong it is, the widest first. */
function halo(run: Run, color: string, rings: readonly (readonly [r: number, a: number])[], x = 0, y = 0): void {
  const { g, row, font } = run;
  const key = [font, row.s, color, rings[0]![0]].join(' ');
  let h = halos.get(key);
  if (!h) {
    if (halos.size > 60) halos.clear();
    const edge = rings[0]![0] + 14;
    const [w, tall] = [row.w + edge * 2, row.up + row.down + edge * 2];
    const sheet = (k: number): HTMLCanvasElement => {
      const c = document.createElement('canvas');
      [c.width, c.height] = [Math.ceil(w * k), Math.ceil(tall * k)];
      return c;
    };
    const [at, one, tiny] = [sheet(SMALL), sheet(SMALL), sheet(SMALL / 2.6)];
    const [q, o, t] = [at, one, tiny].map((c) => c.getContext('2d')!) as [Pen, Pen, Pen];
    // Neighbouring letters overlap in every ring. Each is made on its own first, so that no spots appear.
    for (const [r, a] of rings) {
      o.setTransform(1, 0, 0, 1, 0, 0);
      o.clearRect(0, 0, one.width, one.height);
      o.setTransform(SMALL, 0, 0, SMALL, edge * SMALL, (edge + row.up) * SMALL);
      grown({ g: o, row, font, k: 1 }, r, color, true);
      q.globalAlpha = a;
      q.drawImage(one, 0, 0);
    }
    // Smaller and larger again: the rings melt into each other.
    t.imageSmoothingQuality = 'high';
    t.drawImage(at, 0, 0, tiny.width, tiny.height);
    q.globalCompositeOperation = 'copy';
    q.imageSmoothingQuality = 'high';
    // The mean of four copies side by side hides the coarse points of the small one.
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([dx, dy], i) => {
      q.globalAlpha = i ? 1 / (i + 1) : 1;
      q.drawImage(tiny, dx! * 1.4, dy! * 1.4, at.width, at.height);
      q.globalCompositeOperation = 'source-over';
    });
    halos.set(key, (h = { at, x: -edge, y: -edge - row.up, w: at.width / SMALL, h: at.height / SMALL }));
  }
  g.drawImage(h.at, h.x + x, h.y + y, h.w, h.h);
}

const LIGHT = [[32, 0.09], [23, 0.15], [14, 0.24], [7, 0.36]] as const;
const SMOKE = [[27, 0.2], [18, 0.34], [9, 0.5]] as const;
const HEAT = [[19, 0.1], [14, 0.2], [10, 0.3]] as const;
const SHADE = [[17, 0.07], [13, 0.13], [10, 0.2]] as const;

/** Warm and grey inks glow like iron, others in their own colour. */
const likeFire = ([r, gr, b]: Rgb): boolean => Math.max(r, gr, b) - Math.min(r, gr, b) < 40 || (r >= gr && gr >= b * 0.55 && b < 150);
/** Colours of heat from the top of a letter to its foot. */
function heatOf(g: Pen, c: Rgb): CanvasGradient {
  const stops: [number, Rgb][] = likeFire(c)
    ? [[0, [128, 18, 14]], [0.26, [214, 44, 14]], [0.52, [255, 116, 20]], [0.76, [255, 196, 62]], [1, [255, 247, 214]]]
    : [[0, mixed(c, NIGHT, 0.55)], [0.3, mixed(c, NIGHT, 0.12)], [0.55, mixed(c, SNOW, 0.18)], [0.78, mixed(c, SNOW, 0.55)], [1, mixed(c, SNOW, 0.9)]];
  const f = g.createLinearGradient(0, -76, 0, 2);
  for (const [at, v] of stops) f.addColorStop(at, css(v));
  return f;
}

/** Sparks that have just left the letters, always the same for the same words. */
function sparks({ g, row, k }: Run, c: Rgb): void {
  const seed = [...row.s].reduce((n, ch) => (n * 31 + ch.codePointAt(0)!) % 9973, 7);
  const n = Math.min(16, 4 + Math.round(row.w / 75));
  g.lineCap = 'round';
  const hot = css(mixed(c, [255, 226, 140], 0.7));
  for (let i = 0; i < n; i++) {
    const [a, b, d, e] = [1, 2, 3, 4].map((v) => chance(i, seed + v * 1.7)) as [number, number, number, number];
    // Most of them are still low. The high ones are small.
    const [x, y] = [((i + a) / n) * row.w, -row.up - 4 - b * b * 34];
    const [way, far, r] = [(d - 0.5) * 2.4, e > 0.45 ? 3 + e * 9 : 0, 0.8 + (1 - b) * 1.2];
    for (const [color, w] of far ? ([[css(c), r * 1.8], [hot, r * 0.9]] as const) : ([[css(c), r * 2.4], [hot, r * 1.1]] as const)) {
      g.strokeStyle = color;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (Math.sin(way) * far) / k, y - Math.cos(way) * far);
      g.stroke();
    }
  }
}

/** One plate behind all lines that follow each other, with round corners outside and inside. */
function plate(g: Pen, lines: readonly Line[], u: number, box: TextBox, color: string): void {
  const { cap } = STYLES[box.f];
  const lead = lines.length > 1 ? lines[1]!.y - lines[0]!.y : 0;
  const pad = PAD * u;
  const near = pad * 0.9;
  g.fillStyle = color;
  const parts: Line[][] = [[]];
  for (const l of lines) if (l.w) parts.at(-1)!.push(l);
    else if (parts.at(-1)!.length) parts.push([]);
  for (const part of parts.filter((p) => p.length)) {
    const down = Math.max(14, rowOf(g, box.f, part.at(-1)!.s).down + 9) * u;
    const up = Math.max(cap + 14, rowOf(g, box.f, part[0]!.s).up + 8) * u;
    const sides = part.map((l) => [l.x - pad, l.x + l.w + pad] as [number, number]);
    // Steps too small for their corners are evened out.
    for (let turn = 0; turn < part.length; turn++)
      for (let i = 1; i < part.length; i++) {
        const [a, b] = [sides[i - 1]!, sides[i]!];
        if (Math.abs(a[0] - b[0]) < near) a[0] = b[0] = Math.min(a[0], b[0]);
        if (Math.abs(a[1] - b[1]) < near) a[1] = b[1] = Math.max(a[1], b[1]);
      }
    const cut = (i: number): number => (i === 0 ? part[0]!.y - up : i === part.length ? part.at(-1)!.y + down : part[i - 1]!.y - (cap / 2) * u + lead / 2);
    const dots: [number, number][] = [];
    sides.forEach(([, r], i) => dots.push([r, cut(i)], [r, cut(i + 1)]));
    [...sides].reverse().forEach(([l], j) => dots.push([l, cut(part.length - j)], [l, cut(part.length - j - 1)]));
    // Points in the middle of a straight side would stop the corners.
    const corners = dots.filter(([x, y], i) => {
      const [[px, py], [nx, ny]] = [dots.at(i - 1)!, dots[(i + 1) % dots.length]!];
      return !(px === x && nx === x) && !(py === y && ny === y);
    });
    const n = corners.length;
    const middle = (i: number): [number, number] => [(corners[i % n]![0] + corners[(i + 1) % n]![0]) / 2, (corners[i % n]![1] + corners[(i + 1) % n]![1]) / 2];
    g.beginPath();
    g.moveTo(...middle(n - 1));
    corners.forEach(([x, y], i) => {
      const [[ax, ay], [bx, by]] = [corners.at(i - 1)!, corners[(i + 1) % n]!];
      const r = Math.min(16 * u, (Math.abs(x - ax) + Math.abs(y - ay)) / 2, (Math.abs(x - bx) + Math.abs(y - by)) / 2);
      g.arcTo(x, y, ...middle(i), box.f === 'pixel' || box.f === 'forged' ? 0 : r);
    });
    g.closePath();
    g.fill();
  }
}

/** Pictures of pieces of text that are drawn again and again: under a moving picture, or next to the one in hand. */
const prints = new Map<string, { at: HTMLCanvasElement; x: number; y: number }>();
/** Drawn once so far. A piece of text that changes with every frame never becomes a picture. */
const once = new Set<string>();
let room = 0;
/** All of them together, and one alone, in pixels. */
const ROOM = 9e6;
const LARGEST = 3e6;

function keep(key: string, make: () => { at: HTMLCanvasElement; x: number; y: number } | null): { at: HTMLCanvasElement; x: number; y: number } | null {
  let p = prints.get(key) ?? null;
  if (p) prints.delete(key);
  else {
    if (!once.has(key)) {
      if (once.size > 200) once.clear();
      once.add(key);
      return null;
    }
    p = make();
    if (!p) return null;
    room += p.at.width * p.at.height;
    for (const [old, { at }] of prints) {
      if (room <= ROOM) break;
      room -= at.width * at.height;
      prints.delete(old);
    }
  }
  // The one used last is the last to go.
  prints.set(key, p);
  return p;
}

/** Draws one piece of text where it belongs. Units: the sheet's own. */
export function drawText(g: Pen, box: TextBox, sheetW: number, sheetH: number): void {
  if (!box.s.trim()) return;
  g.save();
  g.translate(box.x * sheetW, box.y * sheetH);
  g.rotate((box.a * Math.PI) / 180);
  const m = g.getTransform();
  // Always on whole pixels, so that nothing trembles when a drawing becomes a picture.
  [m.e, m.f] = [Math.round(m.e), Math.round(m.f)];
  const key = JSON.stringify([box.s, box.f, box.k, box.c, box.al, box.up, box.w, box.z, sheetW, ...[m.a, m.b, m.c, m.d].map((v) => Math.round(v * 1e4))]);
  const print = keep(key, () => {
    const { ink } = lay(g, box, sheetW);
    // Light, shade and sparks reach further than the letters.
    const more = (box.z * sheetW) / EM * (box.k === 'hot' ? 60 : box.k === 'glow' ? 46 : box.k === 'sticker' ? 24 : 6);
    const [xs, ys] = [[ink.x - more, ink.x + ink.w + more], [ink.y - more, ink.y + ink.h + more]] as const;
    const px = xs.flatMap((x) => ys.map((y) => m.a * x + m.c * y));
    const py = xs.flatMap((x) => ys.map((y) => m.b * x + m.d * y));
    const [x, y] = [Math.floor(Math.min(...px)), Math.floor(Math.min(...py))];
    const [w, h] = [Math.ceil(Math.max(...px)) - x, Math.ceil(Math.max(...py)) - y];
    if (w * h > LARGEST || w < 1 || h < 1) return null;
    const at = document.createElement('canvas');
    [at.width, at.height] = [w, h];
    const q = at.getContext('2d')!;
    q.setTransform(m.a, m.b, m.c, m.d, -x, -y);
    write(q, box, sheetW);
    return { at, x, y };
  });
  if (print) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(print.at, m.e + print.x, m.f + print.y);
  } else {
    g.setTransform(m);
    write(g, box, sheetW);
  }
  g.restore();
}

/** Draws the text around (0, 0). */
function write(g: Pen, box: TextBox, sheetW: number): void {
  const { lines } = lay(g, box, sheetW);
  const u = (box.z * sheetW) / EM;
  const c = rgb(box.c);
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.miterLimit = 3;
  /** Layer by layer, so that a line never covers the letters of its neighbour. */
  const each = (paint: (s: Run) => void, x = 0, y = 0): void => {
    for (const l of lines) {
      if (!l.w) continue;
      g.save();
      g.translate(l.x + x * u, l.y + y * u);
      g.scale(u * l.k, u);
      paint({ g, row: rowOf(g, box.f, l.s), font: box.f, k: l.k });
      g.restore();
    }
  };
  switch (box.k) {
    case 'outline':
      each((s) => grown(s, STYLES[box.f].rim, css(against(c))));
      break;
    case 'shadow': {
      // Copies close to each other: the shadow hangs on the letters.
      const dark = css(against(c, 0.07));
      for (let i = 10; i > 0; i--)
        each((s) => {
          g.fillStyle = dark;
          letters(s, 'fill');
        }, (DROP * i) / 10, (DROP * i) / 10);
      break;
    }
    case 'plate':
      plate(g, lines, u, box, css(c));
      each((s) => body(s, bright(c) > 0.34 ? NIGHT : SNOW));
      return;
    case 'sticker':
      each((s) => halo(s, '#141014', SHADE, 0, 5));
      each((s) => grown(s, RIM + 1.6, '#b4adb8'));
      each((s) => grown(s, RIM, '#ffffff'));
      // Light letters would be lost on the white paper.
      if (bright(c) > 0.38) each((s) => grown(s, bright(c) > 0.85 ? 5 : 2.8, css(mixed(c, NIGHT, 0.82))));
      break;
    case 'glow': {
      // Black does not shine, white has no colour to shine with. Both get a cold light.
      const lamp = bright(c) < 0.03 ? mixed(c, [150, 168, 205], 0.75) : Math.min(...c) > 200 ? ([140, 178, 235] as const) : c;
      // On a light picture light alone cannot be seen: first it gets dark around the letters.
      each((s) => halo(s, css(mixed(lamp, NIGHT, 0.88)), SMOKE));
      each((s) => halo(s, css(lamp), LIGHT));
      each((s) => grown(s, 3.4, css(lamp)));
      const core = mixed(lamp, SNOW, 0.88);
      each((s) => body(s, core, box.f === 'chalk' ? undefined : css(core)));
      return;
    }
    case 'hot': {
      const fiery = likeFire(c);
      const heat = heatOf(g, c);
      each((s) => halo(s, fiery ? '#ff5a10' : css(c), HEAT));
      each((s) => grown(s, 6, '#1d0907'));
      each((s) => body(s, c, heat));
      each((s) => sparks(s, fiery ? [255, 138, 31] : mixed(c, SNOW, 0.25)));
      return;
    }
  }
  each((s) => body(s, c));
}
