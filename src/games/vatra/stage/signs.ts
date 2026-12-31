import { AFFIXES, type Affix } from '../enemies/champions';
import type { PathId } from '../classes/paths';
import { AILS, type Ail, type Ailing } from '../combat/ails';
import { FOES, isBoss, type Blow } from '../realm/kinds';
import type { Foe, Glow, Omen, Ray } from '../realm/types';
import type { BiomeId } from '../world/plan';
import type { Hue } from './figures';

export type Rgb = readonly [number, number, number];
/** Every colour of the fight. Fire, gold and bone are warm and strong, everything cold is close to slate. */
export const HUE = {
  fire: [1, 0.42, 0.1], gold: [1, 0.72, 0.34], amber: [1, 0.55, 0.16], blood: [1, 0.10, 0.04], cold: [0.4, 0.68, 0.86], light: [1, 0.86, 0.56], steam: [0.6, 0.67, 0.72], bone: [0.86, 0.78, 0.62], wind: [0.66, 0.84, 0.78],
  slam: [0.95, 0.72, 0.42], storm: [0.62, 0.68, 0.96], soul: [0.44, 0.7, 0.88], oil: [0.52, 0.36, 0.16], water: [0.28, 0.5, 0.56], force: [0.74, 0.77, 0.78], spore: [0.58, 0.55, 0.21], arcane: [0.66, 0.44, 0.8],
} as const satisfies Record<string, Rgb>;

/** What burns in the skulls of a warlock, and in the warlock. */
export const EMBER: Rgb = [1, 0.34, 0.07];
export const GLOW: Record<Glow, Rgb> = { fire: HUE.fire, cold: HUE.cold, light: HUE.light, steam: HUE.steam, slam: HUE.slam, oil: HUE.fire, wind: HUE.wind, storm: HUE.storm, force: HUE.force, blood: HUE.blood, spore: HUE.spore, water: HUE.water, arcane: HUE.arcane };
export const RAY: Record<Ray, Rgb> = { fire: HUE.fire, water: HUE.water, oil: HUE.oil, frost: HUE.cold, storm: HUE.storm, force: HUE.force, light: HUE.light };
export const AIL: Record<Ail, Rgb> = { oiled: [0.8, 0.5, 0.2], chilled: [0.56, 0.8, 0.94], marked: [1, 0.84, 0.5], bleeding: [1, 0.2, 0.1], wet: [0.42, 0.66, 0.74] };
export const AFFIX: Record<Affix, Rgb> = { vampiric: [0.86, 0.08, 0.06], molten: HUE.fire, arcane: HUE.arcane, repulsor: HUE.force };
/** Pale colours shine more than red ones: they are held back, so that all of them say the same thing equally loudly. */
export const OMEN: Record<Omen['hue'], Rgb> = { cold: [0.26, 0.47, 0.62], fire: [1, 0.25, 0.035], spore: [0.52, 0.52, 0.15], arcane: [0.54, 0.32, 0.7], force: [0.54, 0.51, 0.44], water: [0.22, 0.43, 0.47], storm: [0.36, 0.42, 0.78] };

/** What the splinters of each land are made of. */
export const ROCK: Record<BiomeId, Rgb> = {
  crypts: [0.13, 0.14, 0.15], catacombs: [0.11, 0.1, 0.09], nave: [0.08, 0.075, 0.085], foundry: [0.12, 0.09, 0.07], pinewood: [0.12, 0.1, 0.075], jungle: [0.1, 0.11, 0.08], ashwood: [0.13, 0.12, 0.115],
  fungal: [0.12, 0.11, 0.1], citadel: [0.15, 0.14, 0.13], canals: [0.11, 0.12, 0.12], astral: [0.11, 0.1, 0.14], coast: [0.13, 0.13, 0.12], dunes: [0.22, 0.17, 0.11], glacier: [0.2, 0.25, 0.28],
};

/** How much of each thing a device can carry at once. */
export interface Caps {
  /** Cracks, soot and damp left on the ground. */
  stamps: number;
  /** Curtains of light and domes. */
  veils: number;
  /** Strands of beams. */
  rays: number;
  /** Flames on one burning patch, and billboards of one cloud. */
  flames: number;
  puffs: number;
}
/** From the size of the pool of sparks, which is what a tier gives to the effects. */
export function capsOf(pool: number): Caps {
  if (pool < 100) return { stamps: 12, veils: 14, rays: 16, flames: 5, puffs: 3 };
  if (pool < 300) return { stamps: 24, veils: 20, rays: 24, flames: 8, puffs: 4 };
  if (pool < 500) return { stamps: 40, veils: 28, rays: 36, flames: 11, puffs: 5 };
  if (pool < 800) return { stamps: 64, veils: 36, rays: 48, flames: 14, puffs: 6 };
  return { stamps: 96, veils: 44, rays: 64, flames: 16, puffs: 7 };
}

