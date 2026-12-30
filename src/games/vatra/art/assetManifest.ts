import type { BiomeId } from '../world/plan';
import { LOOKS, type Drawn, type Slot } from '../stage/looks';
import type { Family, ScanId } from './scanList';

/**
 * What pictures and models there are, and what they are good for. Nothing here fetches anything.
 *
 *   public/textures/vatra/<set>/<kind>.webp            a surface that repeats, for whoever names it: stage/looks.ts, KITS, RELIEF
 *   public/textures/vatra/<land>/<slot>-<kind>.webp    a picture for one slot of one land. Goes before the set, see stage/pictures.ts
 *   public/textures/vatra/models/<family>-<kind>.webp  one sheet for a whole family of scanned things
 *   public/textures/vatra/sky/<name>.webp              clouds
 *   public/assets/vatra/models/<id>.glb                a scanned thing, nodes lod0 to lod2, see art/scans.ts
 *
 * To put your own picture in the place of one of ours, lay a .png or .jpg with the same name beside it: it goes before the .webp.
 * How ours were made: scripts/vatra/fetch*.py. Where they are from: public/textures/vatra/CREDITS.txt.
 */
export type Kind = 'albedo' | 'normal' | 'roughness' | 'ao' | 'height' | 'metallic' | 'emissive' | 'orm';
export const KINDS: readonly Kind[] = ['albedo', 'normal', 'roughness', 'ao', 'height', 'metallic', 'emissive', 'orm'];
/** Colours are sRGB, everything else is a number and may not be bent by the card. */
export const spaceOf = (kind: Kind): 'srgb' | 'linear' => (kind === 'albedo' || kind === 'emissive' ? 'srgb' : 'linear');
/** From the tier with this much detail on (rendering/tiers.ts) it is fetched. Weak ones know only colours and what glows. */
export const DETAIL: Readonly<Record<Kind, number>> = { albedo: 0, emissive: 0, normal: 2, roughness: 2, ao: 2, height: 2, metallic: 2, orm: 2 };

/** own: made for this game. cc0: given away by its maker, see CREDITS.txt. */
export type Licence = 'own' | 'cc0';
export interface PictureSet {
  licence: Licence;
  /** How wide its picture is in life, in metres. Lands may lay it wider. */
  metres: number;
  /** From the bottom of its joints to the top, in metres: for parallax. */
  deep: number;
  /** Ground and rock without order: it may be laid turned and mixed, so that nobody sees it repeat. */
  wild?: true;
  kinds: readonly Kind[];
  /** Taken when this one is not there. */
  instead?: string;
}
const FLAT: readonly Kind[] = ['albedo', 'normal', 'roughness', 'ao'];
const FULL: readonly Kind[] = [...FLAT, 'height'];
const own = (metres: number, deep: number, instead?: string, more: readonly Kind[] = []): PictureSet => ({ licence: 'own', metres, deep, kinds: [...FLAT, ...more], ...(instead ? { instead } : {}) });
const scan = (metres: number, deep: number, instead?: string, more: readonly Kind[] = []): PictureSet => ({ licence: 'cc0', metres, deep, kinds: [...FULL, ...more], ...(instead ? { instead } : {}) });
const wild = (metres: number, deep: number, instead?: string): PictureSet => ({ ...scan(metres, deep, instead), wild: true });

