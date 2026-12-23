import type { ComponentChildren } from 'preact';
import type { Dict } from '../i18n/uk';
import { anun } from './anun';
import { isGameId, PLANNED, type GameId, type PlannedId } from './cores';
import { MemesArt, SpiesArt, WordsArt } from './planned';
import type { CartTone, GameModule } from './types';

/** Every playable game with everything it shows. The build fails if a game from ./cores is missing here. */
export const GAMES: Record<GameId, GameModule> = { anun };

export const gameOf = (id: string): GameModule => GAMES[isGameId(id) ? id : 'anun'];

/** What the lobby needs to draw a cartridge, playable or not. */
export interface Cartridge {
  id: string;
  tone: CartTone;
  minPlayers: number;
  maxPlayers: number;
  planned: boolean;
  Art(): ComponentChildren;
  text(d: Dict): { title: string; tagline: string };
}

const COVERS: Record<PlannedId, { tone: CartTone; Art(): ComponentChildren }> = {
  words: { tone: 'blue', Art: WordsArt },
  spies: { tone: 'green', Art: SpiesArt },
  memes: { tone: 'yellow', Art: MemesArt },
};

export const CARTRIDGES: readonly Cartridge[] = [
  ...Object.values(GAMES).map((game) => ({ ...game, planned: false })),
  ...PLANNED.map((game) => ({ ...game, ...COVERS[game.id], planned: true, text: (d: Dict) => d.games[game.id] })),
];
