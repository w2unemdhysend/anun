import { computed, signal } from '@preact/signals';
import { fit, lay, lettersReady, type Pen } from '../../letters';
import { sheetOf, SIZES, type Meme, type OwnTemplate, type Sheet, type SheetId } from '../../meme';
import { drawingNow } from '../../art';
import { flat, isMoving, isSeen, keyNear, placeKey, setSpan, shift, stay, withoutKey } from '../../motion';
import { momentOf } from '../MemeCanvas';
import type { Frame, Hug } from './geometry';
import { begin, push, redo, undo, type History } from './history';
import { add, adopt, copy, hasWords, openPlaces, raise, recast, remove, startPieces, within, type Piece, type Step, type Work } from './pieces';
import type { Guide } from './snap';

interface Orders {
  info: OwnTemplate;
  meme: Meme;
  locked: number;
  max: number;
  onChange(meme: Meme): void;
}
/** How the sheet lies on screen: pixels per unit, and the edges of what can be seen around it, in units. */
export interface Outlook {
  k: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const round = (v: number): number => Math.round(v * 1000) / 1000;
/** Air between words and their frame: so many units of the sheet, and at least so many pixels. */
const AIR = 3;
const AIR_PX = 7;
/** A frame is never smaller than this on screen, in pixels: its handles would cover the words. */
const LEAST = { w: 62, h: 36 };
/** Until the picture below has been painted again, the piece that was in hand stays on its own layer. */
const SETTLE = 140;

let pen: Pen | null = null;
const measure = (): Pen => (pen ??= document.createElement('canvas').getContext('2d')!);

/** Whether two memes look the same. What only the editor knows does not count. */
const alike = (a: Meme, b: Meme): boolean =>
  a === b ||
  (a.tpl === b.tpl && a.sheet === b.sheet && a.boxes.length === b.boxes.length && a.boxes.every((p, i) => {
    const q = b.boxes[i]!;
    return p === q || (p.s === q.s && p.x === q.x && p.y === q.y && p.w === q.w && p.a === q.a && p.z === q.z && p.f === q.f && p.c === q.c && p.k === q.k && p.al === q.al && !p.up === !q.up && JSON.stringify([p.m, p.v]) === JSON.stringify([q.m, q.v]));
  }));

/**
 * The meme on the editor's bench. Its parts listen only to what they show: while something is dragged, only the layer
 * with the piece in hand is drawn, and neither the picture below nor the tools.
 */
export class Bench {
  readonly work = signal<Work>({ tpl: '', sheet: 'over', boxes: [] });
  readonly picked = signal(-1);
  /** The piece in hand, while it moves. */
  readonly live = signal<Piece | null>(null);
  /** The piece that the picture leaves out, because it is in hand. */
  readonly lifted = signal(-1);
  readonly guides = signal<readonly Guide[]>([]);
  /** Something is being turned: its angle is shown. Or its width is being changed: then the frame shows the whole width. */
  readonly doing = signal<'turn' | 'width' | null>(null);
  readonly outlook = signal<Outlook | null>(null);
  readonly steps = signal({ back: false, forth: false });
  /** Counts up when the typefaces have come and everything has to be measured again. */
  readonly letters = signal(0);
  /** The moment at which a moving picture has been stopped, 0..1. null: it runs. */
  readonly at = signal<number | null>(null);
  /** Counts up with the frames of a running picture, while there is a caption that changes with them. */
  readonly tick = signal(0);
  /** The piece in hand as it stands right now. */
  readonly piece = computed(() => {
    void this.tick.value;
    void this.at.value;
    const p = this.live.value ?? this.work.value.boxes[this.picked.value];
    return p ? flat(p, this.now()) : null;
  });

  info: OwnTemplate;
  locked = 0;
  max = 8;
  focusField: () => void = () => {};
  private onChange: (meme: Meme) => void = () => {};
  private history: History<{ work: Work; picked: number }>;
  private frames = new WeakMap<Piece, Omit<Hug, 'x' | 'y' | 'a'>>();
  private waits = false;
  private told: Meme | null = null;
  private settling: ReturnType<typeof setTimeout> | undefined;

