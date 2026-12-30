import { FrontSide, Mesh, Vector3, Vector4 } from 'three';
import { BUILDERS } from '../../rendering/builders';
import type { Building } from '../../rendering/scenery';
import type { Slices } from '../../rendering/slices';
import { GRADES } from '../../rendering/tiers';
import type { Uniforms } from '../../rendering/shared';
import type { Place } from '../../world/plan';
import { BiomeRegistry } from '../../world/biomes/registry';
import { reliefOf } from '../../world/reliefCraft';
import type { Slot } from '../looks';
import { SOLID_ROCK } from '../glsl-relief';
import { pits } from './crags';
import { gates } from './gates';
import { ground } from './ground';
import { CRAFT } from './lands';
import { outside } from './beyond';
import { Masses } from './mass';
import { paving } from './paving';
import { ruins } from './ruins';
import { scree } from './scree';
import { craftOf, type Fineness, type Yard } from './site';
import { ledges, stairs } from './steps';
import { vaults } from './vault';
import { walls } from './walls';

const TIERS = [GRADES.lite, GRADES.low, GRADES.balanced, GRADES.high, GRADES.ultra];

/** The shape of everything, without a picture on it. */
export function* cut(p: Place, fine: Fineness): Slices<Masses> {
  const y: Yard = { p, r: reliefOf(p), masses: new Masses(), fine, craft: craftOf(p) };
  yield* ground(y);
  if (fine > 1) yield* paving(y);
  yield* scree(y);
  yield* walls(y);
  yield* pits(y, 5000);
  yield* ledges(y, 9000);
  yield* stairs(y);
  yield* vaults(y, 13000);
  yield* outside(y);
  yield* ruins(y, 17000);
  yield* gates(y, 19000);
  return y.masses;
}

/** The ground, the walls and the rock of a place, cut from the same numbers the rules read. */
export function* relief(ctx: Building): Slices {
  const p = ctx.place;
  const masses = yield* cut(p, Math.max(0, TIERS.indexOf(ctx.grade)) as Fineness);
  const paint = ([0, 1] as const).map((zone) => (zone && !p.from ? null : material(ctx, zone, false)));
  const upper = ([0, 1] as const).map((zone) => (zone && !p.from ? null : material(ctx, zone, true)));
  const list: { mesh: Mesh; x: number; z: number; r: number; high: boolean }[] = [];
  for (const m of masses.joined()) {
    const g = ctx.own(m.geometry());
    const mesh = new Mesh(g, (m.high ? upper : paint)[m.zone]!);
    ctx.add(mesh, { casts: true, culled: true });
    const s = g.boundingSphere!;
    list.push({ mesh, x: s.center.x, z: s.center.z, r: s.radius, high: m.high });
    yield;
  }
  const { uniforms, grade } = ctx;
  let at = { x: 0, z: 0 };
  const sort = (): void => {
    const up = (uniforms.uCutawayAlpha!.value as number) > 0.004;
    for (const q of list) q.mesh.visible = (!q.high || up) && Math.hypot(q.x - at.x, q.z - at.z) < grade.far + q.r + 4;
  };
  ctx.near((x, z) => {
    at = { x, z };
    sort();
  });
  let was = -1;
  ctx.each(() => {
    const now = uniforms.uCutawayAlpha!.value as number;
    if (now > 0.004 !== was > 0.004) sort();
    was = now;
  });
  ctx.instead('floor', 'deck', 'stair', 'wall', 'plate', 'ledge', 'curb', 'panel', 'parapet', 'brink', 'skirt', 'bank', 'cave', 'vault', 'lid', 'lintel', 'arch', 'pier');
}

function material(ctx: Building, zone: 0 | 1, high: boolean) {
  const land = ctx.land(zone);
  const look = ctx.look(zone);
  const craft = CRAFT[land];
  const rough = ctx.grade.detail > 1;
  const uniforms: Uniforms = {};
  const skin = (name: string, slot: Slot): void => {
    const got = ctx.maps(slot, zone);
    uniforms[`u${name}C`] = { value: got?.maps?.uC ?? null };
    if (rough) uniforms[`u${name}N`] = { value: got?.maps?.uN ?? null };
    uniforms[`u${name}K`] = { value: new Vector3(...(got?.skin.tint ?? [1, 1, 1])) };
    uniforms[`u${name}S`] = { value: 1 / (got?.skin.metres ?? 4) };
  };
  skin('Built', rough ? 'dressed' : 'wall');
  skin('Rock', 'rock');
  skin('Earth', 'earth');
  if (!rough) skin('Paved', 'floor');
  uniforms.uMoss = { value: new Vector3(...craft.moss) };
  uniforms.uCover = { value: new Vector4(...look.cover.hue, look.cover.much) };
  // Lava lights the faces of its pit. The pictures of weak machines have no room for it.
  const glows = rough && !high && BiomeRegistry[land].pit === 'lava';
  return ctx.lit(SOLID_ROCK, uniforms, [high ? 'UPPER' : 'HOLLOW', ...(glows ? ['MAGMA'] : []), ...(BiomeRegistry[land].pit !== 'lava' ? ['GRASSY'] : []), ...(look.cover.much > 0 ? ['COVER'] : [])], { side: FrontSide });
}

BUILDERS.push(relief);
