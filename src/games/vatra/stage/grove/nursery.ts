import { BufferAttribute, GLSL3, LinearFilter, LinearMipmapLinearFilter, Mesh, NoBlending, NoColorSpace, OrthographicCamera, PlaneGeometry, RawShaderMaterial, RepeatWrapping, Scene, SRGBColorSpace, WebGLArrayRenderTarget, type BufferGeometry, type Object3D, type Texture, type WebGLRenderer } from 'three';
import { rawModel } from '../../art/models';
import { BASE, type Store } from '../../rendering/store';
import type { Grade } from '../../rendering/tiers';
import baked from './baked.json';
import { crown, joined, type Corners, type CrownInfo, type Cut } from './crown';
import { FEET, footing, strands } from './roots';

/** What scripts/vatra/grove.mjs has grown. */
export type Sort = keyof typeof baked;
export interface Baked {
  kind: string;
  low: number;
  high: number;
  wide: number;
  tris: number[];
  crown: CrownInfo | null;
  bark?: string;
  leaf?: string;
  spray?: string;
}
export const BAKED = baked as unknown as Readonly<Record<Sort, Baked>>;
export const SORTS_BAKED = Object.keys(baked) as Sort[];

/** Fibres, ribs, gills and grain for everything whose colour lies in its corners. */
export const FINE_SKIN = 'agaric-fine';
export interface Sheets {
  names: string[];
  /** Colour; alpha: what is leaf, or how open the bark lies. */
  colour: Texture;
  /** Slopes in x and y, light in the joints; for leaves how much goes through them. null where nobody looks so close. */
  rough: Texture | null;
}

const STACK = /* glsl */ `
precision highp float;
in vec2 vUv;
layout(location = 0) out vec4 o;
uniform sampler2D uC, uN;
uniform float uWhat, uLevel;
void main() {
  vec4 c = textureLod(uC, vUv, uLevel), n = textureLod(uN, vUv, uLevel);
  // Measured: smaller pictures hide as much as the large one, all but a little. More would close every crown to a lump.
  n.r = min(1.0, n.r * (1.0 + uLevel * 0.015));
  // 0: colour, and what is leaf in alpha. 1: everything else.
  o = uWhat < 0.5 ? vec4(c.rgb, n.r) : uWhat < 1.5 ? vec4(c.rgb, n.b) : n;
}`;

const skinsOf = (names: Iterable<Sort>): string[] => {
  const out = new Set<string>([FINE_SKIN]);
  for (const n of names) for (const k of ['bark', 'leaf', 'spray'] as const) if (BAKED[n][k]) out.add(BAKED[n][k]);
  return [...out].sort();
};

/** Shapes stay for good: they are small, and every place needs them again. By name and by the first level a device has use for. */
const shapes = new Map<string, Promise<Corners[] | null>>();
const here = new Map<string, Corners[]>();
const firstOf = (grade: Grade): number => (grade.fine === 0 ? 2 : grade.fine === 1 ? 1 : 0);

const all = new WeakMap<Store, Nursery>();
/** One for every graphics card in use. */
export function nurseryOf(store: Store): Nursery {
  let n = all.get(store);
  if (!n) all.set(store, (n = new Nursery()));
  return n;
}
/** Stems whose picture is a quarter of a sheet. */
const FUNGI: ReadonlySet<Sort> = new Set<Sort>(['giant', 'parasol', 'funnel', 'spire']);
/** Pictures live as long as a place stands on them. */
export class Nursery {
  private readonly sheets = new Map<string, { job: Promise<void>; users: number; own: WebGLArrayRenderTarget[]; done: Sheets | null }>();

  /** The levels of a plant from near to far. A phone knows only the last one. */
  lods(name: Sort, grade: Grade): Corners[] | null {
    return here.get(`${name}${firstOf(grade)}`) ?? null;
  }
  picture(names: Iterable<Sort>): Sheets | null {
    return this.sheets.get(skinsOf(names).join())?.done ?? null;
  }
  async fetch(names: readonly Sort[], grade: Grade, store: Store): Promise<void> {
    const from = firstOf(grade);
    await Promise.all([...names.map((n) => this.shape(n, from).catch(() => null)), this.paint(skinsOf(names), grade, store).catch(() => null)]);
  }
  hold(names: Iterable<Sort>, by: 1 | -1): void {
    const key = skinsOf(names).join();
    const q = this.sheets.get(key);
    if (!q) return;
    q.users += by;
    if (q.users > 0) return;
    for (const t of q.own) t.dispose();
    this.sheets.delete(key);
  }

  private shape(name: Sort, from: number): Promise<Corners[] | null> {
    const key = `${name}${from}`;
    let job = shapes.get(key);
    if (!job) {
      job = this.grown(name, from).then((q) => {
        if (q) here.set(key, q);
        return q;
      });
      shapes.set(key, job);
      job.catch(() => shapes.delete(key));
    }
    return job;
  }
  private async grown(name: Sort, from: number): Promise<Corners[] | null> {
    const { crown: info, spray } = BAKED[name];
    const [scene, leaves] = await Promise.all([rawModel(`g-${name}`), info ? unpacked(`${BASE}assets/vatra/models/g-${name}.leaf`) : null]);
    if (!scene) return null;
    const out: Corners[] = [];
    for (let l = 0; l < 3; l++) {
      const parts: Corners[] = [];
      const wood = l < from ? null : cornersOf(scene.getObjectByName(`lod${l}`));
      if (wood) parts.push(wood);
      const foot = wood && FEET[name] && footing(wood, FEET[name], l, FUNGI.has(name));
      if (foot) parts.push(foot);
      if (name === 'vine' && wood) parts.push(strands(l));
      if (leaves && info && l >= from) {
        const cut: Cut = l === 2 ? 'flat' : l === 1 || spray ? 'bow' : 'fold';
        parts.push(crown(leaves, info, l, cut));
      }
      if (parts.length) out.push(joined(parts));
    }
    scene.traverse((q) => void (q as Mesh).geometry?.dispose());
    return out.length ? out : null;
  }

