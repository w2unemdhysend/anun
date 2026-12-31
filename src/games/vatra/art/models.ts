import { BufferAttribute, BufferGeometry, Mesh, type Material, type Object3D, type Texture } from 'three';
import assets from 'virtual:vatra-assets';
import type { BiomeId } from '../world/plan';

/** A model is called what its file is called: k-column. Whoever puts a file of the same name there replaces it. */
const FOLDER = `${import.meta.env.BASE_URL}assets/vatra/models/`;
/** What is in that folder, as the build has seen it: only the names go into the game. */
const files = assets.filter((f) => f.endsWith('.glb')).map((f) => f.slice(f.lastIndexOf('/') + 1));
const HERE: ReadonlySet<string> = new Set(files);

/** What a corner is made of, see stage/pieces.ts. LEAF is only in files: carved leaves are gilded in one land and stone in the next. */
const [TRIM, GOLD, LEAF] = [1, 2, 8];
/** A model somebody else made says it by the names of its materials. */
const NAMES: readonly [RegExp, number][] = [[/gold|gilt|brass/i, GOLD], [/iron|steel|metal/i, 7], [/wood|beam|plank/i, 5], [/dark|hole|void/i, 6], [/glow|ember|coal/i, 4], [/rough|rock|rubble|brick/i, 0]];
/** Where leaves of capitals are gilded. */
const GILDED: ReadonlySet<BiomeId> = new Set(['nave', 'citadel', 'astral', 'dunes']);

/** The corners of one level, once for all places that stand on it. */
interface Shape {
  position: Float32Array;
  normal: Float32Array;
  uv: Float32Array;
  occ: Uint8Array;
  mat: Uint8Array;
  leaves: boolean;
  index: Uint32Array | Uint16Array;
}
export interface Sheet {
  n: Texture;
  o: Texture;
}
export type Fetch = (url: string) => Promise<Object3D>;

export const known = (name: string): boolean => HERE.has(`${name}.glb`);
export const modelNames = (): string[] => files.map((f) => f.slice(0, -4));

/** Draco and glTF are fetched with the first model, never before. */
let reader: Promise<Fetch> | null = null;
function gltf(): Promise<Fetch> {
  reader ??= Promise.all([import('three/examples/jsm/loaders/GLTFLoader.js'), import('three/examples/jsm/loaders/DRACOLoader.js')]).then(([{ GLTFLoader }, { DRACOLoader }]) => {
    const draco = new DRACOLoader().setDecoderPath(`${import.meta.env.BASE_URL}assets/vatra/draco/`).setWorkerLimit(3);
    const loader = new GLTFLoader().setDRACOLoader(draco);
    return async (url: string) => (await loader.loadAsync(url)).scene;
  });
  reader.catch(() => (reader = null));
  return reader;
}

/** A file as it is, with every attribute its corners have, for whoever has a shader of their own. null: there is no such file. */
export const rawModel = async (name: string): Promise<Object3D | null> => (known(name) ? (await gltf())(`${FOLDER}${name}.glb`) : null);

/** Whether a file says where its corners look. Those with a picture of the chisel leave it out: there every normal is the same. */
function aims(g: BufferGeometry): boolean {
  const n = g.getAttribute('normal');
  if (!n) return false;
  for (let i = 1; i < n.count; i += 7) if (Math.abs(n.getX(i) - n.getX(0)) + Math.abs(n.getY(i) - n.getY(0)) + Math.abs(n.getZ(i) - n.getZ(0)) > 0.01) return true;
  return n.count < 12;
}
/** Everything of one level in one list of corners, whatever it was made of. */
export function shapeOf(root: Object3D): Shape | null {
  const parts: { g: BufferGeometry; own: boolean; mat: number }[] = [];
  root.updateWorldMatrix(true, true);
  root.traverse((q) => {
    if (!(q instanceof Mesh)) return;
    const name = (q.material as Material | undefined)?.name ?? '';
    const g = (q.geometry as BufferGeometry).clone().applyMatrix4(q.matrixWorld);
    parts.push({ g, own: !!g.getAttribute('color') && !name, mat: NAMES.find(([r]) => r.test(name))?.[1] ?? TRIM });
  });
  const n = parts.reduce((s, q) => s + q.g.getAttribute('position').count, 0);
  if (!n) return null;
  const count = parts.reduce((s, q) => s + (q.g.getIndex()?.count ?? q.g.getAttribute('position').count), 0);
  const out: Shape = { position: new Float32Array(n * 3), normal: new Float32Array(n * 3), uv: new Float32Array(n * 2).fill(-1), occ: new Uint8Array(n * 4), mat: new Uint8Array(n * 4), leaves: false, index: n < 65536 ? new Uint16Array(count) : new Uint32Array(count) };
  let [v, t] = [0, 0];
  for (const { g, own, mat } of parts) {
    const [p, uv, told, index] = [g.getAttribute('position'), g.getAttribute('uv'), g.getAttribute('color'), g.getIndex()];
    if (!aims(g)) g.computeVertexNormals();
    const normal = g.getAttribute('normal');
    for (let i = 0; i < p.count; i++, v++) {
      out.position.set([p.getX(i), p.getY(i), p.getZ(i)], v * 3);
      out.normal.set([normal.getX(i), normal.getY(i), normal.getZ(i)], v * 3);
      // Pictures of others lie elsewhere, so only what we have baked ourselves looks at our sheet.
      if (own && uv && uv.getX(i) >= 0) out.uv.set([uv.getX(i), uv.getY(i)], v * 2);
      const m = own ? Math.round(told!.getX(i) * 16) : mat;
      out.mat[v * 4] = m;
      if (m === LEAF) out.leaves = true;
      out.occ[v * 4] = own ? Math.round(told!.getY(i) * 255) : 255;
      out.occ[v * 4 + 1] = own ? Math.round(told!.getZ(i) * 255) : 0;
    }
    const from = v - p.count;
    for (let i = 0, m = index?.count ?? p.count; i < m; i++) out.index[t++] = from + (index ? index.getX(i) : i);
    g.dispose();
  }
  return out;
}

