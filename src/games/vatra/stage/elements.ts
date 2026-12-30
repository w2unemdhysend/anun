import { BackSide, BufferAttribute, BufferGeometry, ClampToEdgeWrapping, CustomBlending, DataTexture, DataUtils, DoubleSide, DstColorFactor, DynamicDrawUsage, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, Mesh, Object3D, OneFactor, RGBAFormat, ShaderMaterial, UnsignedByteType, Vector2, Vector3 } from 'three';
import { OVER, TONE, type Code } from '../rendering/pbrMaterials';
import { BUILDERS } from '../rendering/builders';
import type { Building } from '../rendering/scenery';
import { plain, type Uniforms } from '../rendering/shared';
import type { Slices } from '../rendering/slices';
import { HEAT, HEAVEN, LITTEN, RISING, SHAFT, VAPOUR } from './glsl-air';
import { ABYSS, LAVA } from './glsl-lava';
import { FALLS, WATER } from './glsl-water';
import { dry, EDGE, KIND, liquidOf, type Liquids } from './liquid';
import type { Rgb } from './fx';
import { breachAt } from '../world/beyond';
import { CELL, type Place } from '../world/plan';

/** Light in a hall whose vault is broken, where the land itself has no sun. */
const PALE: Rgb = [0.52, 0.66, 0.92];
const HALLS: Partial<Record<string, Rgb>> = { nave: [1.35, 0.98, 0.56], foundry: [1.2, 0.74, 0.4], astral: [0.55, 0.5, 1.2] };
/** Which way lava runs. */
const RUNS = new Vector2(0.82, 0.57);
/** Tiles of the open sea beyond the map: how wide, and how many of them. */
const [WIDE, OUT] = [16, 6];

