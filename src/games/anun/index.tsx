import { effect } from '@preact/signals';
import { tellAuto } from '../../app/session';
import { connecting, layout, lobby, myId } from '../../app/state';
import { sfx } from '../../audio/sfx';
import type { GameModule } from '../types';
import { anun as core } from './core';
import { DeedReader } from './deeds';
import { Director } from './director';
import { DECK_SIZE, decksFor, type Action, type GameEvent, type GameState, type PlayerView, type Rules } from './engine';
import { mountHand } from './input';
import { lazy, pilot } from './lazy';
import { isMyTurn } from './play';
import { clock, hud, pileAt, prompt, scoreboard } from './state';
import { AnunArt } from './ui/Cartridge';
import { Hud, Prompt, RoundTag } from './ui/Hud';
import { RuleCards } from './ui/RuleCards';
import { Pause } from './ui/Rules';
import { Score } from './ui/Score';

/** From this many players on, a round of seven cards each means a long wait for one's turn. */
const CROWD = 8;

export const anun: GameModule<GameState, Action, GameEvent, PlayerView, Rules> = {
  ...core,
  tone: 'red',
  text: (d) => d.games.anun,
  Art: AnunArt,
  RuleCards,
  note: (d, players, rules) => ({ title: d.games.anun.deck(decksFor(players) * DECK_SIZE), text: players >= CROWD && rules.format === 'quick' ? d.games.anun.tryBlitz : d.games.anun.doubleDeck }),
  ruleName: (d, rule) => (d.games.anun.rules as Record<string, { name: string }>)[rule]?.name ?? rule,
  Arena: Hud,
  Prompt,
  Corner: RoundTag,
  Pause,
  waiting: () => isMyTurn() && !lazy.value,
  Result: Score,

  mount: (arena) => {
    const director = new Director(arena);
    const reader = new DeedReader();
    const hand = mountHand(arena);
    const pile = effect(() => {
      if (layout.value) pileAt.value = arena.toScreen(layout.value.drawPos);
    });
    // The last five seconds of my own turn are audible.
    const ticks = effect(() => {
      const c = clock.value;
      const v = hud.peek()?.view;
      if (!c || !v || v.turn !== v.me || v.phase === 'roundEnd' || v.phase === 'matchEnd') return;
      const left = c.end - performance.now();
      const ids = [5, 4, 3, 2, 1].filter((s) => left > s * 1000).map((s) => setTimeout(() => sfx.tick(s <= 2), left - s * 1000));
      return () => ids.forEach(clearTimeout);
    });
    const lazyMode = [
      effect(() => pilot.set(lazy.value)),
      // Everything that can start, stop or outdate an automatic move.
      effect(() => {
        void [hud.value, connecting.value];
        pilot.look();
      }),
      // A question on the screen, or one that has just been waved away: the player is choosing.
      effect(() => {
        void prompt.value;
        pilot.hold();
      }),
      // The others get to know. Asked and answered through the room, so it is also put right after a lost connection.
      effect(() => {
        const me = lobby.value?.seats.find((s) => s.id === myId.value);
        if (me && !!me.isLazyAuto !== lazy.value) tellAuto(lazy.value);
      }),
    ];
    return {
      push: (m) => director.push(m),
      deeds: (m) => reader.read(m),
      seatPx: (seat) => director.seatPx(seat),
      room: (seat, lying) => arena.room(director.rel(seat), lying),
      key: hand.key,
      dispose: () => {
        for (const off of lazyMode) off();
        pilot.dispose();
        lazy.value = false;
        director.dispose();
        hand.dispose();
        pile();
        ticks();
        hud.value = null;
        clock.value = null;
        prompt.value = null;
        scoreboard.value = false;
      },
    };
  },
};
