import emoji from 'virtual:bluemoji';
import { BACKS, SKINS, THEMES, type BackId, type SkinId, type ThemeId } from '../scene/palette';
import { isCustomId } from '../stickers/custom';
import { isAvatar, isFrame, isTitle, type FrameId, type TitleId } from './cosmetics';
import { isMedal, type MedalId } from './medals';

export const PIN_COUNT = 9;

/** How a player looks and what they have at hand: the part of the settings that travels between devices. */
export interface Identity {
  name: string;
  /** "p3" a built-in character, "e3" an emblem, "img" the player's own picture. */
  avatar: string;
  frame: FrameId;
  title: TitleId;
  /** Medal on show, or empty. */
  medal: MedalId | '';
  theme: ThemeId;
  skin: SkinId;
  back: BackId;
  symbols: boolean;
  /** Opens every cosmetic without playing for it. */
  sandbox: boolean;
  /** Stickers on keys 1 to 9: a Bluemoji id, a custom sticker id, or nothing. */
  pins: (string | null)[];
}

export const DEFAULT_PINS: readonly (string | null)[] = Array.from({ length: PIN_COUNT }, (_, i) => emoji.find((s) => s.hotkey === i + 1)?.id ?? null);

const known = <T>(v: unknown, list: readonly T[], fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);

/** Saved or imported values can be old, damaged or hand-made: anything unknown falls back. */
export function cleanIdentity(raw: unknown): Identity {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Identity>;
  const pin = (v: unknown): string | null => (typeof v === 'string' && (isCustomId(v) || emoji.some((s) => s.id === v)) ? v : null);
  return {
    name: typeof r.name === 'string' ? r.name : '',
    avatar: isAvatar(r.avatar) || r.avatar === 'img' ? (r.avatar as string) : 'p0',
    frame: isFrame(r.frame) ? r.frame : 'none',
    title: isTitle(r.title) ? r.title : 'rookie',
    medal: isMedal(r.medal) ? r.medal : '',
    theme: known(r.theme, THEMES, 'arena'),
    skin: known(r.skin, SKINS, 'prism'),
    back: known(r.back, BACKS, 'ember'),
    symbols: r.symbols === true,
    sandbox: r.sandbox === true,
    pins: Array.isArray(r.pins) ? Array.from({ length: PIN_COUNT }, (_, i) => pin(r.pins![i])) : [...DEFAULT_PINS],
  };
}
