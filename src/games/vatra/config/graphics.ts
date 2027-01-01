import type { Tier } from '../../../perf/tiers';
import { GRADES, type Grade } from '../rendering/tiers';

export const FPS = [30, 60, 120, 144, 0] as const;
export const SHADOWS = [0, 1024, 2048, 4096] as const;
export const BOUNCES = ['off', 'sky', 'full'] as const;
export const AOS = ['off', 'light', 'full'] as const;
export const STONES = ['flat', 'slopes', 'deep'] as const;
export const SHARPS = [1, 2, 4, 8, 16] as const;
export const RAYS = [0, 1, 2, 3] as const;
export const FARS = ['near', 'balanced', 'far', 'horizon'] as const;
export const EDGES = ['off', 'msaa', 'fxaa'] as const;
/** From where to where a slider goes. */
export const SPANS = { scale: [0.5, 1.5], shadowFar: [20, 70], plants: [0, 1], grain: [0, 1], vignette: [0, 1] } as const;

/** What somebody can choose about the picture of VATRA by themselves. null: as the preset has it. */
export interface Graphics {
  /** Times the pixels of the screen, 0.5 to 1.5. */
  scale: number | null;
  /** Pictures a second, 0 for as many as there can be. */
  fps: (typeof FPS)[number] | null;
  shadows: (typeof SHADOWS)[number] | null;
  /** Metres to which shadows are drawn. */
  shadowFar: number | null;
  /** Light that comes back from the sky and the ground: none, from the sky, or all of it with what smooth things mirror. */
  bounce: (typeof BOUNCES)[number] | null;
  ao: (typeof AOS)[number] | null;
  /** Joints of stone: painted flat, with slopes, or with real depth. */
  stone: (typeof STONES)[number] | null;
  /** How sharp a floor stays that is seen at a flat angle. */
  sharp: (typeof SHARPS)[number] | null;
  /** Beams of light and mist. */
  rays: (typeof RAYS)[number] | null;
  /** How much of everything that can grow does, 0 to 1. */
  plants: number | null;
  far: (typeof FARS)[number] | null;
  edges: (typeof EDGES)[number] | null;
  /** 0 to 1 each. How much light spills over is the slider of ADUN.io itself. */
  grain: number;
  vignette: number;
  /** The picture stands still for a moment when something heavy hits. Shaking is bag.shake. */
  hitstop: boolean;
  /** Pictures a second, milliseconds and calls in a corner. */
  meter: boolean;
}
export const GRAPHICS: Graphics = { scale: null, fps: null, shadows: null, shadowFar: null, bounce: null, ao: null, stone: null, sharp: null, rays: null, plants: null, far: null, edges: null, grain: 0.5, vignette: 0.5, hitstop: true, meter: false };

/** Whose table says how far one sees. The edge of the world, the steps to it and the dark in between belong together. */
const FAR_OF: Record<(typeof FARS)[number], Tier> = { near: 'low', balanced: 'balanced', far: 'high', horizon: 'ultra' };
const LINES = { off: 0, light: 1, full: 3 } as const;
/** Looks for a soft edge where the tier itself has no shadows. */
const TAPS = 6;

