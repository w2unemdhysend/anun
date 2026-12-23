import { LocalProfileStorage, type ProfileStorage, type TextStore } from '../profile/storage';
import { idbShelf } from './idb';

/** Even touching a store throws where the browser blocks it. The game then simply forgets on reload. */
export function textStore(which: 'localStorage' | 'sessionStorage'): TextStore | null {
  try {
    return globalThis[which];
  } catch {
    return null;
  }
}

/** The one place that decides where profiles are kept. */
export const storage: ProfileStorage = new LocalProfileStorage(textStore('localStorage'), idbShelf('anun-profile'));
