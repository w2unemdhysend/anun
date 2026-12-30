import type { ClassId } from '../player/classes';
import type { FoeKind, Glow, Look } from '../realm/types';
import type { EffectId } from './recipes';

/** One recorded sound inside a larger one. */
export interface Layer {
  name: string;
  gain?: number;
  rate?: number;
  /** Seconds later. */
  at?: number;
}
/** What is heard of a deed once the recordings are there. `keep`: how much of the drawn sound stays under them. */
export interface Real {
  layers: readonly Layer[];
  keep: number;
}
export const real = (keep: number, ...layers: (string | Layer)[]): Real => ({ keep, layers: layers.map((l) => (typeof l === 'string' ? { name: l } : l)) });

export type Material = 'bone' | 'flesh' | 'stone' | 'metal' | 'wood' | 'shell' | 'glass' | 'ghost';
/** What a blow meets. */
export const MADE: Record<FoeKind, Material> = {
  bones: 'bone', husk: 'flesh', crawler: 'flesh', stalker: 'flesh', archer: 'bone', mara: 'ghost', sentinel: 'stone', knight: 'metal', morok: 'metal', warden: 'metal', colossus: 'stone', grove: 'wood', herald: 'flesh', regent: 'metal', dummy: 'wood',
  hound: 'flesh', bat: 'flesh', spider: 'shell', puff: 'flesh', wisp: 'ghost', lancer: 'bone', drowned: 'flesh', censer: 'metal', thorn: 'wood', glass: 'glass', scarab: 'shell', dancer: 'bone', ogre: 'flesh', stag: 'flesh', serpent: 'flesh', ringer: 'metal',
};
/** What is left of it on the ground. */
export const FALL: Record<Material, string> = { bone: 'fall-bone', flesh: 'fall-flesh', stone: 'fall-stone', metal: 'fall-metal', wood: 'fall-wood', shell: 'fall-flesh', glass: 'fall-glass', ghost: 'void' };

export type Gear = 'plate' | 'leather' | 'cloth';
/** What a class wears. */
export const GEAR: Record<ClassId, Gear> = { warrior: 'plate', cleric: 'plate', ranger: 'leather', artificer: 'leather', reaper: 'leather', warlock: 'cloth', gravimancer: 'cloth', weaver: 'cloth' };

/** What goes through the air when a class strikes, and what it wears moves with it. */
export const SWISH: Record<ClassId, Real> = {
  warrior: real(0.45, 'whoosh-heavy', { name: 'plate-move', gain: 0.6 }),
  reaper: real(0.45, 'whoosh-scythe', { name: 'leather-move', gain: 0.5 }),
  cleric: real(0.6, { name: 'whoosh-staff', rate: 0.9 }, { name: 'plate-move', gain: 0.5 }),
  ranger: real(0.4, 'bow-shot', { name: 'leather-move', gain: 0.4 }),
  artificer: real(0.5, { name: 'bow-shot', rate: 0.86 }, { name: 'trap', gain: 0.4 }),
  warlock: real(0.55, { name: 'whoosh-staff', gain: 0.8 }, { name: 'fire-small', gain: 0.7 }),
  gravimancer: real(0.6, { name: 'whoosh-staff', rate: 0.8 }, { name: 'cloth-move', gain: 0.5 }),
  weaver: real(0.55, { name: 'whoosh-staff', gain: 0.8, rate: 1.1 }, { name: 'zap', gain: 0.4 }),
};

