import { effect } from '@preact/signals';
import { layout } from '../../app/state';
import { sfx } from '../../audio/sfx';
import type { GameModule } from '../types';
import { anun as core } from './core';
import { DeedReader } from './deeds';
import { Director } from './director';
import { DECK_SIZE, decksFor, type Action, type GameEvent, type GameState, type PlayerView, type Rules } from './engine';
import { mountHand } from './input';
import { clock, hud, pileAt, prompt, scoreboard } from './state';
import { AnunArt } from './ui/Cartridge';
import { Hud, Prompt, RoundTag } from './ui/Hud';
import { RuleCards } from './ui/RuleCards';
import { Score } from './ui/Score';

export const anun: GameModule<GameState, Action, GameEvent, PlayerView, Rules> = {
  ...core,
  tone: 'red',
  text: (d) => d.games.anun,
  Art: AnunArt,
  RuleCards,
  note: (d, players) => ({ title: d.games.anun.deck(decksFor(players) * DECK_SIZE), text: d.games.anun.doubleDeck }),
  ruleName: (d, rule) => (d.games.anun.rules as Record<string, { name: string }>)[rule]?.name ?? rule,
  Arena: Hud,
  Prompt,
  Corner: RoundTag,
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
    return {
      push: (m) => director.push(m),
      deeds: (m) => reader.read(m),
      seatPx: (seat) => director.seatPx(seat),
      key: hand.key,
      dispose: () => {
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
