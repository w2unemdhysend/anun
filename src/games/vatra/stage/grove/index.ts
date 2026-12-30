import type { Sight } from '../../world/sight';
import type { IUniform, Vector3, Vector4 } from 'three';
import { BUILDERS, LOADERS } from '../../rendering/builders';
import type { Building } from '../../rendering/scenery';
import { sliced, type Slices } from '../../rendering/slices';
import { GRADES } from '../../rendering/tiers';
import type { Tier } from '../../../../perf/tiers';
import { LAWNS, Lawns } from './grass';
import { planting, sortsOf, thinned } from '../../world/thicket';
import { nurseryOf, type Sort } from './nursery';
import type { Scars } from './scars';
import { Stand } from './stand';
import { LITTER } from './turf';

const tierOf = (ctx: Building): Tier => (Object.keys(GRADES) as Tier[]).find((t) => GRADES[t] === ctx.grade) ?? 'balanced';

LOADERS.push(async ({ place, grade, store }) => {
  if (!place) return;
  const list = thinned(await sliced(planting(place), () => new Promise((done) => setTimeout(done))), grade.much);
  if (list.length) await nurseryOf(store).fetch(sortsOf(list) as Sort[], grade, store);
});

/** Everything that grows. */
function* grove(ctx: Building): Slices {
  const tier = tierOf(ctx);
  const u = ctx.uniforms;
  const lawn = LAWNS[tier];
  if (lawn && u.uMeadow) {
    const lawns = yield* Lawns.grow(ctx, lawn);
    const scars = (u.uScarK as (IUniform & { by?: Scars }) | undefined)?.by;
    if (lawns) {
      (u.uTrodK as { want?: () => void } | undefined)?.want?.();
      ctx.group(lawns.root, lawns.shades);
      ctx.own({ dispose: () => lawns.leave() });
      ctx.each(() => {
        lawns.enter(scars);
        lawns.move(u.uEye!.value as Vector3, u.uRight!.value as Vector3, u.uUp!.value as Vector3, u.uHero!.value as Vector3, u.uIso!.value as number);
      });
      if (import.meta.env.DEV) Object.assign(((window as unknown as { grove?: object }).grove ??= {}), { paint: lawns.paint.bind(lawns), strokes: () => JSON.stringify(lawns.strokes), lawns });
      // The brush for whoever builds a land: window.vatra.grass.paint(x, z, r, density, kind), and .strokes() to write them down.
      if (import.meta.env.DEV) Object.assign((window as unknown as { vatra?: object }).vatra ?? {}, { grass: { paint: lawns.paint.bind(lawns), strokes: () => JSON.stringify(lawns.strokes) } });
    }
  }
  const fallen = LITTER[ctx.land(0)] ?? [0, 0, 0, 0];
  ctx.each(() => (u.uLitter?.value as Vector4 | undefined)?.set(...fallen));
  const stand = yield* Stand.grow(ctx);
  if (!stand) return;
  ctx.instead('trunk', 'crown', 'sprig', 'shroom', 'pod', 'glowcap');
  ctx.wither((kind, index, gone) => stand.wither(kind, index, gone));
  ctx.group(stand.root, stand.shades);
  ctx.each(() => stand.move(u.uEye!.value as Vector3, u.uRight!.value as Vector3, u.uUp!.value as Vector3, u.uHero!.value as Vector3, u.uIso!.value as number, (u.uLook as { by?: Sight }).by));
  if (import.meta.env.DEV) Object.assign(((window as unknown as { grove?: object }).grove ??= {}), { stand });
}
BUILDERS.push(grove);
