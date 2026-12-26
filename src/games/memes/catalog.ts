import { LIBRARY, type Famous } from './library';

/**
 * Every template that comes with the game, by pack: famous memes and GIFs. Here is only what the rules have to know,
 * the pictures themselves are fetched by ./art when one is needed.
 */
export const PACKS: Readonly<Record<PackId, readonly Famous[]>> = LIBRARY;
export type PackId = keyof typeof LIBRARY;
export const PACK_IDS = Object.keys(LIBRARY) as readonly PackId[];

export type Template = Famous & { pack: PackId };
export const ALL_TEMPLATES: readonly Template[] = PACK_IDS.flatMap((pack) => PACKS[pack].map((t) => ({ ...t, pack })));
export const TEMPLATES: Readonly<Record<string, Template>> = Object.fromEntries(ALL_TEMPLATES.map((t) => [t.id, t]));
