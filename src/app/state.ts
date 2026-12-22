import { signal } from '@preact/signals';
import type { EngineError, PlayerView } from '../engine';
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

/** What the table currently shows. Follows the animations, then settles on the authoritative view. */
export interface Hud {
  view: PlayerView;
  counts: number[];
  turn: number;
  stack: number;
  pile: number;
  color: number;
  /** false while cards are still flying. */
  settled: boolean;
}
export const hud = signal<Hud | null>(null);
export const patchHud = (p: Partial<Hud>): void => {
  if (hud.value) hud.value = { ...hud.value, ...p };
};

export const clock = signal<{ end: number; total: number } | null>(null);
export const prompt = signal<{ kind: 'color' | 'target'; card: number } | null>(null);
export const scoreboard = signal(false);
export const layout = signal<TableLayout | null>(null);
/** Where the draw pile is on screen. */
export const pileAt = signal({ x: 0, y: 0 });
export const toast = signal<{ key: EngineError; at: number } | null>(null);

export type Modal = 'settings' | 'stickers' | 'avatar' | 'help' | 'leave' | null;
export const modal = signal<Modal>(null);
export const trayOpen = signal(false);

