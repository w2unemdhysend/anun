import { BUILDERS, LOADERS, SHAPES } from '../rendering/builders';
import { BASE } from '../rendering/store';
import { PARTS, type PartSpec } from '../stage/parts';
import { BiomeRegistry } from '../world/biomes/registry';
import type { Stones } from '../stage/build';
import type { Texture } from 'three';
import { Models } from './models';
import lists from './kitSheets.json';
import { furnished, type Kit, type Piece } from './plan';

/**
 * Sets up what art/plan.ts has decided: every carved thing gets its shape from art/models.ts and is put among the parts of the place, where
 * rendering/kit.ts draws all of one kind at once. This file hangs itself into the stage and is only loaded for that.
 */
const NONE = [0, 0, 0, 0] as const;
const models = new Models();
/** On which sheet the chisel marks of each thing are, see scripts/vatra/kits_pack.py: halls have one, all other lands share the second. */
const SHEETS = ['kits', 'lands'] as const;
const sheetOf: Readonly<Partial<Record<string, number>>> = lists;
interface Sheet {
  n: Texture;
  o: Texture;
}
/** Each of them once on each of the stages that are there. */
const sheets = new WeakMap<object, Map<string, Promise<Sheet | null>>>();
/** What stands where nobody goes, see `beyond` in stage/build.ts. */
const FAR: readonly Kit[] = ['gable', 'gable-broken', 'tower'];

export function setUp(out: Stones, list: readonly Piece[]): void {
  for (const q of list) {
    out.zone = q.zone;
    const foot = q.foot ?? q.y;
    // Chance of its own for whatever the shader wants to vary.
    const own = Math.abs(Math.sin(q.x * 12.9898 + q.z * 78.233) * 43758.5453) % 1;
    out.put(`k-${q.kit}`, q.x, q.y, q.z, q.turn, [q.cell ?? 0, foot, own, 0], NONE, q.sx ?? 1, q.sy ?? 1, q.sz ?? 1, q.slant ?? 0);
  }
}

LOADERS.push(async ({ grade, store, place, lands }) => {
  const all = Object.values(PARTS).flatMap((q) => ('kit' in q && q.kit ? [q.kit] : []));
  // Only what will really stand there.
  const own = place && new Set([...(place.pieces ?? []), ...furnished(place)].flatMap((q) => (PARTS[`k-${q.kit}`] as PartSpec).kit ?? []));
  if (own && lands.some((l) => BiomeRegistry[l].open)) for (const k of FAR) own.add(`k-${k}`);
  const names = own ? [...own] : all;
  const here = new Map<number, Sheet>();
  const picture = async (n: number): Promise<void> => {
    let mine = sheets.get(store);
    if (!mine) sheets.set(store, (mine = new Map()));
    const tail = grade.shadow > 2048 ? '' : '-s';
    const name = SHEETS[n]!;
    let job = mine.get(name);
    if (!job) {
      job = Promise.all([store.picture(`${BASE}assets/vatra/models/${name}-n${tail}.webp`, false), store.picture(`${BASE}assets/vatra/models/${name}-o${tail}.webp`, false)]).then(([a, b]) => ({ n: a, o: b }), () => null);
      mine.set(name, job);
    }
    const got = await job;
    if (got) here.set(n, got);
  };
  const need = new Set(names.map((k) => sheetOf[k.slice(2)] ?? 0));
  await Promise.all([models.load(names), ...(grade.fine < 2 ? [] : [...need].map(picture))]);
  SHAPES.lods = (kit, _fine, land) => models.lods(kit, land);
  SHAPES.maps = (kit) => here.get(sheetOf[kit.slice(2)] ?? -1) ?? null;
});

BUILDERS.push(function* carved(ctx) {
  setUp(ctx.stones, ctx.place.pieces ?? []);
  yield;
  setUp(ctx.stones, furnished(ctx.place));
  // The old ones of the same purpose.
  ctx.instead('sconce', 'pier', 'column', 'bow', 'obelisk', 'boiler');
  yield;
});