  constructor(o: Orders) {
    this.info = o.info;
    this.history = begin({ work: this.work.peek(), picked: -1 });
    this.take(o);
    void lettersReady().then(() => {
      this.frames = new WeakMap();
      this.letters.value++;
      const work = this.refitAll(this.work.peek());
      if (!alike(work, this.work.peek())) this.put(work);
      this.tell();
    });
  }

  get sheet(): Sheet {
    return sheetOf(this.work.peek().sheet, this.info);
  }

  /** What the owner of the meme says now. Its own echo changes nothing. */
  take({ info, meme, locked, max, onChange }: Orders): void {
    const other = info.id !== this.info.id;
    Object.assign(this, { info, locked, max, onChange });
    if (other) this.at.value = null;
    if (!other && this.told && alike(meme, this.told)) return;
    const before = this.work.peek().boxes[this.picked.peek()];
    const first = this.told === null;
    const work = this.refitAll(within(adopt(meme, info), max, locked));
    this.told = meme;
    this.letGo();
    this.work.value = work;
    const same = before && hasWords(before) ? work.boxes.findIndex((b, i) => i >= locked && b.s === before.s) : -1;
    const words = work.boxes.findIndex((b, i) => i >= locked && hasWords(b));
    // A new picture begins with its first empty place, a draft that comes back with its words.
    this.picked.value = first ? (words >= 0 ? words : this.blank()) : before ? (same >= 0 ? same : this.blank()) : -1;
    this.history = begin({ work, picked: this.picked.peek() });
    this.steps.value = { back: false, forth: false };
  }

  /** Tells the owner, if there is something they do not know yet. */
  tell(): void {
    const work = this.work.peek();
    if (this.told && alike(work, this.told)) return;
    this.told = work;
    this.onChange(work);
  }

  /* ---------------------------------------------------------- time */

  get moves(): boolean {
    return !!this.info.ms;
  }
  /** The moment of the loop that can be seen now. */
  now(): number {
    return this.at.peek() ?? (this.moves ? momentOf(this.info, performance.now(), drawingNow(this.info.id)) : (this.info.still ?? 0));
  }
  /** Stops the picture, here or at another moment. */
  stop(t = this.now()): void {
    this.waits = false;
    if (this.moves) this.at.value = round(t);
  }
  run(): void {
    this.waits = false;
    this.at.value = null;
  }
  /** Whether it is right that a piece can be seen now. */
  seen(p: Piece): boolean {
    return isSeen(p, this.now());
  }
  /** Something that moves can only be taken when it stands still. */
  grab(): void {
    const p = this.work.peek().boxes[this.picked.peek()];
    if (!p || !isMoving(p) || this.at.peek() !== null) return;
    this.stop();
    this.waits = true;
  }
  /** The picture was stopped only to take a piece. It goes on, unless the piece now has a new point at this moment. */
  release(stay = false): void {
    if (this.waits && !stay) this.run();
    this.waits = false;
  }
  /** Where the piece was put is remembered for this moment, or for the whole loop while the picture runs. */
  private placed(old: Piece, now: Piece): Piece {
    if (old.led && old.m) return shift(old, now, this.now());
    if (this.at.peek() !== null) return placeKey(old, now, this.now());
    const { m: _m, ...rest } = now;
    return rest;
  }
  private change(to: (p: Piece, t: number) => Piece, way = true): void {
    const i = this.picked.peek();
    const { boxes, ...rest } = this.work.peek();
    const old = boxes[i];
    if (!old || i < this.locked || !this.moves) return;
    this.stop();
    this.letGo();
    const { led, ...free } = this.refit(to(old, this.now()));
    const next = { ...free, ...(led && !way && { led }) };
    this.commit({ ...rest, boxes: boxes.map((b, n) => (n === i ? next : b)) });
  }
  /** A point of the movement at this moment: there it is, or away with it. */
  point = (): void => this.change((p, t) => (keyNear(p, t) ? withoutKey(p, t) : placeKey(p, flat(p, t), t)));
  /** The piece appears now, or goes away now. */
  span = (end: 'from' | 'to'): void => this.change((p, t) => setSpan(p, end, t), false);
  stay = (): void => this.change((p, t) => stay(p, t));

  /* ---------------------------------------------------------- measuring */

