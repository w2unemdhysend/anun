import { computed, effect, signal } from '@preact/signals';
import { mixer } from '../audio/mixer';
import { cleanAllRules, isGameId, type GameId } from '../games/cores';
import type { BotLevel } from '../games/types';
import { en } from '../i18n/en';
import { uk, type Dict } from '../i18n/uk';
import { ROOM_SEATS } from '../net/protocol';
import { cleanPerf, FRESH, type Perf } from '../perf/tiers';
import { PORTRAIT_COUNT } from '../profile/cosmetics';
import { isPicture } from '../profile/bundle';
import type { Design } from '../profile/design';
import { HIGHLIGHTS, type Highlight } from '../scene/highlight';
import { cleanIdentity, type Identity } from '../profile/identity';
import { storage } from './storage';
import { cleanMode, followSystem, resolveTheme, systemTheme, type ThemeMode } from './theme';

export type Lang = 'uk' | 'en';

export interface Settings extends Identity {
  lang: Lang;
  /** Dark or light interface, or whatever the operating system has. The script in index.html reads it too. */
  scheme: ThemeMode;
  /** Three volumes, 0..1, each with its own switch. */
  music: number;
  musicOff: boolean;
  sfx: number;
  sfxOff: boolean;
  /** The shouts at one card. */
  voice: number;
  voiceOff: boolean;
  spam: boolean;
  /** Stickers that other players uploaded are replaced by a neutral Bluemoji. */
  hideCustom: boolean;
  auto: boolean;
  /** The phone shakes when it is this player's turn. */
  shake: boolean;
  /** Snow in the menus during the winter holidays. */
  festive: boolean;
  /** Glow strength the player chose, 0..1. */
  glow: number;
  /** Light around the cards one can play. It has nothing to do with the glow of the table. */
  cardGlow: Highlight;
  /** Eye-Comfort: softer light, no flashes, calm motion. */
  comfort: boolean;
  /** Performance preset and its overrides. What they come to on this device is in app/perf. */
  perf: Perf;
  /** The game this player last put on the table as a host, and the rules they like, by game. */
  game: GameId;
  gameRules: Record<string, unknown>;
  /** Opponents in a game on this device. */
  bots: number;
  botLevel: BotLevel;
}

const DEFAULTS: Settings = {
  ...cleanIdentity({ avatar: `p${Math.floor(Math.random() * PORTRAIT_COUNT)}` }),
  // A first visit is in English. The switch is on every screen and the choice is remembered.
  lang: 'en',
  scheme: 'system',
  music: 0.5,
  musicOff: false,
  sfx: 0.7,
  sfxOff: false,
  voice: 0.7,
  voiceOff: false,
  spam: true,
  hideCustom: false,
  auto: true,
  shake: true,
  festive: true,
  glow: 1,
  cardGlow: 'subtle',
  comfort: false,
  perf: FRESH,
  game: 'adun',
  gameRules: cleanAllRules(null),
  bots: 3,
  botLevel: 'smart',
};

const share = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback);
const oneOf = <T>(v: unknown, list: readonly T[], fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);

/** Avatar from before pictures moved to IndexedDB. The profile picks it up from here once. */
export let oldPicture: string | null = null;

