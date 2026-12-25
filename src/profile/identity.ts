import emoji from 'virtual:bluemoji';
import { isCustomId } from '../stickers/custom';
import { isAvatar, isFrame, isTitle, type FrameId, type TitleId } from './cosmetics';
import { cleanDesigns, SLOT_COUNT, type Design } from './design';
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
  /** The four saved MyDesign mixes, and which of them is on. */
  designs: Design[];
  slot: number;
  /** For each of them: the player's own card back lies over the one the mix has. */
  covers: boolean[];
  /** Suit signs on the cards, whatever the deck. */
  symbols: boolean;
  /** Opens every cosmetic without playing for it. */
  sandbox: boolean;
  /** Stickers on keys 1 to 9: a Bluemoji id, a custom sticker id, or nothing. */
  pins: (string | null)[];
}

export const DEFAULT_PINS: readonly (string | null)[] = Array.from({ length: PIN_COUNT }, (_, i) => emoji.find((s) => s.hotkey === i + 1)?.id ?? null);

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
    // Before there were slots, theme, skin and back stood right here.
    designs: cleanDesigns(r.designs, r),
    slot: Number.isInteger(r.slot) && r.slot! >= 0 && r.slot! < SLOT_COUNT ? r.slot! : 0,
    covers: Array.from({ length: SLOT_COUNT }, (_, i) => Array.isArray(r.covers) && r.covers[i] === true),
    symbols: r.symbols === true,
    sandbox: r.sandbox === true,
    pins: Array.isArray(r.pins) ? Array.from({ length: PIN_COUNT }, (_, i) => pin(r.pins![i])) : [...DEFAULT_PINS],
  };
}
