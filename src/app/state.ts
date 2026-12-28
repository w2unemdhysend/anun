import { signal } from '@preact/signals';
import type { LobbyState } from '../net/protocol';
import type { Signal } from '../net/quality';
import type { Design, PackId } from '../profile/design';
import type { TableLayout } from '../scene/layout';
import type { Screen } from './route';

export type Problem = 'notFound' | 'network' | 'unsupported' | 'taken' | 'full' | 'version' | 'playing' | 'kicked' | 'hostLeft' | 'lost' | 'elsewhere';

export const screen = signal<Screen>('hub');
/** The table with the cartridges stays behind the game for as long as the camera is on its way between the two. */
export const staging = signal(false);
/** The cartridge of the loading screen is still on its way in. Everything else goes on behind it. */
export const loading = signal(false);
export const lobby = signal<LobbyState | null>(null);
export const myId = signal('');
/** Uploaded avatars by seat id, delivered separately from the lobby state. */
export const pictures = signal<Record<string, string>>({});
/** The same for card backs that players have made. */
export const covers = signal<Record<string, string>>({});
/** choosing: the host is gone, and another player is about to take the table over. */
export const connecting = signal<{ kind: 'creating' | 'joining' | 'reconnecting' | 'choosing'; code: string } | null>(null);
/** The match stands still until enough players have found their way back. */
export const holding = signal(false);
/** The connection to the room, or null where there is no room to be connected to. */
export const wifi = signal<Signal | null>(null);
/** Smoothed round trip to the host, in milliseconds. Unknown to the host itself. */
export const ping = signal<number | null>(null);
/** How this player last got into a room as a guest. */
export const way = signal<'direct' | 'relayed' | null>(null);
/** What the browser says about the internet. */
export const internet = signal(navigator.onLine !== false);
export const problem = signal<Problem | null>(null);
/** The room that 'lost' and 'elsewhere' are about: there is a way back to it. */
export const wayBack = signal('');
/** The code from an invite link. The code field starts with it when the room could not be reached. */
export const invitedTo = signal('');
/** Where everything sits on the 3D table right now. */
export const layout = signal<TableLayout | null>(null);

/** A short refusal. The game on the table knows what the key means. */
export const toast = signal<{ key: string; at: number } | null>(null);

export type Modal = 'settings' | 'stickers' | 'profile' | 'player' | 'help' | 'leave' | 'invite' | 'night' | null;
export const modal = signal<Modal>(null);

/** Whose plate the 'player' panel shows. */
export const inspected = signal('');

export type ProfileTab = 'overview' | 'identity' | 'medals';
export type ProfilePart = 'avatar' | 'frame' | 'stickers';
export const profileTab = signal<ProfileTab>('overview');
export const profilePart = signal<ProfilePart>('avatar');
export function openProfile(tab: ProfileTab = 'overview', part: ProfilePart = 'avatar'): void {
  profileTab.value = tab;
  profilePart.value = part;
  modal.value = 'profile';
}
export const trayOpen = signal(false);

/** The MyDesign studio opens on top of the menu or a lobby. */
export type StudioTab = 'packs' | 'boards' | 'piles' | 'cards' | 'vfx' | 'music' | 'calls' | 'forge';
export const studio = signal<StudioTab | null>(null);
/** MemeForge's workshop: templates to work on alone, own packs, saved memes. */
export type WorkshopTab = 'make' | 'packs' | 'album';
export const workshop = signal<WorkshopTab | null>(null);
/** One step back inside of it. Returns false when it has to close. */
export const bench: { back: () => boolean } = { back: () => false };
/** The lobby shows the designs with the table next to them. */
export const styling = signal(false);
/** The studio's full-screen look at the table. */
export const showcase = signal(false);
/** Another arena is being set up behind the one in the picture. */
export const furnishing = signal(false);
/** So many windows show a picture on the table. Meanwhile no cards lie there. */
export const pictured = signal(0);
/** The part of MyDesign that says most in the game that is put in. It opens there. */
export const firstTab = signal<StudioTab>('packs');
/** A choice tried on in the studio without wearing it: locked things can be looked at too. */
export const trial = signal<Partial<Design> | null>(null);
/** The pack whose list of changes is waiting for a yes. */
export const askPack = signal<PackId | null>(null);