/** Lava, water, fog in pits, waterfalls, shafts of light and all that rises: whatever flows in a place. */
export function* elements(ctx: Building): Slices {
  const { place: p, grade: g, uniforms } = ctx;
  const q = yield* liquidOf(p, ctx.stones.rims, { step: g.detail ? 0.5 : 1, much: g.much });
  ctx.instead('lava', 'chasm', 'water', 'foam');
  const map = ctx.own(picture(q));
  yield;
  // The one and only picture everybody reads belongs to the place that is on the screen.
  ctx.each(() => {
    const u = uniforms.uLiquid as { value: unknown; enter?: (q: Liquids | null, map: DataTexture | null) => void } | undefined;
    if (u && u.value !== map) u.enter?.(dry(q) ? null : q, dry(q) ? null : map);
  });
  const root = new Object3D();
  const bends = new Object3D();
  root.matrixAutoUpdate = bends.matrixAutoUpdate = false;
  ctx.group(root, undefined, bends);
  const v3 = (c: readonly number[]) => ({ value: new Vector3(c[0], c[1], c[2]) });
  const bare = (code: Code, own: Uniforms, more: Partial<ShaderMaterial>): ShaderMaterial =>
    ctx.own(Object.assign(new ShaderMaterial({ vertexShader: code.vertex, fragmentShader: code.fragment, uniforms: { ...uniforms, ...own }, defines: { DETAIL: g.detail, ...(g.post ? { DEPTHS: 1 } : { DIRECT: 1 }) } }), more, g.post ? {} : { blendSrcAlpha: null, blendDstAlpha: null }));

  /* ---- lava */
  const lava = ctx.set('lava');
  for (const zone of [0, 1] as const) {
    const list = of(q.tiles.lava, zone);
    if (!list.length) continue;
    const none = lava ? null : ctx.own(new DataTexture(new Uint8Array([22, 14, 12, 255]), 1, 1, RGBAFormat, UnsignedByteType));
    if (none) none.needsUpdate = true;
    const m = ctx.lit(LAVA, { uC: { value: lava?.uC ?? none }, uE: { value: lava?.uE ?? none }, uN: { value: lava?.uN ?? none }, uRuns: { value: RUNS } });
    root.add(tiled(ctx, list, grid(g.detail ? 6 : 3), m, 0));
  }
  yield;
  /* ---- pits without a bottom */
  for (const zone of [0, 1] as const) {
    const list = of(q.tiles.deep, zone);
    if (!list.length) continue;
    const hue = v3(ctx.look(zone).chasm);
    root.add(tiled(ctx, list, grid(1), ctx.lit(ABYSS, { uChasm: hue }), 0));
    const layers: number[] = [];
    for (let n = 1; n <= g.detail; n++) for (let o = 0; o < list.length; o += 4) layers.push(list[o]!, list[o + 1]!, list[o + 2]! + n * 1.35, n);
    if (layers.length) root.add(tiled(ctx, layers, grid(1), ctx.lit(ABYSS, { uChasm: hue }, [], { ...OVER }), 1));
  }
  /* ---- water */
  const best = g.waves > 5 ? ['FELT'] : [];
  // How far a mirrored ray is followed through the picture.
  const glass = (m: ShaderMaterial): ShaderMaterial => (g.post ? (m.defines.GLASS = g.waves > 5 ? 20 : 11) : 0, m);
  for (const zone of [0, 1] as const) {
    const look = ctx.look(zone);
    const own = { uWater: v3(look.water.hue), uClear: { value: look.water.clear }, uSwell: { value: 1 }, uShore: { value: new Vector2(q.shore.x, q.shore.z) } };
    const still = of(q.tiles.still, zone);
    if (still.length) root.add(tiled(ctx, still, grid(g.detail ? 4 : 2), glass(ctx.lit(WATER, own, best, { ...OVER })), 2));
    const sea = of(q.tiles.sea, zone);
    if (sea.length) {
      const m = glass(ctx.lit(WATER, own, ['SEA', ...best], { ...OVER }));
      root.add(tiled(ctx, sea, grid(g.detail > 1 ? 14 : g.detail ? 8 : 5), m, 2));
      const wide = beyond(q);
      if (wide.length) root.add(tiled(ctx, wide, grid(g.detail > 1 ? 16 : 6, WIDE), m, 2));
    }
    yield;
    const falls = q.falls.filter((f) => f.zone === zone);
    if (falls.length) {
      const [top, way] = [new Float32Array(falls.length * 4), new Float32Array(falls.length * 4)];
      falls.forEach((f, i) => {
        top.set([f.x, f.y, f.z, f.wide], i * 4);
        way.set([f.nx, f.nz, f.foot, f.seed], i * 4);
      });
      const geometry = ctx.own(sheet());
      geometry.setAttribute('iTop', new InstancedBufferAttribute(top, 4));
      geometry.setAttribute('iWay', new InstancedBufferAttribute(way, 4));
      geometry.instanceCount = falls.length;
      root.add(plain(geometry, ctx.lit(FALLS, { uWater: own.uWater }, [], { ...OVER, side: DoubleSide }), 3));
    }
  }
  yield;
  /* ---- light through gaps */
  const looks = [ctx.look(0), ctx.look(1)] as const;
  const hues = looks.map((l, i) => new Vector3(...(l.sun?.hue ?? HALLS[ctx.land(i as 0 | 1)] ?? PALE)));
  if (q.shafts.length) {
    const n = q.shafts.length;
    const [from, to, own] = [new Float32Array(n * 4), new Float32Array(n * 4), new Float32Array(n * 3)];
    q.shafts.forEach((s, i) => {
      from.set([s.from.x, s.from.y, s.from.z, s.wide], i * 4);
      to.set([s.to.x, s.to.y, s.to.z, s.open], i * 4);
      own.set([s.seed, s.zone, s.leaves ? 1 : 0], i * 3);
    });
    const geometry = ctx.own(ribbon());
    geometry.setAttribute('iFrom', new InstancedBufferAttribute(from, 4));
    geometry.setAttribute('iTo', new InstancedBufferAttribute(to, 4));
    geometry.setAttribute('iOwn', new InstancedBufferAttribute(own, 3));
    geometry.instanceCount = n;
    // Halls have no sky of their own: a piece of it over each hole, seen from below only.
    if (p.breaches.length) root.add(plain(ctx.own(heavens(p)), bare({ vertex: HEAVEN.vertex, fragment: HEAVEN.fragment(TONE) }, { uHues: { value: hues } }, { side: BackSide }), 0));
    // Under an open sky the sun is drawn already.
    if (p.breaches.length) root.add(plain(ctx.own(patches(p, q.shafts, g.detail ? 22 : 10)), bare(LITTEN, { uHues: { value: hues } }, { transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: DstColorFactor, blendDst: OneFactor, side: DoubleSide }), 1));
    root.add(plain(geometry, bare({ vertex: SHAFT.vertex, fragment: SHAFT.fragment(TONE) }, { uHues: { value: hues }, uGlowing: uniforms.uSpill ?? { value: 1 } }, { ...OVER, side: DoubleSide }), 6));
  }
  /* ---- what rises */
  if (q.vents.length) {
    const list: number[] = [];
    const heat: number[] = [];
    for (const v of q.vents) {
      const eight = [v.x, v.y, v.z, v.r, v.high, v.seed, RISING[v.what], v.zone];
      list.push(...eight);
      if (v.what === 'smoke') heat.push(...eight);
    }
    const fogs = looks.map((l) => new Vector3(...l.mist.hue).multiplyScalar(1));
    const fires = [new Vector3(1, 0.2, 0.03), new Vector3(1, 0.2, 0.03)];
    const m = bare({ vertex: VAPOUR.vertex, fragment: VAPOUR.fragment(TONE) }, { uFogs: { value: fogs }, uFires: { value: fires } }, { ...OVER, side: DoubleSide });
    root.add(some(ctx, list, m, 5));
    if (heat.length && g.post) bends.add(some(ctx, heat, bare(HEAT, {}, { transparent: true, depthTest: false, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor, side: DoubleSide }), 0));
  }
}

