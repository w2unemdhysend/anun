import { textStore } from '../../../app/storage';
import { CLASSES, type ClassId, type Outcome } from '../types';

/** What VATRA remembers in this browser. */
export interface Kept {
  cls: ClassId;
  /** The console only knows whether a phone may vibrate, so the shaking of the picture is a switch of its own. */
  shake: boolean;
  best: Outcome | null;
}

/** Dawn is better than any long night. Among dawns the quickest one counts, among the others the longest. */
export function better(now: Outcome, best: Outcome | null): boolean {
  if (!best) return true;
  if (now.won !== best.won) return now.won;
  return now.won ? now.time < best.time : now.time > best.time;
}

export function cleanKept(raw: unknown): Kept {
  const { cls, shake, best } = (raw ?? {}) as Partial<Kept>;
  const whole = best && typeof best.won === 'boolean' && [best.time, best.level, best.kills].every((n) => Number.isFinite(n) && n >= 0);
  return {
    cls: CLASSES.includes(cls as ClassId) ? cls! : 'warrior',
    shake: shake !== false,
    best: whole ? { won: best.won, time: best.time, level: best.level, kills: best.kills } : null,
  };
}

const KEY = 'adun.vatra';
export function load(): Kept {
  try {
    return cleanKept(JSON.parse(textStore('localStorage')?.getItem(KEY) ?? 'null'));
  } catch {
    return cleanKept(null);
  }
}
export function save(kept: Kept): void {
  try {
    textStore('localStorage')?.setItem(KEY, JSON.stringify(kept));
  } catch {
    // A full or blocked store only means that it is forgotten.
  }
}
