import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, DataTexture, FloatType, InstancedBufferGeometry, NearestFilter, RGBAFormat } from 'three';
import type { Joint } from './poses';

/** A baked figure or thing: its corners belong to joints, see scripts/vatra/models.py. */
export interface Model {
  joints: Joint[];
  scale: number;
  /** Fine and coarse. */
  lods: BufferGeometry[];
  /** Whatever else its file says (art/gearMeshes.ts). */
  more?: object;
}

export function unpack(raw: ArrayBuffer): Model {
  const long = new DataView(raw).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, long))) as { joints: Joint[]; scale: number; form?: number; lods: { verts: number; faces: number; wide: number }[] };
  let at = 4 + long;
  const lods = head.lods.map(({ verts, faces, wide }) => {
    const from = new DataView(raw, at, verts * 16);
    const [p, n, t, j] = [new Int16Array(verts * 4), new Int8Array(verts * 4), new Uint16Array(verts * 2), new Uint8Array(verts * 4)];
    for (let i = 0; i < verts; i++) {
      const o = i * 16;
      for (let q = 0; q < 3; q++) p[i * 4 + q] = from.getInt16(o + q * 2, true);
      for (let q = 0; q < 3; q++) n[i * 4 + q] = from.getInt8(o + 8 + q);
      // The number of the joint travels with the normal.
      n[i * 4 + 3] = from.getUint8(o + 6);
      if (head.form === 2) {
        // The second joint, 5 bits of how much it pulls, 3 bits of the group.
        const more = from.getUint8(o + 11);
        j[i * 4] = from.getUint8(o + 7);
        j[i * 4 + 1] = more & 31;
        j[i * 4 + 2] = more >> 5;
      }
      t[i * 2] = from.getUint16(o + 12, true);
      t[i * 2 + 1] = from.getUint16(o + 14, true);
    }
    at += verts * 16;
    const count = faces * 3;
    const index = wide === 2 ? new Uint16Array(raw.slice(at, at + count * 2)) : new Uint32Array(raw.slice(at, at + count * 4));
    at += Math.ceil((count * wide) / 4) * 4;
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(p, 4, true));
    g.setAttribute('aN', new BufferAttribute(n, 4, true));
    g.setAttribute('uv', new BufferAttribute(t, 2, true));
    g.setAttribute('aJ', new BufferAttribute(j, 4));
    g.setIndex(new BufferAttribute(index, 1));
    return g;
  });
  return { joints: head.joints, scale: head.scale, lods, more: head };
}

export async function model(url: string): Promise<Model> {
  const reply = await fetch(url);
  if (!reply.ok || !reply.body) throw new Error(`${url}: ${reply.status}`);
  return unpack(await new Response(reply.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

/** Struck, burning, frozen, how much of it is gone: 0 to 1 each. */
export type How = readonly [number, number, number, number];
/** A tint, and how strongly its own lights glow. */
export type Hue = readonly [number, number, number, number];
/** What it does not wear (one bit for each group of its model), how wet it is, how sooty, how much stronger its own light burns. */
export type More = readonly [number, number, number, number];
/** What light a blow leaves: from which side it came (radians in the world, or ANYWHERE), and its colour. How strong is in How. */
export type Blow = readonly [number, number, number, number];
export const ANYWHERE = 9;
export const PLAIN: How = [0, 0, 0, 0];
export const SELF: Hue = [1, 1, 1, 1];
export const DRESSED: More = [0, 0, 0, 0];
export const UNSTRUCK: Blow = [ANYWHERE, 1, 0.78, 0.5];
type M = readonly number[];

/** Cloth of those who only stand there hangs as one piece. */
const ABOVE: { [K in Joint]?: Joint } = { cloak1: 'cloak', cloak2: 'cloak', cloak3: 'cloak', robe_r: 'robe', robe_l: 'robe', hem_r: 'robe', hem_l: 'robe', tab: 'robe', tab1: 'robe', tail: 'head', tail1: 'head' };

/** Many of one model in one call: the joints of each stand in a line of a picture that the graphics card reads. */
export class Row {
  readonly geometry = new InstancedBufferGeometry();
  /** What throws the shadow: the same, or the coarse one. */
  readonly shade: InstancedBufferGeometry;
  readonly bones: DataTexture;
  private readonly data: Float32Array;
  readonly wide: number;
  count = 0;

  constructor(
    of: BufferGeometry,
    private readonly joints: readonly Joint[],
    readonly most: number,
    coarse?: BufferGeometry,
  ) {
    this.shade = coarse ? new InstancedBufferGeometry() : this.geometry;
    for (const [to, from] of [[this.geometry, of], [this.shade, coarse ?? of]] as const) {
      for (const [name, a] of Object.entries(from.attributes)) to.setAttribute(name, a);
      to.setIndex(from.getIndex());
      to.instanceCount = 0;
    }
    this.wide = joints.length * 3;
    this.data = new Float32Array((this.wide + 4) * most * 4);
    this.bones = new DataTexture(this.data, this.wide + 4, most, RGBAFormat, FloatType);
    this.bones.minFilter = this.bones.magFilter = NearestFilter;
    this.bones.wrapS = this.bones.wrapT = ClampToEdgeWrapping;
    this.bones.generateMipmaps = false;
    this.bones.needsUpdate = true;
  }

  /** At a place, turned around the upright axis, larger or smaller. A joint the pose does not know follows the first one. */
  add(pose: Partial<Record<Joint, M>>, x: number, y: number, z: number, turn: number, size: number, how: How = PLAIN, hue: Hue = SELF, more: More = DRESSED, blow: Blow = UNSTRUCK): boolean {
    if (this.count >= this.most) return false;
    const d = this.data;
    let o = this.count++ * (this.wide + 4) * 4;
    const c = Math.cos(turn) * size;
    const s = Math.sin(turn) * size;
    for (const j of this.joints) {
      const m = pose[j] ?? pose[ABOVE[j] ?? 'root'] ?? pose.root ?? ONE;
      for (let q = 0; q < 4; q++) {
        const a = m[q]!;
        const b = m[4 + q]!;
        const e = m[8 + q]!;
        const w = q === 3 ? 1 : 0;
        d[o + q] = c * a + s * e + w * x;
        d[o + 4 + q] = size * b + w * y;
        d[o + 8 + q] = -s * a + c * e + w * z;
      }
      o += 12;
    }
    d.set(how, o);
    d.set(hue, o + 4);
    d.set(more, o + 8);
    d.set(blow, o + 12);
    return true;
  }
  /** Of the one that has just come: how much of an outline is left of it behind a wall, 0 to 3. */
  behind(much: number): void {
    if (much) this.data[((this.count - 1) * (this.wide + 4) + this.wide + 2) * 4]! += 256 * much;
  }
  /** The same with matrices that are in the world already. */
  lay(ms: readonly M[], how: How, hue: Hue, more: More = DRESSED): boolean {
    if (this.count >= this.most) return false;
    let o = this.count++ * (this.wide + 4) * 4;
    for (const m of ms) {
      this.data.set(m, o);
      o += 12;
    }
    this.data.set(how, o);
    this.data.set(hue, o + 4);
    this.data.set(more, o + 8);
    this.data.set(UNSTRUCK, o + 12);
    return true;
  }
  flush(): void {
    this.geometry.instanceCount = this.shade.instanceCount = this.count;
    if (this.count) this.bones.needsUpdate = true;
  }
  dispose(): void {
    this.geometry.dispose();
    this.shade.dispose();
    this.bones.dispose();
  }
}
const ONE: M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
