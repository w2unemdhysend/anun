import {
  CanvasTexture, ClampToEdgeWrapping, DataTexture, GLSL3, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, NearestFilter, NoBlending, NoColorSpace, OrthographicCamera, RawShaderMaterial, RepeatWrapping, RGBAFormat, Scene, SRGBColorSpace, WebGLRenderTarget,
  type BufferGeometry, type Texture, type WebGLRenderer, Vector3,
} from 'three';
import { Translator } from '../rendering/translate';
import type { BiomeId } from '../world/plan';
import type { Drawn, Flora, Slot } from './looks';
import { leafSheet } from './leaves';
import { CLOUDS, paint, SCREEN, SLOPES } from './recipes';

/**
 * PICTURE PACKS. Every surface of every land can be given a picture of its own by putting files into
 *
 *   public/textures/vatra/<land>/<slot>-albedo.webp      colour, sRGB. Without it the others are not looked at.
 *   public/textures/vatra/<land>/<slot>-normal.webp      slopes, OpenGL way: green is up
 *   public/textures/vatra/<land>/<slot>-roughness.webp   white is rough
 *   public/textures/vatra/<land>/<slot>-ao.webp          white is open
 *   public/textures/vatra/<land>/<slot>-height.webp      white is high: how deep the joints look when you stand close
 *
 * .png and .jpg do as well. Square, up to 1024, without a seam. Nothing else has to be changed: vite.config.ts lists the files.
 *
 *   slot      what it is                                                  one picture is so wide
 *   wall      hewn walls, tunnels, faces of steps                         4 m
 *   floor     the ground                                                  4 m
 *   floor2    ground of what was built there: temples, terraces           4 m   (jungle)
 *   dressed   columns, arches, stairs, copings, cornices                  2 m
 *   rock      cliffs, banks, boulders, the sides of pits                  4 m   (dunes and glacier 6 m)
 *   bark      trunks, logs, roots; the legs of giant mushrooms            2.6 to 3.2 m
 *   growth    what stands in the way: caps (fungal), boilers (foundry), stacks (coast), obelisks (dunes), spires (glacier)   3 to 4 m
 *   front     fronts of houses                                            4 m   (citadel, canals)
 *   roof      flat roofs                                                  4 m   (citadel, canals)
 *   leaves    only -albedo, with alpha, a square of four: bough, bush, tuft of grass, vine (stage/leaves.ts)
 *
 *   land        slots
 *   crypts      wall floor dressed rock                                   (ready: slate-wall, slate-floor, trim-slate)
 *   catacombs   wall floor dressed rock                                   (ready: basalt-wall, basalt-floor, trim-basalt)
 *   nave        wall floor dressed rock                                   (ready: obsidian-wall, obsidian-floor, trim-obsidian)
 *   foundry     wall floor dressed rock growth
 *   pinewood    wall floor dressed rock bark leaves
 *   jungle      wall floor floor2 dressed rock bark leaves
 *   ashwood     wall floor dressed rock bark leaves
 *   fungal      wall floor dressed rock bark growth leaves
 *   citadel     wall floor dressed rock front roof leaves
 *   canals      wall floor dressed rock front roof leaves
 *   astral      wall floor dressed rock                                   (ready: slate and obsidian)
 *   coast       wall floor dressed rock growth leaves                     (ready: basalt)
 *   dunes       wall floor dressed rock growth leaves
 *   glacier     wall floor dressed rock growth                            (ready: ice)
 */
export const KINDS = ['albedo', 'normal', 'roughness', 'ao', 'height'] as const;
export type Found = { albedo: string } & Partial<Record<'normal' | 'roughness' | 'ao' | 'height', string>>;

/** The files of a slot in the list of what is there. `files` are paths like jungle/floor-albedo.webp. */
export function found(files: readonly string[], biome: BiomeId, slot: Slot): Found | null {
  const out: Partial<Record<(typeof KINDS)[number], string>> = {};
  for (const kind of KINDS)
    for (const ext of ['webp', 'png', 'jpg']) {
      const name = `${biome}/${slot}-${kind}.${ext}`;
      if (!files.includes(name)) continue;
      out[kind] = name;
      break;
    }
  return out.albedo ? (out as Found) : null;
}

/**
 * The names under which the shader knows the pictures of a surface, see rendering/packing.ts. uC: colour, and how high it is there (gold: how
 * much of it is metal). uN: slopes, how rough, how open; only where the tier has room for it. uE: what glows.
 */
export interface Maps {
  uC: Texture;
  uN?: Texture;
  uE?: Texture;
}

/** One dot, for a picture a pack does not bring. */
export function dot(r: number, g: number, b: number): Texture {
  const map = new DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, RGBAFormat);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.needsUpdate = true;
  return map;
}

/** Chance, always the same. */
function thrown(): DataTexture {
  const data = new Uint8Array(256 * 256 * 4);
  let s = 20011;
  for (let i = 0; i < data.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    data[i] = (s ^ (s >>> 15)) >>> 24;
  }
  const map = new DataTexture(data, 256, 256);
  map.needsUpdate = true;
  return map;
}
/** Draws the pictures of the recipes on the graphics card. It is made for one loading, and gone afterwards. */
export class Painter {
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly sheet: Mesh<BufferGeometry, RawShaderMaterial>;
  private readonly slopes: RawShaderMaterial;
  /** One for each size. */
  private readonly drafts = new Map<number, WebGLRenderTarget>();
  private readonly brushes = new Map<string, RawShaderMaterial>();
  private readonly dice = thrown();
  private readonly clouds = new WebGLRenderTarget(512, 512, { depthBuffer: false, type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping });

  constructor(
    private readonly renderer: WebGLRenderer,
    quad: BufferGeometry,
    private readonly deep: boolean,
    private readonly sharp: number,
  ) {
    this.slopes = this.brush(SLOPES);
    this.sheet = new Mesh(quad, this.slopes);
    this.sheet.frustumCulled = false;
    this.scene.add(this.sheet);
    const m = this.brush(CLOUDS);
    m.uniforms.uClouds!.value = null;
    const before = renderer.getRenderTarget();
    this.run(m, this.clouds);
    renderer.setRenderTarget(before);
    m.dispose();
  }
  private draft(size: number): WebGLRenderTarget {
    let t = this.drafts.get(size);
    if (t) return t;
    t = new WebGLRenderTarget(size, size, { count: 2, depthBuffer: false, generateMipmaps: false, minFilter: NearestFilter, magFilter: NearestFilter, colorSpace: SRGBColorSpace });
    t.textures[1]!.colorSpace = NoColorSpace;
    this.drafts.set(size, t);
    return t;
  }
  private brush(fragment: string): RawShaderMaterial {
    return new RawShaderMaterial({
      glslVersion: GLSL3, vertexShader: `precision highp float;\nin vec3 position;\n${SCREEN}`, fragmentShader: fragment, depthTest: false, depthWrite: false, blending: NoBlending, defines: this.deep ? {} : { FLAT: 1 },
      uniforms: { uA: { value: new Vector3() }, uB: { value: new Vector3() }, uD: { value: new Vector3() }, uK: { value: 0 }, uSize: { value: 1 }, uH: { value: null }, uPaint: { value: null }, uPush: { value: 1 }, uDice: { value: this.dice }, uOne: { value: 1 }, uOctaves: { value: 5 }, uClouds: { value: this.clouds.texture } },
    });
  }
  /** Translates all recipes at once: this is what takes the time, and where the browser can it goes on beside everything else. */
  async mix(list: readonly Drawn[]): Promise<void> {
    const fresh: RawShaderMaterial[] = this.deep ? [this.slopes] : [];
    for (const d of list) {
      if (this.brushes.has(d.recipe)) continue;
      const m = this.brush(paint(d.recipe));
      this.brushes.set(d.recipe, m);
      fresh.push(m);
    }
    const { renderer: r } = this;
    await new Translator(r).each(fresh.map((m) => ({
      m,
      ask: () => {
        r.setRenderTarget(this.draft(256));
        const done = r.compileAsync(new Mesh(this.sheet.geometry, m), this.camera);
        r.setRenderTarget(null);
        return done;
      },
    })));
  }
  draw(d: Drawn, metres: number, size: number): { maps: Maps; own: WebGLRenderTarget } {
    const own = new WebGLRenderTarget(size, size, { count: this.deep ? 2 : 1, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, anisotropy: this.sharp, colorSpace: SRGBColorSpace });
    if (this.deep) own.textures[1]!.colorSpace = NoColorSpace;
    const m = this.brushes.get(d.recipe)!;
    (m.uniforms.uA!.value as Vector3).set(...d.a);
    (m.uniforms.uB!.value as Vector3).set(...d.b);
    (m.uniforms.uD!.value as Vector3).set(...d.c);
    m.uniforms.uK!.value = d.k;
    m.uniforms.uSize!.value = this.slopes.uniforms.uSize!.value = size;
    const draft = this.draft(size);
    const before = this.renderer.getRenderTarget();
    this.run(m, this.deep ? draft : own);
    if (this.deep) {
      this.slopes.uniforms.uPaint!.value = draft.textures[0];
      this.slopes.uniforms.uH!.value = draft.textures[1];
      // Two dots apart, so half of it for each.
      this.slopes.uniforms.uPush!.value = (d.deep * size) / metres / 2;
      this.run(this.slopes, own);
    }
    this.renderer.setRenderTarget(before);
    return { maps: { uC: own.textures[0]!, ...(this.deep ? { uN: own.textures[1]! } : {}) }, own };
  }
  private run(m: RawShaderMaterial, to: WebGLRenderTarget): void {
    this.sheet.material = m;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.scene, this.camera);
  }
  dispose(): void {
    for (const m of this.brushes.values()) m.dispose();
    this.slopes.dispose();
    this.dice.dispose();
    this.clouds.dispose();
    for (const t of this.drafts.values()) t.dispose();
  }
}

/** Boughs, bushes, grass and vines of a land in one picture. */
export function leaves(f: Flora, size: number, sharp: number): Texture {
  const map = new CanvasTexture(leafSheet(f, size));
  map.flipY = false;
  map.colorSpace = SRGBColorSpace;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.wrapS = map.wrapT = ClampToEdgeWrapping;
  map.anisotropy = sharp;
  return map;
}