  private paint(names: string[], grade: Grade, store: Store): Promise<void> {
    const key = names.join();
    let q = this.sheets.get(key);
    if (!q) {
      const own: WebGLArrayRenderTarget[] = [];
      q = { users: 0, own, done: null, job: Promise.resolve() };
      const mine = q;
      mine.job = this.stacked(names, grade, store, own).then((done) => void (mine.done = done));
      this.sheets.set(key, q);
      q.job.catch(() => this.sheets.delete(key));
    }
    return q.job;
  }
  private async stacked(names: string[], grade: Grade, store: Store, own: WebGLArrayRenderTarget[]): Promise<Sheets> {
    const size = grade.tex >= 1024 ? 512 : 256;
    const at = (n: string, end: string): Promise<Texture> => store.picture(`${BASE}textures/vatra/grove/${n}-${end}.webp`, end === 'c', { size });
    const maps = await Promise.all(names.map((n) => Promise.all([at(n, 'c'), at(n, 'n')])));
    const { renderer } = store as unknown as { renderer: WebGLRenderer };
    const target = (srgb: boolean): WebGLArrayRenderTarget => {
      const t = new WebGLArrayRenderTarget(size, size, names.length, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, anisotropy: grade.detail > 1 ? 4 : 1, colorSpace: srgb ? SRGBColorSpace : NoColorSpace });
      // Every level is drawn below, from the levels of the single picture.
      t.texture.mipmapsAutoUpdate = false;
      own.push(t);
      return t;
    };
    const [colour, rough] = [target(true), grade.detail > 1 ? target(false) : null];
    const m = new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: 'precision highp float;\nin vec3 position;\nout vec2 vUv;\nvoid main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: STACK, depthTest: false, depthWrite: false, blending: NoBlending, uniforms: { uC: { value: null }, uN: { value: null }, uWhat: { value: 0 }, uLevel: { value: 0 } } });
    const quad = new Mesh(new PlaneGeometry(2, 2), m);
    quad.frustumCulled = false;
    const scene = new Scene();
    scene.add(quad);
    const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const before = renderer.getRenderTarget();
    maps.forEach(([c, n], i) => {
      m.uniforms.uC!.value = c;
      m.uniforms.uN!.value = n;
      const bark = names[i]!.endsWith('bark') || names[i]!.endsWith('fine');
      for (const [t, what] of [[colour, bark ? 1 : 0], [rough, 2]] as const) {
        if (!t) continue;
        m.uniforms.uWhat!.value = what;
        for (let level = 0, wide = size; wide >= 1; level++, wide >>= 1) {
          m.uniforms.uLevel!.value = level;
          t.viewport.set(0, 0, wide, wide);
          t.scissor.set(0, 0, wide, wide);
          renderer.setRenderTarget(t, i, level);
          renderer.render(scene, camera);
        }
      }
    });
    renderer.setRenderTarget(before);
    m.dispose();
    quad.geometry.dispose();
    for (const q of maps.flat()) q.dispose();
    return { names, colour: colour.texture, rough: rough?.texture ?? null };
  }
}

async function unpacked(url: string): Promise<Uint8Array> {
  const reply = await fetch(url);
  if (!reply.ok || !reply.body) throw new Error(`${url}: ${reply.status}`);
  return new Uint8Array(await new Response(reply.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
}

/** What grove_pack.py has put into a level, packed as small as the card wants it. */
function cornersOf(root: Object3D | undefined): Corners | null {
  const mesh = root as Mesh<BufferGeometry> | undefined;
  const g = mesh?.geometry;
  const [p, n, uv, how, tint] = ['position', 'normal', 'uv', 'uv1', 'color'].map((k) => g?.getAttribute(k)) as BufferAttribute[];
  const index = g?.getIndex();
  if (!p || !n || !uv || !how || !tint || !index) return null;
  const out: Corners = { position: new Float32Array(p.count * 3), normal: new Int8Array(p.count * 4), uv: new Float32Array(p.count * 2), how: new Uint8Array(p.count * 4), tint: new Uint8Array(p.count * 4), index: new Uint32Array(index.array) };
  const byte = (v: number): number => Math.round(Math.min(1, Math.max(0, v)) * 255);
  for (let i = 0; i < p.count; i++) {
    out.position.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3);
    out.normal.set([Math.round(n.getX(i) * 127), Math.round(n.getY(i) * 127), Math.round(n.getZ(i) * 127), 0], i * 4);
    out.uv.set([uv.getX(i), uv.getY(i)], i * 2);
    const q = how.getY(i) * 3;
    const what = Math.min(2, Math.floor(q));
    out.how.set([byte(how.getX(i)), byte(q - what), what === 0 ? 0 : what === 1 ? 128 : 255, byte(tint.getW(i))], i * 4);
    out.tint.set([byte(tint.getX(i)), byte(tint.getY(i)), byte(tint.getZ(i)), 255], i * 4);
  }
  return out;
}
