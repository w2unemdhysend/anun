import * as profile from '../app/profile';
import * as session from '../app/session';
import { patch } from '../app/settings';
import type { Theme } from '../app/theme';
import * as S from '../app/state';
import type { GameId } from '../games/cores';
import { hud } from '../games/anun/state';
import { fontsReady } from '../scene/cardInk';
import type { Arena } from '../scene/arena';
import { loadLater } from '../ui/later';
import { Sheet, snapshot } from './snapshot';

/** The screens of the kit, in the order they are laid out. */
export const SCENES = ['hub', 'menu', 'online', 'lobby', 'game', 'stickers', 'design', 'profile', 'medals', 'settings', 'pack', 'linking', 'lost', 'spy-menu', 'spy-lobby', 'spy-game'] as const;
export type SceneId = (typeof SCENES)[number];

/** What a frame with the game in it offers to the kit page around it. */
export interface Stage {
  show(id: SceneId): Promise<void>;
  shot(theme: Theme): Promise<string>;
  readonly css: string;
}

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export function open(arena: Arena): void {
  // The kit may be open in a tab nobody looks at, where no frame is ever drawn. So the table gets a clock of its own.
  let now = performance.now();
  const tick = (): void => arena.frame((now += 90));
  setInterval(tick, 30);
  const sheet = new Sheet(`k${innerWidth}-`);

  const until = async (ok: () => unknown, ms: number): Promise<void> => {
    for (let left = ms; left > 0 && !ok(); left -= 60) await wait(60);
  };
  const clear = (): void => {
    S.modal.value = S.studio.value = S.problem.value = S.connecting.value = null;
    S.trayOpen.value = false;
  };
  const alone = (screen: 'hub' | 'menu' | 'online', game: GameId = 'anun'): void => {
    if (S.lobby.peek()) session.leave(true);
    patch({ game });
    S.screen.value = screen;
  };
  const room = async (game: GameId): Promise<void> => {
    if (S.lobby.peek()?.game === game && !S.lobby.peek()!.playing) return;
    alone('menu', game);
    await session.createRoom();
    await until(() => S.lobby.peek(), 4000);
    for (const level of ['chill', 'smart', 'ruthless'] as const) session.host.value?.addBot(level);
  };
  const match = async (game: GameId): Promise<void> => {
    if (S.lobby.peek()?.game === game && S.lobby.peek()!.playing) return;
    await room(game);
    if (game === 'spygrid') {
      // Everybody gets a team, and this player gives the clues: the captain sees the most.
      session.takePlace('c0');
      await wait(200);
      session.host.value?.fillRoles('smart');
      await wait(200);
    }
    session.host.value?.start();
    await until(() => S.screen.peek() === 'game', 4000);
  };
  /** The table with this player on turn and nothing in the air. */
  const turn = async (): Promise<void> => {
    await match('anun');
    await until(() => hud.peek()?.settled && hud.peek()!.turn === session.mySeat() && hud.peek()!.view.phase === 'play', 30000);
  };

  const scenes: Record<SceneId, () => void | Promise<void>> = {
    hub: () => alone('hub'),
    menu: () => alone('menu'),
    online: () => alone('online'),
    lobby: () => room('anun'),
    game: turn,
    stickers: async () => {
      await turn();
      S.trayOpen.value = true;
    },
    design: () => {
      alone('menu');
      S.studio.value = 'packs';
    },
    profile: () => {
      alone('hub');
      S.openProfile();
    },
    medals: () => {
      alone('hub');
      S.openProfile('medals');
    },
    settings: () => {
      alone('hub');
      S.modal.value = 'settings';
    },
    pack: () => {
      alone('hub');
      S.modal.value = 'stickers';
    },
    linking: () => {
      alone('online');
      S.connecting.value = { kind: 'reconnecting', code: 'ABC234' };
    },
    lost: () => {
      alone('online');
      S.problem.value = 'lost';
    },
    'spy-menu': () => alone('menu', 'spygrid'),
    'spy-lobby': () => room('spygrid'),
    'spy-game': () => match('spygrid'),
  };

  /** Things that are still moving in stand where they will stand. Things that move for ever stand still. */
  const settle = (): void => {
    for (const a of document.getAnimations()) {
      if (a.effect?.getComputedTiming().endTime === Infinity) a.cancel();
      else a.finish();
    }
  };

  const stage: Stage = {
    async show(id) {
      clear();
      profile.news.value = [];
      await loadLater();
      await scenes[id]();
      await fontsReady();
      await wait(700);
      for (const img of document.images) img.loading = 'eager';
      await Promise.all([...document.images].map((img) => img.decode().catch(() => undefined)));
      settle();
    },
    async shot(theme) {
      patch({ scheme: theme });
      // The components draw their icons anew.
      await wait(80);
      settle();
      const body = snapshot(document.body, sheet, {
        stage: () => {
          if (document.documentElement.dataset.cover === 'covered') return '';
          // The picture can only be read right after it was drawn.
          tick();
          return arena.renderer.domElement.toDataURL('image/jpeg', 0.88);
        },
      });
      return body;
    },
    get css() {
      return sheet.css;
    },
  };
  Object.assign(window, { kitStage: stage });
}
