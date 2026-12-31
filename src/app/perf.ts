import { computed, signal } from '@preact/signals';
import { guessTier, readDevice } from '../perf/device';
import { hardOf, Scaler } from '../perf/scaler';
import { pick, planOf, stepDown, stepUp, tierOf, TIERS, tune, type Knobs, type Perf, type Plan, type Preset, type Tier } from '../perf/tiers';
import { patch, settings } from './settings';
import { loading, modal, screen, studio, styling } from './state';

/** What this device looks like. Sharpened once a WebGL context can name the graphics chip. */
let device = readDevice();
export const guess = signal<Tier>(guessTier(device));
export function meet(gl: WebGL2RenderingContext | WebGLRenderingContext): void {
  device = readDevice(gl);
  guess.value = guessTier(device);
}

export const chip = () => device;

const perf = computed(() => settings.value.perf);
export const tier = computed(() => tierOf(perf.value, guess.value));

let last: Plan | null = null;
/** The plan everything draws by. The same object is kept while nothing in it changes, so other settings do not wake the arena. */
export const plan = computed<Plan>(() => {
  const next = planOf(perf.value, guess.value);
  if (last && (Object.keys(next) as (keyof Plan)[]).every((k) => next[k] === last![k])) return last;
  return (last = next);
});

const save = (p: Perf): void => patch({ perf: p });
/** A new wish starts from the full resolution. */
function restart(p: Perf): void {
  asked = false;
  scaler.reset(1);
  share.value = 1;
  save(p);
}
export const setPreset = (preset: Exclude<Preset, 'custom'>): void => restart(pick(perf.value, preset));
export const setKnob = (knob: Partial<Knobs>): void => restart(tune(perf.value, guess.value, knob));
export const setDynamic = (dynamic: boolean): void => restart({ ...perf.value, dynamic });
export function setMeter(meter: boolean): void {
  pace.value = null;
  save({ ...perf.value, meter });
}

/** How much of the table can be seen: all of it, a dim backdrop behind a screen, or nothing. The CSS reads the same value. */
export type Cover = 'open' | 'dim' | 'covered';
export const cover = computed<Cover>(() => {
  // The shelf of cartridges has a room of its own, and so have VATRA and the loading screen.
  if (screen.value === 'hub' || screen.value === 'vatra' || loading.value) return 'covered';
  const m = modal.value;
  // Settings and the in-game menu stay see-through: that is where the look of the table is being changed.
  const over = m !== null && m !== 'settings' && m !== 'leave';
  if (!over && (screen.value !== 'lobby' || studio.value || styling.value)) return 'open';
  return plan.value.solid ? 'covered' : 'dim';
});

/* ------------------------------------------------------------ watching the real speed */

/** Numbers for the FPS counter, refreshed twice a second while it is on. */
export const pace = signal<{ fps: number; ms: number } | null>(null);
/** Asks once whether to go down to Ultra-Lite. */
export const offer = signal(false);

/** Share of the plan's resolution that is being drawn. The arena follows it, the FPS counter shows it. */
export const share = signal(1);

const scaler = new Scaler();
let asked = false;
let spent = 0;
let frames = 0;

/** The usual frame of the last seconds and how often the picture stood still, for a report about a problem. */
let usual = 0;
let stalls = 0;
export const lately = () => ({ fps: usual && Math.round(1000 / usual), stalls });

/** Called for every frame the arena draws, with the time since the one before. A game with a limit of its own says which. */
export function onFrame(ms: number, limit: number | 'max' = plan.value.fps): void {
  // Longer than a second is a tab in the background.
  if (ms < 1000) {
    usual += (ms - usual) * (usual ? 0.02 : 1);
    if (ms > 250) stalls++;
  }
  const p = perf.value;
  if (p.meter) {
    spent += ms;
    frames++;
    if (spent >= 500) {
      pace.value = { fps: Math.round((frames * 1000) / spent), ms: spent / frames };
      spent = frames = 0;
    }
  }
  // VATRA has a picture of its own. It only gets fewer pixels: how it runs says nothing about the table.
  const night = screen.value === 'vatra';
  if (!p.dynamic || !(night || (screen.value === 'game' && cover.value === 'open'))) return scaler.reset();
  const auto = p.preset === 'auto';
  const now = tier.value;
  const at = TIERS.indexOf(now);
  const move = scaler.sample(ms, {
    // Whoever asks for more than 60 does not want to pay for it with a coarser picture.
    budget: 1000 / (limit === 'max' ? 60 : Math.min(60, limit)),
    // Ultra-Lite changes a lot, so the player decides about that last step.
    down: !night && auto && at > TIERS.indexOf('low'),
    // A phone could go higher for a minute and then grow hot. A computer may prove the guess too modest by one level.
    up: !night && auto && at < TIERS.indexOf(guess.value) + (device.mobile ? 0 : 1) && at < TIERS.length - 1,
    hard: hardOf(now),
  });
  if (move === 'down') save(stepDown(p, guess.value));
  else if (move === 'up') save(stepUp(p, guess.value));
  else if (move === 'floor' && !night) suggest();
  share.value = scaler.scale;
}

/** Auto has nothing quiet left to give up: ask once. */
function suggest(): void {
  const p = perf.value;
  if (p.preset === 'auto' && tier.value === 'low' && !p.declined && !asked) offer.value = asked = true;
}

/** The graphics chip gave up. Running out of memory is by far the likeliest reason, so Auto asks for less. */
export function onContextLost(): void {
  if (perf.value.preset !== 'auto') return;
  if (TIERS.indexOf(tier.value) > TIERS.indexOf('low')) save(stepDown(perf.value, guess.value));
  else suggest();
}

export function answerOffer(yes: boolean): void {
  offer.value = false;
  if (yes) setPreset('lite');
  else save({ ...perf.value, declined: true });
}