BUILDERS.push(elements);

/** Four numbers a tile for one of the lands: x, z, height, kind. */
function of(list: readonly number[], zone: number): number[] {
  const out: number[] = [];
  for (let o = 0; o < list.length; o += 5) if (list[o + 3] === zone) out.push(list[o]!, list[o + 1]!, list[o + 2]!, list[o + 4]!);
  return out;
}
/** The sea goes on beyond the edge of the map. */
function beyond(q: Liquids): number[] {
  const out: number[] = [];
  const [x1, z1] = [q.x + q.w * q.step, q.z + q.d * q.step];
  const [nx, nz] = [Math.ceil((x1 - q.x) / WIDE), Math.ceil((z1 - q.z) / WIDE)];
  const [cx, cz] = [(q.x + x1) / 2, (q.z + z1) / 2];
  for (let k = -OUT; k < nz + OUT; k++)
    for (let i = -OUT; i < nx + OUT; i++) {
      const [x, z] = [cx + (i + 0.5 - nx / 2) * WIDE, cz + (k + 0.5 - nz / 2) * WIDE];
      // Those that would lie on the tiles of the map start right behind it.
      const [gx, gz] = [Math.max(q.x - x, x - x1), Math.max(q.z - z, z - z1)];
      if (Math.max(gx, gz) < 0) continue;
      const at = (Math.min(q.d - 1, Math.max(0, Math.floor((z - q.z) / q.step))) * q.w + Math.min(q.w - 1, Math.max(0, Math.floor((x - q.x) / q.step)))) * 4;
      if (q.data[at + 3]! < KIND.sea || q.data[at]! <= 0) continue;
      const [ax, az] = [gx > 0 && gx < WIDE / 2 ? (x < q.x ? q.x - WIDE / 2 : x1 + WIDE / 2) : x, gz > 0 && gz < WIDE / 2 ? (z < q.z ? q.z - WIDE / 2 : z1 + WIDE / 2) : z];
      out.push(ax, az, q.data[at + 1]! - 0.004, KIND.sea);
    }
  return out;
}

