import { signal } from '@preact/signals';
import { bench, workshop, type WorkshopTab } from '../../../../app/state';
import { TEMPLATES } from '../../catalog';
import { cleanMeme, startBoxes, type Meme, type OwnTemplate } from '../../meme';
import { tonight, freshId } from '../../own';
import { settle } from './supply';

/** What lies where in the workshop. It outlives the screen: whoever comes back finds everything as it was. */

/** A meme that is being made, and where its maker came from. */
export interface Work {
  info: OwnTemplate;
  meme: Meme;
  from: WorkshopTab;
}
/** On the bench right now. null: the pictures are shown. */
export const work = signal<Work | null>(null);
/** Begun and not finished, by template. */
export const drafts = signal<ReadonlyMap<string, Work>>(new Map());
/** The one that was touched last. */
export const recent = signal<string | null>(null);
/** The finished meme, on its way out of the fire. */
export const forged = signal<Meme | null>(null);

export const packId = signal<string | null>(null);
/** The picture of a pack whose places are being set. */
export const itemId = signal<string | null>(null);
/** The meme of the album that is shown large. */
export const openId = signal<string | null>(null);

export interface Question {
  title: string;
  text: string;
  yes: string;
  run(): void;
}
export const question = signal<Question | null>(null);

const worded = (meme: Meme): boolean => meme.boxes.some((b) => b.s.trim());

/** Puts a picture on the bench, with the draft that is on it. */
export function startWork(info: OwnTemplate, from: WorkshopTab, meme?: Meme): void {
  forged.value = null;
  // The game may have learned something new about its own picture since a meme was saved.
  const now = TEMPLATES[info.id] ?? info;
  work.value = { info: now, from, meme: meme ?? drafts.peek().get(info.id)?.meme ?? { tpl: info.id, sheet: 'over', boxes: startBoxes(now, 'over') } };
  workshop.value = 'make';
}

export function changeWork(meme: Meme): void {
  const now = work.peek();
  if (!now) return;
  const next = { ...now, meme };
  work.value = next;
  const all = new Map(drafts.peek());
  // The last one of a map is the newest.
  all.delete(now.info.id);
  if (worded(meme)) all.set(now.info.id, next);
  drafts.value = all;
  recent.value = [...all.keys()].at(-1) ?? null;
}

export function forgetDraft(id: string): void {
  const all = new Map(drafts.peek());
  all.delete(id);
  drafts.value = all;
  recent.value = [...all.keys()].at(-1) ?? null;
}

/** A meme that has been forged belongs to the evening, like those from a match. */
export function finish(): void {
  const now = work.peek();
  const meme = now && cleanMeme(now.meme);
  if (!meme) return;
  forged.value = meme;
  // It is finished and lies in the album. Another change makes it a draft again.
  forgetDraft(now.info.id);
  const same = JSON.stringify(meme);
  tonight.value = [{ id: freshId(), meme, info: now.info, at: Date.now() }, ...tonight.peek().filter((k) => JSON.stringify(k.meme) !== same)].slice(0, 120);
}

/** One step back, the same for the button, Esc and the browser. false: there is nowhere to go but out. */
export function stepBack(): boolean {
  if (question.peek()) question.value = null;
  else if (workshop.peek() === 'make' && forged.peek()) forged.value = null;
  else if (workshop.peek() === 'make' && work.peek()) {
    const { from } = work.peek()!;
    work.value = null;
    workshop.value = from;
  } else if (workshop.peek() === 'packs' && itemId.peek()) {
    settle();
    itemId.value = null;
  } else if (workshop.peek() === 'packs' && packId.peek()) packId.value = null;
  else if (workshop.peek() === 'album' && openId.peek()) openId.value = null;
  else return false;
  return true;
}
bench.back = stepBack;
