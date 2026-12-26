import { BACKS, SKINS, THEMES, type BackId, type SkinId, type ThemeId } from '../scene/palette';
import { SPREADS, type SpreadId } from '../scene/piles';
import { LOOKS } from '../scene/shouts';
import { VOICE_IDS } from '../audio/voice';
import { gateOf, isOpen, type Gate, type Wallet } from './cosmetics';

/** MyDesign: ten layers a player mixes, four saved mixes, and a ready-made one for every arena. Pure data, nothing here draws or sounds. */

export const VFX_STYLES = ['shockwave', 'spotlight', 'fireworks', 'sparks', 'ribbons', 'vortex', 'blaze', 'splash', 'frost', 'ink', 'pixels', 'storm', 'nova'] as const;
export type VfxId = (typeof VFX_STYLES)[number];
export const TUNES = ['solar', 'sakura', 'arcade', 'tavern', 'orbital', 'rain', 'ink'] as const;
export type TuneId = (typeof TUNES)[number];
export const CALLS = ['hype', 'fanfare', 'chip', 'drop', 'chime', 'horn', ...VOICE_IDS] as const;
export type CallId = (typeof CALLS)[number];
/** How the word itself appears. The first one is a different look each time. */
export const SHOUTS = ['mix', ...LOOKS] as const;
export type ShoutId = (typeof SHOUTS)[number];

/** How a finished meme is forged. src/games/memes/forge draws them. */
export const FORGES = ['anvil', 'press', 'pour', 'quench', 'rollers', 'kiln', 'crane', 'laser', 'weld', 'mint', 'conveyor', 'letterpress', 'layers', 'clockwork', 'runes', 'cat', 'folds', 'meteor', 'dragon', 'seal'] as const;
export type ForgeId = (typeof FORGES)[number];

/** What is around the table: the plain dark there always was, or a place in pixels with people in it. */
export const WORLDS = ['plain', 'pixel'] as const;
export type WorldId = (typeof WORLDS)[number];

export interface Design {
  theme: ThemeId;
  world: WorldId;
  piles: SpreadId;
  skin: SkinId;
  back: BackId;
  vfx: VfxId;
  music: TuneId;
  call: CallId;
  shout: ShoutId;
  forge: ForgeId;
}
export type Layer = keyof Design;

/** Every layer with everything it offers, in the order it is listed on screen. */
export const CHOICES: { readonly [L in Layer]: readonly Design[L][] } = {
  theme: THEMES,
  world: WORLDS,
  piles: SPREADS,
  skin: SKINS,
  back: BACKS,
  vfx: VFX_STYLES,
  music: TUNES,
  call: CALLS,
  shout: SHOUTS,
  forge: FORGES,
};
export const LAYERS = Object.keys(CHOICES) as readonly Layer[];