/** Until the player decides, Eye-Comfort follows the system's reduced-motion preference. */
function wantsCalm(): boolean {
  try {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** Saved values can come from an older version, so anything unknown falls back instead of breaking the table. */
function load(): Settings {
  try {
    const saved = (storage.cached('settings') ?? {}) as Partial<Settings> & Record<string, unknown>;
    // Names from older versions. ADUN was called ANUN. Before there were several games, its rules were saved on their own; graphics were one
    // switch, sound was one volume, and the look was one arena, one deck and one card back.
    const { rules, quality, volume, muted, theme: _theme, skin: _skin, back: _back, ...raw } = saved;
    if (isPicture(raw.avatar)) {
      oldPicture = raw.avatar;
      saved.avatar = 'img';
    }
    return {
      ...DEFAULTS,
      ...raw,
      ...cleanIdentity({ avatar: DEFAULTS.avatar, ...saved }),
      lang: oneOf(raw.lang, ['uk', 'en'], DEFAULTS.lang),
      scheme: cleanMode(raw.scheme),
      perf: cleanPerf(raw.perf, quality),
      music: share(raw.music ?? volume, DEFAULTS.music),
      musicOff: (raw.musicOff ?? muted) === true,
      sfx: share(raw.sfx ?? volume, DEFAULTS.sfx),
      sfxOff: (raw.sfxOff ?? muted) === true,
      // Shouts used to be one of the effects.
      voice: share(raw.voice ?? raw.sfx ?? volume, DEFAULTS.voice),
      voiceOff: (raw.voiceOff ?? raw.sfxOff ?? muted) === true,
      glow: share(raw.glow, DEFAULTS.glow),
      cardGlow: oneOf(raw.cardGlow, HIGHLIGHTS, DEFAULTS.cardGlow),
      comfort: typeof raw.comfort === 'boolean' ? raw.comfort : wantsCalm(),
      festive: raw.festive !== false,
      shake: raw.shake !== false,
      game: isGameId(raw.game) ? raw.game : DEFAULTS.game,
      gameRules: cleanAllRules({ adun: (raw.gameRules as Record<string, unknown> | undefined)?.anun ?? rules, ...raw.gameRules }),
      bots: Number.isInteger(raw.bots) ? Math.min(ROOM_SEATS - 1, Math.max(1, raw.bots!)) : DEFAULTS.bots,
      botLevel: oneOf(raw.botLevel, ['chill', 'smart', 'ruthless'], DEFAULTS.botLevel),
    };
  } catch {
    return { ...DEFAULTS, comfort: wantsCalm() };
  }
}

export const settings = signal<Settings>(load());
export const patch = (p: Partial<Settings>): void => {
  settings.value = { ...settings.value, ...p };
};

/** The MyDesign mix that is on. Whether all of it is unlocked is decided in app/profile. */
export const design = computed<Design>(() => settings.value.designs[settings.value.slot]!);
export const setDesign = (p: Partial<Design>): void => {
  const { designs, covers, slot } = settings.value;
  // Whoever picks a back wants to see it, not their own picture on top of it.
  patch({ designs: designs.map((d, i) => (i === slot ? { ...d, ...p } : d)), ...(p.back && { covers: covers.map((on, i) => on && i !== slot) }) });
};

/** What was playing when everything was silenced with one press. */
let playing = { musicOff: false, sfxOff: false, voiceOff: false };
export function toggleSound(): void {
  const { musicOff, sfxOff, voiceOff } = settings.value;
  if (musicOff && sfxOff && voiceOff) return patch(playing);
  playing = { musicOff, sfxOff, voiceOff };
  patch({ musicOff: true, sfxOff: true, voiceOff: true });
}

/** Eye-Comfort turns the whole slider down rather than cutting off its top half, so every step still does something. */
export const COMFORT_GLOW = 0.45;
/** Glow actually used by the table and the HUD. */
export const glow = computed(() => settings.value.glow * (settings.value.comfort ? COMFORT_GLOW : 1));
export const calm = computed(() => settings.value.comfort);

/** The theme of the operating system, kept up to date while the page is open. */
const system = signal(systemTheme());
followSystem((v) => (system.value = v));
/** The theme that is on right now. */
export const theme = computed(() => resolveTheme(settings.value.scheme, system.value));

const DICTS: Record<Lang, Dict> = { uk, en };
export const lang = computed(() => settings.value.lang);
/** Active dictionary. Reading t.value inside a component re-renders it when the language changes. */
export const t = computed<Dict>(() => DICTS[lang.value]);

effect(() => {
  const s = settings.value;
  mixer.set(s.musicOff ? 0 : s.music, s.sfxOff ? 0 : s.sfx, s.voiceOff ? 0 : s.voice);
  document.documentElement.lang = s.lang;
  // Private mode or full storage: settings simply last for this session.
  storage.save('settings', s).catch(() => undefined);
});

/** What the host's own player finds their seat with after a reload. It never leaves this tab; guests have a SessionIdentity. */
export function playerToken(): string {
  const key = 'adun.token';
  let token = sessionStorage.getItem(key);
  if (!token) {
    token = crypto.randomUUID();
    sessionStorage.setItem(key, token);
  }
  return token;
}
