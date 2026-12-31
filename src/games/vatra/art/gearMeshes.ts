import { BufferAttribute, BufferGeometry, Object3D, Vector3, type Mesh, type Texture } from 'three';
import { pathsOf, type PathId } from '../classes/paths';
import { LOOKS, RARITIES, SLOTS, type EmberId, type GearLook, type GearSlot } from '../equipment/types';
import type { ClassId } from '../player/classes';
import { armOf, type Arm } from '../stage/arms';
import { model, Row, type Model } from '../stage/figures';
import type { Joint } from '../stage/poses';
import type { Uniforms } from '../rendering/shared';
import { BASE, type Store } from '../rendering/store';
import type { Grade } from '../rendering/tiers';
import told from './gearHues.json';

/**
 * What heroes wear, as pictures and corners. Every piece is a small file of its own (public/vatra/3d/gear, made by scripts/vatra/gear), all of them
 * read one set of pictures, and what one hero wears is put together into one mesh: one more call for each hero, however much they wear.
 */

/** All pieces count the same joints, so that they can be put behind each other. The last five are no joints of a body (stage/hung.ts): what the left hand has, what hangs from it, and what circles around somebody. */
export const JOINTS = ['hips', 'chest', 'head', 'waist', 'neck', 'cloak', 'cloak1', 'cloak2', 'cloak3', 'robe', 'robe_r', 'robe_l', 'hem_r', 'hem_l', 'tab', 'tab1',
  'arm_r', 'arm_l', 'sleeve_r', 'sleeve_l', 'fore_r', 'fore_l', 'hand_r', 'hand_l', 'pad_r', 'pad_l', 'thigh_r', 'thigh_l', 'knee_r', 'knee_l', 'shin_r', 'shin_l', 'foot_r', 'foot_l',
  'off', 'hang', 'orb1', 'orb2', 'orb3'] as const;
/** What a corner is made of, for its colour. The first eight come out of the files; ice and small bolts are only ever grown here. */
export const KINDS = ['plain', 'cloth', 'second', 'steel', 'skin', 'hair', 'leather', 'lit', 'ice', 'arc'] as const;
type Kind = (typeof KINDS)[number];
/** Which group of the body of a hero belongs to which place (`Figure.slot` in scripts/vatra/plates.py). 0 stays on: sleeves, trousers, a quiver. */
export const GROUP: { readonly [K in GearSlot]?: number } = { head: 1, chest: 2, shoulders: 3, cloak: 4, hands: 5, feet: 6, belt: 7 };

/** Everybody has a face of their own. It goes with the head, and comes back as a piece where a hood or a circlet leaves it free. These wear their hair long. */
const LONG: ReadonlySet<ClassId> = new Set<ClassId>(['cleric', 'reaper', 'artificer']);
/** Wide and deep: how much a piece is let out for somebody. What they keep on under it is as thick for all of them, so this is little. */
const FIT: { readonly [K in ClassId]?: { readonly [S in GearSlot]?: readonly [number, number] } } = {};

export interface Part {
  name: string;
  /** Number of its place in SLOTS. */
  slot: number;
  /** Not worn: it has grown out of a piece. The how-manieth of its places. */
  grows?: number;
  kind?: Kind;
  fit?: readonly [number, number];
}
export interface Outfit {
  /** Which groups of the own body are not drawn, one bit each. */
  hide: number;
  parts: Part[];
}

/** What has to be drawn for somebody who looks like this. */
export function outfit(cls: ClassId, dress: GearLook): Outfit {
  const parts: Part[] = [];
  let hide = 0;
  let circles = false;
  const { look, ember } = dress;
  SLOTS.forEach((s, slot) => {
    const own = look[s];
    if (s === 'main' || own === 'own' || !(LOOKS[s] as readonly string[]).includes(own)) return;
    const group = GROUP[s];
    if (group) hide |= 1 << group;
    const fit = FIT[cls]?.[s];
    if (s === 'ring1' || s === 'ring2') parts.push({ name: s === 'ring1' ? 'ring-r' : 'ring-l', slot });
    else parts.push({ name: `${s}-${own}`, slot, ...(fit && { fit }) });
    if (s === 'head' && (own === 'hood' || own === 'circlet')) {
      parts.push({ name: `face-${cls}`, slot });
      if (own === 'circlet') parts.push({ name: LONG.has(cls) ? 'hair-long' : 'hair', slot });
      if (cls === 'warlock') parts.push({ name: 'beard', slot });
    }
    const e = ember[s];
    if (s === 'ring1' || s === 'ring2' || !e) return;
    if (e === 'glacial') for (let i = 0; i < 4; i++) parts.push({ name: i % 2 ? 'ice-2' : 'ice-1', slot, grows: i, kind: 'ice' });
    if (e === 'storm') for (let i = 0; i < 3; i++) parts.push({ name: i % 2 ? 'arc-2' : 'arc-1', slot, grows: i, kind: 'arc' });
    if (e === 'gravi' && !circles) {
      circles = true;
      parts.push({ name: 'shard', slot });
    }
  });
  return { hide, parts };
}

