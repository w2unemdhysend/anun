import type { GameModule } from '../types';
import { spygrid as core } from './core';
import type { Action, GameEvent, GameState, PlayerView, Rules } from './engine';
import { seating } from './seats';
import { mayAct, mountSpy } from './stage';
import { view } from './state';
import { FriendsArt, SoloArt, SpyArt, SpyLogo } from './ui/Cartridge';
import { Crew } from './ui/Crew';
import { Over } from './ui/Over';
import { RuleCards } from './ui/RuleCards';
import { Screen } from './ui/Screen';
import { ShowBoard } from './ui/ShowBoard';

export const spygrid: GameModule<GameState, Action, GameEvent, PlayerView, Rules> = {
  ...core,
  tone: 'green',
  text: (d) => d.games.spygrid,
  Art: SpyArt,
  menu: { Logo: SpyLogo, Solo: SoloArt, Friends: FriendsArt, Show: ShowBoard },
  RuleCards,
  Crew,
  note: (d, _players, rules) => {
    const tr = d.games.spygrid.note;
    return { title: tr.title(rules.size ** 2), text: tr.text };
  },
  // The start button names the first empty place instead of counting heads.
  blocked: (d, room) => {
    const [role] = seating.missing(room.rules as Rules, room.seats.map((s) => s.role ?? null));
    if (!role) return null;
    const tr = d.games.spygrid;
    const team = (room.rules as Rules).mode === 'coop' ? tr.ours : tr.teams[Number(role[1])]!.short;
    return role[0] === 'c' ? tr.blocked.captain(team) : tr.blocked.agent(team);
  },
  ruleName: (d, rule) => (d.games.spygrid.rules as Record<string, { name: string }>)[rule]?.name ?? rule,
  ownScreen: true,
  Arena: Screen,
  Result: Over,
  waiting: () => !!view.value && mayAct(view.value),
  mount: mountSpy,
};
