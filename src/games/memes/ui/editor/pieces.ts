import { moveKeys } from '../../motion';
import { MAX_ALL_TEXT, MAX_BOXES, MAX_TEXT, sheetOf, startBoxes, type Meme, type SheetId, type Slot, type TemplateInfo, type TextBox } from '../../meme';

/** A piece of text while it is being worked on. What is added here never leaves the editor's screen: cleanMeme drops it. */
export interface Piece extends TextBox {
  /** The place it lies in: c0, c1 are captions of the sheet, s0, s1… places of the template. None: put there by the player. */
  of?: string;
  /** How tall the text may become, as a share of the sheet's width: its letters choose the largest size that fits. */
  room?: number;
  /** The largest size they choose. */
  most?: number;
  /** Somebody has set the size by hand, so it stays. */
  own?: true;
  /** Its movement comes from the template, so it is moved as a whole until the player sets points. */
  led?: true;
}
export interface Work extends Meme {
  boxes: Piece[];
}
type Info = Pick<TemplateInfo, 'id' | 'w' | 'h' | 'slots'>;
type Shape = Pick<TemplateInfo, 'w' | 'h' | 'slots'>;

const round = (v: number): number => Math.round(v * 1000) / 1000;
export const hasWords = (b: TextBox): boolean => b.s.trim() !== '';

/* ------------------------------------------------------------ places */

/** The empty places a player starts with. */
export function startPieces(info: Shape, id: SheetId): Piece[] {
  const sheet = sheetOf(id, info);
  const captions = startBoxes({ ...info, slots: [] }, id).length;
  const foot = sheet.h - sheet.at.y - sheet.at.h;
  return startBoxes(info, id).map((b, i): Piece => {
    const slot = info.slots[i - captions];
    const tall = slot ? slot.h * sheet.at.h : id === 'poster' ? foot * (i ? 0.3 : 0.46) : (sheet.h - sheet.at.h) * 0.86;
    return { ...b, of: slot ? `s${i - captions}` : `c${i}`, room: round(tall / sheet.w), most: b.z, ...(b.m && { led: true }) };
  });
}

/** One more place on the picture, wherever it lies on the sheet. */
function placeAt(info: Shape, id: SheetId, slot: Slot): Piece {
  const { of: _of, ...place } = startPieces({ ...info, slots: [slot] }, id).at(-1)!;
  return place;
}

/** Places that were laid out by somebody who knows nothing of room and names get both back. */
export function adopt(meme: Meme, info: Shape): Work {
  if (!meme.boxes.some((b) => !hasWords(b) && (b as Piece).room === undefined)) return meme;
  const start = startPieces(info, meme.sheet);
  return {
    ...meme,
    boxes: meme.boxes.map((b: Piece): Piece => {
      const place = hasWords(b) || b.room !== undefined ? undefined : start.find((p) => p.x === b.x && p.y === b.y);
      return place ? { ...b, of: place.of, room: place.room, most: place.most, ...(place.led && { led: true }) } : b;
    }),
  };
}

/** The places that are left when somebody else has already written something. */
export function openPlaces(info: Shape, base: Meme): Piece[] {
  const { w, h } = sheetOf(base.sheet, info);
  return startPieces(info, base.sheet).filter((p) => !base.boxes.some((b) => Math.abs(b.x - p.x) < p.w / 2 && (Math.abs(b.y - p.y) * h) / w < p.room! / 2));
}

/** Where the picture has most room for one more piece. */
function freeSpot(info: Shape, id: SheetId, boxes: readonly TextBox[]): Piece {
  const { h, at } = sheetOf(id, info);
  const taken = boxes.map((b) => (b.y * h - at.y) / at.h);
  let best = 0.14;
  let most = -1;
  for (const y of [0.14, 0.86, 0.5, 0.32, 0.68]) {
    const room = Math.min(...taken.map((v) => Math.abs(v - y)));
    if (room > most) [best, most] = [y, room];
  }
  return placeAt(info, id, { x: 0.5, y: best, w: 0.86, h: 0.2 });
}

/* ------------------------------------------------------------ another sheet, another picture */

const PAPER: Record<SheetId, string | null> = { over: null, top: '#ffffff', bottom: '#ffffff', poster: '#0e0b0f' };
const OUTLINE = '#141014';