/** What flies. Whoever is not here sounds like the arm that threw it. */
export const FLIGHT: Partial<Record<Look, Real>> = {
  arrow: real(0.4, 'bow-shot'),
  deadarrow: real(0.4, 'bow-shot'),
  bolt: real(0.6, { name: 'whoosh-staff', gain: 0.7, rate: 1.2 }),
  heavy: real(0.45, { name: 'bow-shot', rate: 0.8 }, { name: 'whoosh-heavy', gain: 0.7 }),
  knife: real(0.4, { name: 'whoosh-blade', rate: 1.1 }),
  fireball: real(0.5, { name: 'fire-small', gain: 1.2 }, { name: 'whoosh-staff', gain: 0.7 }),
  skull: real(0.55, 'fire-small'),
  stone: real(0.5, { name: 'whoosh-heavy', gain: 0.9 }, { name: 'hit-stone', gain: 0.3 }),
  rock: real(0.5, 'whoosh-heavy', { name: 'rock', gain: 0.4 }),
  spear: real(0.4, 'whoosh-heavy'),
  web: real(0.4, { name: 'whoosh-arm', rate: 1.2 }, { name: 'steam', gain: 0.5, rate: 1.4 }),
  venom: real(0.4, { name: 'splash', gain: 0.4, rate: 1.3 }, 'whoosh-arm'),
  glass: real(0.4, { name: 'whoosh-blade', rate: 1.15 }, { name: 'hit-glass', gain: 0.35 }),
  shard: real(0.4, { name: 'ice-form', gain: 0.7 }, { name: 'whoosh-blade', gain: 0.8 }),
  slug: real(0.5, { name: 'bow-shot', rate: 0.86 }, { name: 'trap', gain: 0.4 }),
  bottle: real(0.6, 'whoosh-arm'),
  bomb: real(0.6, 'whoosh-arm'),
};

/** What goes up, by its colour. */
export const BURSTS: Record<Glow, Real | undefined> = {
  fire: real(0.5, 'fire-burst'),
  oil: real(0.5, { name: 'fire-burst', rate: 0.86 }),
  cold: real(0.45, 'ice-break'),
  light: undefined,
  steam: real(0.4, 'steam'),
  slam: real(0.55, 'slam'),
  wind: real(0.4, 'gust'),
  storm: real(0.5, 'zap', { name: 'blow-deep', gain: 0.4 }),
  force: real(0.6, { name: 'blow-deep', gain: 0.8 }, { name: 'void', gain: 0.8 }),
  blood: real(0.5, 'whoosh-scythe', { name: 'hit-flesh', gain: 0.6 }),
  spore: real(0.5, { name: 'steam', rate: 0.75, gain: 1.1 }, { name: 'bubble', gain: 0.9 }, { name: 'fall-flesh', gain: 0.6 }),
  water: real(0.35, 'splash'),
  arcane: real(0.6, 'void'),
};

/** What each drawn effect becomes once its recording is there, unless whoever asks for it knows better. What is not here is only drawn: music, souls, bells of the menu. */
export const REAL: Partial<Record<EffectId, Real>> = {
  hit: real(0.45, { name: 'hit-bone', gain: 0.9 }),
  crit: real(0.55, 'blow-deep', { name: 'hit-bone', gain: 0.8 }),
  kill: real(0.45, 'fall-bone'),
  maul: SWISH.warrior,
  scythe: SWISH.reaper,
  bow: SWISH.ranger,
  slam: BURSTS.slam!,
  burst: BURSTS.fire!,
  splash: BURSTS.water!,
  freeze: real(0.5, 'ice-form', { name: 'ice-break', gain: 0.5 }),
  arcs: real(0.5, 'zap'),
  steam: BURSTS.steam!,
  whoomp: real(0.45, 'fire-burst'),
  stone: real(0.5, { name: 'rock', gain: 0.8 }),
  hurl: real(0.5, 'whoosh-heavy'),
  gust: BURSTS.wind!,
  spore: real(0.5, { name: 'steam', rate: 0.8, gain: 0.8 }, { name: 'bubble', gain: 0.9 }),
  kindle: real(0.6, { name: 'fire-small', gain: 1.1 }, { name: 'crackle', at: 0.2 }),
  snuff: real(0.7, { name: 'steam', gain: 0.5, rate: 1.2 }),
  guardSet: real(0.45, 'trap', { name: 'ring', gain: 0.4, at: 0.05 }),
  snare: real(0.45, 'trap'),
  crate: real(0.25, 'crate'),
  amphora: real(0.25, 'amphora'),
  anvil: real(0.4, 'ring'),
  chest: real(0.6, 'chest', { name: 'coins', gain: 0.7, at: 0.35 }),
  hurt: real(0.8, { name: 'hit-flesh', gain: 0.6 }),
};
