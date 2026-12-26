/** What a meme is made of: a template, a sheet it is printed on and pieces of text. Pure data, nothing here draws. */

/** Lettering. The first five are cuts of the game's own two typefaces, the rest is drawn by ./letters. */
export const FONTS = ['classic', 'plain', 'slant', 'wide', 'thin', 'hand', 'chalk', 'pixel', 'forged'] as const;
export type FontId = (typeof FONTS)[number];
/** How the letters stand out from the picture. */
export const LOOKS = ['plain', 'outline', 'shadow', 'plate', 'sticker', 'glow', 'hot'] as const;
export type LookId = (typeof LOOKS)[number];
/** Where the words live: on the picture, on a strip above or below it, or under it on a black poster. */
export const SHEETS = ['over', 'top', 'bottom', 'poster'] as const;
export type SheetId = (typeof SHEETS)[number];
export const ALIGNS = ['l', 'c', 'r'] as const;
export type Align = (typeof ALIGNS)[number];

/** Colours offered with one click. Any other colour can be mixed. */
export const INKS = ['#ffffff', '#141014', '#e5232b', '#ff8a1f', '#fccb12', '#2fae4e', '#1a66ee', '#7b3fe4', '#ff6fae', '#8a5a34'] as const;

/**
 * Where a piece of text is at one moment of a picture that moves: the moment t of the loop, 0..1, its middle, its turn,
 * and how many times larger it is there than z and w say.
 */
export type Key = readonly [t: number, x: number, y: number, a: number, k: number];
export const MAX_KEYS = 12;

/** One piece of text. Lengths are shares of the sheet's width, places are shares of its width and height. */
export interface TextBox {
  s: string;
  /** Its middle. */
  x: number;
  y: number;
  /** Lines break at this width. */
  w: number;
  /** Turned by so many degrees, clockwise. */
  a: number;
  /** Size of the letters. */
  z: number;
  f: FontId;
  /** #rrggbb */
  c: string;
  k: LookId;
  al: Align;
  /** All capitals. */
  up?: boolean;
  /** Two points or more: it moves from one to the next. x, y and a are those of the first. */
  m?: readonly Key[];
  /** It can only be seen from this moment of the loop to that one. */
  v?: readonly [from: number, to: number];
}

export interface Meme {
  tpl: string;
  sheet: SheetId;
  boxes: TextBox[];
}

/** A place for words that belongs to a template: a speech bubble, a sign, the sky above a head. */
export interface Slot {
  /** Its middle, and how much room there is, all as shares of the picture's width and height. */
  x: number;
  y: number;
  w: number;
  h: number;
  a?: number;
  f?: FontId;
  c?: string;
  k?: LookId;
  al?: Align;
  up?: boolean;
  /** Words that go with something in the picture: t, x, y. */
  m?: readonly (readonly [t: number, x: number, y: number])[];
  v?: readonly [from: number, to: number];
}

export interface TemplateInfo {
  id: string;
  /** The picture's size in the units it is drawn in. The longer side is 640. */
  w: number;
  h: number;
  slots: readonly Slot[];
  /** Length of the loop in ms, for pictures that move. */
  ms?: number;
  /** The moment of the loop, 0..1, that stands for all of it where nothing moves. */
  still?: number;
}

/** A template that a player has made. The picture travels on its own, found by its id. */
export interface OwnTemplate extends TemplateInfo {
  /** How many pictures lie on its sheet, for those that move. */
  frames?: number;
}

export const MAX_BOXES = 8;
export const MAX_TEXT = 160;
export const MAX_ALL_TEXT = 600;
/** Letters from fine print to one that fills the sheet. */
export const SIZES = { min: 0.018, max: 0.36 } as const;
export const WIDTHS = { min: 0.06, max: 1.4 } as const;

const known = <T>(v: unknown, list: readonly T[], or: T): T => (list.includes(v as T) ? (v as T) : or);
/** Three decimals are finer than a pixel, and shorter to send. */
const round = (v: number): number => Math.round(v * 1000) / 1000;
const within = (v: unknown, a: number, b: number, or: number): number => {
  const n = Number(v);
  return Number.isFinite(n) ? round(Math.max(a, Math.min(b, n))) : or;
};

/** Line breaks stay. Everything else that cannot be seen, or that turns a line around, goes. */
export const cleanText = (v: unknown, max = MAX_TEXT): string =>
  (typeof v === 'string' ? v : '')
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2060-\u2069]/g, '')
    .slice(0, max);

const place = (v: unknown): number => within(v, -0.2, 1.2, 0.5);
const angle = (v: unknown): number => {
  const turn = within(v, -3600, 3600, 0) % 360;
  return round(turn > 180 ? turn - 360 : turn <= -180 ? turn + 360 : turn);
};

/** The points of a movement in the order of time, each moment once. One alone moves nothing. */
function cleanKeys(raw: unknown, z: number): Key[] {
  const keys = (Array.isArray(raw) ? raw.slice(0, MAX_KEYS * 2) : [])
    .filter((k): k is unknown[] => Array.isArray(k) && Number.isFinite(k[0]))
    .map((k): Key => [within(k[0], 0, 1, 0), place(k[1]), place(k[2]), angle(k[3]), within(k[4], SIZES.min / z, SIZES.max / z, 1)])
    .sort((a, b) => a[0] - b[0])
    .filter((k, i, all) => !i || k[0] > all[i - 1]![0])
    .slice(0, MAX_KEYS);
  return keys.length > 1 ? keys : [];
}
function cleanSpan(raw: unknown): [number, number] | null {
  if (!Array.isArray(raw) || !raw.slice(0, 2).every(Number.isFinite)) return null;
  const v: [number, number] = [within(raw[0], 0, 1, 0), within(raw[1], 0, 1, 1)];
  return v[0] < v[1] && (v[0] > 0 || v[1] < 1) ? v : null;
}