/** So much higher than the beginning of a vault its highest point and the edge of a hole in it can be. */
const OVER_VAULT = 3.9;
function heavens(p: Place): BufferGeometry {
  const [at, lit, index]: [number[], number[], number[]] = [[], [], []];
  for (const b of p.breaches) {
    const c = Math.floor(b.z / CELL) * p.w + Math.floor(b.x / CELL);
    const [y, r, zone, base] = [p.high[c]! + OVER_VAULT, b.r * 1.5 + 5, p.zone[c] ? 1 : 0, at.length / 3];
    for (const [u, v] of [[-r, -r], [r, -r], [r, r], [-r, r]] as const) {
      at.push(b.x + u, y, b.z + v);
      lit.push(1, zone);
    }
    index.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('aLit', new BufferAttribute(new Float32Array(lit), 2));
  g.setIndex(index);
  return g;
}

/** The ground under each hole in a vault, and how bright it is there: the light has the shape of the hole. */
function patches(p: Place, shafts: Liquids['shafts'], n: number): BufferGeometry {
  const [at, lit, index]: [number[], number[], number[]] = [[], [], []];
  for (const s of shafts) {
    if (!p.breaches.some((b) => Math.hypot(b.x - s.from.x, b.z - s.from.z) < 0.1)) continue;
    const [lx, lz, r] = [s.to.x - s.from.x, s.to.z - s.from.z, s.open * 1.5];
    const base = at.length / 3;
    for (let k = 0; k <= n; k++)
      for (let i = 0; i <= n; i++) {
        const [u, v] = [(i / n) * 2 - 1, (k / n) * 2 - 1];
        const [x, z] = [s.to.x + u * r, s.to.z + v * r];
        at.push(x, s.to.y, z);
        lit.push(Math.max(-0.4, Math.min(1, (1 - Math.hypot(u, v)) * 5, (0.5 - breachAt(p, x - lx, z - lz)) / 1.4)), s.zone);
        if (i === n || k === n) continue;
        const c = base + k * (n + 1) + i;
        index.push(c, c + n + 1, c + 1, c + 1, c + n + 1, c + n + 2);
      }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('aLit', new BufferAttribute(new Float32Array(lit), 2));
  g.setIndex(index);
  return g;
}

/** Many tiles in one call. Only those that are near enough are drawn. */
function tiled(ctx: Building, list: readonly number[], shape: BufferGeometry, m: ShaderMaterial, order: number): Mesh {
  return spread(ctx, list, 4, ['iTile'], shape, m, order);
}
function some(ctx: Building, list: readonly number[], m: ShaderMaterial, order: number): Mesh {
  return spread(ctx, list, 8, ['iAt', 'iOwn'], square(), m, order);
}
function spread(ctx: Building, list: readonly number[], per: number, names: readonly string[], shape: BufferGeometry, m: ShaderMaterial, order: number): Mesh {
  const geometry = ctx.own(new InstancedBufferGeometry());
  geometry.setAttribute('position', shape.getAttribute('position'));
  geometry.setIndex(shape.getIndex());
  const n = list.length / per;
  const parts = names.map((name) => {
    const a = new InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    geometry.setAttribute(name, a);
    return a;
  });
  const fill = (x: number, z: number, far: number): void => {
    let to = 0;
    for (let i = 0; i < n; i++) {
      const o = i * per;
      const [a, b] = [list[o]!, list[per === 4 ? o + 1 : o + 2]!];
      if ((a - x) ** 2 + (b - z) ** 2 > far * far) continue;
      parts.forEach((part, k) => {
        for (let c = 0; c < 4; c++) (part.array as Float32Array)[to * 4 + c] = list[o + k * 4 + c]!;
      });
      to++;
    }
    for (const part of parts) part.needsUpdate = true;
    geometry.instanceCount = to;
  };
  fill(0, 0, Infinity);
  const wide = order === 2 ? 92 : ctx.grade.far + 6;
  ctx.near((x, z) => fill(x, z, wide));
  return plain(geometry, m, order);
}

/** A flat tile of `side` metres, cut into n by n. */
function grid(n: number, side = 4): BufferGeometry {
  const at = new Float32Array((n + 1) ** 2 * 3);
  const index: number[] = [];
  for (let k = 0; k <= n; k++)
    for (let i = 0; i <= n; i++) {
      at.set([(i / n - 0.5) * side, (k / n - 0.5) * side, 0], (k * (n + 1) + i) * 3);
      if (i === n || k === n) continue;
      const a = k * (n + 1) + i;
      index.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2);
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(at, 3));
  g.setIndex(index);
  return g;
}
const square = (): BufferGeometry => {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  return g;
};
/** x from -1 to 1, y from 0 to 1. `foot`: four corners more with z = 1, for what lies at its lower end. */
function strip(across: number, along: number, foot = false): InstancedBufferGeometry {
  const at: number[] = [];
  const index: number[] = [];
  for (let k = 0; k <= along; k++)
    for (let i = 0; i <= across; i++) {
      at.push((i / across) * 2 - 1, k / along, 0);
      if (i === across || k === along) continue;
      const a = k * (across + 1) + i;
      index.push(a, a + across + 1, a + 1, a + 1, a + across + 1, a + across + 2);
    }
  if (foot) {
    const b = at.length / 3;
    for (const [x, y] of [[-1, 0], [1, 0], [-1, 1], [1, 1]] as const) at.push(x, y, 1);
    index.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
  }
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setIndex(index);
  return g;
}
const sheet = (): InstancedBufferGeometry => strip(6, 16, true);
const ribbon = (): InstancedBufferGeometry => strip(2, 6);

function picture(q: Liquids): DataTexture {
  const half = new Uint16Array(q.data.length);
  for (let i = 0; i < half.length; i++) half[i] = DataUtils.toHalfFloat(q.data[i]!);
  const m = new DataTexture(half, q.w, q.d, RGBAFormat, HalfFloatType);
  m.minFilter = m.magFilter = LinearFilter;
  m.wrapS = m.wrapT = ClampToEdgeWrapping;
  m.needsUpdate = true;
  return m;
}
export { EDGE };
