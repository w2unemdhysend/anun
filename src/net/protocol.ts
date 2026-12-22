import type { Action, BotLevel, EngineError, GameEvent, PlayerView, Rules } from '../engine';
import type { BackId } from '../scene/palette';

export const PROTOCOL = 1;
export const MAX_NAME = 14;
/** Avatars are cropped to 128px WebP/JPEG before sending; anything larger is refused. */
export const MAX_AVATAR = 40_000;

export interface Profile {
  name: string;
  /** "e0".."e11" for a built-in emblem, or an image data URL. */
  avatar: string;
  back: BackId;
}

export interface LobbySeat {
  id: string;
  name: string;
  /** Emblem id, or "img" when the picture is delivered separately. */
  avatar: string;
  back: BackId;
  bot: BotLevel | null;
  host: boolean;
  online: boolean;
}

export interface LobbyState {
  code: string;
  seats: LobbySeat[];
  rules: Rules;
  playing: boolean;
  /** false when the room only exists on this device. */
  open: boolean;
}

export type RefuseReason = 'full' | 'version' | 'playing' | 'kicked';

export type ToHost =
  | { t: 'hello'; v: number; token: string; profile: Profile }
  | { t: 'profile'; profile: Profile }
  | { t: 'act'; action: Action }
  | { t: 'sticker'; slot: number }
  | { t: 'ping' }
  | { t: 'bye' };

export type ToGuest =
  | { t: 'welcome'; id: string }
  | { t: 'lobby'; lobby: LobbyState }
  | { t: 'avatar'; id: string; data: string }
  | { t: 'game'; seq: number; view: PlayerView; events: GameEvent[]; left: number | null; resync: boolean }
  | { t: 'sticker'; seat: number; slot: number }
  | { t: 'reject'; error: EngineError }
  | { t: 'refused'; reason: RefuseReason }
  | { t: 'pong' }
  | { t: 'bye' };

const IMAGE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const BACK_IDS = ['ember', 'orbit', 'lattice', 'tide'];

/** Guests are untrusted: everything that ends up on other screens passes through here. */
export function cleanProfile(p: unknown): Profile {
  const raw = (p ?? {}) as Partial<Profile>;
  const name = String(raw.name ?? '')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e]/g, '')
    .trim()
    .slice(0, MAX_NAME);
  const avatar = String(raw.avatar ?? '');
  return {
    name: name || 'Player',
    avatar: /^e([0-9]|1[01])$/.test(avatar) || (avatar.length <= MAX_AVATAR && IMAGE.test(avatar)) ? avatar : 'e0',
    back: BACK_IDS.includes(raw.back as string) ? (raw.back as BackId) : 'ember',
  };
}
