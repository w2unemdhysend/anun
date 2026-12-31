import { BUILDERS, LOADERS, SHAPES } from '../rendering/builders';
import { BASE } from '../rendering/store';
import { PARTS, type PartSpec } from '../stage/parts';
import { BiomeRegistry } from '../world/biomes/registry';
import { EACH, type Stones } from '../stage/build';
import { FRONT_DOORS, FRONT_WINDOWS, WINDOW } from '../stage/sheetPlan';
import { hangLight, LEAN, loftOf, type Glass } from '../rendering/skylightParallax';
import { floorAt } from '../world/ground';
import type { Place } from '../world/plan';
import type { Texture } from 'three';
import { Models } from './models';
import lists from './kitSheets.json';
import { furnished, type Kit, type Piece } from './plan';
import { rigged } from '../stage/rigging';

/**
 * Sets up what art/plan.ts has decided: every carved thing gets its shape from art/models.ts and is put among the parts of the place, where
 * rendering/kit.ts draws all of one kind at once. This file hangs itself into the stage and is only loaded for that.
 */
const NONE = [0, 0, 0, 0] as const;
const models = new Models();
/** On which sheet the chisel marks of each thing are, see scripts/vatra/kits_pack.py: halls have one, all other lands share the second, and the third is for what makes high halls look built. */
const SHEETS = ['kits', 'lands', 'works'] as const;
const sheetOf: Readonly<Partial<Record<string, number>>> = lists;
interface Sheet {
  n: Texture;
  o: Texture;
}
/** Each of them once on each of the stages that are there. */
const sheets = new WeakMap<object, Map<string, Promise<Sheet | null>>>();
/** Those that have come. Two stages may load at the same time, and none may draw with what belongs to the other one. */
const come = new WeakMap<object, Map<number, Sheet>>();
/** What stands where nobody goes, see `beyond` in stage/build.ts. */
const FAR: readonly Kit[] = ['gable', 'gable-broken', 'tower'];

/** `dark`: windows with nothing but the night behind them. */
export function setUp(out: Stones, list: readonly Piece[], dark?: ReadonlySet<Piece>): void {
  for (const q of list) {
    out.zone = q.zone;
    const foot = q.foot ?? q.y;
    // Chance of its own for whatever the shader wants to vary.
    const own = Math.abs(Math.sin(q.x * 12.9898 + q.z * 78.233) * 43758.5453) % 1;
    out.put(`k-${q.kit}`, q.x, q.y, q.z, q.turn, [q.cell ?? 0, foot, own, q.up === 2 || dark?.has(q) ? 1 : 0], NONE, q.sx ?? 1, q.sy ?? 1, q.sz ?? 1, q.slant ?? 0);
  }
}

/** The light that comes through each of the eight windows, as scripts measure it in the picture (glass/emissive.webp). */
const HUES: readonly (readonly [number, number, number])[] = [[1, 0.24, 0.05], [1, 0.15, 0.03], [1, 0.76, 0.64], [1, 0.64, 0.23], [1, 0.45, 0.11], [1, 0.75, 0.48], [1, 0.15, 0.03], [1, 0.3, 0.05]];
/** More beams than that in one hall are only haze. */
const BEAMS = 8;
/** High windows on the side the light comes from glow and throw it on the floor, all others are dark. */
export function panes(p: Place): { dark: Set<Piece>; glasses: Glass[] } {
  const dark = new Set<Piece>();
  const rooms = new Map<string, Glass[]>();
  for (const q of p.pieces ?? []) {
    if (q.kit !== 'glass' || !q.up) continue;
    const [nx, nz] = [Math.sin(q.turn), Math.cos(q.turn)];
    if (nx * LEAN.x + nz * LEAN.z < 0.05) {
      dark.add(q);
      continue;
    }
    const [wide, high] = [WINDOW.wide * (q.sx ?? 1), WINDOW.high * (q.sy ?? 1)];
    const below = floorAt(p, q.x + nx * 2, q.z + nz * 2);
    const beam = loftOf(q.zone ? p.from! : p.biome).beam;
    const most = Math.max(...beam);
    const hue = HUES[q.cell ?? 0]!.map((c, i) => c * (0.45 + (0.55 * beam[i]!) / most) * 1.15) as [number, number, number];
    const wall = `${p.bays.find((b) => b.room >= 0 && Math.hypot(b.x - q.x, b.z - q.z) < 9)?.room ?? -1}`;
    const g: Glass = { x: q.x, y: q.y + high / 2, z: q.z, nx, nz, wide, high, hue, power: 1, zone: q.zone, floor: Number.isFinite(below) ? below : (q.foot ?? q.y - 4) };
    // Over a gallery there is no floor for it to fall on.
    if (g.y - g.floor < 3) continue;
    const list = rooms.get(wall);
    if (list) list.push(g);
    else rooms.set(wall, [g]);
  }
  return { dark, glasses: [...rooms.values()].flatMap((l) => l.filter((_, i) => i % Math.ceil(l.length / BEAMS) === 0)) };
}

