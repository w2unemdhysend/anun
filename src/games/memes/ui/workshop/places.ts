import { startBoxes, type Meme, type OwnTemplate, type Slot } from '../../meme';
import { fit } from '../../letters';
import type { Pen } from '../../paint';

/** Places for words on a player's own picture, and what fingers do with them. All of them are shares of the picture. */

export const MAX_PLACES = 4;
/** Smaller than this, nobody could take hold of it or read what is in it. */
export const LEAST = { w: 0.12, h: 0.07 } as const;

const round = (v: number): number => Math.round(v * 1000) / 1000;
const within = (v: number, a: number, b: number): number => round(Math.max(a, Math.min(b, v)));

/** `sticky`: how near to the middle of the picture it jumps onto it. */
export function movePlace(s: Slot, dx: number, dy: number, sticky = 0): Slot {
  const to = (v: number): number => (Math.abs(v - 0.5) < sticky ? 0.5 : within(v, 0, 1));
  return { ...s, x: to(s.x + dx), y: to(s.y + dy) };
}

/** From the middle of a place to a point of the picture, in the picture's own units. */
const way = (s: Slot, px: number, py: number, { w, h }: { w: number; h: number }): [number, number] => [(px - s.x) * w, (py - s.y) * h];

/** Its corner is pulled to a point: it grows to both sides, and the middle stays. */
export function stretchPlace(s: Slot, px: number, py: number, of: { w: number; h: number }): Slot {
  const [x, y] = way(s, px, py, of);
  const turn = (-(s.a ?? 0) * Math.PI) / 180;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return { ...s, w: within((Math.abs(x * cos - y * sin) * 2) / of.w, LEAST.w, 1), h: within((Math.abs(x * sin + y * cos) * 2) / of.h, LEAST.h, 1) };
}

/** Its handle, which stands above it, is pulled to a point. */
export function turnPlace(s: Slot, px: number, py: number, of: { w: number; h: number }): Slot {
  const [x, y] = way(s, px, py, of);
  const a = Math.round((Math.atan2(y, x) * 180) / Math.PI + 90);
  const turned = a > 180 ? a - 360 : a;
  const straight = Math.round(turned / 90) * 90;
  return { ...s, a: Math.abs(turned - straight) <= 4 ? straight : turned };
}

export type ArrangementId = 'both' | 'top' | 'bottom' | 'sign' | 'sides' | 'right' | 'four';
export interface Arrangement {
  id: ArrangementId;
  slots: Slot[];
}
const SIGN = { f: 'plain', c: '#141014', k: 'plate', up: false } as const;
export const ARRANGEMENTS: readonly Arrangement[] = [
  { id: 'both', slots: [{ x: 0.5, y: 0.11, w: 0.94, h: 0.19 }, { x: 0.5, y: 0.89, w: 0.94, h: 0.19 }] },
  { id: 'top', slots: [{ x: 0.5, y: 0.12, w: 0.94, h: 0.21 }] },
  { id: 'bottom', slots: [{ x: 0.5, y: 0.88, w: 0.94, h: 0.21 }] },
  { id: 'sign', slots: [{ x: 0.5, y: 0.5, w: 0.52, h: 0.26, ...SIGN }] },
  { id: 'sides', slots: [{ x: 0.25, y: 0.87, w: 0.46, h: 0.22 }, { x: 0.75, y: 0.87, w: 0.46, h: 0.22 }] },
  { id: 'right', slots: [{ x: 0.74, y: 0.25, w: 0.48, h: 0.4, ...SIGN }, { x: 0.74, y: 0.75, w: 0.48, h: 0.4, ...SIGN }] },
  { id: 'four', slots: [[0.25, 0.41], [0.75, 0.41], [0.25, 0.91], [0.75, 0.91]].map(([x, y]) => ({ x: x!, y: y!, w: 0.46, h: 0.16 })) },
];

const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.004;
/** Whether the places lie the way an arrangement puts them. Font and colour do not matter. */
export const isArranged = (to: Arrangement, slots: readonly Slot[]): boolean =>
  slots.length === to.slots.length && to.slots.every((s, i) => near(s.x, slots[i]!.x) && near(s.y, slots[i]!.y) && near(s.w, slots[i]!.w) && near(s.h, slots[i]!.h) && !slots[i]!.a);

/** One more place in the style of the last one, at the height that is farthest from all others. */
export function nextPlace(slots: readonly Slot[]): Slot {
  const last = slots.at(-1);
  const gap = (y: number): number => Math.min(...slots.map((s) => Math.abs(s.y - y)), 1);
  const y = [0.12, 0.88, 0.5, 0.31, 0.69].reduce((best, v) => (gap(v) > gap(best) + 0.001 ? v : best));
  return { ...(last ?? {}), x: 0.5, y, w: last ? Math.max(LEAST.w, last.w) : 0.94, h: last ? Math.min(0.22, last.h) : 0.2, a: 0 };
}

/** Moves one thing of a list a step forward or back. */
export function shift<T>(list: readonly T[], it: T, step: 1 | -1): T[] {
  const [from, to] = [list.indexOf(it), list.indexOf(it) + step];
  if (from < 0 || to < 0 || to >= list.length) return [...list];
  const next = [...list];
  [next[from], next[to]] = [next[to]!, next[from]!];
  return next;
}

/** A template with words in all of its places, each as large as it fits. */
export function sampleOf(g: Pen, info: OwnTemplate, words: readonly string[]): Meme {
  return { tpl: info.id, sheet: 'over', boxes: startBoxes(info, 'over').map((b, i) => {
    const s = words[i % words.length]!;
    return { ...b, s, z: fit(g, { ...b, s }, info.w, (info.slots[i]?.h ?? 0.2) * info.h, b.z) };
  }) };
}