/** What a hero holds in the right hand, or in both. */
export function mainOf(cls: ClassId, dress: GearLook | undefined, path: PathId | null, level: number, loop: number): Arm {
  switch (dress?.look.main) {
    case 'plain': return `${cls}-arm`;
    case 'high': return `${cls}-arm-high`;
    case 'first': return `${cls}-arm-${pathsOf(cls)[0]}`;
    case 'second': return `${cls}-arm-${pathsOf(cls)[1]}`;
    case 'blade': if (cls === 'warrior') return 'warrior-arm-blade';
  }
  return armOf(cls, path, level, loop);
}

/* ------------------------------------------------------------ one mesh out of many */

/** A place as the scripts write it: three columns of a turn, then where it is; z points upwards there. */
type Placed = readonly number[];
/** What the files of the gear say besides the mesh. */
export interface Piece extends Model {
  more?: {
    /** The stones that are set into it: joint, place, size. */
    stones?: [number, Placed, number][];
    /** Open places that look outwards, for whatever grows out of it: joint, where, which way. */
    spots?: [number, number, number, number, number, number, number][];
  };
}
export interface Bit {
  piece: Piece;
  slot: number;
  /** Instead of what its file says. */
  kind?: number;
  /** All of it moves to this joint. */
  to?: { joint: number; at: Placed };
  fit?: readonly [number, number];
}