  /** The largest letters that fit the place, until their size is set by hand. */
  private refit(p: Piece): Piece {
    if (p.room === undefined || p.own) return p;
    const most = p.most ?? p.z;
    const w = this.sheet.w;
    const z = hasWords(p) ? Math.max(SIZES.min, Math.floor(fit(measure(), p, w, p.room * w, most) * 1000) / 1000) : most;
    return z === p.z ? p : { ...p, z };
  }
  private refitAll(work: Work): Work {
    const w = sheetOf(work.sheet, this.info).w;
    return { ...work, boxes: work.boxes.map((p) => (p.room === undefined || p.own || !hasWords(p) ? p : { ...p, z: Math.max(SIZES.min, Math.floor(fit(measure(), p, w, p.room * w, p.most ?? p.z) * 1000) / 1000) })) };
  }

  /** The frame around the words of a piece, with room for handles unless it has to be `close`. An empty one is as large as its place. */
  frameOf(model: Piece, close = false): Hug {
    const { w, h } = this.sheet;
    const p = flat(model, this.now());
    let f = this.frames.get(model);
    if (!f) {
      f = { w: model.w * w, h: Math.max(model.z, model.room ?? model.z * 1.3) * w, dx: 0, dy: 0, air: 0 };
      if (hasWords(model)) {
        const { ink } = lay(measure(), model, w);
        f = { w: ink.w, h: ink.h, dx: ink.x + ink.w / 2, dy: ink.y + ink.h / 2, air: 1 };
      }
      this.frames.set(model, f);
    }
    const times = p.z / model.z;
    if (times !== 1) f = { ...f, w: f.w * times, h: f.h * times, dx: f.dx * times, dy: f.dy * times };
    const [c, s] = [Math.cos((p.a * Math.PI) / 180), Math.sin((p.a * Math.PI) / 180)];
    const k = this.outlook.value?.k ?? 1;
    const air = Math.max(AIR, AIR_PX / k) * 2;
    const bare = close || !f.air;
    const wide = bare ? f.w : Math.max(f.w + air, LEAST.w / k);
    return { ...f, w: wide, h: bare ? f.h : Math.max(f.h + air, LEAST.h / k), air: wide - f.w, a: p.a, x: p.x * w + f.dx * c - f.dy * s, y: p.y * h + f.dx * s + f.dy * c };
  }
  /** The whole width in which the lines of a piece may run. */
  boxOf(p: Piece): Frame {
    const { w, h } = this.sheet;
    return { x: p.x * w, y: p.y * h, w: p.w * w, h: this.frameOf(p).h, a: p.a };
  }

  /* ---------------------------------------------------------- choosing */

  /** The first empty place, or the first piece at all. */
  blank(): number {
    const { boxes } = this.work.peek();
    const empty = boxes.findIndex((b, i) => i >= this.locked && !hasWords(b));
    return empty >= 0 ? empty : boxes.length > this.locked ? this.locked : -1;
  }

  pick(i: number): void {
    if (i === this.picked.peek()) return;
    this.letGo();
    this.picked.value = i;
    this.history.now = { ...this.history.now, picked: i };
  }

  /* ---------------------------------------------------------- changing */

  private put(work: Work, picked = this.picked.peek()): void {
    this.work.value = work;
    this.picked.value = picked;
    this.history.now = { work, picked };
  }
  private commit(work: Work, tag = '', picked = this.picked.peek()): void {
    this.history = push(this.history, { work, picked }, tag, performance.now());
    this.put(work, picked);
    this.steps.value = { back: true, forth: false };
    this.tell();
  }
  private step(s: Step | null): boolean {
    if (!s) return false;
    this.letGo();
    this.commit(this.refitAll(s.work), '', s.at);
    return true;
  }

  /** Changes the piece in hand. Quick changes with one tag are taken back together. */
  edit(patch: Partial<Piece>, tag = ''): void {
    const i = this.picked.peek();
    const { boxes, ...rest } = this.work.peek();
    const old = boxes[i];
    if (!old || i < this.locked) return;
    const moved = 'x' in patch || 'y' in patch || 'a' in patch;
    if (moved) this.grab();
    this.letGo();
    const next = this.refit(moved ? this.placed(old, { ...flat(old, this.now()), ...patch }) : { ...old, ...patch });
    this.commit({ ...rest, boxes: boxes.map((b, n) => (n === i ? next : b)) }, tag);
    this.release(!old.led);
  }

