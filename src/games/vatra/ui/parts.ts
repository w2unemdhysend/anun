import type { Tier } from '../../../perf/tiers';
import type { ClassId, Deed, Sight } from '../types';

/** The picture, as the design describes it. */
export interface Picture {
  /** What it shows in its middle, in metres. */
  readonly at: { x: number; z: number };
  load(classes: readonly ClassId[], progress?: (share: number) => void): Promise<void>;
  resize(width: number, height: number, ratio: number): void;
  draw(sight: Sight, seat: number, dt: number, deeds: readonly Deed[]): void;
  rest(cls: ClassId | null, dt: number, close?: boolean): void;
  aim(clientX: number, clientY: number): number | null;
  comfort(calm: boolean, shake: boolean): void;
  dispose(): void;
}

export async function makeView(canvas: HTMLCanvasElement, tier: Tier): Promise<Picture> {
  return new (await import('../view/view')).View(canvas, tier);
}
