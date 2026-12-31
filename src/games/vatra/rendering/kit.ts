import { BufferGeometry, DoubleSide, FrontSide, InstancedBufferAttribute, InstancedMesh, ShaderMaterial, Vector3, Vector4, type IUniform } from 'three';
import { EACH } from '../stage/build';
import type { Rgb } from '../stage/fx';
import { STAIN, STONE, STONE_SHADE } from '../stage/glsl';
import { EDDY, LEAF, WATER } from '../stage/glsl-land';
import { GLEAM, SHEET } from '../stage/glsl-sheet';
import type { Look, Slot } from '../stage/looks';
import { PARTS, PART_NAMES, type Part, type PartSpec } from '../stage/parts';
import type { Fine } from '../stage/pieces';
import { isSheet, liftOf, SHEETS } from '../stage/sheetPlan';
import { RISE, type Place } from '../world/plan';
import { SHAPES } from './builders';
import { film } from './light';
import { asked, OVER } from './pbrMaterials';
import type { Building } from './scenery';
import { POOLS, type Uniforms } from './shared';
import type { Slices } from './slices';
import { kindsOf } from './store';

/** Grown ground may be laid over itself turned around. Whatever has courses or joints may not. */
const WILD: ReadonlySet<string> = new Set(['forest', 'litter', 'sand', 'snow', 'web', 'rock']);
const WHITE: Rgb = [1, 1, 1];
const times = (c: Rgb, k: number): Rgb => [c[0] * k, c[1] * k, c[2] * k];
/** The hue of the stone of a land, however bright it is. */
const mean = (l: Look): Rgb => {
  const c = l.skins.wall!.tint;
  return times(c, 3 / (c[0] + c[1] + c[2]));
};
export const stained = (l: Look): Rgb => times(mean(l), l.stains);
export const v3 = (c: Rgb): IUniform => ({ value: new Vector3(...c) });

/** One part of one land: all of them, and those that are near enough to be drawn. */
interface Solid {
  /** From fine to coarse, and from how many metres on each of them is used. */
  meshes: { mesh: InstancedMesh; shade: InstancedMesh | null; from: number }[];
  all: Float32Array;
}
/** From the bottom of what is carved into a slab to its top, in metres. */
const CARVED = 0.1;
/** Where the second and the third shape begin when a part does not say so. */
const REACH = [13, 28] as const;

/** What a town, a wood and a ruin are recognised by from far away. These go on to the second distance. */
const OUTLINE: ReadonlySet<string> = new Set<Part>(['front', 'roof', 'k-gable', 'k-gable-broken', 'k-colossus', 'column', 'bow', 'trunk', 'crown', 'boulder', 'stack', 'spire', 'obelisk', 'shroom']);

/**
 * Parts that move by themselves, see stage/rigging.ts. Before every picture this writes into `all` where each of them is: EACH numbers for one, as
 * `Stones.put` lays them. A 0 as the last number of its matrix: it is not there. Says whether anything has changed.
 */
export const MOVES: Partial<Record<Part, (place: Place, zone: 0 | 1, all: Float32Array, dt: number) => boolean>> = {};

/** Everything that is put together from the parts of stage/parts.ts: many of one shape in one call, and only the near ones of them. */
export class Kit {
  private readonly solid = new Map<string, Solid>();
  private at = { x: NaN, z: NaN };

  constructor(private readonly ctx: Building) {
    ctx.near((x, z) => {
      this.at = { x, z };
      for (const s of this.solid.values()) this.fill(s);
    });
    const jobs = Object.entries(MOVES);
    ctx.each((dt) => {
      for (const [part, job] of jobs)
        for (const zone of [0, 1] as const) {
          const s = this.solid.get(`${part}${zone}`);
          if (s && job(ctx.place, zone, s.all, dt)) this.fill(s);
        }
    });
  }

  *build(gone: ReadonlySet<Part>): Slices {
    for (const zone of [0, 1] as const)
      for (const part of PART_NAMES) {
        if (gone.has(part)) continue;
        this.lay(part, zone, new Float32Array(this.ctx.stones.zones[zone][part]));
        yield;
      }
  }