export const SETS = {
  /* ---- made for this game */
  'slate-wall': own(4, 0.05), 'slate-floor': own(4, 0.04, 'slate-wall'), 'trim-slate': own(2, 0.02, 'slate-wall', ['height']),
  'basalt-wall': own(4, 0.05), 'basalt-floor': own(4, 0.04, 'basalt-wall'), 'trim-basalt': own(2, 0.02, 'basalt-wall', ['height']),
  'obsidian-wall': own(4, 0.05), 'obsidian-floor': own(4, 0.03, 'obsidian-wall'), 'trim-obsidian': own(2, 0.02, 'obsidian-wall'),
  relief: own(4, 0.06, 'slate-wall'), 'old-gold': own(1, 0.01, undefined, ['metallic']), lava: own(4, 0.1, undefined, ['emissive']), ice: own(4, 0.05), 'deep-ice': own(5, 0.05, 'ice', ['height']),
  decals: { ...own(8, 0), kinds: ['albedo'] },
  /** What figures wear. Their colours are baked into the figures; this is for things that lie and hang around. */
  steel: own(1, 0.005, 'old-gold', ['metallic']), leather: own(1, 0.005), cloth: own(0.5, 0.003), bone: own(0.6, 0.01),
  /* ---- walls */
  'blocks-moss': scan(2, 0.05, 'fieldstone'), fieldstone: scan(2, 0.07, 'blocks-moss'), rubble: scan(2.5, 0.08, 'fieldstone'), ashlar: scan(2, 0.03, 'sandstone'), sandstone: scan(3, 0.06, 'ashlar'), redstone: scan(2, 0.07, 'sandstone'),
  'iron-plates': scan(2, 0.02, 'iron-rust', ['metallic']), 'iron-rust': scan(2, 0.02, 'iron-plates', ['metallic']),
  'plaster-brick': scan(1.85, 0.03, 'plaster-damp'), 'plaster-damp': scan(1.8, 0.01, 'plaster-brick'), 'roof-clay': scan(4, 0.08, 'shingles'), shingles: scan(3, 0.03, 'roof-clay'), 'old-planks': scan(2, 0.02), 'dark-marble': scan(1.5, 0),
  /* ---- ground */
  needles: wild(1.5, 0.05, 'jungle-litter'), 'jungle-litter': wild(2.3, 0.05, 'needles'), 'amber-leaves': wild(2, 0.05, 'jungle-litter'), 'black-sand': wild(2.2, 0.05, 'gravel'), 'dune-sand': wild(2, 0.05, 'black-sand'), snow: wild(2, 0.08), gravel: wild(2, 0.07), 'cave-earth': wild(1.3, 0.06, 'gravel'),
  cobbles: scan(2.4, 0.06, 'flagstones'), flagstones: scan(1.8, 0.05, 'temple-floor'), 'temple-floor': scan(2, 0.05, 'flagstones'), 'iron-floor': scan(2, 0.015, 'iron-plates'),
  /* ---- rock and bark */
  'worn-stone': wild(2.7, 0.06), 'moss-rock': wild(2.7, 0.1, 'worn-stone'), 'basalt-cliff': wild(2, 0.12, 'cave-rock'), 'cave-rock': wild(1.8, 0.14, 'basalt-cliff'), 'layered-rock': wild(1.8, 0.14, 'worn-stone'),
  'bark-pine': scan(2, 0.06, 'bark-grey'), 'bark-moss': scan(1, 0.05, 'bark-grey'), 'bark-grey': scan(2.1, 0.05, 'bark-moss'),
} as const satisfies Record<string, PictureSet>;
export type SetId = keyof typeof SETS;

/** Clouds. sun: where it stands in the picture, 0 to 1 once around, and how high, in degrees: turn the picture so that it meets the sun of the land. */
export interface Sky {
  sun: { at: number; up: number };
  lands: readonly BiomeId[];
}
export const SKIES = {
  storm: { sun: { at: 0.611, up: 54.5 }, lands: ['coast'] },
  dusk: { sun: { at: 0.655, up: 3.5 }, lands: ['canals', 'ashwood'] },
  low: { sun: { at: 0.614, up: 19 }, lands: ['citadel', 'dunes'] },
  pale: { sun: { at: 0.618, up: 3.7 }, lands: ['glacier', 'jungle'] },
  veil: { sun: { at: 0.62, up: 23.7 }, lands: ['pinewood'] },
} as const satisfies Record<string, Sky>;
export type SkyId = keyof typeof SKIES;
/** light = value * value * SKY_TOP, 1 is the middle of the sky. The picture goes from the zenith down to SKY_LOW degrees. */
export const SKY_TOP = 6;
export const SKY_LOW = -11.25;

