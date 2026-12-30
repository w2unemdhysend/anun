import { FRAME, KIT } from './kit/guard';
import '@fontsource-variable/rubik';
import '@fontsource-variable/unbounded';
import './theme.css';
import './styles.css';
import './profile.css';
import './frames.css';
import './editor.css';
import './performance.css';
import './console.css';
import './room.css';
import './evening.css';
import './games/spygrid/spygrid.css';
import './games/memes/ui/memes.css';
import './games/memes/ui/editor.css';
import './games/memes/ui/show.css';
import './games/memes/ui/setup.css';
import './games/memes/ui/workshop.css';
import './games/memes/ui/save.css';
import { computed, effect, signal } from '@preact/signals';
import { render, type FunctionComponent } from 'preact';
import { Awake, Nudge, tabTitle } from './app/attention';
import { Backstop } from './app/backstop';
import { watchInstall } from './app/install';
import { keepGame } from './app/keep';
import { live, showSticker } from './app/live';
import * as perf from './app/perf';
import * as profile from './app/profile';
import * as session from './app/session';
import { calm, glow, settings, t, theme } from './app/settings';
import * as state from './app/state';
import { watchTrouble } from './app/trouble';
import { mixer } from './audio/mixer';
import { music } from './audio/music';
import { rainfall } from './audio/rain';
import { sfx } from './audio/sfx';
import { gameOf, GAMES } from './games';
import { Demo } from './games/anun/demo';
import * as memes from './games/memes/state';
import { VatraDoor } from './games/vatra/door';
import { Arena } from './scene/arena';
import { BOARD } from './scene/boards';
import { loadCustomStickers } from './stickers/pack';
import { mountFx } from './ui/fx';
import { Hub } from './ui/Hub';
import { mountInput, pressEsc } from './ui/input';
import { insertGame } from './ui/loading';
import { Lobby } from './ui/Lobby';
import { Menu, Online } from './ui/Menu';
import { Modals } from './ui/Modals';
import { NewsPlate } from './ui/News';
import { FpsMeter } from './ui/Performance';
import { ReportButton } from './ui/Report';
import { Snow } from './ui/Snow';
import { Studio } from './ui/Studio';
import { Table } from './ui/Table';
import { mountJourney } from './ui/journey';
import { mountTube } from './ui/tube';

const { boot, table } = session;
const { layout, modal, screen, studio, trayOpen, trial, workshop } = state;

const $ = (id: string): HTMLElement => document.getElementById(id)!;

/** Screens of single games that may lie over the menu or the lobby. */
const OVERLAYS = Object.values(GAMES).flatMap((g) => (g.Overlay ? [g.Overlay as FunctionComponent] : []));

const App = () => (
  <>
    {screen.value === 'menu' && <Menu />}
    {screen.value === 'online' && <Online />}
    {screen.value === 'lobby' && <Lobby />}
    {screen.value === 'game' && <Table />}
    {screen.value === 'vatra' && <VatraDoor />}
    {['hub', 'menu', 'online'].includes(screen.value) && !studio.value && <Snow />}
    {studio.value && <Studio />}
    {OVERLAYS.map((Overlay, i) => (
      <Overlay key={i} />
    ))}
    <Modals />
    <NewsPlate />
    {screen.value !== 'game' && <FpsMeter />}
  </>
);

/** The first screen has a root of its own under the table: on the way into a game the game is seen on its television. */
const Den = () => (screen.value === 'hub' || state.staging.value ? <Hub /> : null);