  /** What the material of a part reads and which switches it has. */
  private material(part: Part, zone: 0 | 1): { uniforms: Uniforms; defines: string[]; whole: boolean } | null {
    const { ctx } = this;
    const spec: PartSpec = PARTS[part];
    const look = ctx.look(zone);
    if (isSheet(spec.of)) {
      // One of eight pictures. Without them there is nothing to be shown.
      const [maps, sheet, lift] = [ctx.set(spec.of), SHEETS[spec.of], liftOf(spec.of, ctx.land(zone))];
      const uniforms: Uniforms = { uSheet: { value: new Vector4(sheet.wide, sheet.high, ...sheet.cell) }, uTint: v3(spec.of === 'panels' ? times(mean(look), lift) : [lift, lift, lift]), uShine: { value: spec.shine ?? 1 } };
      for (const [k, m] of Object.entries(maps ?? {})) uniforms[k] = { value: m };
      return { uniforms, defines: [...(spec.defines ?? []), ...(maps?.uN ? ['MAPS'] : [])], whole: !!maps };
    }
    const ready = spec.of === 'lava' || spec.of === 'relief' || spec.of === 'decals' ? spec.of : null;
    // Wheels and grates are made of what lies there anyway.
    const got = ready ? { maps: ctx.set(ready), skin: null } : ctx.maps(spec.of as Slot, zone);
    const maps = got?.maps ?? null;
    const tint: Rgb = ready === 'lava' ? WHITE : ready === 'relief' ? times(mean(look), look.relief) : ready === 'decals' ? stained(look) : got!.skin!.tint;
    const fire: Rgb = [1, 0.36, 0.07];
    const uniforms: Uniforms = {
      uGloss: { value: ready === 'lava' ? 0.4 : (got?.skin?.gloss ?? look.skins.wall!.gloss) }, uTint: v3(tint), uTrim: v3(look.trim), uGold: v3(look.gold), uScale: { value: 1 / (got?.skin?.metres ?? 4) },
      uGlow: v3(spec.fire ? fire : look.glow), uGlow2: v3(spec.fire ? fire : look.glow2), uShine: { value: spec.shine ?? 1 }, uChasm: v3(look.chasm), uCover: { value: new Vector4(...look.cover.hue, look.cover.much) }, uWater: v3(look.water.hue), uClear: { value: look.water.clear },
    };
    for (const [k, m] of Object.entries(maps ?? {})) uniforms[k] = { value: m };
    const lies = film(got?.skin ?? null);
    // What kind of thing it is. A scan does not know that by itself.
    const how = typeof got?.skin?.set === 'string' ? got.skin.plain : got?.skin?.set;
    const steel = typeof got?.skin?.set === 'string' && 'metallic' in kindsOf(got.skin.set, ctx.grade.detail);
    uniforms.uFilm = { value: new Vector4(lies.coat, lies.coatRough, lies.scatter, lies.sheen) };
    uniforms.uDeep = { value: ready === 'relief' ? 0 : (steel ? 0 : (how?.deep ?? 0.05)) / (got?.skin?.metres ?? 4) };
    const defines: string[] = [...(spec.defines ?? [])];
    const [hewn, gold] = [spec.trims ? ctx.maps(spec.trims, zone) : null, ctx.set('old-gold')];
    if (hewn?.maps && gold) {
      for (const [k, m] of [['uTC', hewn.maps.uC], ['uTN', hewn.maps.uN], ['uGC', gold.uC], ['uGN', gold.uN]] as const) uniforms[k] = { value: m ?? null };
      const over = film(hewn.skin);
      uniforms.uTrimFilm = { value: new Vector4(over.coat, over.coatRough, over.scatter, over.sheen) };
      uniforms.uTrimTint = v3(hewn.skin.tint);
      uniforms.uTrimScale = { value: (spec.trims === 'dressed' ? 2 : 1) / hewn.skin.metres };
      defines.push('TRIMS');
    }
    if (maps) defines.push('MAPS');
    if (maps && steel && ctx.grade.detail > 1) defines.push('METAL');
    if (maps && how && WILD.has(how.recipe) && (part === 'floor' || part === 'deck' || part === 'bank' || part === 'cave' || part === 'skirt')) defines.push('VARIED');
    if (look.cover.much > 0 && !ready && part !== 'chasm') defines.push('COVER', ...(part === 'stair' ? ['STEPS'] : []));
    // Nobody misses what is only there to be looked at.
    return { uniforms, defines, whole: !!maps || !(part === 'stain' || part === 'panel' || spec.code === 'leaf') };
  }

