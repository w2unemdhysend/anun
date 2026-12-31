import { Coming } from '../../ui/Coming';
import { half } from '../../ui/later';
import type { GameModule } from '../types';
import { spygrid as core } from './core';
import type { Action, GameEvent, GameState, PlayerView, Rules } from './engine';
import { seating } from './seats';
import { mayAct, view } from './state';
import { FriendsArt, SoloArt, SpyArt, SpyLogo } from './ui/Cartridge';

const parts = half(() => import('./ui/parts'));

export const spygrid: GameModule<GameState, Action, GameEvent, PlayerView, Rules> = {
  ...core,
  tone: 'green',
  text: (d) => d.games.spygrid,
  Art: SpyArt,
  menu: { Logo: SpyLogo, Solo: SoloArt, Friends: FriendsArt, Show: parts.part((p) => p.ShowBoard) },
  RuleCards: parts.part((p) => p.RuleCards),
  Crew: parts.part((p) => p.Crew),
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
  Arena: parts.part((p) => p.Screen, Coming),
  Result: parts.part((p) => p.Over),
  waiting: () => !!view.value && mayAct(view.value),
  load: parts.load,
  mount: (arena) => parts.here()?.mountSpy(arena) ?? null,
};
