/** Seals: what somebody lays on a run to make it stranger, harder and richer. Any mix of them works. */
export const SEALS = ['chaos', 'glass', 'command', 'swarms', 'evolution'] as const;
export type SealId = (typeof SEALS)[number];

/** How much more a run brings with it, 0.2 is a fifth. */
export const SEAL_GAIN: Record<SealId, number> = { chaos: 0.25, glass: 0.35, command: 0.1, swarms: 0.25, evolution: 0.35 };
/** Glass: five times the harm, and so much of the health. */
export const GLASS = { dmg: 5, hp: 0.15 } as const;
/** Swarms: so many times as many of them, with so much of their health. */
export const SWARMS = { many: 2, hp: 0.5 } as const;
/** Seconds after which the dead of an evolution find something new. */
export const EVOLVES = 180;

export const isSeal = (v: unknown): v is SealId => SEALS.includes(v as SealId);
/** Whatever comes over a line or out of storage: only those there are, each one once, always in the same order. */
export const seals = (raw: unknown): SealId[] => (Array.isArray(raw) ? SEALS.filter((s) => raw.includes(s)) : []);
export const sealGain = (list: readonly SealId[]): number => list.reduce((n, s) => n + SEAL_GAIN[s], 0);