/** How bright a colour is, 0..1. */
export function light(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

const STYLE = ['f', 'c', 'k', 'al', 'up'] as const;

/** Words move into a place and take on its look, except for what the player has changed by hand. */
function settle(p: Piece, was: Piece | undefined, place: Piece, paper: string | null): Piece {
  const out: Piece = { ...place, s: p.s };
  for (const key of STYLE) if (was && p[key] !== was[key]) Object.assign(out, { [key]: p[key] });
  // Black on black would be lost, and so would black with a black outline.
  const behind = out.k === 'plain' ? paper : out.k === 'outline' ? OUTLINE : null;
  if (behind && Math.abs(light(out.c) - light(behind)) < 0.22) out.c = place.c;
  return out;
}

/** A free place over the picture, as opposed to one on a sign or in a speech bubble. */
const isOpen = ({ a = 0, f = 'classic', k = 'outline' }: Slot): boolean => !a && f === 'classic' && k === 'outline';

/** The same words on another picture, or on another sheet around it. Places nobody has used are offered again. */
export function recast(work: Work, from: Info, to: Info, id: SheetId): Work {
  const same = from.id === to.id;
  const [old, now] = [sheetOf(work.sheet, from), sheetOf(id, to)];
  const was = new Map(startPieces(from, work.sheet).map((p) => [p.of, p]));
  const start = startPieces(to, id);
  const free = new Map(start.map((p) => [p.of, p]));
  const slotOf = (of: string | undefined): Slot | undefined => (of?.startsWith('s') ? to.slots[Number(of.slice(1))] : undefined);
  const words = work.boxes.filter(hasWords);
  const done = new Map<Piece, Piece>();

  const take = (p: Piece, place: Piece | undefined): boolean => {
    if (!place) return false;
    free.delete(place.of);
    done.set(p, settle(p, was.get(p.of), place, place.of?.startsWith('c') ? PAPER[id] : null));
    return true;
  };
  /** Stays where it is on the picture, however large the sheet around it has become. */
  const keep = (p: Piece): void => {
    const k = (old.w / old.at.w) * (now.at.w / now.w);
    free.delete(p.of);
    const put = (x: number, y: number) => [(now.at.x + ((x * old.w - old.at.x) / old.at.w) * now.at.w) / now.w, (now.at.y + ((y * old.h - old.at.y) / old.at.h) * now.at.h) / now.h] as const;
    done.set(p, {
      ...moveKeys(p, put),
      // Rounded so that no word jumps to another line.
      w: Math.ceil(p.w * k * 1000 - 1e-6) / 1000,
      z: Math.floor(p.z * k * 1000 + 1e-6) / 1000,
      ...(p.room !== undefined && { room: round(p.room * k), most: round((p.most ?? p.z) * k) }),
    });
  };
  const first = (kind: string, fits: (p: Piece) => boolean = () => true): Piece | undefined => [...free.values()].find((p) => p.of!.startsWith(kind) && fits(p));

  // Captions stay captions, and every place looks for its twin first.
  for (const p of words) if (p.of && (!same || p.of.startsWith('c'))) take(p, free.get(p.of));
  for (const p of words) {
    if (done.has(p)) continue;
    const slot = slotOf(p.of);
    if (p.of?.startsWith('c')) take(p, first('s', (q) => isOpen(slotOf(q.of)!)));
    else if (!same && p.of) take(p, first('s'));
    else if (same && slot && isOpen(slot) && work.sheet === 'over' && id !== 'over') {
      // A caption that lies over the picture is what the strip is for. One that was moved elsewhere stays there.
      const home = was.get(p.of)!;
      if (!(Math.abs(p.x - home.x) < 0.15 && Math.abs(p.y - home.y) < 0.15 && take(p, first('c')))) keep(p);
    } else keep(p);
  }
  const placed = [...done.values()];
  for (const p of words) {
    if (done.has(p)) continue;
    const piece = settle(p, was.get(p.of), freeSpot(to, id, placed), null);
    placed.push(piece);
    done.set(p, piece);
  }
  return { tpl: to.id, sheet: id, boxes: [...words.map((p) => done.get(p)!), ...start.filter((p) => free.has(p.of))].slice(0, MAX_BOXES) };
}

/* ------------------------------------------------------------ single pieces */

export interface Step {
  work: Work;
  /** The piece that is in hand afterwards. */
  at: number;
}

/** No more texts than `max`: the last empty places go, words always stay. */
export function within(work: Work, max: number, locked = 0): Work {
  const boxes = [...work.boxes];
  for (let i = boxes.length - 1; i >= locked && boxes.length > max; i--) if (!hasWords(boxes[i]!)) boxes.splice(i, 1);
  return boxes.length === work.boxes.length ? work : { ...work, boxes };
}

/** One more piece where there is room for it. null when there are enough. */
export function add(work: Work, info: Shape, max: number, locked = 0): Step | null {
  const boxes = [...work.boxes];
  if (boxes.length >= max) {
    const spare = boxes.findIndex((b, i) => i >= locked && !hasWords(b));
    if (spare < 0) return null;
    boxes.splice(spare, 1);
  }
  return { work: { ...work, boxes: [...boxes, freeSpot(info, work.sheet, boxes)] }, at: boxes.length };
}

export const remove = (work: Work, i: number): Work => ({ ...work, boxes: work.boxes.filter((_, n) => n !== i) });

export function copy(work: Work, i: number, max: number, locked = 0): Step | null {
  const { of: _of, ...model } = work.boxes[i]!;
  const down = model.y > 0.85 ? -0.09 : 0.09;
  const twin = moveKeys(model, (x, y) => [Math.min(1, x + 0.03), y + down]);
  const boxes = [...work.boxes];
  if (boxes.length >= max) {
    const spare = boxes.findIndex((b, n) => n >= locked && n !== i && !hasWords(b));
    if (spare < 0) return null;
    boxes.splice(spare, 1);
  }
  return { work: { ...work, boxes: [...boxes, twin] }, at: boxes.length };
}

/** In front of the next words, or behind them. null when there is nothing to pass. */
export function raise(work: Work, i: number, by: 1 | -1, locked: number): Step | null {
  let to = i + by;
  while (to >= locked && to < work.boxes.length && !hasWords(work.boxes[to]!)) to += by;
  if (to < locked || to >= work.boxes.length) return null;
  const boxes = work.boxes.filter((_, n) => n !== i);
  boxes.splice(to, 0, work.boxes[i]!);
  return { work: { ...work, boxes }, at: to };
}

/** How many more letters fit into one piece. */
export const lettersLeft = (boxes: readonly TextBox[], i: number): number => Math.min(MAX_TEXT - boxes[i]!.s.length, MAX_ALL_TEXT - boxes.reduce((n, b) => n + b.s.length, 0));
