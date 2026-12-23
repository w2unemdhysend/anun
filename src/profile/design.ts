import { BACKS, SKINS, THEMES, type BackId, type SkinId, type ThemeId } from '../scene/palette';
import { gateOf, isOpen, type Gate, type Wallet } from './cosmetics';

/** MyDesign: six layers a player mixes, four saved mixes, and six ready-made ones. Pure data, nothing here draws or sounds. */

export const VFX_STYLES = ['shockwave', 'spotlight', 'fireworks', 'sparks', 'ribbons', 'vortex'] as const;
export type VfxId = (typeof VFX_STYLES)[number];
export const TUNES = ['solar', 'sakura', 'arcade', 'tavern', 'orbital', 'rain'] as const;
export type TuneId = (typeof TUNES)[number];
export const CALLS = ['hype', 'fanfare', 'chip', 'drop', 'chime', 'horn'] as const;
export type CallId = (typeof CALLS)[number];

export interface Design {
  theme: ThemeId;
  skin: SkinId;
  back: BackId;
  vfx: VfxId;
  music: TuneId;
  call: CallId;
}
export type Layer = keyof Design;

/** Every layer with everything it offers, in the order it is listed on screen. */
export const CHOICES: { readonly [L in Layer]: readonly Design[L][] } = {
  theme: THEMES,
  skin: SKINS,
  back: BACKS,
  vfx: VFX_STYLES,
  music: TUNES,
  call: CALLS,
};
export const LAYERS = Object.keys(CHOICES) as readonly Layer[];

export const PACKS = {
  solar: { theme: 'arena', skin: 'prism', back: 'ember', vfx: 'shockwave', music: 'solar', call: 'fanfare' },
  sakura: { theme: 'sakura', skin: 'manga', back: 'manga', vfx: 'fireworks', music: 'sakura', call: 'hype' },
  arcade: { theme: 'arcade', skin: 'pixel', back: 'pixel', vfx: 'vortex', music: 'arcade', call: 'chip' },
  tavern: { theme: 'tavern', skin: 'tarot', back: 'tarot', vfx: 'sparks', music: 'tavern', call: 'horn' },
  orbital: { theme: 'orbital', skin: 'hud', back: 'hud', vfx: 'spotlight', music: 'orbital', call: 'drop' },
  rain: { theme: 'rain', skin: 'bloc', back: 'tide', vfx: 'ribbons', music: 'rain', call: 'chime' },
} as const satisfies Record<string, Design>;
export type PackId = keyof typeof PACKS;
export const PACK_IDS = Object.keys(PACKS) as readonly PackId[];

export const SLOT_COUNT = 4;
/** What the four slots hold before anybody has touched them. All of it is free, so every slot works on day one. */
export const STARTERS: readonly Design[] = [
  PACKS.solar,
  { ...PACKS.solar, theme: 'neon', skin: 'noir', back: 'orbit' },
  { ...PACKS.solar, theme: 'club', skin: 'bloc', back: 'lattice' },
  { ...PACKS.solar, theme: 'frost', back: 'tide' },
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

export const changes = (from: Design, to: Design): Layer[] => LAYERS.filter((l) => from[l] !== to[l]);
/** The pack a mix is identical to, if any. */
export const packOf = (d: Design): PackId | null => PACK_IDS.find((id) => !changes(d, PACKS[id]).length) ?? null;

/** What still has to be earned or bought before all of a mix can be worn. */
export const missing = (d: Design, w: Wallet): Gate[] =>
  LAYERS.flatMap((l) => {
    const gate = gateOf(l, d[l]);
    return gate && !isOpen(gate, w) ? [gate] : [];
  });

/** The mix with a free stand-in for every layer that is locked. The choice itself stays saved. */
export const wearable = (d: Design, w: Wallet): Design =>
  Object.fromEntries(LAYERS.map((l) => [l, isOpen(gateOf(l, d[l]), w) ? d[l] : PACKS.solar[l]])) as unknown as Design;
