import { computed, signal } from '@preact/signals';
import { guessTier, readDevice } from '../perf/device';
import { FrameGuard } from '../perf/pace';
import { pick, planOf, stepDown, tierOf, tune, type Knobs, type Perf, type Plan, type Preset, type Tier } from '../perf/tiers';
import { patch, settings } from './settings';
import { modal, screen, studio } from './state';

/** What this device looks like. Sharpened once a WebGL context can name the graphics chip. */
export const guess = signal<Tier>(guessTier(readDevice()));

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
export function setPreset(preset: Exclude<Preset, 'custom'>): void {
  asked = false;
  save(pick(perf.value, preset));
}
export const setKnob = (knob: Partial<Knobs>): void => save(tune(perf.value, guess.value, knob));
export function setMeter(meter: boolean): void {
  pace.value = null;
  save({ ...perf.value, meter });
}

/** How much of the table can be seen: all of it, a dim backdrop behind a screen, or nothing. The CSS reads the same value. */
export type Cover = 'open' | 'dim' | 'covered';
export const cover = computed<Cover>(() => {
  // The shelf of cartridges has a room of its own.
  if (screen.value === 'hub') return 'covered';
  const m = modal.value;
  // Settings and the in-game menu stay see-through: that is where the look of the table is being changed.
  const over = m !== null && m !== 'settings' && m !== 'leave';
  if (!over && (screen.value !== 'lobby' || studio.value)) return 'open';
  return plan.value.solid ? 'covered' : 'dim';
});

/* ------------------------------------------------------------ watching the real speed */

/** Numbers for the FPS counter, refreshed twice a second while it is on. */
export const pace = signal<{ fps: number; ms: number } | null>(null);
/** Asks once whether to go down to Ultra-Lite. */
export const offer = signal(false);

const guard = new FrameGuard();
let asked = false;
let spent = 0;
let frames = 0;

/** Auto goes down quietly while the game still looks like itself. The last step changes a lot, so the player decides. */
function ease(): void {
  const p = perf.value;
  if (tier.value === 'lite') return;
  if (tier.value !== 'low') save(stepDown(p, guess.value));
  else if (!p.declined && !asked) offer.value = asked = true;
}

/** Called for every frame the arena draws, with the time since the one before. */
export function onFrame(ms: number): void {
  if (perf.value.meter) {
    spent += ms;
    frames++;
    if (spent >= 500) {
      pace.value = { fps: Math.round((frames * 1000) / spent), ms: spent / frames };
      spent = frames = 0;
    }
  }
  if (perf.value.preset !== 'auto' || screen.value !== 'game' || cover.value !== 'open') return guard.reset();
  const verdict = guard.sample(ms);
  // A merely dull picture gives up the most expensive tier only.
  if (verdict === 'stutter' || (verdict === 'dull' && tier.value === 'high')) ease();
}

/** The graphics chip gave up. Running out of memory is by far the likeliest reason, so Auto asks for less. */
export function onContextLost(): void {
  if (perf.value.preset === 'auto') ease();
}

export function answerOffer(yes: boolean): void {
  offer.value = false;
  if (yes) setPreset('lite');
  else save({ ...perf.value, declined: true });
}
