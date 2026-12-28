import { anun } from './anun/core';
import { memes } from './memes/core';
import { spygrid } from './spygrid/core';
import type { GameCore } from './types';

/** Every playable game. Add the host half here and the visible half in ./index.tsx. */
export const CORES = { anun, spygrid, memes };
export type GameId = keyof typeof CORES;

/** Announced on the shelf so friends can vote for them. They have no rules yet and cannot be started. */
export const PLANNED = [{ id: 'words', minPlayers: 4, maxPlayers: 12 }] as const;
export type PlannedId = (typeof PLANNED)[number]['id'];

export interface Shelf {
  cores: Record<string, GameCore>;
  planned: readonly { id: string; minPlayers: number; maxPlayers: number }[];
}
export const SHELF: Shelf = { cores: CORES, planned: PLANNED };

export const GAME_IDS = Object.keys(CORES) as GameId[];

export const isGameId = (id: unknown): id is GameId => typeof id === 'string' && Object.hasOwn(CORES, id);

/** Saved rules of all games, each one checked by its own game. */
export const cleanAllRules = (raw: unknown, cores: Record<string, GameCore> = CORES): Record<string, unknown> => {
  const saved = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(cores).map(([id, core]) => [id, core.cleanRules(saved[id])]));
};
