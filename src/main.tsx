import { FRAME, KIT } from './kit/guard';
import '@fontsource-variable/rubik';
import '@fontsource-variable/unbounded';
import './theme.css';
import './styles.css';
import './profile.css';
import './performance.css';
import './console.css';
import './games/spygrid/spygrid.css';
import { effect } from '@preact/signals';
import { render } from 'preact';
import { live, showSticker } from './app/live';
import * as perf from './app/perf';
import * as profile from './app/profile';
import * as session from './app/session';
import { calm, glow, settings, t, theme } from './app/settings';
import * as state from './app/state';
import { mixer } from './audio/mixer';
import { music } from './audio/music';
import { rainfall } from './audio/rain';
import { sfx } from './audio/sfx';
import { gameOf } from './games';
import { Demo } from './games/anun/demo';
import { Arena } from './scene/arena';
import { BOARD } from './scene/boards';
import { loadCustomStickers } from './stickers/pack';
import { StickerSpam } from './stickers/spam';
import { mountFx } from './ui/fx';
import { Hub } from './ui/Hub';
import { mountInput } from './ui/input';
import { Lobby } from './ui/Lobby';
import { Menu, Online } from './ui/Menu';
import { Modals } from './ui/Modals';
import { FrameDefs } from './ui/frames';
import { NewsPlate } from './ui/News';
import { FpsMeter } from './ui/Performance';
import { Studio } from './ui/Studio';
import { Table } from './ui/Table';
import { mountTube } from './ui/tube';

const { boot, table } = session;
const { layout, modal, screen, studio, trayOpen, trial } = state;

const $ = (id: string): HTMLElement => document.getElementById(id)!;

const App = () => (
  <>
    {screen.value === 'hub' && <Hub />}
    {screen.value === 'menu' && <Menu />}
    {screen.value === 'online' && <Online />}
    {screen.value === 'lobby' && <Lobby />}
    {screen.value === 'game' && <Table />}
    {studio.value && <Studio />}
    <Modals />
    <NewsPlate />
    {screen.value !== 'game' && <FpsMeter />}
    <FrameDefs />
  </>
);

function start(): void {
  // Laptops with two graphics chips: wake the strong one only for the presets that need it.
  const wants = perf.tier.value;
  const arena = new Arena($('stage') as HTMLCanvasElement, wants === 'high' || wants === 'ultra' ? 'high-performance' : wants === 'lite' ? 'low-power' : 'default');
  perf.meet(arena.renderer.getContext());
  const spam = new StickerSpam($('spam'));
  mountFx($('fx'));
  live.arena = arena;
  live.spam = spam;
  live.demo = new Demo(arena);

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
    // The studio may still have been open over the lobby.
    arena.frameIn(null);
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
    live.demo!.open();
  };

  effect(() => {
    const { theme: world, skin, vfx, back } = profile.shown.value;
    arena.setLook({ theme: world, skin, vfx, symbols: settings.value.symbols });
    if (arena.menu) arena.dress(back);
    document.documentElement.dataset.arena = world;
  });
  effect(() => {
    const root = document.documentElement;
    // Text changes at once and plates would fade after it: for a moment nothing could be read. So nothing fades.
    root.toggleAttribute('data-recolour', true);
    root.dataset.theme = theme.value;
    // The bars of a phone's browser take the colour of the page.
    document.querySelector<HTMLMetaElement>('meta[name=theme-color]')!.content = getComputedStyle(root).getPropertyValue('--bg-surface').trim();
    void getComputedStyle(document.body).backgroundColor;
    root.toggleAttribute('data-recolour', false);
  });
  // A game without cards keeps the table clear, except while the studio shows what the cards look like.
  effect(() => live.demo!.hide(gameOf(settings.value.game).ownScreen === true && !studio.value));
  // The shelf of cartridges is quiet: a tune belongs to the game that has been put in.
  effect(() => music.play(screen.value === 'hub' ? null : (trial.value?.music ?? profile.outfit.value.music)));
  // Where it rains it is heard, too.
  effect(() => rainfall.play(screen.value !== 'hub' && BOARD[profile.shown.value.theme].floor?.art === 'wet', () => arena.downpour));
  effect(() => {
    arena.setLight(glow.value, calm.value, settings.value.cardGlow);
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
  effect(() => arena.setShare(perf.share.value));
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
  mountTube();
  live.demo.open();
  if (FRAME) void import('./kit/scenes').then((kit) => kit.open(arena));
  else {
    arena.start();
    void loadCustomStickers();
    void profile.startProfile();
    void boot();
  }
  // Console handle for development. Vite drops this from the production bundle.
  if (import.meta.env.DEV) Object.assign(window, { anun: { live, session, state, settings, profile, perf } });
}

// Browsers only allow sound after a gesture.
for (const type of ['pointerdown', 'keydown'] as const) window.addEventListener(type, () => mixer.unlock(), { capture: true });
document.addEventListener('click', (e) => {
  const button = (e.target as HTMLElement).closest('button, a.btn');
  if (!button) return;
  if (!button.matches('.quiet, .switch, [role=radio]')) sfx.click();
  // Otherwise Space would press the last clicked button again instead of reaching the game.
  if (e.detail > 0 && screen.value === 'game') (document.activeElement as HTMLElement | null)?.blur();
});
// A file dropped next to a drop zone must not replace the game.
for (const type of ['dragover', 'drop'] as const) window.addEventListener(type, (e) => e.preventDefault());

if (KIT) void import('./kit/Kit').then((kit) => kit.open($('ui')));
else try {
  start();
  render(<App />, $('ui'));
} catch (e) {
  console.error(e);
  render(<p class="fatal">{t.value.menu.noWebgl}</p>, $('ui'));
}
