import type { BotLevel, GameMessage } from '../games/types';
import { isPicture } from '../profile/bundle';
import { isAvatar, isFrame, isTitle, type FrameId, type TitleId } from '../profile/cosmetics';
import { MAX_LEVEL } from '../profile/level';
import { isMedal, isTier, type Award } from '../profile/medals';
import { BACKS, type BackId } from '../scene/palette';
import type { StickerRef } from '../stickers/custom';

/** Raise it whenever messages change or a game is added, so that nobody plays with an old version. */
export const PROTOCOL = 3;
/** The room itself. A game may seat fewer. */
export const ROOM_SEATS = 12;
export const MAX_NAME = 14;

/** What everybody at the table sees of a player besides their name and picture. */
export interface Flair {
  back: BackId;
  frame: FrameId;
  title: TitleId;
  level: number;
  /** The medal on show with its tier, or null. */
  medal: Award | null;
}

export interface Profile extends Flair {
  name: string;
  /** "p0".. or "e0".. for a built-in picture, or an image data URL. */
  avatar: string;
}

export interface LobbySeat extends Flair {
  id: string;
  name: string;
  /** Built-in picture id, or "img" when the picture is delivered separately. */
  avatar: string;
  bot: BotLevel | null;
  host: boolean;
  online: boolean;
  /** Id of the game this guest would like to play next. */
  vote: string | null;
}

export interface LobbyState {
  code: string;
  seats: LobbySeat[];
  /** The game on the table or about to be. */
  game: string;
  /** Rules of that game. */
  rules: unknown;
  playing: boolean;
  /** false when the room only exists on this device. */
  open: boolean;
}

export type RefuseReason = 'full' | 'version' | 'playing' | 'kicked';

export type ToHost =
  | { t: 'hello'; v: number; token: string; profile: Profile }
  | { t: 'profile'; profile: Profile }
  | { t: 'act'; action: unknown }
  | { t: 'vote'; game: string | null }
  /** Picture of a custom sticker, sent once per connection before its first use. */
  | { t: 'art'; id: string; data: string }
  | { t: 'sticker'; s: StickerRef }
  | { t: 'ping' }
  | { t: 'bye' };

export type ToGuest =
  | { t: 'welcome'; id: string }
  | { t: 'lobby'; lobby: LobbyState }
  | { t: 'avatar'; id: string; data: string }
  /** view and events are already cut down to what this one player may know. */
  | ({ t: 'game'; game: string } & Omit<GameMessage, 'at'>)
  | { t: 'art'; id: string; data: string }
  | { t: 'sticker'; seat: number; s: StickerRef }
  | { t: 'reject'; error: string }
  | { t: 'refused'; reason: RefuseReason }
  | { t: 'pong' }
  | { t: 'bye' };


/** Guests are untrusted: everything that ends up on other screens passes through here. */
export function cleanProfile(p: unknown): Profile {
  const raw = (p ?? {}) as Partial<Profile>;
  const name = String(raw.name ?? '')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e]/g, '')
    .trim()
    .slice(0, MAX_NAME);
  const medal = raw.medal;
  return {
    name: name || 'Player',
    avatar: isAvatar(raw.avatar) || isPicture(raw.avatar) ? raw.avatar : 'p0',
    back: BACKS.includes(raw.back as BackId) ? (raw.back as BackId) : 'ember',
    frame: isFrame(raw.frame) ? raw.frame : 'none',
    title: isTitle(raw.title) ? raw.title : 'rookie',
    level: Math.min(MAX_LEVEL, Math.max(1, Math.floor(Number(raw.level)) || 1)),
    medal: medal && isMedal(medal.id) && isTier(medal.tier) ? { id: medal.id, tier: medal.tier } : null,
  };
}