/** What people have built onto their houses: balconies under the upper windows, and a lantern beside a door. */
export function town(p: Place, out: Stones): void {
  for (const zone of [0, 1] as const) {
    const land = zone ? p.from : p.biome;
    if (!land || BiomeRegistry[land].kin !== 'city') continue;
    out.zone = zone;
    const f = out.zones[zone].front;
    for (let o = 0; o < f.length; o += EACH) {
      const [shape, high, x, y, z, turn] = [f[o + 19]!, f[o + 5]!, f[o + 12]!, f[o + 13]!, f[o + 14]!, Math.atan2(f[o + 8]!, f[o + 10]!)];
      // Where somebody climbs the wall is free.
      const near = (q: { x: number; z: number }): boolean => Math.hypot(q.x - x, q.z - z) < 5;
      if (high < 0.85 || p.cues.some(near) || p.lifts.some(near)) continue;
      const luck = (n: number): number => Math.abs(Math.sin(x * 12.9898 + z * 78.233 + n * 3.7) * 43758.5453) % 1;
      const put = (kit: Kit, a: number, up: number): void => out.put(`k-${kit}`, x + Math.cos(turn) * a, y + up, z - Math.sin(turn) * a, turn, [0, y, luck(5), 0], NONE);
      const over = (FRONT_WINDOWS[shape] ?? []).filter((w) => w[2] > 3);
      if (over.length === 1 && luck(1) < 0.55) put('balcony', (over[0]![0] + over[0]![1]) / 2, over[0]![2] * high - 0.03);
      const door = FRONT_DOORS[shape]?.[0];
      if (door && shape !== 4 && luck(2) < 0.6) put('lantern', door[1] + 0.42, 2.3);
    }
  }
}

SHAPES.lods = (kit, _fine, land) => models.lods(kit, land);
SHAPES.maps = (kit, store) => come.get(store)?.get(sheetOf[kit.slice(2)] ?? -1) ?? null;
LOADERS.push(async ({ grade, store, place, lands }) => {
  const all = Object.values(PARTS).flatMap((q) => ('kit' in q && q.kit ? [q.kit] : []));
  // Only what will really stand there.
  const own = place && new Set([...(place.pieces ?? []), ...furnished(place), ...rigged(place)].flatMap((q) => (PARTS[`k-${q.kit}`] as PartSpec).kit ?? []));
  if (own && lands.some((l) => BiomeRegistry[l].open)) for (const k of FAR) own.add(`k-${k}`);
  if (own && lands.some((l) => BiomeRegistry[l].kin === 'city')) for (const k of ['balcony', 'lantern'] as const) own.add(`k-${k}`);
  const names = own ? [...own] : all;
  const here = come.get(store) ?? new Map<number, Sheet>();
  come.set(store, here);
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
});

BUILDERS.push(function* carved(ctx) {
  const { dark, glasses } = panes(ctx.place);
  setUp(ctx.stones, ctx.place.pieces ?? [], dark);
  yield;
  hangLight(ctx, glasses);
  town(ctx.place, ctx.stones);
  yield;
  setUp(ctx.stones, furnished(ctx.place));
  setUp(ctx.stones, rigged(ctx.place));
  // The old ones of the same purpose.
  ctx.instead('sconce', 'pier', 'column', 'bow', 'obelisk', 'boiler');
  yield;
});