/** What everything is drawn by: the table of the preset with the wishes of the player in it. Always an object of its own. */
export function graded(tier: Tier, g: Graphics = GRAPHICS): Grade {
  const base = GRADES[tier];
  const shadow = g.shadows ?? base.shadow;
  const ao = g.ao === null ? base.ao : LINES[g.ao];
  const rays = g.rays ?? base.rays;
  const shafts = rays === 3 && shadow > 0;
  // Slopes of stone and what mirrors are read from the same pictures. Whoever wants stone flat has no mirrors either.
  const slopes = g.stone ? g.stone !== 'flat' : base.detail > 1 || g.bounce === 'full';
  const detail = slopes ? 2 : (Math.min(1, base.detail) as 0 | 1);
  const wanted = g.bounce ?? base.bounce;
  const bounce = wanted === 'full' && !slopes ? 'sky' : wanted;
  const { far, lods, dark } = g.far ? GRADES[FAR_OF[g.far]] : base;
  return {
    ...base,
    detail, bounce, shadow, ao, rays, shafts, far, lods, dark,
    deep: g.stone ? g.stone === 'deep' : base.deep,
    taps: shadow ? base.taps || TAPS : 0,
    fires: base.fires && shadow > 0,
    mirrors: base.mirrors && bounce === 'full',
    // Both are worked out from the finished picture.
    post: base.post || ao > 0 || shafts,
    reach: g.shadowFar ?? base.reach,
    sharp: g.sharp ?? base.sharp,
    much: g.plants ?? base.much,
    edges: g.edges ?? base.edges,
    grain: g.grain, vignette: g.vignette, scale: g.scale, fps: g.fps,
  };
}

/**
 * How much of the picture has to be made anew to get from one grade to another.
 * live: numbers, targets and passes, where they stand. place: the land is built once more. stage: other shaders and other pictures, so everything.
 */
export type Change = 'same' | 'live' | 'place' | 'stage';
const PLACE = ['much', 'rays', 'far', 'lods'] as const satisfies readonly (keyof Grade)[];
const LIVE = ['shadow', 'reach', 'bounce', 'ao', 'mirrors', 'shafts', 'sharp', 'edges', 'grain', 'vignette', 'scale', 'fps', 'dark'] as const satisfies readonly (keyof Grade)[];
export function change(was: Grade, now: Grade): Change {
  const other = (k: keyof Grade): boolean => String(was[k]) !== String(now[k]);
  const soft = new Set<keyof Grade>([...PLACE, ...LIVE]);
  if (!was.shadow !== !now.shadow || (Object.keys(now) as (keyof Grade)[]).some((k) => !soft.has(k) && other(k))) return 'stage';
  return PLACE.some(other) ? 'place' : LIVE.some(other) ? 'live' : 'same';
}

/** What costs time and goes with the next preset. The rest is a matter of taste and stays. */
const WISHES = ['scale', 'fps', 'shadows', 'shadowFar', 'bounce', 'ao', 'stone', 'sharp', 'rays', 'plants', 'far', 'edges'] as const satisfies readonly (keyof Graphics)[];
/** Whether the player has changed anything of the preset. */
export const isOwn = (g: Graphics): boolean => WISHES.some((k) => g[k] !== null);
export const plainly = (g: Graphics): Graphics => ({ ...g, ...(Object.fromEntries(WISHES.map((k) => [k, null])) as Pick<Graphics, (typeof WISHES)[number]>) });

const known = <T>(v: unknown, list: readonly T[]): T | null => (list.includes(v as T) ? (v as T) : null);
const within = (v: unknown, [a, b]: readonly [number, number]): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : null);
/** Whatever was kept, by whichever version: what cannot be read is as it was in the beginning. */
export function cleanGraphics(raw: unknown): Graphics {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Graphics, unknown>>;
  return {
    scale: within(r.scale, SPANS.scale), fps: known(r.fps, FPS), shadows: known(r.shadows, SHADOWS), shadowFar: within(r.shadowFar, SPANS.shadowFar),
    bounce: known(r.bounce, BOUNCES), ao: known(r.ao, AOS), stone: known(r.stone, STONES), sharp: known(r.sharp, SHARPS), rays: known(r.rays, RAYS),
    plants: within(r.plants, SPANS.plants), far: known(r.far, FARS), edges: known(r.edges, EDGES),
    grain: within(r.grain, SPANS.grain) ?? GRAPHICS.grain, vignette: within(r.vignette, SPANS.vignette) ?? GRAPHICS.vignette,
    hitstop: typeof r.hitstop === 'boolean' ? r.hitstop : GRAPHICS.hitstop, meter: r.meter === true,
  };
}
