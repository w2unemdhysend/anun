import { effect } from '@preact/signals';
import { Gauge, Patience } from '../app/loading';
import { tube } from '../app/nav';
import { calm, settings, t } from '../app/settings';
import { invitedTo, loading, lobby, screen, staging } from '../app/state';
import { sfx } from '../audio/sfx';
import { CODE } from '../boot/first';
import { gameOf } from '../games';
import type { Arena } from '../scene/arena';
import { fontsReady } from '../scene/cardInk';
import { loadLater } from './later';

const LOOK = 100;
/** The cartridge has clicked: a moment to see it before the picture goes out. */
const REST = 160;
/** Once the game is open, the way through the television comes first. */
const QUIET = 1500;
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

let tried: Promise<void> | null = null;
/** MemeForge's animations are tried out once, before anybody waits for the first meme. Without it that one stutters a little, and that is all. */
const tryForge = (tell: (share: number) => void, enough?: () => boolean): Promise<void> => (tried ??= import('../games/memes/forge/warm').then(({ warmForge }) => warmForge(document.body, tell, enough)).catch(() => undefined));

/**
 * Takes the cartridge over from the page (src/boot/first.ts), pushes it in as the table gets ready, and goes through the
 * television once it has clicked. Settles when the game is open.
 */
export async function insertGame(arena: Arena): Promise<void> {
  const first = window.adunFirst;
  if (!first) return;
  loading.value = true;
  const gauge = new Gauge({ code: CODE * 100, table: 50, games: 6, forge: 4 });
  const patience = new Patience();
  gauge.set('code', 1);
  // The table comes first, then what the cartridge in the console still lacks. The other games wait until this one is open.
  let asked = false;
  let pressed = false;
  let shown = -1;
  void fontsReady().then(() => first.say(invitedTo.peek() ? t.peek().net.joining(invitedTo.peek()) : t.peek().boot.loading));
  for (;;) {
    const table = arena.prepared;
    gauge.set('table', table);
    if (table > 0.5 && !asked) {
      asked = true;
      const game = gameOf(settings.peek().game);
      // An invitation leads into any of them, until the room has told what it plays.
      const any = !!invitedTo.peek() && !lobby.peek();
      void (async () => {
        await (any ? loadLater() : game.load?.());
        gauge.set('games', 1);
        if (any || game.id === 'memes') await tryForge((share) => gauge.set('forge', share), () => !loading.peek());
        gauge.set('forge', 1);
      })();
    }
    if (gauge.share !== shown) first.to((shown = gauge.share), gauge.limit);
    if (gauge.full || pressed) break;
    const now = patience.look(performance.now(), gauge.share);
    if (now === 'open') break;
    if (now === 'ask') first.offer(t.peek().boot.enter, t.peek().boot.enterHint, () => (pressed = true));
    await wait(LOOK);
  }
  sfx.insert();
  await first.seat(calm.peek());
  await wait(REST);
  await new Promise<void>((open) =>
    tube.play(() => {
      first.gone();
      loading.value = false;
      open();
    }, calm.peek()),
  );
  // The rest comes now, and not when it is wanted: by then a new version may have taken the place of its files.
  void wait(QUIET).then(loadLater);
  effect(() => void (settings.value.game === 'memes' && screen.value !== 'hub' && !staging.value && tryForge(() => undefined)));
}
