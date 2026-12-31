import { signal } from '@preact/signals';
import { setPreset } from '../../../../app/perf';
import { textStore } from '../../../../app/storage';
import type { Preset } from '../../../../perf/tiers';
import { cleanGraphics, plainly, type Graphics } from '../../config/graphics';
import { cleanHandling, HANDLING, type Handling } from '../../player/binds';

/** What the two pages of settings write, and everybody else reads. It lies in this browser, beside the settings of ANUN.io. */
export const KEPT = { graphics: 'anun.vatra.graphics', handling: 'anun.vatra.handling' } as const;

function read(key: string): unknown {
  try {
    return JSON.parse(textStore('localStorage')?.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}
function write(key: string, value: unknown): void {
  try {
    textStore('localStorage')?.setItem(key, JSON.stringify(value));
  } catch {
    // The store is full or shut: then it holds until the page is closed.
  }
}

export const graphics = signal<Graphics>(cleanGraphics(read(KEPT.graphics)));
const hands = read(KEPT.handling);
export const handling = signal<Handling>(cleanHandling(hands));
/** Nobody has touched the hands in this browser yet: then the shoulder of the satchel is asked once (hud/play.ts). */
export const untouched = hands === null;

export function setGraphics(more: Partial<Graphics>): void {
  graphics.value = { ...graphics.peek(), ...more };
  write(KEPT.graphics, graphics.peek());
}
export function setHandling(more: Partial<Handling>): void {
  handling.value = { ...handling.peek(), ...more };
  write(KEPT.handling, handling.peek());
}
/** One preset for ANUN.io and VATRA. What was changed by hand goes. */
export function choosePreset(preset: Exclude<Preset, 'custom'>): void {
  setGraphics(plainly(graphics.peek()));
  setPreset(preset);
}
export const resetHandling = (): void => setHandling(HANDLING);
