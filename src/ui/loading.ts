import { Gauge, Patience } from '../app/loading';
import { tube } from '../app/nav';
import { calm, t } from '../app/settings';
import { invitedTo, loading } from '../app/state';
import { sfx } from '../audio/sfx';
import { CODE } from '../boot/first';
import type { Arena } from '../scene/arena';
import { fontsReady } from '../scene/cardInk';
import { loadLater } from './later';

const LOOK = 100;
/** The cartridge has clicked: a moment to see it before the picture goes out. */
const REST = 160;
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/**
 * Takes the cartridge over from the page (src/boot/first.ts), pushes it in as the table gets ready, and goes through the
 * television once it has clicked. Settles when the game is open.
 */
export async function insertGame(arena: Arena): Promise<void> {
  const first = window.anunFirst;
  if (!first) return;
  loading.value = true;
  const gauge = new Gauge({ code: CODE * 100, table: 50, games: 6, forge: 4 });
  const patience = new Patience();
  gauge.set('code', 1);
  // The parts of single games are small, but the table comes first.
  let asked = false;
  let pressed = false;
  let shown = -1;
  void fontsReady().then(() => first.say(invitedTo.peek() ? t.peek().net.joining(invitedTo.peek()) : t.peek().boot.loading));
  for (;;) {
    const table = arena.prepared;
    gauge.set('table', table);
    if (table > 0.5 && !asked) {
      asked = true;
      void loadLater()
        .finally(() => gauge.set('games', 1))
        .then(() => import('../games/memes/forge/warm'))
        .then(({ warmForge }) => warmForge(document.body, (share) => gauge.set('forge', share), () => !loading.peek()))
        // Without it the first meme stutters a little, and that is all.
        .catch(() => undefined)
        .then(() => gauge.set('forge', 1));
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
}
