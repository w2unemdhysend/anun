import type { BiomeId } from '../world/plan';

/** A picture of each land, taken from the game itself by scripts/vatra/lands.mjs. */
export const landPicture = (id: BiomeId): string => `${import.meta.env.BASE_URL}vatra/lands/${id}.webp`;
