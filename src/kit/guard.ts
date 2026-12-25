/**
 * ?figma-kit=1 lays the whole interface out for Figma. The page loads the real game into frames (?kit-frame=…) and
 * takes it apart. Neither may touch what the player has saved, so both get an empty storage that forgets.
 * main.tsx imports this first: everything after it already sees the replacement.
 */
const search = new URLSearchParams(location.search);
export const KIT = search.get('figma-kit') === '1';
/** Only inside the kit: the address alone does nothing. */
export const FRAME = search.has('kit-frame') && window.parent !== window;

class Forgetful implements Storage {
  [name: string]: unknown;
  readonly #kept = new Map<string, string>();
  get length(): number {
    return this.#kept.size;
  }
  key(i: number): string | null {
    return [...this.#kept.keys()][i] ?? null;
  }
  getItem(key: string): string | null {
    return this.#kept.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.#kept.set(key, String(value));
  }
  removeItem(key: string): void {
    this.#kept.delete(key);
  }
  clear(): void {
    this.#kept.clear();
  }
}

if (KIT || FRAME) {
  const local = new Forgetful();
  /** Somebody to show on the screens: a few evenings in, not a champion. */
  const person = { name: 'Nova', avatar: 'p2', frame: 'ivy', title: 'rookie', medal: 'winner' };
  const quiet = { musicOff: true, sfxOff: true, voiceOff: true, perf: { preset: 'high' }, glow: 1, comfort: false };
  local.setItem('anun.settings', JSON.stringify({ ...person, ...quiet, lang: search.get('lang') === 'uk' ? 'uk' : 'en', scheme: 'dark' }));
  const stats = { matches: 38, onlineWins: 9, botWins: 5, friendMatches: 21, hosted: 6, rounds: 64, points: 5210, actions: 143, wild4: 18, shouts: 27, catches: 11, stickers: 86, gridWins: 4, stack: 12, bestRound: 214, table: 8, combo: 7, rules: { 'anun:stacking': 24, 'anun:bluffing': 17 } };
  local.setItem('anun.profile', JSON.stringify({ xp: 5450, coins: 340, stats, medals: { winner: 2, regular: 2, jackpot: 2, collector: 2, crowd: 2, company: 2, rival: 1, host: 1, actions: 1, stack: 2, ears: 2, four: 1, loud: 1 } }));
  const swap = (name: string, value: unknown): void => void Object.defineProperty(window, name, { value, configurable: true });
  swap('localStorage', local);
  swap('sessionStorage', new Forgetful());
  // Opening it fails the way it does in a browser that forbids it, and the game has long known what to do then.
  swap('indexedDB', undefined);
}