  private lay(part: Part, zone: 0 | 1, all: Float32Array): void {
    const { ctx } = this;
    const spec: PartSpec = PARTS[part];
    const n = all.length / EACH;
    if (!n) return;
    const got = this.material(part, zone);
    if (!got?.whole) return;
    const { uniforms, defines } = got;
    const land = ctx.land(zone);
    // A shape that is shared gets numbers of its own for this place, so it is only borrowed.
    const lods = spec.kit ? SHAPES.lods(spec.kit, ctx.grade.fine, land) : null;
    const baked = lods && spec.kit ? SHAPES.maps(spec.kit, ctx.store) : null;
    if (baked) {
      uniforms.uKit = { value: ctx.stack([baked.n, baked.o]) };
      defines.push('BAKED');
    }
    if (lods?.[0]?.getAttribute('aOcc')) defines.push('OCC');
    const material = this.stuff(part, spec, uniforms, defines);
    let casts: ShaderMaterial | undefined;
    if (spec.casts && ctx.grade.shadow) {
      const leaf = spec.code === 'leaf';
      const kind = asked(leaf ? LEAF : STONE, defines.filter((d) => d === 'TALL' || d === 'SHAPES'));
      casts = ctx.own(new ShaderMaterial({
        vertexShader: leaf ? LEAF.vertex : `${kind.head}${STONE_SHADE}`, fragmentShader: leaf ? LEAF.shade : 'void main() { gl_FragColor = vec4(1.0); }', uniforms: { ...ctx.uniforms, ...uniforms, ...kind.uniforms }, side: DoubleSide,
        defines: Object.fromEntries([...(leaf ? ['SHADE'] : []), ...kind.rest].map((d) => [d, 1])),
      }));
    }
    const order = part === 'stain' || part === 'k-gleam' ? 1 : part === 'water' ? 2 : part === 'foam' || part === 'eddy' ? 3 : 0;
    // The smaller tiers begin with the coarser ones.
    const use = lods ? lods.slice(Math.min(lods.length - 1, 2 - ctx.grade.fine)) : null;
    const reach = spec.reach ?? REACH;
    const own = (): BufferGeometry[] => Array.from({ length: spec.eased ? ctx.grade.fine + 1 : 1 }, (_, n) => spec.make((ctx.grade.fine - n) as Fine, land));
    const meshes = (use ? use.map(borrow) : own()).map((geometry, l) => {
      geometry.setAttribute('iMore', new InstancedBufferAttribute(new Float32Array(n * 4), 4));
      geometry.setAttribute('iEdge', new InstancedBufferAttribute(new Float32Array(n * 4), 4));
      const mesh = ctx.own(new InstancedMesh(geometry, material, n));
      mesh.name = part;
      ctx.own(geometry);
      const shade = ctx.add(mesh, { ...(casts ? { casts } : {}), zone, order }) as InstancedMesh | null;
      mesh.count = 0;
      if (shade) shade.count = 0;
      return { mesh, shade, from: l ? reach[l - 1]! ** 2 : 0 };
    });
    this.solid.set(`${part}${zone}`, { meshes, all });
  }
  /** What something is painted with. */
  private stuff(part: Part, spec: PartSpec, uniforms: Uniforms, defines: string[]): ShaderMaterial {
    const { ctx } = this;
    const { post, waves } = ctx.grade;
    switch (spec.code) {
      case 'stain':
        return ctx.lit(STAIN, uniforms, [], OVER);
      case 'sheet': {
        const [cloth, carved] = [defines.includes('CLOTH'), defines.includes('CARVED') && defines.includes('MAPS') && ctx.grade.fine > 0];
        return ctx.lit(SHEET, { ...uniforms, uCarve: { value: carved ? CARVED : 0 } }, [...defines, ...(cloth && post ? ['SOFT'] : [])], { side: spec.both ? DoubleSide : FrontSide, alphaToCoverage: cloth && post });
      }
      case 'gleam':
        return ctx.lit(GLEAM, uniforms, [], OVER);
      case 'leaf':
        return ctx.lit(LEAF, uniforms, [...defines.filter((d) => d === 'SHAPES'), ...(post ? ['SOFT'] : [])], { side: DoubleSide, alphaToCoverage: post });
      case 'water':
      case 'foam': {
        const m = ctx.lit(WATER, uniforms, part === 'foam' ? ['FOAM'] : [], OVER);
        Object.assign(m.defines, { WAVES: waves, POOLS });
        return m;
      }
      case 'eddy':
        return ctx.lit(EDDY, uniforms, [], { ...OVER, side: DoubleSide });
      default:
        // Both are always there: a shader for all of them must find a stack of pictures where it looks for one.
        return ctx.lit(STONE, { uKit: { value: null }, ...uniforms }, spec.both || defines.some((d) => d === 'GROUND' || d === 'CEILING' || d === 'STAYS') ? defines : [...defines, 'HOLLOW'], { side: spec.both ? DoubleSide : FrontSide });
    }
  }