/** Puts pieces behind each other. The place and the stuff of a corner are in its fourth byte: the shader takes colours and light from there. */
export function sew(bits: readonly Bit[], lod: number): { geometry: BufferGeometry; scale: number } {
  const from = bits.map((b) => b.piece.lods[lod] ?? b.piece.lods.at(-1)!);
  const [corners, count] = [from.reduce((n, g) => n + g.getAttribute('position').count, 0), from.reduce((n, g) => n + g.getIndex()!.count, 0)];
  let scale = 0;
  for (const b of bits) scale = Math.max(scale, b.to ? b.piece.scale * 1.75 + Math.hypot(b.to.at[9]!, b.to.at[10]!, b.to.at[11]!) : b.piece.scale * Math.max(1, ...(b.fit ?? [])));
  const [p, n, t, j] = [new Int16Array(corners * 4), new Int8Array(corners * 4), new Uint16Array(corners * 2), new Uint8Array(corners * 4)];
  const index = corners < 65536 ? new Uint16Array(count) : new Uint32Array(count);
  let [o, w] = [0, 0];
  bits.forEach((b, k) => {
    const g = from[k]!;
    const [P, N, T, J, I] = [g.getAttribute('position').array, g.getAttribute('aN').array, g.getAttribute('uv').array, g.getAttribute('aJ').array, g.getIndex()!.array];
    const many = P.length / 4;
    const s = b.piece.scale / scale;
    const [wide, deep] = b.fit ?? [1, 1];
    t.set(T, o * 2);
    for (let i = 0; i < I.length; i++) index[w + i] = I[i]! + o;
    const m = b.to?.at;
    for (let i = 0; i < many; i++) {
      const [a, d] = [i * 4, (o + i) * 4];
      let [x, y, z] = [P[a]! * s * wide, P[a + 1]! * s, P[a + 2]! * s * deep];
      let [u, v, q] = [N[a]!, N[a + 1]!, N[a + 2]!];
      if (m) {
        // (x, y, z) here is (x, -z, y) there.
        [x, y, z] = [m[0]! * x - m[3]! * z + m[6]! * y, m[2]! * x - m[5]! * z + m[8]! * y, -(m[1]! * x - m[4]! * z + m[7]! * y)];
        const by = 32767 / scale;
        [x, y, z] = [x + m[9]! * by, y + m[11]! * by, z - m[10]! * by];
        [u, v, q] = [m[0]! * u - m[3]! * q + m[6]! * v, m[2]! * u - m[5]! * q + m[8]! * v, -(m[1]! * u - m[4]! * q + m[7]! * v)];
        const long = 127 / Math.max(1e-6, Math.hypot(u, v, q));
        [u, v, q] = [u * long, v * long, q * long];
      }
      [p[d], p[d + 1], p[d + 2]] = [x, y, z];
      [n[d], n[d + 1], n[d + 2], n[d + 3]] = [u, v, q, b.to ? b.to.joint : N[a + 3]!];
      [j[d], j[d + 1], j[d + 3]] = [b.to ? 0 : J[a]!, b.to ? 0 : J[a + 1]!, b.slot | ((b.kind ?? J[a + 2]!) << 4)];
    }
    o += many;
    w += I.length;
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(p, 4, true));
  geometry.setAttribute('aN', new BufferAttribute(n, 4, true));
  geometry.setAttribute('uv', new BufferAttribute(t, 2, true));
  geometry.setAttribute('aJ', new BufferAttribute(j, 4));
  geometry.setIndex(new BufferAttribute(index, 1));
  return { geometry, scale };
}

/** A place on a surface, and something that grows out of it: its own upright axis is the way the surface looks. */
function rooted([joint, x, y, z, u, v, w]: readonly [number, number, number, number, number, number, number], spin: number): { joint: number; at: Placed } {
  const c = new Vector3(u, v, w).normalize();
  const a = new Vector3(Math.abs(c.z) < 0.9 ? 0 : 1, 0, Math.abs(c.z) < 0.9 ? 1 : 0).cross(c).normalize();
  const b = c.clone().cross(a);
  const [k, s] = [Math.cos(spin), Math.sin(spin)];
  const [A, B] = [a.clone().multiplyScalar(k).addScaledVector(b, s), b.clone().multiplyScalar(k).addScaledVector(a, -s)];
  return { joint, at: [A.x, A.y, A.z, B.x, B.y, B.z, c.x, c.y, c.z, x, y, z] };
}

/** What the parts are made out of, once all files are here. */
function bitsOf(parts: readonly Part[], file: (name: string) => Piece): Bit[] {
  const out: Bit[] = [];
  for (const q of parts) {
    const piece = file(q.name);
    if (q.grows === undefined) {
      out.push({ piece, slot: q.slot, fit: q.fit });
      continue;
    }
    // Out of the piece that lies in the same place.
    const host = parts.find((h) => h.slot === q.slot && h.grows === undefined && file(h.name).more?.spots?.length);
    const spot = host && file(host.name).more!.spots![q.grows];
    if (!spot) continue;
    out.push({ piece, slot: q.slot, kind: KINDS.indexOf(q.kind!), to: rooted(spot, q.grows * 2.1) });
  }
  return out;
}
/* ------------------------------------------------------------ colours */

const STONES: readonly EmberId[] = ['pyre', 'glacial', 'storm', 'gravi', 'blood'];
/** The number of an ember for a shader, 0 for none. */
export const stoneOf = (e: EmberId | undefined): number => (e ? STONES.indexOf(e) + 1 : 0);
const v3 = (q: readonly number[]): Vector3 => new Vector3(q[0], q[1], q[2]);

/** The colours of somebody: of every stuff, of the metal in every place, and the stone that glows there. */
export function huesOf(cls: ClassId, dress: GearLook): { stuff: Vector3[]; metal: Vector3[]; stone: number[] } {
  const all = told.stuff[cls];
  return {
    stuff: KINDS.map((_, i) => (i >= 1 && i <= 6 ? v3(all[i - 1]!) : new Vector3(1, 1, 1))),
    metal: SLOTS.map((s) => v3(told.metals[Math.max(0, RARITIES.indexOf(dress.fine?.[s] ?? 'common'))]!)),
    stone: SLOTS.map((s) => stoneOf(dress.ember[s])),
  };
}

/* ------------------------------------------------------------ who wears what just now */

/** The name a mesh of gear is put by, like that of a figure. */
const names = new Map<number, `gear:${number}`>();
export function gearOf(id: number): `gear:${number}` {
  let name = names.get(id);
  if (!name) names.set(id, (name = `gear:${id}`));
  return name;
}
/** Numbers nobody has who plays: the statue of the own class, and whoever stands on the page of the bag. */
export const STATUE = 9001;
export const SITTER = 9002;

export interface Tailored {
  rows: Row[];
  model: Model;
  meshes: Mesh[];
}
interface Client {
  dress: GearLook | null;
  cls: ClassId | null;
  key: string;
  hide: number;
  has: Tailored | null;
}
/** What the wardrobe needs from whoever draws bodies. */
export interface Tailor {
  /** Makes everything that has to be drawn for these rows. */
  show(rows: readonly Row[], scale: number, maps: { c: Texture | null; d: Texture | null; n: Texture | null }, cls: ClassId, stone: boolean, own: Uniforms): Mesh[];
  /** Before it is seen: shaders are translated and corners sent. */
  warm(meshes: readonly Mesh[]): Promise<void>;
  /** From now on it is drawn by this name, or nothing is any more. */
  hang(name: string, what: Tailored | null, was: Tailored | null): void;
}

/** Fetches what somebody wears, makes one mesh of it and hands it over. Until then they are seen in what they wore before. */
export class Wardrobe {
  private readonly clients = new Map<number, Client>();
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly store: Store,
    private readonly grade: Grade,
    private readonly tailor: Tailor,
  ) {}

  /** To be said for every picture. Gives back which groups of the own body are not drawn: 0 as long as nothing is here to be drawn instead of them. */
  wear(id: number, cls: ClassId, dress: GearLook, stone = false): number {
    let q = this.clients.get(id);
    if (!q) this.clients.set(id, (q = { dress: null, cls: null, key: '', hide: 0, has: null }));
    if (q.dress === dress && q.cls === cls) return q.hide;
    if (q.cls !== cls) this.strip(id, q);
    [q.dress, q.cls] = [dress, cls];
    const o = outfit(cls, dress);
    const key = `${o.parts.map((p) => p.name + p.slot).join()} ${SLOTS.map((s) => (dress.ember[s]?.[0] ?? '') + (dress.fine?.[s]?.[0] ?? '')).join()}`;
    if (key === q.key) return q.hide;
    q.key = key;
    if (!o.parts.length) this.strip(id, q);
    else void this.make(id, q, key, cls, dress, o, stone).catch(() => {
      // The line may have been down for a moment.
      if (q.key === key) setTimeout(() => q.key === key && ((q.key = ''), (q.dress = null)), 4000);
    });
    return q.hide;
  }
  /** Whether everything somebody wears is here. */
  done(id: number): boolean {
    const q = this.clients.get(id);
    return !!q && (!q.key.trim().replace(/[ ,]/g, '') || q.has !== null);
  }

  /** Gives back every shape that was sewn here. The pictures belong to the store. */
  dispose(): void {
    for (const [id, q] of this.clients) this.strip(id, q);
    this.clients.clear();
  }
  /** Four heroes who come in together are sewn one after the other, with a picture on the screen in between. */
  private turn(): Promise<void> {
    return (this.queue = this.queue.then(() => new Promise((go) => setTimeout(go, 12))));
  }
  private strip(id: number, q: Client): void {
    if (q.has) this.tailor.hang(gearOf(id), null, q.has);
    [q.has, q.hide, q.key] = [null, 0, ''];
  }
  private async make(id: number, q: Client, key: string, cls: ClassId, dress: GearLook, o: Outfit, stone: boolean): Promise<void> {
    const { store, grade } = this;
    const [maps, ...files] = await Promise.all([stone ? { c: null, d: null, n: null } : this.pictures(), ...[...new Set(o.parts.map((p) => p.name))].map((name) => this.file(name).then((f) => [name, f] as const))]);
    if (store.gone || q.key !== key) return;
    const all = new Map(files);
    const bits = bitsOf(o.parts, (name) => all.get(name)!);
    // From afar and as a statue the coarse one is enough.
    const lods: ReturnType<typeof sew>[] = [];
    for (const lod of grade.near > 0 && !stone ? [0, 1] : [1]) {
      await this.turn();
      if (store.gone || q.key !== key) return lods.forEach((l) => l.geometry.dispose());
      lods.push(sew(bits, lod));
    }
    const { scale } = lods[0]!;
    const rows = lods.map((l) => new Row(l.geometry, JOINTS as readonly string[] as readonly Joint[], 2));
    const { stuff, metal, stone: stones } = huesOf(cls, dress);
    const meshes = this.tailor.show(rows, scale, maps, cls, stone, { uStuff: { value: stuff }, uMetal: { value: metal }, uStone: { value: stones } });
    const has: Tailored = { rows, meshes, model: { joints: [], scale, lods: lods.map((l) => l.geometry) } };
    await this.tailor.warm(meshes);
    if (store.gone || q.key !== key) return this.tailor.hang('', null, has);
    this.tailor.hang(gearOf(id), has, q.has);
    [q.has, q.hide] = [has, o.hide];
  }

  private file(name: string): Promise<Piece> {
    return this.store.once(`gear:${name}`, () => model(`${BASE}vatra/3d/gear/${name}.bin`)) as Promise<Piece>;
  }
  /** One set for everything that is worn, sent for when the first piece is. */
  private pictures(): Promise<{ c: Texture | null; d: Texture | null; n: Texture | null }> {
    const { store, grade } = this;
    return store.once('gear', async () => {
      const at = `${BASE}vatra/3d/gear/gear`;
      const size = grade.small ? '-low' : grade.tex < 1024 ? '-half' : '';
      const [c, d, n] = await Promise.all([store.picture(`${at}-c${size}.webp`, true), store.picture(`${at}-m${grade.small ? '-low' : ''}.webp`, false), grade.detail > 1 ? store.picture(`${at}-n${grade.small ? '-half' : size}.webp`, false) : null]);
      return { c, d, n };
    });
  }
}

/** Something to hang meshes on that are not drawn yet. */
export function rack(meshes: readonly Mesh[]): Object3D {
  const on = new Object3D();
  for (const m of meshes) on.add(m);
  return on;
}
