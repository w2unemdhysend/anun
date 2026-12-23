/** What a device is asked to draw. Pure data and rules; the arena and the HUD only follow the resulting plan. */

/** Cheapest first. */
export const TIERS = ['lite', 'low', 'balanced', 'high'] as const;
export type Tier = (typeof TIERS)[number];
export const PRESETS = ['auto', ...TIERS] as const;
export type Preset = (typeof PRESETS)[number] | 'custom';

/** Canvas pixels per CSS pixel, never more than the screen has. 'native' stops at 2: beyond that only the heat grows. */
export const SCALES = [0.6, 0.75, 1, 1.5, 'native'] as const;
export const pixelRatio = (scale: (typeof SCALES)[number]): number => Math.min(devicePixelRatio || 1, scale === 'native' ? 2 : scale);
export const RATES = [30, 60, 'max'] as const;
/** off: no reflection pass. simple: small, every other frame. full: crisp, every frame. */
export const MIRRORS = ['off', 'simple', 'full'] as const;
export const AMBIENCES = ['off', 'reduced', 'full'] as const;

/** What a player can tune one by one. */
export interface Knobs {
  scale: (typeof SCALES)[number];
  fps: (typeof RATES)[number];
  mirror: (typeof MIRRORS)[number];
  ambience: (typeof AMBIENCES)[number];
  /** backdrop-filter blur behind HUD plates. */
  glass: boolean;
}

/** What comes with the preset itself. */
interface Grade {
  /** 0: shortest shaders and low-poly cards. 1: plain lighting. 2: physical lighting with a studio around the table. */
  detail: 0 | 1 | 2;
  /** Shadow map side in pixels. 0 paints soft spots under the cards instead. */
  shadow: number;
  /** Width of one card in the texture atlas. */
  cell: number;
  /** Flying Bluemoji at once. */
  stickers: number;
  /** Most cards drawn in a rival's hand; the counter always shows the real number. */
  fan: number;
  /** Particle pool while ambience is reduced. */
  pool: number;
  /** Lobby and profile are opaque, so the table behind them need not be drawn. */
  solid: boolean;
}

export interface Plan extends Knobs, Grade {
  tier: Tier;
  particles: number;
  shards: number;
}

const TABLE: Record<Tier, Knobs & Grade> = {
  lite: { scale: 0.75, fps: 30, mirror: 'off', ambience: 'off', glass: false, detail: 0, shadow: 0, cell: 192, stickers: 8, fan: 6, pool: 160, solid: true },
  low: { scale: 1, fps: 60, mirror: 'off', ambience: 'reduced', glass: false, detail: 1, shadow: 0, cell: 192, stickers: 15, fan: 99, pool: 240, solid: true },
  balanced: { scale: 1.5, fps: 60, mirror: 'simple', ambience: 'reduced', glass: false, detail: 2, shadow: 1024, cell: 256, stickers: 22, fan: 99, pool: 520, solid: false },
  high: { scale: 'native', fps: 'max', mirror: 'full', ambience: 'full', glass: true, detail: 2, shadow: 2048, cell: 384, stickers: 30, fan: 99, pool: 520, solid: false },
};

/** Size of every pool at full ambience. */
export const FULL_PARTICLES = 1100;
export const FULL_SHARDS = 54;

/** The player's choice, as it is saved. */
export interface Perf {
  preset: Preset;
  /** The tier under a custom mix. */
  base: Tier;
  over: Partial<Knobs>;
  /** Where Auto ended up after easing off on this device. */
  learned: Tier | null;
  /** The player has already said no to Ultra-Lite. */
  declined: boolean;
  /** FPS counter in the corner. Independent of the preset, so presets can be compared with it. */
  meter: boolean;
}

export const FRESH: Perf = { preset: 'auto', base: 'balanced', over: {}, learned: null, declined: false, meter: false };

const lower = (a: Tier, b: Tier): Tier => (TIERS.indexOf(a) < TIERS.indexOf(b) ? a : b);

/** `guess` is what the device looked like on this visit. */
export function tierOf(p: Perf, guess: Tier): Tier {
  if (p.preset === 'auto') return p.learned ? lower(p.learned, guess) : guess;
  return p.preset === 'custom' ? p.base : p.preset;
}

export function planOf(p: Perf, guess: Tier): Plan {
  const tier = tierOf(p, guess);
  const all = { ...TABLE[tier], ...(p.preset === 'custom' ? p.over : {}) };
  const share = { off: 0, reduced: all.pool / FULL_PARTICLES, full: 1 }[all.ambience];
  return { ...all, tier, solid: all.solid && !all.glass, particles: Math.round(FULL_PARTICLES * share), shards: Math.round(FULL_SHARDS * share) };
}

export const pick = (p: Perf, preset: Exclude<Preset, 'custom'>): Perf => ({ ...FRESH, preset, meter: p.meter });

export function tune(p: Perf, guess: Tier, knob: Partial<Knobs>): Perf {
  const over = p.preset === 'custom' ? p.over : {};
  return { ...p, preset: 'custom', base: tierOf(p, guess), over: { ...over, ...knob } };
}

/** One notch down for Auto, kept for the next visit. */
export function stepDown(p: Perf, guess: Tier): Perf {
  return { ...p, learned: TIERS[Math.max(0, TIERS.indexOf(tierOf(p, guess)) - 1)]! };
}

const known = <T>(v: unknown, list: readonly T[]): v is T => list.includes(v as T);

/** `old` is the three-way graphics switch from before there were presets. */
export function cleanPerf(raw: unknown, old?: unknown): Perf {
  if (!raw || typeof raw !== 'object') return known(old, ['high', 'low'] as const) ? pick(FRESH, old) : FRESH;
  const r = raw as Partial<Record<keyof Perf, unknown>>;
  const o = (r.over && typeof r.over === 'object' ? r.over : {}) as Partial<Record<keyof Knobs, unknown>>;
  const over: Partial<Knobs> = {};
  if (known(o.scale, SCALES)) over.scale = o.scale;
  if (known(o.fps, RATES)) over.fps = o.fps;
  if (known(o.mirror, MIRRORS)) over.mirror = o.mirror;
  if (known(o.ambience, AMBIENCES)) over.ambience = o.ambience;
  if (typeof o.glass === 'boolean') over.glass = o.glass;
  return {
    preset: known(r.preset, [...PRESETS, 'custom'] as const) ? r.preset : FRESH.preset,
    base: known(r.base, TIERS) ? r.base : FRESH.base,
    over,
    learned: known(r.learned, TIERS) ? r.learned : null,
    declined: r.declined === true,
    meter: r.meter === true,
  };
}
