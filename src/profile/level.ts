export const MAX_LEVEL = 99;
const FIRST_STEP = 100;
const GROWTH = 30;

/** Total XP at which a level begins. Every level costs 30 XP more than the one before. */
export const xpAt = (level: number): number => {
  const steps = level - 1;
  return steps * FIRST_STEP + (GROWTH * steps * (steps - 1)) / 2;
};

export interface Rank {
  level: number;
  /** XP collected since this level began, and how much the whole level takes. */
  into: number;
  need: number;
  /** 0..1 on the way to the next level. */
  share: number;
}

export function rankOf(xp: number): Rank {
  let level = 1;
  while (level < MAX_LEVEL && xp >= xpAt(level + 1)) level++;
  const need = xpAt(level + 1) - xpAt(level);
  const into = Math.min(need, Math.max(0, xp - xpAt(level)));
  return { level, into, need, share: into / need };
}
