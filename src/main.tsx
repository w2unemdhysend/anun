import '@fontsource-variable/rubik';
import '@fontsource-variable/unbounded';
import './styles.css';
import './profile.css';
import './performance.css';
import { effect } from '@preact/signals';
import { render } from 'preact';
import { live, showSticker } from './app/live';
import * as perf from './app/perf';
import * as profile from './app/profile';
import * as session from './app/session';
import { calm, glow, settings, t } from './app/settings';
import * as state from './app/state';
import { sfx } from './audio/sfx';
import { gameOf } from './games';
import { guessTier, readDevice } from './perf/device';
import { Arena } from './scene/arena';
import { loadCustomStickers } from './stickers/pack';
import { StickerSpam } from './stickers/spam';
import { mountFx } from './ui/fx';
import { mountInput } from './ui/input';
import { Lobby } from './ui/Lobby';
import { Menu } from './ui/Menu';
import { Modals } from './ui/Modals';
import { FrameDefs } from './ui/frames';
import { NewsPlate } from './ui/News';
import { FpsMeter } from './ui/Performance';
import { Table } from './ui/Table';

const { boot, table } = session;
const { layout, modal, screen, trayOpen } = state;

const $ = (id: string): HTMLElement => document.getElementById(id)!;

const App = () => (
  <>
    {screen.value === 'menu' && <Menu />}
    {screen.value === 'lobby' && <Lobby />}
    {screen.value === 'game' && <Table />}
    <Modals />
    <NewsPlate />
    {screen.value !== 'game' && <FpsMeter />}
    <FrameDefs />
  </>
);

function start(): void {
  // Laptops with two graphics chips: wake the strong one only for the presets that need it.
  const wants = perf.tier.value;
  const arena = new Arena($('stage') as HTMLCanvasElement, wants === 'high' ? 'high-performance' : wants === 'lite' ? 'low-power' : 'default');
  perf.guess.value = guessTier(readDevice(arena.renderer.getContext()));
  const spam = new StickerSpam($('spam'));
  mountFx($('fx'));
  live.arena = arena;
  live.spam = spam;

  arena.onLayout = (l) => void (layout.value = l);
  // CSS knows the size of the notch and the home bar, the 3D table has to ask.
  const probe = document.createElement('div');
  probe.className = 'safe-probe';
  document.body.append(probe);
  arena.inset = () => {
    const c = getComputedStyle(probe);
    return { t: parseFloat(c.paddingTop) || 0, r: parseFloat(c.paddingRight) || 0, b: parseFloat(c.paddingBottom) || 0, l: parseFloat(c.paddingLeft) || 0 };
  };
  arena.onFrame = perf.onFrame;
  arena.onContextLost = perf.onContextLost;

  let running = '';
  table.onGame = (game, m) => {
    if (live.stage && running !== game) table.onLeave();
    running = game;
    live.stage ??= gameOf(game).mount(arena);
    const deeds = live.stage.deeds?.(m);
    if (deeds) profile.credit(deeds, gameOf(game).seconds(m.events) * 1000);
    live.stage.push(m);
  };
  table.onSticker = showSticker;
  table.onLeave = () => {
    live.stage?.dispose();
    live.stage = null;
    profile.reward.value = null;
    trayOpen.value = false;
    modal.value = null;
    arena.attract();
  };

  effect(() => {
    const { skin, symbols } = settings.value;
    const { theme } = profile.outfit.value;
    arena.setLook({ theme, skin, symbols });
    document.documentElement.dataset.theme = theme;
  });
  effect(() => {
    arena.setLight(glow.value, calm.value);
    spam.calm = calm.value;
    const root = document.documentElement;
    root.style.setProperty('--glow', String(glow.value));
    root.toggleAttribute('data-calm', calm.value);
  });
  effect(() => {
    const p = perf.plan.value;
    arena.setPlan(p);
    spam.setLimits(p.stickers, p.fps);
    const { dataset } = document.documentElement;
    dataset.tier = p.tier;
    dataset.glass = p.glass ? 'on' : 'off';
  });
  effect(() => {
    arena.setCover(perf.cover.value);
    document.documentElement.dataset.cover = perf.cover.value;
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
  void profile.startProfile();
  void boot();
  // Console handle for development. Vite drops this from the production bundle.
  if (import.meta.env.DEV) Object.assign(window, { anun: { live, session, state, settings, profile, perf } });
}

// Browsers only allow sound after a gesture.
for (const type of ['pointerdown', 'keydown'] as const) window.addEventListener(type, () => sfx.unlock(), { capture: true });
document.addEventListener('click', (e) => {
  const button = (e.target as HTMLElement).closest('button, a.btn');
  if (!button) return;
  if (!button.matches('.quiet, .switch, [role=radio]')) sfx.click();
  // Otherwise Space would press the last clicked button again instead of reaching the game.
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
