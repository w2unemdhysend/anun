import { workshop } from '../../app/state';
import type { GameModule } from '../types';
import { memes as core } from './core';
import type { Action, GameEvent, GameState, PlayerView, Rules } from './engine';
import { mayAct, mountMemes } from './stage';
import { view } from './state';
import { later } from '../../ui/later';
import { FriendsArt, MemesArt, MemesLogo, SoloArt } from './ui/Cartridge';

const parts = () => import('./ui/parts');
const Workshop = later(async () => (await parts()).Workshop);

export const memes: GameModule<GameState, Action, GameEvent, PlayerView, Rules> = {
  ...core,
  tone: 'yellow',
  text: (d) => d.games.memes,
  Art: MemesArt,
  menu: { Logo: MemesLogo, Solo: SoloArt, Friends: FriendsArt, Show: later(async () => (await parts()).ShowForge), onSolo: () => void (workshop.value = 'make') },
  // It lies above every page, so it must not be asked for before somebody opens it.
  Overlay: () => (workshop.value || Workshop.here()) && <Workshop />,
  RuleCards: later(async () => (await parts()).RuleCards),
  note: (d, _players, rules) => ({ title: d.games.memes.note.title(rules.rounds), text: d.games.memes.note.text }),
  ruleName: (d, rule) => d.games.memes.setup.rules[rule] ?? rule,
  ownScreen: true,
  studioTab: 'forge',
  Arena: later(async () => (await parts()).Screen),
  Result: later(async () => (await parts()).Over),
  waiting: () => !!view.value && mayAct(view.value),
  mount: mountMemes,
};