export function cleanBox(raw: unknown): TextBox | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const z = within(r.z, SIZES.min, SIZES.max, 0.08);
  const m = cleanKeys(r.m, z);
  const v = cleanSpan(r.v);
  const [, x, y, a] = m[0] ?? [0, place(r.x), place(r.y), angle(r.a)];
  return {
    s: cleanText(r.s),
    x,
    y,
    w: within(r.w, WIDTHS.min, WIDTHS.max, 0.8),
    a,
    z,
    f: known(r.f, FONTS, 'classic'),
    c: typeof r.c === 'string' && /^#[0-9a-f]{6}$/i.test(r.c) ? r.c.toLowerCase() : '#ffffff',
    k: known(r.k, LOOKS, 'outline'),
    al: known(r.al, ALIGNS, 'c'),
    ...(r.up === true && { up: true }),
    ...(m.length > 0 && { m }),
    ...(v && { v }),
  };
}

export const isTemplateId = (v: unknown): v is string => typeof v === 'string' && /^(~[0-9a-z]{11}|[a-z][a-z0-9-]{1,31})$/.test(v);

/** Players are untrusted: whatever is shown on other screens passes through here. Empty pieces of text are left out. */
export function cleanMeme(raw: unknown): Meme | null {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  if (!isTemplateId(r.tpl)) return null;
  let left = MAX_ALL_TEXT;
  const boxes: TextBox[] = [];
  for (const item of Array.isArray(r.boxes) ? r.boxes.slice(0, MAX_BOXES) : []) {
    const box = cleanBox(item);
    if (!box?.s.trim()) continue;
    box.s = box.s.slice(0, left);
    left -= box.s.length;
    if (box.s) boxes.push(box);
  }
  return { tpl: r.tpl, sheet: known(r.sheet, SHEETS, 'over'), boxes };
}

/* ------------------------------------------------------------ the sheet */

export interface Sheet {
  /** Size of everything together, in the picture's units. */
  w: number;
  h: number;
  /** Where the picture lies on it. */
  at: { x: number; y: number; w: number; h: number };
}

const STRIP = 0.24;

/** How large a sheet is, and where the picture is on it. */
export function sheetOf(id: SheetId, { w, h }: Pick<TemplateInfo, 'w' | 'h'>): Sheet {
  const strip = Math.round(w * STRIP);
  switch (id) {
    case 'over':
      return { w, h, at: { x: 0, y: 0, w, h } };
    case 'top':
      return { w, h: h + strip, at: { x: 0, y: strip, w, h } };
    case 'bottom':
      return { w, h: h + strip, at: { x: 0, y: 0, w, h } };
    case 'poster': {
      const side = Math.round(w * 0.1);
      return { w: w + side * 2, h: h + side + Math.round(w * 0.34), at: { x: side, y: side, w, h } };
    }
  }
}

const CAPTION: Record<Exclude<SheetId, 'over'>, readonly Omit<TextBox, 's' | 'x' | 'y'>[]> = {
  top: [{ w: 0.92, a: 0, z: 0.062, f: 'plain', c: '#141014', k: 'plain', al: 'l' }],
  bottom: [{ w: 0.92, a: 0, z: 0.062, f: 'plain', c: '#141014', k: 'plain', al: 'c' }],
  poster: [
    { w: 0.9, a: 0, z: 0.092, f: 'thin', c: '#ffffff', k: 'plain', al: 'c', up: true },
    { w: 0.86, a: 0, z: 0.04, f: 'plain', c: '#ffffff', k: 'plain', al: 'c' },
  ],
};

/** Two lines fit at this size. In a low place it is one line, or the letters would be too small to read. */
const startSize = (room: number, w: number): number => Math.max(room / 2.3, Math.min(room / 1.25, 0.05 + w * 0.035));

/** The empty pieces of text a player starts with: the sheet's own caption first, then the places of the template. */
export function startBoxes(info: Pick<TemplateInfo, 'w' | 'h' | 'slots'>, id: SheetId): TextBox[] {
  const sheet = sheetOf(id, info);
  const { at } = sheet;
  const own = id === 'over' ? [] : CAPTION[id];
  const rows = id === 'top' ? [at.y / 2] : id === 'bottom' ? [(at.h + sheet.h) / 2] : [at.y + at.h + (sheet.h - at.y - at.h) * 0.4, at.y + at.h + (sheet.h - at.y - at.h) * 0.76];
  return [
    ...own.map((b, i) => ({ ...b, s: '', x: 0.5, y: round(rows[i]! / sheet.h) })),
    ...info.slots.map((slot): TextBox => {
      const { x, y, w, h, a = 0, f = 'classic', c = '#ffffff', k = 'outline', al = 'c', up, m, v } = slot;
      const put = (px: number, py: number): [number, number] => [round((at.x + px * at.w) / sheet.w), round((at.y + py * at.h) / sheet.h)];
      const [bx, by] = m?.[0] ? put(m[0][1], m[0][2]) : put(x, y);
      return {
        s: '',
        x: bx,
        y: by,
        w: round((w * at.w) / sheet.w),
        a,
        // Longer texts are set smaller while they are typed.
        z: within(startSize((h * at.h) / sheet.w, w), SIZES.min, k === 'plain' ? 0.085 : 0.13, 0.08),
        f,
        c,
        k,
        al,
        ...((up ?? f === 'classic') && { up: true }),
        ...(m && { m: m.map(([t, px, py]): Key => [t, ...put(px, py), a, 1]) }),
        ...(v && { v }),
      };
    }),
  ].slice(0, MAX_BOXES);
}
