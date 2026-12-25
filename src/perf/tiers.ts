/** What a device is asked to draw. Pure data and rules; the arena and the HUD only follow the resulting plan. */

/** Cheapest first. */
export const TIERS = ['lite', 'low', 'balanced', 'high', 'ultra'] as const;
export type Tier = (typeof TIERS)[number];
export const PRESETS = ['auto', ...TIERS] as const;
export type Preset = (typeof PRESETS)[number] | 'custom';

/** Canvas pixels per CSS pixel, never more than the screen has. 'native' stops at 2: beyond that only the heat grows. */
export const SCALES = [0.6, 0.75, 1, 1.25, 1.5, 'native'] as const;
/** basic: what the graphics card does by itself. fine: edges are found in the finished picture and smoothed. super: drawn larger, too. */
export const SMOOTHS = ['basic', 'fine', 'super'] as const;
/** More pixels than this are not worth their heat. */
const ENOUGH = 9e6;
/** `area` is the size of the picture in CSS pixels. */
export function pixelRatio(scale: (typeof SCALES)[number], smooth: (typeof SMOOTHS)[number] = 'basic', area = 0): number {
  const own = Math.min(devicePixelRatio || 1, scale === 'native' ? 2 : scale);
  if (smooth !== 'super') return own;
  return Math.max(own, Math.min(own * 1.5, 2, area ? Math.sqrt(ENOUGH / area) : 2));
}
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
  smooth: (typeof SMOOTHS)[number];
  /** backdrop-filter blur behind HUD plates. */
  glass: boolean;
}

/** What comes with the preset itself. */
interface Grade {
  /** 0: shortest shaders and low-poly shapes. 1: plain lighting. 2: physical materials with a room reflected in them. */
  detail: 0 | 1 | 2;
  /** Longest side of the surface textures: wood, metal, stone, felt. 0 uses plain colours. */
  tex: 0 | 512 | 1024;
  /** Clear lacquer over wood and metal, linen in the card stock, foil on special cards. */
  coat: boolean;
  /** Post-processing with light that spills over. half draws the spill at half size. */
  bloom: 'off' | 'half' | 'full';
  /** Things that stand around the table. 1: the few that make the place recognisable. */
  props: 0 | 1 | 2;
  /** What a computer can afford of the pixel world (see scenery.ts), for players who picked it. 0: none of it. 2: more rays, beams of light. */
  scenery: 0 | 1 | 2;
  /** Real lamps on top of the fixed studio light: first the one that follows the colour in play, then candles and lanterns. */
  lamps: 0 | 1 | 2 | 4;
  /** Longest side of the grid on which rain makes waves in the puddles of the terrace. 0 draws painted rings instead. */
  waves: 0 | 512 | 1024;
  /** Ribbons behind flying cards, at most this many at once. */
  trails: number;
  /** Shadow map side in pixels. Soft painted spots lie under the cards on every preset. */
  shadow: number;
  /** Width of one card in the texture atlas. */
  cell: number;
  /** Stickers on the table at once. The oldest one makes room for the next. */
  stickers: number;
  /** Most cards drawn in a rival's hand; the counter always shows the real number. */
  fan: number;
  /** Particles in the air at once. */
  pool: number;
  /** Arenas that are kept ready, the one on stage included. Coming back to one of them takes no time, but costs memory. */
  arenas: number;
  /** Lobby and profile are opaque, so the table behind them need not be drawn. */
  solid: boolean;
}

export interface Plan extends Knobs, Grade {
  tier: Tier;
  particles: number;
  shards: number;
}

