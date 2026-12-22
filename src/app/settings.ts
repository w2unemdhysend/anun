import { computed, effect, signal } from '@preact/signals';
import { sfx } from '../audio/sfx';
import { DEFAULT_RULES, type Rules } from '../engine';
import { en } from '../i18n/en';
import { uk, type Dict } from '../i18n/uk';
import { BACKS, SKINS, THEMES, type BackId, type SkinId, type ThemeId } from '../scene/palette';

export type Lang = 'uk' | 'en';

export interface Settings {
  lang: Lang;
  name: string;
  avatar: string;
  theme: ThemeId;
  skin: SkinId;
  back: BackId;
  symbols: boolean;
  volume: number;
  muted: boolean;
  spam: boolean;
  auto: boolean;
  /** Glow strength the player chose, 0..1. */
  glow: number;
  /** Eye-Comfort: softer light, no flashes, calm motion. */
  comfort: boolean;
  quality: 'auto' | 'high' | 'low';
  rules: Rules;
}

const KEY = 'anun.settings';

const DEFAULTS: Settings = {
  lang: 'uk',
  name: '',
  avatar: `e${Math.floor(Math.random() * 12)}`,
  theme: 'arena',
  skin: 'prism',
  back: 'ember',
  symbols: false,
  volume: 0.7,
  muted: false,
  spam: true,
  auto: true,
  glow: 1,
  comfort: false,
  quality: 'auto',
  rules: DEFAULT_RULES,
};

const STACKING: readonly Rules['stacking'][] = ['off', 'same', 'progressive'];
const FORMATS: readonly Rules['format'][] = ['quick', 'classic'];
const TIMERS: readonly Rules['timer'][] = [0, 10, 15, 20, 30];

const share = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback);
const oneOf = <T>(v: unknown, list: readonly T[], fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);

/** Until the player decides, Eye-Comfort follows the system's reduced-motion preference. */
const wantsCalm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Saved values can come from an older version, so anything unknown falls back instead of breaking the table. */
function load(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    const r = { ...DEFAULT_RULES, ...raw.rules };
    return {
      ...DEFAULTS,
      ...raw,
      lang: oneOf(raw.lang, ['uk', 'en'], DEFAULTS.lang),
      theme: oneOf(raw.theme, THEMES, DEFAULTS.theme),
      skin: oneOf(raw.skin, SKINS, DEFAULTS.skin),
      back: oneOf(raw.back, BACKS, DEFAULTS.back),
      quality: oneOf(raw.quality, ['auto', 'high', 'low'], DEFAULTS.quality),
      volume: share(raw.volume, DEFAULTS.volume),
      glow: share(raw.glow, DEFAULTS.glow),
      comfort: typeof raw.comfort === 'boolean' ? raw.comfort : wantsCalm(),
      rules: {
        ...r,
        stacking: oneOf(r.stacking, STACKING, DEFAULT_RULES.stacking),
        format: oneOf(r.format, FORMATS, DEFAULT_RULES.format),
        timer: oneOf(r.timer, TIMERS, DEFAULT_RULES.timer),
      },
    };
  } catch {
    return { ...DEFAULTS, comfort: wantsCalm() };
  }
}

export const settings = signal<Settings>(load());
export const patch = (p: Partial<Settings>): void => {
  settings.value = { ...settings.value, ...p };
};

/** Eye-Comfort turns the whole slider down rather than cutting off its top half, so every step still does something. */
export const COMFORT_GLOW = 0.45;
/** Glow actually used by the table and the HUD. */
export const glow = computed(() => settings.value.glow * (settings.value.comfort ? COMFORT_GLOW : 1));
export const calm = computed(() => settings.value.comfort);

const DICTS: Record<Lang, Dict> = { uk, en };
export const lang = computed(() => settings.value.lang);
/** Active dictionary. Reading t.value inside a component re-renders it when the language changes. */
export const t = computed<Dict>(() => DICTS[lang.value]);

effect(() => {
  const s = settings.value;
  sfx.set(s.volume, s.muted);
  document.documentElement.lang = s.lang;
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Private mode or full storage: settings simply last for this session.
  }
});

/** Stable identity of this browser tab's player: lets a dropped player reclaim the same seat. */
export function playerToken(): string {
  const key = 'anun.token';
  let token = sessionStorage.getItem(key);
  if (!token) {
    token = crypto.randomUUID();
    sessionStorage.setItem(key, token);
  }
  return token;
}
