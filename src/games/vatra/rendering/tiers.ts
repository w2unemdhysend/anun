import type { Tier } from '../../../perf/tiers';
import type { Fine } from '../stage/pieces';

/** What every tier can afford. One table, so that nobody has to ask for the name of a tier anywhere else. */
export interface Grade {
  /** Which tier it is, or the one it was made out of. Ask this and never compare tables: a player can change parts of one. */
  tier: Tier;
  detail: 0 | 1 | 2;
  /** Longest side of the stone pictures. */
  tex: 256 | 512 | 1024;
  small: boolean;
  fine: Fine;
  lamps: number;
  shadow: number;
  /** Looks into the picture of shadows for a soft edge, on top of the first four. */
  taps: number;
  /** The strongest fire near the hero throws shadows, too. */
  fires: boolean;
  /** Joints have real depth. */
  deep: boolean;
  post: boolean;
  /** Lines through a point along which it is asked how open it lies, 0 for not at all. */
  ao: number;
  /** Wet and polished ground mirrors what stands on it. */
  mirrors: boolean;
  /** Sunlight in the air. */
  shafts: boolean;
  /** Metres from the eye at which figures get coarser. */
  near: number;
  /** Metres to which anything is drawn, and how thick the dark is. */
  far: number;
  dark: number;
  pool: number;
  /** How much grows and lies about that nobody runs into, and how many things float in the air. */
  much: number;
  air: number;
  /** Sines a wave on the water is made of. */
  waves: number;
  /** Metres from the eye: everything is there up to the first, up to the second only what makes the outline, up to the third the far land in one piece. */
  lods: readonly [full: number, plain: number, vista: number];
  /** Beams of light and mist: 0 none, 1 painted, 2 fine, 3 the finest. */
  rays: 0 | 1 | 2 | 3;
  /** How sharp a floor stays that is seen at a flat angle. */
  sharp: number;
  /** Metres to which shadows are drawn, behind the shoulder. */
  reach: number;
  /** Light that comes back: the same grey from everywhere, sky and ground, or all of it with what smooth things mirror. */
  bounce: 'off' | 'sky' | 'full';
  edges: 'off' | 'msaa' | 'fxaa';
  /** Of the last pass, 0 to 1 each. */
  grain: number;
  vignette: number;
  /** Times the pixels of the screen, and pictures a second (0: as many as there can be). null: as the plan of ADUN.io has it. */
  scale: number | null;
  fps: number | null;
}
const LAST = { reach: 38, grain: 0.5, vignette: 0.5, scale: null, fps: null } as const;
export const GRADES: Readonly<Record<Tier, Grade>> = {
  lite: { tier: 'lite', detail: 0, tex: 256, small: true, fine: 0, lamps: 2, shadow: 0, taps: 0, fires: false, deep: false, post: false, ao: 0, mirrors: false, shafts: false, near: 0, far: 34, dark: 0.075, pool: 70, much: 0.2, air: 60, waves: 2, lods: [22, 34, 0], rays: 0, sharp: 1, bounce: 'sky', edges: 'off', ...LAST },
  low: { tier: 'low', detail: 1, tex: 512, small: true, fine: 1, lamps: 3, shadow: 0, taps: 0, fires: false, deep: false, post: false, ao: 0, mirrors: false, shafts: false, near: 7, far: 38, dark: 0.045, pool: 200, much: 0.45, air: 140, waves: 3, lods: [26, 38, 0], rays: 1, sharp: 2, bounce: 'sky', edges: 'msaa', ...LAST },
  balanced: { tier: 'balanced', detail: 2, tex: 512, small: false, fine: 1, lamps: 4, shadow: 0, taps: 0, fires: false, deep: false, post: false, ao: 0, mirrors: false, shafts: false, near: 21, far: 46, dark: 0.036, pool: 360, much: 0.65, air: 240, waves: 4, lods: [34, 46, 90], rays: 1, sharp: 4, bounce: 'full', edges: 'msaa', ...LAST },
  high: { tier: 'high', detail: 2, tex: 1024, small: false, fine: 2, lamps: 6, shadow: 2048, taps: 6, fires: false, deep: false, post: true, ao: 1, mirrors: false, shafts: false, near: 27, far: 56, dark: 0.031, pool: 620, much: 0.85, air: 400, waves: 5, lods: [46, 80, 160], rays: 2, sharp: 8, bounce: 'full', edges: 'msaa', ...LAST },
  ultra: { tier: 'ultra', detail: 2, tex: 1024, small: false, fine: 2, lamps: 8, shadow: 4096, taps: 12, fires: true, deep: true, post: true, ao: 3, mirrors: true, shafts: true, near: 60, far: 66, dark: 0.028, pool: 1000, much: 1, air: 640, waves: 6, lods: [65, 150, 300], rays: 3, sharp: 16, bounce: 'full', edges: 'msaa', ...LAST },
};

/** The same table in the words of the specification, for tests and for whoever explains the tiers. */
export interface Features {
  /** Joints and carvings have depth that moves with the eye. */
  depthful: boolean;
  /** Corners that get darker by what stands around them. */
  occlusion: 'none' | 'light' | 'full';
  shadows: number;
  /** Shadows of the strongest fire near the hero. */
  fires: boolean;
  /** Smooth things mirror the land around them. */
  surroundings: boolean;
  /** Where light comes back from: sky, ground, and the ground around fires. */
  bounce: 1 | 2 | 3;
  /** Wet ground mirrors the picture itself. */
  mirrors: boolean;
  shafts: boolean;
  bloom: boolean;
  /** Round soft shadows under everything that stands. */
  contact: boolean;
  post: boolean;
  liquids: 'plain' | 'light' | 'full';
  decals: 'none' | 'plain' | 'full';
}
export function features(tier: Tier): Features {
  const g = GRADES[tier];
  return {
    depthful: g.deep, occlusion: g.ao > 1 ? 'full' : g.ao ? 'light' : 'none', shadows: g.shadow, fires: g.fires, surroundings: g.detail > 1, bounce: g.detail > 1 ? 3 : g.detail ? 2 : 1,
    mirrors: g.mirrors, shafts: g.shafts, bloom: g.post, contact: g.detail > 1, post: g.post, liquids: g.deep ? 'full' : g.detail ? 'light' : 'plain', decals: g.deep ? 'full' : g.detail ? 'plain' : 'none',
  };
}
