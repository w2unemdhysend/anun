import '@fontsource-variable/rubik';
import '@fontsource-variable/unbounded';
import './styles.css';
import { effect } from '@preact/signals';
import { render } from 'preact';
import { Director } from './app/director';
import { live } from './app/play';
import * as session from './app/session';
import { calm, glow, settings, t } from './app/settings';
import * as state from './app/state';
import { sfx } from './audio/sfx';
import { Arena } from './scene/arena';
import { loadCustomStickers } from './stickers/pack';
import { StickerSpam } from './stickers/spam';
import { mountFx } from './ui/fx';
import { Hud } from './ui/Hud';
import { mountInput } from './ui/input';
import { Lobby } from './ui/Lobby';
import { Menu } from './ui/Menu';
import { Modals } from './ui/Modals';
import { Score } from './ui/Score';

const { boot, table } = session;
const { clock, hud, layout, modal, pileAt, prompt, scoreboard, screen, trayOpen } = state;

const $ = (id: string): HTMLElement => document.getElementById(id)!;

const App = () => (
  <>
    {screen.value === 'menu' && <Menu />}
    {screen.value === 'lobby' && <Lobby />}
    {screen.value === 'game' && <Hud />}
    {screen.value === 'game' && <Score />}
    <Modals />
  </>
);

function start(): void {
  const arena = new Arena($('stage') as HTMLCanvasElement);
  const spam = new StickerSpam($('spam'));
  mountFx($('fx'));
  live.arena = arena;
  live.spam = spam;

  arena.onLayout = (l) => {
    layout.value = l;
    pileAt.value = arena.toScreen(l.drawPos);
  };

  table.onGame = (m) => {
    live.director ??= new Director(arena);
    live.director.push(m);
  };
  table.onSticker = (seat, slot) => {
    if (settings.value.spam && live.director) spam.throw(slot, live.director.seatPx(seat), seat);
  };
  table.onLeave = () => {
    live.director?.dispose();
    live.director = null;
    hud.value = null;
    clock.value = null;
    prompt.value = null;
    scoreboard.value = false;
    trayOpen.value = false;
    modal.value = null;
    arena.attract();
  };

  effect(() => {
    const { theme, skin, symbols } = settings.value;
    void arena.setLook({ theme, skin, symbols });
    document.documentElement.dataset.theme = theme;
  });
  effect(() => {
    arena.setLight(glow.value, calm.value);
    spam.calm = calm.value;
    const root = document.documentElement;
    root.style.setProperty('--glow', String(glow.value));
    root.toggleAttribute('data-calm', calm.value);
  });
  let quality = '';
  effect(() => {
    const q = settings.value.quality;
    if (q === quality) return;
    quality = q;
    arena.setQuality(q);
  });
  // The last five seconds of my own turn are audible.
  effect(() => {
    const c = clock.value;
    const v = hud.peek()?.view;
    if (!c || !v || v.turn !== v.me || v.phase === 'roundEnd' || v.phase === 'matchEnd') return;
    const left = c.end - performance.now();
    const ids = [5, 4, 3, 2, 1].filter((s) => left > s * 1000).map((s) => setTimeout(() => sfx.tick(s <= 2), left - s * 1000));
    return () => ids.forEach(clearTimeout);
  });

  let pending = 0;
  const resize = (): void => {
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => arena.resize());
  };
  window.addEventListener('resize', resize);
  window.visualViewport?.addEventListener('resize', resize);
  window.addEventListener('orientationchange', resize);

  mountInput(arena);
  arena.attract();
  arena.start();
  void loadCustomStickers();
  void boot();
  // Console handle for development. Vite drops this from the production bundle.
  if (import.meta.env.DEV) Object.assign(window, { anun: { live, session, state, settings } });
}

// Browsers only allow sound after a gesture.
for (const type of ['pointerdown', 'keydown'] as const) window.addEventListener(type, () => sfx.unlock(), { capture: true });
document.addEventListener('click', (e) => {
  const button = (e.target as HTMLElement).closest('button, a.btn');
  if (!button) return;
  if (!button.matches('.quiet, .switch, [role=radio]')) sfx.click();
  // Otherwise Space would press the last clicked button again instead of calling ANUN!
  if (e.detail > 0 && screen.value === 'game') (document.activeElement as HTMLElement | null)?.blur();
});
// A file dropped next to a drop zone must not replace the game.
for (const type of ['dragover', 'drop'] as const) window.addEventListener(type, (e) => e.preventDefault());

try {
  start();
  render(<App />, $('ui'));
} catch (e) {
  console.error(e);
  render(<p class="fatal">{t.value.menu.noWebgl}</p>, $('ui'));
}
