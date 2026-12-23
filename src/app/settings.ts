import { computed, effect, signal } from '@preact/signals';
import { sfx } from '../audio/sfx';
import { cleanAllRules, isGameId, type GameId } from '../games/cores';
import { en } from '../i18n/en';
import { uk, type Dict } from '../i18n/uk';
import { cleanPerf, FRESH, type Perf } from '../perf/tiers';
import { PORTRAIT_COUNT } from '../profile/cosmetics';
import { isPicture } from '../profile/bundle';
import { cleanIdentity, type Identity } from '../profile/identity';
import { storage } from './storage';

export type Lang = 'uk' | 'en';

export interface Settings extends Identity {
  lang: Lang;
  volume: number;
  muted: boolean;
  spam: boolean;
  /** Stickers that other players uploaded are replaced by a neutral Bluemoji. */
  hideCustom: boolean;
  auto: boolean;
  /** Glow strength the player chose, 0..1. */
  glow: number;
  /** Eye-Comfort: softer light, no flashes, calm motion. */
  comfort: boolean;
  /** Performance preset and its overrides. What they come to on this device is in app/perf. */
  perf: Perf;
  /** The game this player last put on the table as a host, and the rules they like, by game. */
  game: GameId;
  gameRules: Record<string, unknown>;
}

const DEFAULTS: Settings = {
  ...cleanIdentity({ avatar: `p${Math.floor(Math.random() * PORTRAIT_COUNT)}` }),
  // A first visit is in English. The switch is on every screen and the choice is remembered.
  lang: 'en',
  volume: 0.7,
  muted: false,
  spam: true,
  hideCustom: false,
  auto: true,
  glow: 1,
  comfort: false,
  perf: FRESH,
  game: 'anun',
  gameRules: cleanAllRules(null),
};

const share = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback);
const oneOf = <T>(v: unknown, list: readonly T[], fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);

/** Avatar from before pictures moved to IndexedDB. The profile picks it up from here once. */
export let oldPicture: string | null = null;

/** Until the player decides, Eye-Comfort follows the system's reduced-motion preference. */
const wantsCalm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Saved values can come from an older version, so anything unknown falls back instead of breaking the table. */
function load(): Settings {
  try {
    // Before there were several games, ANUN's rules were saved on their own; before there were presets, graphics were one switch.
    const { rules, quality, ...raw } = (storage.cached('settings') ?? {}) as Partial<Settings> & { rules?: unknown; quality?: unknown };
    if (isPicture(raw.avatar)) {
      oldPicture = raw.avatar;
      raw.avatar = 'img';
    }
    return {
      ...DEFAULTS,
      ...raw,
      ...cleanIdentity({ avatar: DEFAULTS.avatar, ...raw }),
      lang: oneOf(raw.lang, ['uk', 'en'], DEFAULTS.lang),
      perf: cleanPerf(raw.perf, quality),
      volume: share(raw.volume, DEFAULTS.volume),
      glow: share(raw.glow, DEFAULTS.glow),
      comfort: typeof raw.comfort === 'boolean' ? raw.comfort : wantsCalm(),
      game: isGameId(raw.game) ? raw.game : DEFAULTS.game,
      gameRules: cleanAllRules(raw.gameRules ?? { anun: rules }),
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
  // Private mode or full storage: settings simply last for this session.
  storage.save('settings', s).catch(() => undefined);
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