/** Champions, masters and the keeper: their blows are shown with a curtain as well. */
export const grand = (f: Pick<Foe, 'kind' | 'elite' | 'keeper' | 'affix'>): boolean => f.elite || f.keeper || f.affix !== null || isBoss(f.kind);
/** Who has a stagger to be filled. */
export const gauged = (f: Pick<Foe, 'kind' | 'elite' | 'keeper' | 'affix'>): boolean => f.kind !== 'dummy' && (grand(f) || FOES[f.kind].poise > 0);

export type Curtain = 'arc' | 'ring' | 'lane';
/** Which curtain stands along the edge of a blow. A ring that runs outwards has its own once it runs, and until then only shows where it starts. */
export function curtainOf(f: Pick<Foe, 'kind' | 'elite' | 'keeper' | 'affix'>, b: Pick<Blow, 'mark' | 'does' | 'half'>): Curtain | null {
  if (!grand(f) || b.mark === 'none' || b.does === 'wave') return null;
  return b.mark === 'arc' && b.half >= Math.PI - 0.05 ? 'ring' : b.mark;
}

/** The numbers of the signs over a head, in the order in which the shader knows them. */
export const SIGN: Record<Ail | Affix, number> = { oiled: 0, chilled: 1, marked: 2, bleeding: 3, wet: 4, vampiric: 5, molten: 6, arcane: 7, repulsor: 8 };
/** Which ails are on somebody, written into `out`. Gives how many there are. */
export function signsOf(a: Ailing, out: Ail[]): number {
  let n = 0;
  for (const k of AILS) if (a[k] > 0) out[n++] = k;
  return n;
}
export const affixNo = (a: Affix): number => AFFIXES.indexOf(a);

/** How a path is seen: a tint of the whole figure and the strength of its own lights, the light of the weapon, and what falls off it. */
export interface PathLook {
  tint: Hue;
  hue: Rgb;
  /** The sign that lies at the feet, see RUNES in the shaders. */
  rune: number;
  /** ember falls, rise climbs, smoke hangs behind, still glows and leaves nothing, spin circles around the weapon. */
  sheds: 'ember' | 'rise' | 'smoke' | 'still' | 'spin';
  /** How long the light behind the weapon is, in moments of a trail. */
  trail: number;
}
export const PATH: Record<PathId, PathLook> = {
  titan: { tint: [1.16, 1.02, 0.86, 1.6], hue: [1, 0.6, 0.26], rune: 0, sheds: 'ember', trail: 9 },
  forgemaster: { tint: [1.02, 0.86, 0.74, 2.2], hue: [1, 0.34, 0.08], rune: 3, sheds: 'rise', trail: 5 },
  infernalist: { tint: [1.2, 0.84, 0.66, 2.4], hue: [1, 0.3, 0.06], rune: 6, sheds: 'rise', trail: 7 },
  plagueweaver: { tint: [0.84, 0.98, 0.7, 1.5], hue: HUE.spore, rune: 1, sheds: 'smoke', trail: 6 },
  deadeye: { tint: [0.92, 0.9, 0.84, 1.6], hue: HUE.light, rune: 2, sheds: 'still', trail: 3 },
  windrunner: { tint: [0.88, 1.04, 0.98, 1.4], hue: HUE.wind, rune: 5, sheds: 'smoke', trail: 9 },
  inquisitor: { tint: [1.12, 0.84, 0.72, 1.8], hue: [1, 0.44, 0.2], rune: 4, sheds: 'ember', trail: 6 },
  zealot: { tint: [1.14, 1.06, 0.88, 2], hue: HUE.gold, rune: 7, sheds: 'rise', trail: 5 },
  archon: { tint: [1.06, 1.02, 1.0, 2], hue: HUE.bone, rune: 2, sheds: 'spin', trail: 5 },
  cryoarchitect: { tint: [0.8, 0.96, 1.08, 1.8], hue: HUE.cold, rune: 0, sheds: 'smoke', trail: 4 },
  swarm: { tint: [1.08, 0.94, 0.76, 1.8], hue: HUE.amber, rune: 7, sheds: 'spin', trail: 3 },
  striker: { tint: [0.9, 0.94, 1.08, 2], hue: HUE.storm, rune: 5, sheds: 'ember', trail: 7 },
  singularity: { tint: [0.86, 0.84, 1.0, 1.7], hue: HUE.arcane, rune: 4, sheds: 'spin', trail: 5 },
  chronoblade: { tint: [1.04, 1.0, 0.92, 1.5], hue: [0.9, 0.86, 0.74], rune: 1, sheds: 'still', trail: 10 },
  whirl: { tint: [1.16, 0.78, 0.74, 1.5], hue: HUE.blood, rune: 6, sheds: 'ember', trail: 10 },
  collector: { tint: [0.84, 0.94, 1.02, 2.1], hue: HUE.soul, rune: 3, sheds: 'rise', trail: 6 },
};