const TABLE: Record<Tier, Knobs & Grade> = {
  lite: { scale: 0.75, fps: 30, mirror: 'off', ambience: 'off', smooth: 'basic', glass: false, detail: 0, tex: 0, coat: false, bloom: 'off', props: 0, scenery: 0, lamps: 0, waves: 0, trails: 0, shadow: 0, cell: 192, stickers: 3, fan: 12, pool: 10, arenas: 1, solid: true },
  low: { scale: 1, fps: 60, mirror: 'off', ambience: 'reduced', smooth: 'basic', glass: false, detail: 1, tex: 0, coat: false, bloom: 'off', props: 0, scenery: 0, lamps: 0, waves: 0, trails: 2, shadow: 0, cell: 256, stickers: 4, fan: 99, pool: 275, arenas: 1, solid: true },
  balanced: { scale: 1.25, fps: 60, mirror: 'off', ambience: 'reduced', smooth: 'basic', glass: false, detail: 2, tex: 512, coat: false, bloom: 'off', props: 1, scenery: 0, lamps: 1, waves: 0, trails: 4, shadow: 0, cell: 256, stickers: 6, fan: 99, pool: 550, arenas: 2, solid: false },
  high: { scale: 1.5, fps: 'max', mirror: 'simple', ambience: 'full', smooth: 'fine', glass: true, detail: 2, tex: 1024, coat: true, bloom: 'half', props: 2, scenery: 1, lamps: 2, waves: 512, trails: 8, shadow: 2048, cell: 384, stickers: 8, fan: 99, pool: 825, arenas: 3, solid: false },
  ultra: { scale: 'native', fps: 'max', mirror: 'full', ambience: 'full', smooth: 'fine', glass: true, detail: 2, tex: 1024, coat: true, bloom: 'full', props: 2, scenery: 2, lamps: 4, waves: 1024, trails: 14, shadow: 2048, cell: 512, stickers: 10, fan: 99, pool: 1100, arenas: 3, solid: false },
};

/** Size of every pool at full ambience. */
export const FULL_PARTICLES = 1100;
export const FULL_SHARDS = 54;
/** What is left with ambience off: enough to see that a card has landed. */
const FEW = 10;

/** The player's choice, as it is saved. */
export interface Perf {
  preset: Preset;
  /** The tier under a custom mix. */
  base: Tier;
  over: Partial<Knobs>;
  /** Where Auto ended up on this device after trying. */
  learned: Tier | null;
  /** The player has already said no to Ultra-Lite. */
  declined: boolean;
  /** FPS counter in the corner. Independent of the preset, so presets can be compared with it. */
  meter: boolean;
  /** Lets the resolution, and in Auto the tier too, follow the real frame rate. */
  dynamic: boolean;
}

export const FRESH: Perf = { preset: 'auto', base: 'balanced', over: {}, learned: null, declined: false, meter: false, dynamic: true };

const lower = (a: Tier, b: Tier): Tier => (TIERS.indexOf(a) < TIERS.indexOf(b) ? a : b);

const higher = (t: Tier, by = 1): Tier => TIERS[Math.max(0, Math.min(TIERS.length - 1, TIERS.indexOf(t) + by))]!;

/** `guess` is what the device looked like on this visit. Trying may prove it wrong, but upwards only by one level. */
export function tierOf(p: Perf, guess: Tier): Tier {
  if (p.preset === 'auto') return p.learned ? lower(p.learned, higher(guess)) : guess;
  return p.preset === 'custom' ? p.base : p.preset;
}

export function planOf(p: Perf, guess: Tier): Plan {
  const tier = tierOf(p, guess);
  const all = { ...TABLE[tier], ...(p.preset === 'custom' ? p.over : {}) };
  const particles = { off: FEW, reduced: Math.min(all.pool, FULL_PARTICLES / 2), full: Math.max(all.pool, FULL_PARTICLES * 0.75) }[all.ambience];
  const shards = all.ambience === 'off' ? 0 : Math.round((FULL_SHARDS * particles) / FULL_PARTICLES);
  return { ...all, tier, solid: all.solid && !all.glass, particles, shards, waves: shards ? all.waves : 0 };
}

export const pick = (p: Perf, preset: Exclude<Preset, 'custom'>): Perf => ({ ...FRESH, preset, meter: p.meter, dynamic: p.dynamic });

export function tune(p: Perf, guess: Tier, knob: Partial<Knobs>): Perf {
  const over = p.preset === 'custom' ? p.over : {};
  return { ...p, preset: 'custom', base: tierOf(p, guess), over: { ...over, ...knob } };
}

/** One notch down or up for Auto, kept for the next visit. */
export const stepDown = (p: Perf, guess: Tier): Perf => ({ ...p, learned: higher(tierOf(p, guess), -1) });
export const stepUp = (p: Perf, guess: Tier): Perf => ({ ...p, learned: higher(tierOf(p, guess)) });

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
  if (known(o.smooth, SMOOTHS)) over.smooth = o.smooth;
  if (typeof o.glass === 'boolean') over.glass = o.glass;
  return {
    preset: known(r.preset, [...PRESETS, 'custom'] as const) ? r.preset : FRESH.preset,
    base: known(r.base, TIERS) ? r.base : FRESH.base,
    over,
    learned: known(r.learned, TIERS) ? r.learned : null,
    declined: r.declined === true,
    meter: r.meter === true,
    dynamic: r.dynamic !== false,
  };
}