/** grey: how light the middle of its stone is, linear. A land gives it its colour. Without it, it keeps its own. */
export const FAMILIES: Readonly<Record<Family, { licence: Licence; kinds: readonly Kind[]; grey?: number }>> = {
  cliffs: { licence: 'cc0', kinds: ['albedo', 'normal', 'orm'], grey: 0.2 },
  rocks: { licence: 'cc0', kinds: ['albedo', 'normal', 'orm'], grey: 0.2 },
  statues: { licence: 'cc0', kinds: ['albedo', 'normal', 'orm'], grey: 0.3 },
  wood: { licence: 'cc0', kinds: ['albedo', 'normal', 'orm'] },
  things: { licence: 'cc0', kinds: ['albedo', 'normal', 'orm'] },
};

const HOME = 'textures/vatra/';
/** What somebody lays there by hand goes before what came with the game. */
const ENDS = ['png', 'jpg', 'webp'] as const;
/** Their names are known when the game is built, and nothing but the names: so nobody asks for a file that is not there. */
const HERE: ReadonlySet<string> = new Set(Object.keys(import.meta.glob(['/public/textures/vatra/**/*.{webp,png,jpg}', '/public/assets/vatra/models/*.glb'])).map((f) => f.slice('/public/'.length)));
const isHere = (path: string): boolean => HERE.has(path);
const isSet = (name: string): name is SetId => Object.hasOwn(SETS, name);

export type Files = Partial<Record<Kind, string>>;
/** The files `<start><kind>.<end>` that are there and that a tier with this much detail wants, as paths in public/textures/vatra/. */
function look(start: string, kinds: readonly Kind[], detail: number, here: (path: string) => boolean): Files | null {
  const out: Files = {};
  for (const kind of kinds) {
    if (DETAIL[kind] > detail) continue;
    const end = ENDS.find((e) => here(`${HOME}${start}${kind}.${e}`));
    if (end) out[kind] = `${start}${kind}.${end}`;
  }
  return out.albedo ? out : null;
}
/** The files of a set, or of the one that takes its place. Every folder is looked through for every kind: a height somebody adds by hand is taken. null: there is nothing. */
export function kindsIn(name: string, detail = 2, here = isHere): Files | null {
  for (let q: string | undefined = name, n = 0; q && n < 4; q = isSet(q) ? (SETS[q] as PictureSet).instead : undefined, n++) {
    const got = look(`${q}/`, KINDS, detail, here);
    if (got) return got;
  }
  return null;
}
/** What a slot of a land gets: its own picture, the set that looks.ts names, or how to draw it. null: the shader has to do without. */
export function kindsOfSlot(land: BiomeId, slot: Slot, detail = 2, here = isHere): Files | Drawn | null {
  const skin = LOOKS[land].skins[slot];
  const mine = look(`${land}/${slot}-`, KINDS, detail, here);
  if (mine || !skin) return mine;
  if (typeof skin.set !== 'string') return skin.set;
  return (skin.set ? kindsIn(skin.set, detail, here) : null) ?? skin.plain ?? null;
}
/** One sheet for all models of a family. */
export const sheetOf = (family: Family, detail = 2, here = isHere): Files | null => look(`models/${family}-`, FAMILIES[family].kinds, detail, here);
export const skyOf = (name: SkyId, here = isHere): string | null => {
  const end = ENDS.find((e) => here(`${HOME}sky/${name}.${e}`));
  return end ? `sky/${name}.${end}` : null;
};
export const skyFor = (land: BiomeId): SkyId | null => (Object.keys(SKIES) as SkyId[]).find((k) => (SKIES[k].lands as readonly BiomeId[]).includes(land)) ?? null;
export const modelHere = (id: ScanId, here = isHere): boolean => here(`assets/vatra/models/${id}.glb`);