  /** Letters are typed. With nothing in hand they go to the first empty place, or to a new one. */
  type(s: string): void {
    if (this.picked.peek() < 0) {
      const { boxes } = this.work.peek();
      const empty = boxes.findIndex((b, i) => i >= this.locked && !hasWords(b));
      if (empty >= 0) this.pick(empty);
      else if (!this.add()) return;
    }
    this.edit({ s }, `type${this.picked.peek()}`);
  }

  add = (): boolean => this.step(add(this.work.peek(), this.info, this.max, this.locked));
  copy = (): boolean => this.picked.peek() >= this.locked && this.step(copy(this.work.peek(), this.picked.peek(), this.max, this.locked));
  raise = (by: 1 | -1): boolean => this.picked.peek() >= this.locked && this.step(raise(this.work.peek(), this.picked.peek(), by, this.locked));

  remove = (): void => {
    const i = this.picked.peek();
    if (i < this.locked) return;
    this.letGo();
    this.commit(remove(this.work.peek(), i), '', -1);
  };

  restart = (): void => {
    this.letGo();
    const { tpl, sheet, boxes } = this.work.peek();
    const base = { tpl, sheet, boxes: boxes.slice(0, this.locked) };
    const work: Work = this.locked ? { ...base, boxes: [...base.boxes, ...openPlaces(this.info, base)].slice(0, this.max) } : within({ tpl, sheet: 'over', boxes: startPieces(this.info, 'over') }, this.max);
    const step = work.boxes.length > this.locked ? { work, at: this.locked } : add(work, this.info, this.max, this.locked);
    this.commit(step?.work ?? work, '', step?.at ?? -1);
  };

  setSheet(id: SheetId): void {
    const old = this.work.peek();
    if (old.sheet === id || this.locked) return;
    this.letGo();
    const i = this.picked.peek();
    const held = old.boxes[i];
    const work = this.refitAll(within(recast(old, this.info, this.info, id), this.max));
    // Words keep their order, the empty places come after them.
    const at = held && hasWords(held) ? old.boxes.slice(0, i).filter(hasWords).length : work.boxes.findIndex((b) => !hasWords(b));
    this.commit(work, '', Math.min(at, work.boxes.length - 1));
  }

  travel(way: 'back' | 'forth'): void {
    this.letGo();
    const next = (way === 'back' ? undo : redo)(this.history);
    if (next === this.history) return;
    this.history = next;
    this.work.value = next.now.work;
    this.picked.value = next.now.picked;
    this.steps.value = { back: next.past.length > 0, forth: next.future.length > 0 };
    this.tell();
  }

  /* ---------------------------------------------------------- in hand */

  /** Shows a piece as it would be, without telling anybody yet. */
  hold(p: Piece): void {
    if (!this.live.peek()) this.grab();
    clearTimeout(this.settling);
    this.settling = undefined;
    this.lifted.value = this.picked.peek();
    // A size is rounded down and a width up, or a word could jump to the next line only because of that.
    this.live.value = { ...p, x: round(p.x), y: round(p.y), w: Math.ceil(p.w * 1000 - 1e-6) / 1000, z: Math.floor(p.z * 1000 + 1e-6) / 1000, a: Math.round(p.a) };
  }

  /** It is put down where it is now. */
  drop(): void {
    const p = this.live.peek();
    const i = this.picked.peek();
    this.guides.value = [];
    this.doing.value = null;
    if (!p || this.settling !== undefined) return;
    const { boxes, ...rest } = this.work.peek();
    this.commit({ ...rest, boxes: boxes.map((b, n) => (n === i ? this.placed(b, p) : b)) });
    this.release(!boxes[i]?.led);
    this.lifted.value = -1;
    this.settling = setTimeout(() => this.letGo(), SETTLE);
  }

  private letGo(): void {
    clearTimeout(this.settling);
    this.settling = undefined;
    this.live.value = null;
    this.lifted.value = -1;
    this.guides.value = [];
    this.doing.value = null;
  }
}
