import type { Plan } from '../perf/tiers';

/** How bright and how lively the table may be: what is left of the preset once the glow slider and Eye-Comfort had their say. */
export interface Show {
  /** The picture goes through film: high dynamic range, bloom, a vignette. Otherwise it is drawn straight to the screen. */
  film: boolean;
  /** Strength of the light that spills over from bright things. At 0 the pass is skipped. */
  bloom: number;
  /** Camera shake and sudden light, 0 or 1 for the former. */
  shake: number;
  flash: number;
  /** Highlights on lacquer and metal. */
  gloss: number;
  /** Real lamps: candles, lanterns, the light over the pile. They belong to the scene, so some of it stays without glow. */
  lamps: number;
  /** Speed of everything that floats, falls and flickers. */
  drift: number;
}

const BLOOM: Record<Plan['bloom'], number> = { off: 0, half: 0.24, full: 0.3 };

/** `calm` may lie between 0 and 1 while Eye-Comfort fades in. */
export function showOf(plan: Pick<Plan, 'bloom'>, glow: number, calm: number | boolean): Show {
  const ease = 1 - Number(calm);
  return {
    film: plan.bloom !== 'off',
    bloom: BLOOM[plan.bloom] * glow ** 1.25 * (0.45 + 0.55 * ease),
    shake: ease > 0.5 ? 1 : 0,
    flash: glow * ease,
    gloss: 0.5 + 0.5 * ease,
    lamps: (0.45 + 0.55 * glow) * (0.7 + 0.3 * ease),
    drift: 0.3 + 0.7 * ease,
  };
}
