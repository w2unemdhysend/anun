/** How it feels to move and to look, chosen on the page of the pause. Each from 0 to 1. */
export interface Feel {
  /** How softly one movement flows into the next. */
  smooth: number;
  /** How much a body rocks with its steps. */
  sway: number;
  /** How much the camera goes along with them. */
  bob: number;
  /** How far the camera stays behind. */
  lag: number;
  /** How loud steps are. */
  steps: number;
  /** How clearly foes stand out against the ground. */
  seen: number;
}
export const FEEL: Feel = { smooth: 0.6, sway: 0.6, bob: 0.3, lag: 0.35, steps: 0.7, seen: 0.7 };
export function feelOf(v: unknown): Feel {
  const r = (v ?? {}) as Partial<Record<keyof Feel, unknown>>;
  const out = { ...FEEL };
  for (const k of Object.keys(FEEL) as (keyof Feel)[]) {
    const q = r[k];
    if (typeof q === 'number' && Number.isFinite(q)) out[k] = Math.min(1, Math.max(0, q));
  }
  return out;
}
