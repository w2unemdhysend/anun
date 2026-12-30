import type { BotLevel, GameMessage } from '../games/types';
import type { FilePiece } from './files';
import type { NightView } from './night';
import type { MigrationMessage, Roster, Turn } from '../network/resilience/hostMigration';
import type { BackupPiece } from '../network/resilience/sealedBackup';
import { isCover, isPicture } from '../profile/bundle';
import { isAvatar, isFrame, isTitle, type FrameId, type TitleId } from '../profile/cosmetics';
import { MAX_LEVEL } from '../profile/level';
import { isMedal, isTier, type Award } from '../profile/medals';
import { CALLS, FORGES, SHOUTS, type CallId, type ForgeId, type ShoutId } from '../profile/design';
import { BACKS, SKINS, type BackId, type SkinId } from '../scene/palette';
import { isCustomId, type StickerRef } from '../stickers/custom';

/** Raise it whenever messages change or a game is added, so that nobody plays with an old version. */
export const PROTOCOL = 6;
/** The room itself. A game may seat fewer. */
export const ROOM_SEATS = 12;
export const MAX_NAME = 14;

/**
 * The card backs that every version can draw. A tab that is still open on an older version would show a
 * wrong card for any other name, so `back` only ever carries one of these; the real choice travels in `style`.
 */
export const OLD_BACKS = BACKS.slice(0, 6) as readonly BackId[];
const STAND_IN: Partial<Record<BackId, BackId>> = { manga: 'petals', pixel: 'lattice', hud: 'signal', tarot: 'orbit', pop: 'ember', ink: 'tide', ice: 'orbit', bolt: 'ember', glow: 'signal', velvet: 'lattice', hearth: 'ember', cosmos: 'orbit', vatra: 'ember' };
export const wireBack = (id: BackId): BackId => STAND_IN[id] ?? id;

/** Added after the first release and never required: older tabs neither send nor read it. */
export interface Style {
  back?: BackId;
  /** The deck this player plays with. */
  skin?: SkinId;
  /** Name of a back they have made themselves. Only the host writes it; the picture comes on its own. */
  cover?: string;
  call?: CallId;
  shout?: ShoutId;
  /** How the memes of this player are forged. */
  forge?: ForgeId;
}

/** What everybody at the table sees of a player besides their name and picture. */
export interface Flair {
  /** One of OLD_BACKS. Read it with backOf(). */
  back: BackId;
  style?: Style;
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
  /** The card back this player has made, as an image data URL. Older tabs neither send nor read it. */
  cover?: string;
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
  /** Place on a team, in games with free seating. null waits in the lounge. */
  role?: string | null;
  /** This player's turns play themselves right now. Older tabs neither send nor read it. */
  isLazyAuto?: boolean;
  /** This player looks at the loading screen. Older tabs neither send nor read it. */
  isLoading?: boolean;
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
  /** The score of the evening, from the end of the first match on. Older tabs do not read it. */
  night?: NightView;
}

/** elsewhere: the same player has come in from another tab. */
export type RefuseReason = 'full' | 'version' | 'playing' | 'kicked' | 'elsewhere';

/*
 * How a room outlives its host (src/net/room.ts). Everything about it is optional: an older tab does not say `heir`
 * in its hello and is never sent any of these messages, and a newer one hears nothing of them from an older host.
 */
interface Succession {
  /** What the browsers of a room agree on among themselves. */
  mig: { t: 'mig'; m: MigrationMessage };
  /** The first word on a line that is not for playing: "it is me", said by both ends. */
  meet: { t: 'meet'; id: string };
}

export type ToHost =
  /** `token` is a secret between this player and this room. `player` says whose it is; older tabs leave it out. `heir`: this tab can take the table over. */
  | { t: 'hello'; v: number; token: string; player?: string; heir?: boolean; profile: Profile }
  | { t: 'profile'; profile: Profile }
  /** The number keeps a move from being played twice. `again`: sent once more, because the first time may have been lost. */
  | { t: 'act'; action: unknown; turn?: Omit<Turn, 'action'>; again?: boolean }
  | { t: 'vote'; game: string | null }
  /** Takes a place on a team, or leaves it with null. Lobby only. */
  | { t: 'role'; role: string | null }
  /** "My turns play themselves": only a sign for the others, the moves arrive as any other move. An older host skips it. */
  | { t: 'auto'; on: boolean }
  /** "My game is still loading": only a sign for the others. An older host skips it. */
  | { t: 'loading'; on: boolean }
  /** Picture of a custom sticker, sent once per connection before its first use. */
  | { t: 'art'; id: string; data: string }
  | { t: 'sticker'; s: StickerRef }
  /** Asks for a picture that belongs to the game on the table. It comes in pieces. */
  | { t: 'want'; id: string }
  | { t: 'ping' }
  /** The answer to the host's own numbered ping. */
  | { t: 'pong'; n: number }
  /** "I have the table and the room is open": now the old host can send the others here. */
  | { t: 'crowned' }
  | Succession[keyof Succession]
  | { t: 'bye' };