/** The sand around the fallen head was made as a flat square, and dunes are not flat: from so many metres on it goes down below them. */
const SAND = { 'k-colossus': 1.15 } as Readonly<Record<string, number>>;
function sunk({ position, normal, mat }: Shape, from: number): void {
  for (let v = 0; v * 3 < position.length; v++) {
    const [x, z] = [position[v * 3]!, position[v * 3 + 2]!];
    const far = Math.hypot(x, z) - from;
    if (mat[v * 4] !== 0 || far <= 0) continue;
    position[v * 3 + 1]! -= 1.1 * far * far + 0.25 * far;
    // As steep as that it looks outwards.
    const out = (2.2 * far + 0.25) / Math.hypot(x, z);
    const n = [normal[v * 3]! + x * out, normal[v * 3 + 1]!, normal[v * 3 + 2]! + z * out] as const;
    const l = Math.hypot(...n) || 1;
    normal.set([n[0] / l, n[1] / l, n[2] / l], v * 3);
  }
}

/** Sculpted shapes by their names, from fine to coarse. What is not there is not asked for: then the code builds something simpler. */
export class Models {
  private readonly shapes = new Map<string, Shape[]>();
  private readonly jobs = new Map<string, Promise<void>>();

  constructor(private readonly fetch: () => Promise<Fetch> = gltf) {}

  has(name: string): boolean {
    return this.shapes.has(name);
  }
  /** `from`: the finest level that is needed, so that a phone keeps only the small ones. */
  async load(names: Iterable<string>, from = 0): Promise<void> {
    await Promise.all([...new Set(names)].filter(known).map((name) => {
      let job = this.jobs.get(name);
      if (!job) {
        job = this.fetch().then((f) => f(`${FOLDER}${name}.glb`)).then((scene) => {
          const list: Shape[] = [];
          for (let l = 0; l < 3; l++) {
            const node = scene.getObjectByName(`lod${l}`);
            const shape = node ? shapeOf(node) : l === 0 ? shapeOf(scene) : null;
            if (shape && SAND[name]) sunk(shape, SAND[name]!);
            if (shape && (l >= from || !list.length)) {
              if (l <= from) list.length = 0;
              list.push(shape);
            }
          }
          if (list.length) this.shapes.set(name, list);
        });
        this.jobs.set(name, job);
        // Without it a simpler shape stands there, and the next place may try again.
        job.catch(() => this.jobs.delete(name));
      }
      return job.catch(() => {});
    }));
  }
  /** Geometry of its own for whoever asks: the numbers are shared, what lies on the card is not. */
  lods(name: string, land?: BiomeId): BufferGeometry[] | null {
    const list = this.shapes.get(name);
    if (!list) return null;
    const leaf = land && GILDED.has(land) ? GOLD : TRIM;
    return list.map((s) => {
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(s.position, 3));
      g.setAttribute('normal', new BufferAttribute(s.normal, 3));
      g.setAttribute('uv', new BufferAttribute(s.uv, 2));
      g.setAttribute('aOcc', new BufferAttribute(s.occ, 4, true));
      g.setAttribute('aMat', new BufferAttribute(s.leaves ? s.mat.map((m) => (m === LEAF ? leaf : m)) : s.mat, 4));
      g.setIndex(new BufferAttribute(s.index, 1));
      return g;
    });
  }
  dispose(): void {
    this.shapes.clear();
    this.jobs.clear();
  }
}
