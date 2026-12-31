import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { BUILDERS, LOADERS } from '../rendering/builders';
import { EACH } from '../stage/build';
import { leftIn } from './leavings';
import { fetchScans, layScans, scanReady, type Laid } from './scans';
import { SCANS, type ScanId } from './scanList';

/**
 * Real rocks where the old kit had one shape for all of them: same places, same sizes, so nobody's way changes. And what was left behind along the
 * walls, see art/leavings.ts. Hangs itself into the stage. Whenever a scan is missing, the old boulder stays, or there is nothing.
 */
const ALL = (Object.keys(SCANS) as ScanId[]).filter((id) => SCANS[id].family === 'rocks');
const of = (name: string): readonly ScanId[] => ALL.filter((id) => id.startsWith(name));
/** Up to how many metres high, what is taken then, and how many shapes of it one place gets: each of them is drawn by itself. */
const KINDS: readonly (readonly [number, readonly ScanId[], number])[] = [
  [0.4, of('stone-'), 3],
  [1.35, of('rock-'), 5],
  [99, of('boulder-'), 4],
];
/** Others in every place, and the same ones whenever it is built again. */
const some = (ids: readonly ScanId[], most: number, seed: number): ScanId[] =>
  ids.map((id, n) => [id, Math.abs(Math.sin((seed % 9973) + n * 12.9898) * 43758.5453) % 1] as const).sort((q, w) => q[1] - w[1]).slice(0, most).map(([id]) => id);
/** Wide by this much more than high it may get to fill its place, or the other way round. */
const STRETCH = 1.3;

/** Which of them fits a place `wide` and `tall` metres best, with some luck in it, and how it is stretched to do so. */
export function fitting(ids: readonly ScanId[], wide: number, tall: number, luck: number): { id: ScanId; k: readonly [number, number, number] } | null {
  let best: { id: ScanId; k: readonly [number, number, number] } | null = null;
  let least = Infinity;
  ids.forEach((id, n) => {
    const [w, h, d] = SCANS[id].size;
    const k = [wide / w, tall / h, wide / d] as const;
    const mean = Math.cbrt(k[0] * k[1] * k[2]);
    const off = Math.max(...k) / Math.min(...k) - 1 + (Math.abs(Math.sin((luck * 91.7 + n) * 78.233) * 43758.5453) % 1) * 1.8;
    if (off >= least) return;
    least = off;
    const hold = (q: number): number => Math.min(Math.max(q, mean / STRETCH), mean * STRETCH);
    best = { id, k: [hold(k[0]), hold(k[1]), hold(k[2])] };
  });
  return best;
}

LOADERS.push(({ lands, store, grade }) => {
  // Weak ones have few things to look at, and one shape of rock is enough for them.
  const rocks = grade.fine ? ALL : KINDS[1]![1].slice(0, 5);
  return fetchScans([...rocks, ...(grade.fine ? leftIn(lands) : [])], store, grade.detail, grade.small);
});

BUILDERS.push(function* boulders(ctx) {
  const kinds = KINDS.map(([up, ids, most], n) => [up, some(ids.filter((id) => scanReady(id, ctx.store)), most, ctx.place.seed + n)] as const);
  if (!kinds[1]![1].length) return;
  /** Pebbles throw no shadow. */
  const [small, large]: [Laid[], Laid[]] = [[], []];
  const [turn, size] = [new Matrix4(), new Vector3()];
  for (const zone of [0, 1] as const) {
    const list = ctx.stones.zones[zone].boulder;
    for (let i = 0; i < list.length; i += EACH) {
      const [sx, sy, sz] = [Math.hypot(list[i]!, list[i + 2]!), list[i + 5]!, Math.hypot(list[i + 8]!, list[i + 10]!)];
      const [x, y, z] = [list[i + 12]!, list[i + 13]!, list[i + 14]!];
      const luck = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
      const ids = kinds.find(([up, l]) => sy < up && l.length)?.[1] ?? kinds[1]![1];
      const q = fitting(ids, sx + sz, sy * 1.06, luck);
      if (!q) continue;
      // Lain into the ground a little, for no scan has a flat foot.
      const at = new Matrix4().makeTranslation(x, y - sy * 0.06, z).multiply(turn.makeRotationY(luck * 6.283)).scale(size.set(...q.k));
      (sy < KINDS[0]![0] ? small : large).push({ id: q.id, at, zone });
    }
    yield;
  }
  ctx.instead('boulder');
  yield* layScans(ctx, large);
  yield* layScans(ctx, small, { casts: false, fine: 1 });
});

BUILDERS.push(function* leavings(ctx) {
  const [large, small]: [Laid[], Laid[]] = [[], []];
  const [spot, turn, tip, size, way] = [new Vector3(), new Quaternion(), new Quaternion(), new Vector3(), new Euler()];
  for (const q of ctx.place.left ?? []) {
    if (!scanReady(q.id, ctx.store)) continue;
    // First it leans, then it is turned.
    turn.setFromEuler(way.set(0, q.turn, 0)).multiply(tip.setFromEuler(way.set(q.tip - Math.atan(q.slope[1]), 0, Math.atan(q.slope[0]))));
    const at = new Matrix4().compose(spot.set(q.x, q.y + q.up - 0.01, q.z), turn, size.setScalar(q.size));
    (Math.max(...SCANS[q.id].size) * q.size < 0.6 ? small : large).push({ id: q.id, at, zone: q.zone });
  }
  yield* layScans(ctx, large);
  yield* layScans(ctx, small, { fine: 0 });
});