/** A pack dresses the table. Whether there is a world around it, where the cards lie and how the shout looks stays the player's own choice. */
type Pack = Omit<Design, 'world' | 'piles' | 'shout'>;
export const PACKS = {
  solar: { theme: 'arena', skin: 'prism', back: 'ember', vfx: 'shockwave', music: 'solar', call: 'fanfare', forge: 'anvil' },
  sakura: { theme: 'sakura', skin: 'manga', back: 'manga', vfx: 'fireworks', music: 'sakura', call: 'hype', forge: 'folds' },
  arcade: { theme: 'arcade', skin: 'pixel', back: 'pixel', vfx: 'vortex', music: 'arcade', call: 'chip', forge: 'layers' },
  tavern: { theme: 'tavern', skin: 'tarot', back: 'tarot', vfx: 'sparks', music: 'tavern', call: 'horn', forge: 'runes' },
  orbital: { theme: 'orbital', skin: 'hud', back: 'hud', vfx: 'spotlight', music: 'orbital', call: 'drop', forge: 'laser' },
  rain: { theme: 'rain', skin: 'bloc', back: 'tide', vfx: 'ribbons', music: 'rain', call: 'chime', forge: 'seal' },
  neon: { theme: 'neon', skin: 'glow', back: 'glow', vfx: 'storm', music: 'arcade', call: 'ring', forge: 'weld' },
  club: { theme: 'club', skin: 'noir', back: 'velvet', vfx: 'spotlight', music: 'rain', call: 'diva', forge: 'mint' },
  frost: { theme: 'frost', skin: 'ice', back: 'ice', vfx: 'frost', music: 'orbital', call: 'kid', forge: 'quench' },
  reef: { theme: 'reef', skin: 'prism', back: 'tide', vfx: 'splash', music: 'rain', call: 'sport', forge: 'pour' },
  foundry: { theme: 'foundry', skin: 'bolt', back: 'bolt', vfx: 'blaze', music: 'solar', call: 'giant', forge: 'press' },
  glade: { theme: 'glade', skin: 'bloc', back: 'petals', vfx: 'ribbons', music: 'sakura', call: 'kid', forge: 'cat' },
  camp: { theme: 'camp', skin: 'tarot', back: 'hearth', vfx: 'blaze', music: 'tavern', call: 'crowd', forge: 'dragon' },
  raft: { theme: 'raft', skin: 'pop', back: 'tide', vfx: 'splash', music: 'rain', call: 'chime', forge: 'crane' },
  carpet: { theme: 'carpet', skin: 'prism', back: 'cosmos', vfx: 'nova', music: 'orbital', call: 'diva', forge: 'meteor' },
  ink: { theme: 'ink', skin: 'ink', back: 'ink', vfx: 'ink', music: 'ink', call: 'chime', forge: 'letterpress' },
} as const satisfies Record<string, Pack>;
export type PackId = keyof typeof PACKS;
export const PACK_IDS = Object.keys(PACKS) as readonly PackId[];

export const SLOT_COUNT = 4;
/** What the four slots hold before anybody has touched them. All of it is free, so every slot works on day one. */
const PLAIN: Design = { ...PACKS.solar, world: 'plain', piles: 'pair', shout: 'mix' };
export const STARTERS: readonly Design[] = [
  PLAIN,
  { ...PLAIN, theme: 'neon', skin: 'noir', back: 'orbit' },
  { ...PLAIN, theme: 'club', skin: 'bloc', back: 'lattice' },
  { ...PLAIN, theme: 'frost', back: 'tide' },
];

/** Unknown layers fall back one by one, so a mix from a newer version keeps everything this one knows. */
export function cleanDesign(raw: unknown, plain: Design): Design {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<Layer, unknown>>;
  return Object.fromEntries(LAYERS.map((l) => [l, (CHOICES[l] as readonly unknown[]).includes(r[l]) ? r[l] : plain[l]])) as unknown as Design;
}

/** `old` is the single look from before there were slots: it becomes slot 1. */
export function cleanDesigns(raw: unknown, old?: unknown): Design[] {
  const saved = Array.isArray(raw) ? raw : [old];
  return STARTERS.map((plain, i) => cleanDesign(saved[i], plain));
}

/** What would look or sound different. A layer that `to` does not speak of stays as it is. */
export const changes = (from: Design, to: Partial<Design>): Layer[] => LAYERS.filter((l) => to[l] !== undefined && from[l] !== to[l]);
/** The pack a mix is identical to, if any. */
export const packOf = (d: Design): PackId | null => PACK_IDS.find((id) => !changes(d, PACKS[id]).length) ?? null;

/** What still has to be earned or bought before all of a mix can be worn. */
export const missing = (d: Partial<Design>, w: Wallet): Gate[] =>
  LAYERS.flatMap((l) => {
    const id = d[l];
    const gate = id && gateOf(l, id);
    return gate && !isOpen(gate, w) ? [gate] : [];
  });

/** The mix with a free stand-in for every layer that is locked. The choice itself stays saved. */
export const wearable = (d: Design, w: Wallet): Design =>
  Object.fromEntries(LAYERS.map((l) => [l, isOpen(gateOf(l, d[l]), w) ? d[l] : PLAIN[l]])) as unknown as Design;
