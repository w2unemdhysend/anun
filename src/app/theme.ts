/** What the player picked, and what it comes to. The colours of both themes are in src/theme.css. */
export type ThemeMode = 'system' | 'dark' | 'light';
export type Theme = 'dark' | 'light';

/** In the order the theme button goes through them. */
export const MODES: readonly ThemeMode[] = ['system', 'dark', 'light'];
export const cleanMode = (v: unknown): ThemeMode => (MODES.includes(v as ThemeMode) ? (v as ThemeMode) : 'system');
export const nextMode = (m: ThemeMode): ThemeMode => MODES[(MODES.indexOf(m) + 1) % MODES.length]!;

/** The game was dark before it had themes, so that is what it is when nobody knows better. */
export const resolveTheme = (mode: ThemeMode, system: Theme | null): Theme => (mode === 'system' ? (system ?? 'dark') : mode);

type Query = Pick<MediaQueryList, 'matches'> & Partial<Pick<MediaQueryList, 'media' | 'addEventListener' | 'removeEventListener' | 'addListener' | 'removeListener'>>;
type Asker = { matchMedia?: unknown };

function ask(win: Asker): Query | null {
  try {
    const q = (win.matchMedia as (q: string) => Query)('(prefers-color-scheme: dark)');
    // A browser that does not know the question says "not all" instead of failing.
    return q && q.media !== 'not all' ? q : null;
  } catch {
    return null;
  }
}

/** Theme of the operating system, or null when the browser does not know it or will not say. */
export function systemTheme(win: Asker = globalThis): Theme | null {
  const q = ask(win);
  return q ? (q.matches ? 'dark' : 'light') : null;
}

/** Tells about every change of the system theme until the returned function is called. */
export function followSystem(tell: (theme: Theme) => void, win: Asker = globalThis): () => void {
  const q = ask(win);
  const hear = (e: { matches: boolean }): void => tell(e.matches ? 'dark' : 'light');
  // Safari before 14 only has the old pair of names.
  if (q?.addEventListener) q.addEventListener('change', hear);
  else q?.addListener?.(hear);
  return () => {
    if (q?.removeEventListener) q.removeEventListener('change', hear);
    else q?.removeListener?.(hear);
  };
}