  /** Only what is near enough to be seen is sent to the card, and every one of them in the shape that is fine enough from here. */
  private fill({ meshes, all }: Solid): void {
    const { x, z } = this.at;
    if (x !== x) return;
    const { far: end, lods } = this.ctx.grade;
    const near = (end + 4) ** 2;
    const far = OUTLINE.has(meshes[0]!.mesh.name) && lods[2] > 0 && lods[1] > end ? (lods[1] + 4) ** 2 : near;
    for (let l = 0; l < meshes.length; l++) {
      const { mesh, shade, from } = meshes[l]!;
      const to = Math.min(far, meshes[l + 1]?.from ?? far);
      const m = mesh.instanceMatrix.array as Float32Array;
      const [more, edge] = [mesh.geometry.getAttribute('iMore'), mesh.geometry.getAttribute('iEdge')] as [InstancedBufferAttribute, InstancedBufferAttribute];
      const [a, b] = [more.array as Float32Array, edge.array as Float32Array];
      let n = 0;
      let throwing = 0;
      // First those that throw a shadow, then the ones too far away for it.
      for (const [lo, hi] of [[from, Math.min(to, near)], [Math.max(from, near), to]] as const) {
        for (let o = 0; o < all.length && lo < hi; o += EACH) {
          // A last number of 0 in the matrix: it has burnt down or burst.
          if (all[o + 15] === 0) continue;
          const d = (all[o + 12]! - x) ** 2 + (all[o + 14]! - z) ** 2;
          if (d < lo || d >= hi) continue;
          for (let q = 0; q < 16; q++) m[n * 16 + q] = all[o + q]!;
          for (let q = 0; q < 4; q++) {
            a[n * 4 + q] = all[o + 16 + q]!;
            b[n * 4 + q] = all[o + 20 + q]!;
          }
          n++;
        }
        if (lo === from) throwing = n;
      }
      mesh.count = n;
      mesh.visible = n > 0;
      if (shade) {
        shade.count = throwing;
        shade.visible = throwing > 0;
      }
      mesh.instanceMatrix.needsUpdate = more.needsUpdate = edge.needsUpdate = true;
    }
  }

  /** Bars, if the place has a gate and it is shut. */
  bars(on: boolean): void {
    const old = this.solid.get('bars0');
    if (old) {
      for (const q of old.meshes) q.mesh.removeFromParent();
      this.solid.delete('bars0');
    }
    if (!on) return;
    const p = this.ctx.place;
    const list: number[] = [];
    for (const g of p.gates) {
      // They stand on the side of the hall.
      const [dx, dz] = [[1, 0], [0, 1], [-1, 0], [0, -1]][g.dir]!;
      const a = Math.atan2(dx!, dz!);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const y = p.level[g.k * p.w + g.i]! * RISE;
      list.push(c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, (g.i + 0.5) * 4 + dx! * 1.9, y, (g.k + 0.5) * 4 + dz! * 1.9, 1, 0, y, 0, 0, 0, 0, 0, 0);
    }
    this.lay('bars', 0, new Float32Array(list));
    const now = this.solid.get('bars0');
    if (now) this.fill(now);
  }

  /** Brush burns down, a pod bursts, and later they are there again. `index` counts as in the plan. */
  wither(kind: 'brush' | 'pod', index: number, gone: boolean): void {
    const { stones } = this.ctx;
    for (const q of (kind === 'brush' ? stones.brush[index] : stones.pods[index]) ?? []) {
      const s = this.solid.get(`${q.part}${q.zone}`);
      if (!s || (s.all[q.from + 15] === 0) === gone) continue;
      for (let o = q.from; o < q.to; o += EACH) s.all[o + 15] = gone ? 0 : 1;
      this.fill(s);
    }
  }
  /** Somebody has jumped on the elastic cap with this number in `pads`. */
  bounce(index: number, now: number): void {
    const q = this.ctx.stones.caps[index];
    const s = q && q.at >= 0 ? this.solid.get(`pad${q.zone}`) : undefined;
    if (!q || !s) return;
    s.all[q.at + 16] = now;
    this.fill(s);
  }
}

/** The same corners, with room for numbers that belong to one place only. */
function borrow(of: BufferGeometry): BufferGeometry {
  const g = new BufferGeometry();
  for (const [name, a] of Object.entries(of.attributes)) g.setAttribute(name, a);
  g.setIndex(of.getIndex());
  return g;
}
