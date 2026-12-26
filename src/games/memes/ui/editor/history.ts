/** Everything that was done to a meme, so that it can be taken back. */
export interface History<T> {
  past: T[];
  now: T;
  future: T[];
  /** What the last change was, and when: a word is taken back as a whole, not letter by letter. */
  tag: string;
  at: number;
}

const STEPS = 100;
/** A longer pause begins a new step. */
const PAUSE = 900;

export const begin = <T>(now: T): History<T> => ({ past: [], now, future: [], tag: '', at: 0 });

/** Changes with the same tag that follow each other quickly are one step. No tag: always a step of its own. */
export function push<T>(h: History<T>, now: T, tag: string, at: number): History<T> {
  const same = tag !== '' && tag === h.tag && at - h.at < PAUSE;
  return { past: same ? h.past : [...h.past, h.now].slice(-STEPS), now, future: [], tag, at };
}

export function undo<T>(h: History<T>): History<T> {
  const last = h.past.at(-1);
  return h.past.length ? { past: h.past.slice(0, -1), now: last as T, future: [h.now, ...h.future], tag: '', at: 0 } : h;
}

export function redo<T>(h: History<T>): History<T> {
  const [next, ...future] = h.future;
  return h.future.length ? { past: [...h.past, h.now], now: next as T, future, tag: '', at: 0 } : h;
}
