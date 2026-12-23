/** Light around the cards one can play: the player's own choice, apart from the glow of the table (see show.ts). */
export const HIGHLIGHTS = ['off', 'subtle', 'vivid'] as const;
export type Highlight = (typeof HIGHLIGHTS)[number];

/** How playable cards are marked. Raised, outlined and in full light they always are; only the light around them is a choice. */
export interface Mark {
  halo: number;
  pulse: number;
}

const HALO: Record<Highlight, number> = { off: 0, subtle: 0.42, vivid: 1 };

/** `calm` may lie between 0 and 1 while Eye-Comfort fades in. */
export const markOf = (highlight: Highlight, calm: number): Mark => ({ halo: HALO[highlight] * (1 - 0.45 * calm), pulse: 0.2 * HALO[highlight] * (1 - calm) });