function start(): void {
  // Laptops with two graphics chips: wake the strong one only for the presets that need it.
  const wants = perf.tier.value;
  const arena = new Arena($('stage') as HTMLCanvasElement, wants === 'high' || wants === 'ultra' ? 'high-performance' : wants === 'lite' ? 'low-power' : 'default');
  perf.meet(arena.renderer.getContext());
  mountFx($('fx'));
  live.arena = arena;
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
  arena.onNext = (waiting) => void (state.furnishing.value = waiting);

  let running = '';
  table.onGame = (game, m) => {
    if (live.stage && running !== game) table.onLeave();
    running = game;
    // The studio may still have been open over the lobby. During a match it can be open, too.
    if (!live.stage) arena.frameIn(null);
    live.stage ??= gameOf(game).mount(arena);
    const deeds = live.stage.deeds?.(m);
    if (deeds) profile.credit(deeds, gameOf(game).seconds(m.events, m.view) * 1000);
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
    const { theme: place, world, piles, skin, vfx } = profile.shown.value;
    arena.setLook({ theme: place, world, piles, skin, vfx, symbols: settings.value.symbols });
    if (arena.menu) arena.dress(profile.wear.value);
    document.documentElement.dataset.arena = place;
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
  effect(() => live.demo!.hide(state.pictured.value > 0 || (gameOf(settings.value.game).ownScreen === true && !studio.value && !state.styling.value)));
  effect(() => void (state.firstTab.value = gameOf(state.lobby.value?.game ?? settings.value.game).studioTab ?? 'packs'));
  // The shelf of cartridges is quiet: a tune belongs to the game that has been put in. VATRA brings its own.
  const elsewhere = computed(() => screen.value === 'hub' || screen.value === 'vatra');
  effect(() => music.play(elsewhere.value ? null : (trial.value?.music ?? profile.outfit.value.music)));
  // Where it rains it is heard, too.
  effect(() => rainfall.play(!elsewhere.value && BOARD[profile.shown.value.theme].floor?.art === 'wet', () => arena.downpour));
  effect(() => {
    arena.setLight(glow.value, calm.value, settings.value.cardGlow);
    const root = document.documentElement;
    root.style.setProperty('--glow', String(glow.value));
    root.toggleAttribute('data-calm', calm.value);
  });
  effect(() => {
    const p = perf.plan.value;
    arena.setPlan(p);
    const { dataset } = document.documentElement;
    dataset.tier = p.tier;
    dataset.glass = p.glass ? 'on' : 'off';
  });
  effect(() => arena.setShare(perf.share.value));
  // VATRA has the window and the graphics card to itself. The loading screen still needs the table to get ready.
  effect(() => arena.rest(screen.value === 'vatra' && !state.loading.value));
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

  // Somebody who looks elsewhere is called back by the title of the tab. During a match the screen of a phone stays on.
  const away = signal(document.hidden);
  document.addEventListener('visibilitychange', () => (away.value = document.hidden));
  const nudge = new Nudge(() => navigator.vibrate?.(70));
  effect(() => {
    const waited = screen.value === 'game' && !!gameOf(state.lobby.value?.game ?? '').waiting?.();
    document.title = tabTitle(away.value, waited, t.value.hud.yourTurn);
    nudge.set(waited, settings.value.shake);
  });
  // A phone somebody has put away in the middle of a match may go to sleep all the same.
  const asleep = signal(false);
  let nap = 0;
  const touched = (): void => {
    asleep.value = false;
    clearTimeout(nap);
    nap = window.setTimeout(() => (asleep.value = true), 5 * 60_000);
  };
  for (const type of ['pointerdown', 'keydown'] as const) window.addEventListener(type, touched, { capture: true, passive: true });
  const awake = new Awake(navigator.wakeLock);
  effect(() => awake.set((screen.value === 'game' || screen.value === 'vatra') && !away.value && !asleep.value));

  mountInput(arena);
  mountTube();
  mountJourney();
  live.demo.open();
  if (FRAME) {
    window.anunFirst?.gone();
    void import('./kit/scenes').then((kit) => kit.open(arena));
  } else {
    arena.start();
    const deeper = (): boolean => screen.value !== 'hub' || !!modal.value || !!studio.value || !!workshop.value || !!state.connecting.value || !!state.problem.value;
    const backstop = new Backstop({ push: () => history.pushState({ guard: true }, '', session.here.url), pop: () => history.back() }, deeper, pressEsc, history.state?.guard === true);
    window.addEventListener('popstate', () => {
      history.replaceState(history.state, '', session.here.url);
      backstop.popped();
    });
    effect(() => backstop.sync());
    void loadCustomStickers();
    void profile.startProfile();
    const open = insertGame(arena);
    void boot();
    void keepGame(open);
  }
  // Console handle for development. Vite drops this from the production bundle.
  if (import.meta.env.DEV) Object.assign(window, { anun: { live, session, state, settings, profile, perf, memes } });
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

watchTrouble();
watchInstall();
if (KIT) {
  window.anunFirst?.gone();
  void import('./kit/Kit').then((kit) => kit.open($('ui')));
} else try {
  start();
  render(<Den />, $('room'));
  render(<App />, $('ui'));
} catch (e) {
  console.error(e);
  window.anunFirst?.gone();
  state.loading.value = false;
  render(
    <div class="fatal">
      <p>{t.value.menu.noWebgl}</p>
      <ReportButton />
    </div>,
    $('ui'),
  );
}
