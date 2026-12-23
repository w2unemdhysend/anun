import { signal } from '@preact/signals';
import type { LobbyState } from '../net/protocol';
import type { TableLayout } from '../scene/layout';

export type Screen = 'menu' | 'lobby' | 'game';
export type Problem = 'notFound' | 'network' | 'unsupported' | 'taken' | 'full' | 'version' | 'playing' | 'kicked' | 'hostLeft' | 'lost';

export const screen = signal<Screen>('menu');
export const lobby = signal<LobbyState | null>(null);
export const myId = signal('');
/** Uploaded avatars by seat id, delivered separately from the lobby state. */
export const pictures = signal<Record<string, string>>({});
export const connecting = signal<{ kind: 'creating' | 'joining' | 'reconnecting'; code: string } | null>(null);
export const problem = signal<Problem | null>(null);
export const invitedTo = signal('');
/** Where everything sits on the 3D table right now. */
export const layout = signal<TableLayout | null>(null);

/** A short refusal. The game on the table knows what the key means. */
export const toast = signal<{ key: string; at: number } | null>(null);

export type Modal = 'settings' | 'stickers' | 'avatar' | 'help' | 'leave' | null;
export const modal = signal<Modal>(null);
export const trayOpen = signal(false);
