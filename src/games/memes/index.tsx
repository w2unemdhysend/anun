import { workshop } from '../../app/state';
import { Coming } from '../../ui/Coming';
import { half } from '../../ui/later';
import type { GameModule } from '../types';
import { memes as core } from './core';
import type { Action, GameEvent, GameState, PlayerView, Rules } from './engine';
import { mayAct, view } from './state';
import { FriendsArt, MemesArt, MemesLogo, SoloArt } from './ui/Cartridge';

const parts = half(() => import('./ui/parts'));
const Workshop = parts.part((p) => p.Workshop);

export const memes: GameModule<GameState, Action, GameEvent, PlayerView, Rules> = {
  ...core,
  tone: 'yellow',
  text: (d) => d.games.memes,
  Art: MemesArt,
  menu: { Logo: MemesLogo, Solo: SoloArt, Friends: FriendsArt, Show: parts.part((p) => p.ShowForge), onSolo: () => void (workshop.value = 'make') },
  // It lies above every page, so it must not be asked for before somebody opens it.
  Overlay: () => (workshop.value || parts.here()) && <Workshop />,
  RuleCards: parts.part((p) => p.RuleCards),
  note: (d, _players, rules) => ({ title: d.games.memes.note.title(rules.rounds), text: d.games.memes.note.text }),
  ruleName: (d, rule) => d.games.memes.setup.rules[rule] ?? rule,
  ownScreen: true,
  studioTab: 'forge',
  Arena: parts.part((p) => p.Screen, Coming),
  Result: parts.part((p) => p.Over),
  waiting: () => !!view.value && mayAct(view.value),
  load: parts.load,
  mount: (arena) => parts.here()?.mountMemes(arena) ?? null,
};