export type ToGuest =
  | { t: 'welcome'; id: string }
  | { t: 'lobby'; lobby: LobbyState }
  | { t: 'avatar'; id: string; data: string }
  | { t: 'cover'; id: string; data: string }
  /** view and events are already cut down to what this one player may know. */
  | ({ t: 'game'; game: string; /** Which host in a row this is. Together with `seq` it names one version of the table. */ term?: number; /** Nobody plays at the moment: too many players are on their way back. */ still?: true } & Omit<GameMessage, 'at'>)
  | { t: 'art'; id: string; data: string }
  | { t: 'sticker'; seat: number; s: StickerRef }
  | ({ t: 'file' } & FilePiece)
  | { t: 'reject'; error: string; /** Number of the refused move. */ n?: number }
  | { t: 'refused'; reason: RefuseReason }
  | { t: 'pong' }
  | { t: 'ping'; n: number }
  /** This guest's part of the sealed table. Nobody can open it alone. */
  | { t: 'piece'; piece: BackupPiece }
  /** The host is leaving and gives the whole table to this guest, who hosts from now on. */
  | { t: 'crown'; roster: Roster; saved: unknown }
  | Succession[keyof Succession]
  | { t: 'bye' };


const known = <T>(v: unknown, list: readonly T[]): T | undefined => (list.includes(v as T) ? (v as T) : undefined);

/** The card back a seat really wears, as far as this version knows it. Never a name it could not draw. */
export const backOf = (s: Pick<Flair, 'back' | 'style'>): BackId => known(s.style?.back, BACKS) ?? known(s.back, BACKS) ?? 'ember';
/** The deck a seat plays with, or null where this version does not know it. */
export const skinOf = (s: Pick<Flair, 'style'>): SkinId | null => known(s.style?.skin, SKINS) ?? null;
/** Name of the back a player has made, if they wear one. */
export const coverOf = (s: Pick<Flair, 'style'>): string | null => (isCustomId(s.style?.cover) ? s.style!.cover! : null);
/** The sound a seat shouts with. The original fanfare stands in for players who never chose one. */
export const callOf = (s: Pick<Flair, 'style'>): CallId => known(s.style?.call, CALLS) ?? 'fanfare';
/** How the word looks that goes with it: a different one each time unless the player chose. */
export const shoutOf = (s: Pick<Flair, 'style'>): ShoutId => known(s.style?.shout, SHOUTS) ?? 'mix';

/** How the memes of a seat are forged. */
export const forgeOf = (s: Pick<Flair, 'style'>): ForgeId => known(s.style?.forge, FORGES) ?? 'anvil';

function cleanStyle(raw: unknown): Style | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const { back, skin, call, shout, forge } = raw as Record<string, unknown>;
  const style: Style = {};
  const [b, d, c, w] = [known(back, BACKS), known(skin, SKINS), known(call, CALLS), known(shout, SHOUTS)];
  if (b) style.back = b;
  if (d) style.skin = d;
  if (c) style.call = c;
  if (w) style.shout = w;
  const f = known(forge, FORGES);
  if (f) style.forge = f;
  return style;
}

/** Guests are untrusted: everything that ends up on other screens passes through here. */
export function cleanProfile(p: unknown): Profile {
  const raw = (p ?? {}) as Partial<Profile>;
  const name = String(raw.name ?? '')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e]/g, '')
    .trim()
    .slice(0, MAX_NAME);
  const medal = raw.medal;
  const style = cleanStyle(raw.style);
  return {
    name: name || 'Player',
    avatar: isAvatar(raw.avatar) || isPicture(raw.avatar) ? raw.avatar : 'p0',
    back: known(raw.back, OLD_BACKS) ?? 'ember',
    frame: isFrame(raw.frame) ? raw.frame : 'none',
    title: isTitle(raw.title) ? raw.title : 'rookie',
    level: Math.min(MAX_LEVEL, Math.max(1, Math.floor(Number(raw.level)) || 1)),
    medal: medal && isMedal(medal.id) && isTier(medal.tier) ? { id: medal.id, tier: medal.tier } : null,
    ...(style && { style }),
    ...(isCover(raw.cover) && { cover: raw.cover }),
  };
}
