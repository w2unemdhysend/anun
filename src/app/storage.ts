import { LocalProfileStorage, type ProfileStorage, type TextStore } from '../profile/storage';
import { idbShelf } from './idb';

/** Reading localStorage throws where the browser blocks it. The game then simply forgets on reload. */
function browserText(): TextStore | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

/** The one place that decides where profiles are kept. */
export const storage: ProfileStorage = new LocalProfileStorage(browserText(), idbShelf('anun-profile'));
