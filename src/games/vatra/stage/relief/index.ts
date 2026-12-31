import { FrontSide, Mesh, Vector3, Vector4 } from 'three';
import { BUILDERS, LATER } from '../../rendering/builders';
import type { Building } from '../../rendering/scenery';
import type { Slices } from '../../rendering/slices';
import { TIERS } from '../../../../perf/tiers';
import type { Uniforms } from '../../rendering/shared';
import type { Place } from '../../world/plan';
import { BiomeRegistry } from '../../world/biomes/registry';
import { laid, reliefOf } from '../../world/reliefCraft';
import type { Slot } from '../looks';
import { SOLID_ROCK } from '../glsl-relief';
import { kerbs } from './beds';
import { airyOf } from '../../world/afar';
import { afar } from './afar';
import { pits } from './crags';
import { plainOf } from './plain';
import { BAND, SLACK } from '../../world/lodStreaming';
import { gates } from './gates';
import { portals } from './portal';
import { ground } from './ground';
import { CRAFT } from './lands';
import { outside } from './beyond';
import { Masses, type Mass } from './mass';
import { paving } from './paving';
import { ruins } from './ruins';
import { scree } from './scree';
import { craftOf, type Fineness, type Yard } from './site';
import { ledges, stairs } from './steps';
import { vaults } from './vault';
import { walls } from './walls';

/** The shape of everything, without a picture on it. What lies behind a secret wall is there from the beginning: only a slab stands before it (secrets.ts). */
export function* cut(place: Place, fine: Fineness): Slices<Masses> {
  const p = laid(place);
  const y: Yard = { p, r: reliefOf(p), masses: new Masses(), fine, craft: craftOf(p) };
  yield* ground(y);
  if (fine > 1) yield* paving(y);
  yield* kerbs(y);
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
  const masses = yield* cut(p, TIERS.indexOf(ctx.grade.tier) as Fineness);
  const paint = ([0, 1] as const).map((zone) => (zone && !p.from ? null : material(ctx, zone, false)));
  const upper = ([0, 1] as const).map((zone) => (zone && !p.from ? null : material(ctx, zone, true)));
  const list: { mesh: Mesh; x: number; z: number; r: number; high: boolean; far: boolean }[] = [];
  const far: Mass[] = [];
  const all = masses.joined();
  masses.all.clear();
  for (const m of all) {
    const g = ctx.own(m.geometry());
    const mesh = new Mesh(g, (m.high ? upper : paint)[m.zone]!);
    ctx.add(mesh, { casts: true, culled: true });
    const s = g.boundingSphere!;
    const wide = fades(ctx, m.zone);
    list.push({ mesh, x: s.center.x, z: s.center.z, r: s.radius, high: m.high, far: wide });
    if (wide && !m.high) far.push(m);
    yield;
  }
  if (far.length) plains.set(ctx.stones, far);
  yield* portals(ctx, (zone, more) => material(ctx, zone, false, false, more));
  const { uniforms, grade, come } = ctx;
  let at = { x: 0, z: 0 };
  const sort = (): void => {
    const up = (uniforms.uCutawayAlpha!.value as number) > 0.004;
    for (const q of list) q.mesh.visible = (!q.high || up) && Math.hypot(q.x - at.x, q.z - at.z) < q.r + (q.far && come.value >= 1 && uniforms.uIso!.value < 0.5 ? Math.min(grade.far + 4, grade.lods[0] + SLACK) : grade.far + 4);
  };
  ctx.near((x, z) => {
    at = { x, z };
    sort();
  });
  const real = grade.lods[2] > 0 && airyOf(p) !== null;
  let was = '';
  ctx.each(() => {
    // How far there is real land: the painted one behind it begins there (stage/glsl-sky.ts).
    uniforms.uReal!.value = real && come.value > 0.5 ? grade.lods[2] : 0;
    const now = `${(uniforms.uCutawayAlpha!.value as number) > 0.004}${uniforms.uIso!.value < 0.5}${come.value >= 1}`;
    if (now !== was) sort();
    was = now;
  });
  ctx.instead('floor', 'deck', 'stair', 'wall', 'plate', 'ledge', 'curb', 'panel', 'parapet', 'brink', 'skirt', 'bank', 'cave', 'vault', 'lid', 'lintel', 'arch', 'pier');
}

/** Lands under the open sky are seen over their whole length: there the stone goes over into a plain shape of itself. */
const fades = (ctx: Building, zone: 0 | 1): boolean => ctx.grade.lods[2] > 0 && BiomeRegistry[ctx.land(zone)].open;
/** The full shapes, kept until the plain ones have been made of them. */
const plains = new WeakMap<object, Mass[]>();

/** All stone of the place as it is seen from far away. */
export function* plain(ctx: Building): Slices {
  const from = plains.get(ctx.stones);
  plains.delete(ctx.stones);
  if (!from) return;
  const paint = ([0, 1] as const).map((zone) => (from.some((m) => m.zone === zone) ? material(ctx, zone, false, true) : null));
  const list: { mesh: Mesh; x: number; z: number; r: number }[] = [];
  for (const m of yield* plainOf(from)) {
    const g = ctx.own(m.geometry());
    const mesh = new Mesh(g, paint[m.zone]!);
    ctx.add(mesh, { culled: true });
    const s = g.boundingSphere!;
    list.push({ mesh, x: s.center.x, z: s.center.z, r: s.radius });
    yield;
  }
  const { uniforms, grade } = ctx;
  let at = { x: 0, z: 0 };
  ctx.near((x, z) => (at = { x, z }));
  ctx.each(() => {
    // From above nobody sees that far.
    const on = uniforms.uIso!.value < 0.99;
    for (const q of list) q.mesh.visible = on && Math.hypot(q.x - at.x, q.z - at.z) + q.r > grade.lods[0] - BAND - SLACK;
  });
}

/** `drifts`: the numbers of a mesh whose stones move, each on its own way (portal.ts). */
function material(ctx: Building, zone: 0 | 1, high: boolean, plain = false, drifts: Uniforms | null = null) {
  const land = ctx.land(zone);
  const look = ctx.look(zone);
  const craft = CRAFT[land];
  const rough = !plain && ctx.grade.detail > 1;
  const uniforms: Uniforms = { ...drifts };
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
  const wide = !high && fades(ctx, zone);
  if (wide) {
    uniforms.uNear = { value: 0 };
    uniforms.uCome = ctx.come;
    const { grade } = ctx;
    ctx.each(() => (uniforms.uNear!.value = grade.lods[0] - BAND));
  }
  // Over halls that lie beside this land its mountains go on.
  const outer = high && !!ctx.place.from && BiomeRegistry[land].open && !BiomeRegistry[ctx.land(zone ? 0 : 1)].open;
  if (outer) uniforms.uOuter = { value: zone };
  // Lava lights the faces of its pit. The pictures of weak machines have no room for it.
  const glows = rough && !high && BiomeRegistry[land].pit === 'lava';
  return ctx.lit(SOLID_ROCK, uniforms, [high ? 'UPPER' : plain ? 'PLAIN' : 'HOLLOW', ...(plain ? ['DETAIL'] : []), ...(wide && !drifts ? ['FADES'] : []), ...(drifts ? ['DRIFTS'] : []), ...(outer ? ['OUTER'] : []), ...(glows ? ['MAGMA'] : []), ...(BiomeRegistry[land].pit !== 'lava' ? ['GRASSY'] : []), ...(look.cover.much > 0 ? ['COVER'] : [])], { side: FrontSide });
}

BUILDERS.push(relief);
LATER.push(plain, afar);
