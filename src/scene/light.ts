/**
 * Two numbers every shader shares by reference. Changing them never rebuilds a material:
 * the arena eases them towards the player's settings and all light in the scene follows.
 */
export const light = {
  /** 0 = no glow, bloom or reflections at all, 1 = full. */
  uGlowK: { value: 1 },
  /** 0 = the full show, 1 = Eye-Comfort: steady light, no flashes. */
  uCalm: { value: 0 },
};
