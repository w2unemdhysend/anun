import type { BufferGeometry, Texture } from 'three';
import type { BiomeId, Place } from '../world/plan';
import type { Fine } from '../stage/pieces';
import type { Building } from './scenery';
import type { Slices } from './slices';
import type { Store } from './store';
import type { Grade } from './tiers';

/**
 * Who else puts something into a place. Each line belongs to whoever wrote it.
 * A builder adds its meshes with `ctx.add` and stops with `yield` every few milliseconds. They run one after the other, before the old kit.
 */
export type Builder = (ctx: Building) => Slices;
export const BUILDERS: Builder[] = [];
/** The same for what a place can do without at first: whatever is seen only from far away. It is built when nothing else is to be done, and comes in dot by dot (`ctx.come`). Nothing of it may throw a shadow. */
export const LATER: Builder[] = [];

/** What has to be here before a place of these lands is built. It is waited for behind the loading screen, and may never fail. */
export type Loader = (o: { lands: readonly BiomeId[]; place: Place | undefined; grade: Grade; store: Store; /** Does a long piece of work beside the game. */ beside: <T>(work: Slices<T>) => Promise<T> }) => Promise<unknown>;
export const LOADERS: Loader[] = [];

/**
 * Sculpted shapes for the parts that name one (PartSpec.kit), from fine to coarse, one to three of them. null: not here, so the part makes its own.
 * Their corners may carry aMat, aOcc and uv as KITS has them; `maps` gives the pictures baked for one of them, as the stage with this store has them.
 */
export const SHAPES: { lods(kit: string, fine: Fine, land: BiomeId): readonly BufferGeometry[] | null; maps(kit: string, store: Store): { n: Texture; o: Texture } | null } = { lods: () => null, maps: () => null };
