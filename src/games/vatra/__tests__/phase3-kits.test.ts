import { readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import sheets from '../art/kitSheets.json';
import { Models, modelNames } from '../art/models';
import { furnished, ORDER, settle, settling, WAY, type Kit, type Piece } from '../art/plan';
import { plain } from '../stage/kits';
import { PARTS, type PartSpec } from '../stage/parts';
import type { Fine } from '../stage/pieces';
import { haven } from '../hideout/haven';
import { BiomeRegistry } from '../world/biomes/registry';
import { dig } from '../world/dig';
import { floorAt, pitAt, wallAt } from '../world/ground';
import type { BiomeId, Place, Post } from '../world/plan';
import { reach } from '../world/ways';
import { PACE } from './pace';

const FOLDER = resolve(__dirname, '../../../../public/assets/vatra/models');
const DECODER = resolve(__dirname, '../../../../node_modules/three/examples/jsm/libs/draco/gltf/draco_decoder.js');
const files = readdirSync(FOLDER).filter((f) => f.startsWith('k-') && f.endsWith('.glb')).map((f) => f.slice(0, -4));
const kits = Object.keys(PARTS).filter((k) => k.startsWith('k-')).map((k) => k.slice(2) as Kit);
const fileOf = (k: Kit): string => (PARTS[`k-${k}`] as PartSpec).kit!;
/** Only made by the code. */
const NO_FILE: readonly Kit[] = ['recess', 'glass', 'lancet', 'gleam', 'banner', 'rod', 'gothic', 'shutpanel', 'rack', 'tympan', 'slab', 'crag', 'brow', 'nook'];

/* ------------------------------------------------------------ files */

interface Level {
  p: Float32Array;
  n: Float32Array;
  uv: Float32Array | null;
  told: Float32Array;
  index: Uint32Array;
}
/* eslint-disable @typescript-eslint/no-explicit-any */
let draco: Promise<any> | null = null;
const decoder = (): Promise<any> =>
  (draco ??= (async () => {
    const box: { exports: any } = { exports: {} };
    new Function('module', 'exports', 'require', '__filename', '__dirname', readFileSync(DECODER, 'utf8'))(box, box.exports, () => ({}), DECODER, FOLDER);
    return box.exports({});
  })());

/** What a file says about each of its levels, unpacked. */
async function levelsOf(name: string): Promise<Level[]> {
  const D = await decoder();
  const raw = readFileSync(resolve(FOLDER, `${name}.glb`));
  const long = raw.readUInt32LE(12);
  const head = JSON.parse(raw.toString('utf8', 20, 20 + long));
  const bin = raw.subarray(28 + long);
  const out: Level[] = [];
  for (const node of [...head.nodes].sort((a, b) => a.name.localeCompare(b.name))) {
    expect(node.name).toBe(`lod${out.length}`);
    const [q] = head.meshes[node.mesh].primitives;
    const { bufferView, attributes } = q.extensions.KHR_draco_mesh_compression;
    const view = head.bufferViews[bufferView];
    const bytes = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
    const buffer = new D.DecoderBuffer();
    buffer.Init(new Int8Array(bytes), bytes.length);
    const [d, mesh] = [new D.Decoder(), new D.Mesh()];
    expect(d.DecodeBufferToMesh(buffer, mesh).ok()).toBe(true);
    const read = (id: number | undefined, size: number): Float32Array | null => {
      if (id === undefined) return null;
      const all = new D.DracoFloat32Array();
      d.GetAttributeFloatForAllPoints(mesh, d.GetAttributeByUniqueId(mesh, id), all);
      const list = Float32Array.from({ length: mesh.num_points() * size }, (_, i) => all.GetValue(i));
      D.destroy(all);
      return list;
    };
    const index = new Uint32Array(mesh.num_faces() * 3);
    const face = new D.DracoInt32Array();
    for (let f = 0; f < mesh.num_faces(); f++) {
      d.GetFaceFromMesh(mesh, f, face);
      for (const c of [0, 1, 2]) index[f * 3 + c] = face.GetValue(c);
    }
    const told = read(attributes.COLOR_0, 4)!;
    out.push({ p: read(attributes.POSITION, 3)!, n: read(attributes.NORMAL, 3)!, uv: read(attributes.TEXCOORD_0, 2), told, index });
    for (const q2 of [face, d, mesh, buffer]) D.destroy(q2);
  }
  return out;
}

/** Those that hang on a wall or from above, or lie a little in the ground: their lowest point. */
const LOW: Partial<Record<Kit, readonly [number, number]>> = {
  sconce: [-0.7, -0.4], swag: [-1.7, 0], links: [-2.1, -1.9], chandelier: [-1.8, -1], niche: [0.2, 0.5], window: [0.8, 1.2], tracery: [-0.1, 0.1], cogs: [0.4, 0.7], alcove: [0.2, 0.4],
  gable: [-0.2, 0], 'gable-broken': [-0.2, 0], sandheap: [-0.15, 0], colossus: [-0.2, 0], drums: [-0.1, 0.02], halfcrown: [-0.1, 0.1], crown: [-0.1, 0.1], gatehead: [-0.1, 0.05],
  rubble: [-0.15, 0.05], heap: [-0.15, 0.05], debris: [-0.1, 0.05], remains: [-0.15, 0.05],
  roundel: [-0.9, -0.8], pierhead: [-0.7, -0.45], bowl: [-0.7, -0.55], 'bowl-torn': [-0.2, -0.05], weight: [-0.9, -0.55], chain: [-2.1, -1.9], chips: [-0.4, -0.1], bell: [-0.4, -0.25], fallen: [-0.12, 0.05], crystals: [-0.25, 0.02],
  hooks: [0.2, 0.95], lantern: [-0.4, 0], irons: [0.2, 0.4], roots: [-2.9, -2.6], balcony: [-0.75, -0.15],
};
/** Nothing in them has been cut: that number says there that they are pale (stage/glsl.ts). */
const PALE: ReadonlySet<Kit> = new Set<Kit>(['bones', 'ossuary', 'chips']);
/** All of one height, so that any of them can carry what comes above. */
const ORDERS: readonly Kit[] = ['column', 'corner', 'pillar', 'arch', 'gate', 'fluted', 'roundarch', 'lotus', 'lintel', 'drumcolumn', 'ironpost', 'ironarch'];

describe('the sculpted shapes', () => {
  it('are all there, each part has its file and each file its part', () => {
    const wanted = new Set(kits.filter((k) => !NO_FILE.includes(k)).map(fileOf));
    expect([...wanted].filter((k) => !files.includes(k))).toEqual([]);
    expect(files.filter((f) => !wanted.has(f))).toEqual([]);
    for (const k of NO_FILE) expect(files).not.toContain(`k-${k}`);
    // The build knows the same names.
    expect(modelNames().filter((n) => n.startsWith('k-')).sort()).toEqual([...files].sort());
  });

  it('have their chisel marks on one of three sheets, and weigh no more than they may', () => {
    for (const [name, n] of Object.entries(sheets)) {
      expect(files, name).toContain(`k-${name}`);
      expect([0, 1, 2]).toContain(n);
    }
    let sum = files.reduce((s, f) => s + statSync(resolve(FOLDER, `${f}.glb`)).size, 0);
    // All together, of which a player loads one or two sheets, whole or half, and the shapes of one land.
    for (const sheet of ['kits', 'lands', 'works']) for (const what of ['n', 'o']) for (const tail of ['', '-s']) sum += statSync(resolve(FOLDER, `${sheet}-${what}${tail}.webp`)).size;
    expect(sum / 2 ** 20).toBeLessThan(31);
  });

  it('are sound: whole triangles, known stuffs, light and shade, the foot on the ground', async () => {
    const most = [13_000, 3_200, 1_100];
    for (const kit of new Set(kits.filter((k) => !NO_FILE.includes(k)).map((k) => fileOf(k).slice(2) as Kit))) {
      const levels = await levelsOf(`k-${kit}`);
      expect(levels.length, kit).toBe(3);
      let was = Infinity;
      const tall: number[] = [];
      for (const [l, g] of levels.entries()) {
        const at = `${kit} lod${l}`;
        const [corners, faces] = [g.p.length / 3, g.index.length / 3];
        // Shelves full of bones do not get any plainer than that.
        expect(faces, at).toBeLessThan(most[l]! * (kit === 'ossuary' && l === 2 ? 1.2 : 1));
        expect(faces, at).toBeLessThan(was);
        was = faces;
        expect(g.p.every(Number.isFinite), at).toBe(true);
        let [low, high, bad, dark, bright] = [Infinity, -Infinity, 0, 1, 0];
        const used = new Set<number>();
        for (let i = 0; i < corners; i++) {
          const mat = Math.round(g.told[i * 4]! * 16);
          used.add(mat);
          // The face of a cut is put somewhere else by the shader.
          if (mat !== 3 || PALE.has(kit)) [low, high] = [Math.min(low, g.p[i * 3 + 1]!), Math.max(high, g.p[i * 3 + 1]!)];
          const occ = g.told[i * 4 + 1]!;
          [dark, bright] = [Math.min(dark, occ), Math.max(bright, occ)];
          if (Math.abs(Math.hypot(g.n[i * 3]!, g.n[i * 3 + 1]!, g.n[i * 3 + 2]!) - 1) > 0.06) bad++;
        }
        expect(bad, `${at}: normals`).toBe(0);
        expect([...used].every((m) => m >= 0 && m <= 8), `${at}: ${[...used]}`).toBe(true);
        // A smooth shaft from afar has next to none.
        expect(dark, `${at}: nothing is in the shade`).toBeLessThan(l ? 0.96 : 0.82);
        expect(bright, `${at}: everything is in the shade`).toBeGreaterThan(0.8);
        let flat = 0;
        for (let f = 0; f < faces; f++) {
          const [a, b, c] = [g.index[f * 3]! * 3, g.index[f * 3 + 1]! * 3, g.index[f * 3 + 2]! * 3];
          const [ux, uy, uz] = [g.p[b]! - g.p[a]!, g.p[b + 1]! - g.p[a + 1]!, g.p[b + 2]! - g.p[a + 2]!];
          const [vx, vy, vz] = [g.p[c]! - g.p[a]!, g.p[c + 1]! - g.p[a + 1]!, g.p[c + 2]! - g.p[a + 2]!];
          if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < 1e-9) flat++;
        }
        expect(flat / faces, `${at}: triangles without a face`).toBeLessThan(0.02);
        const [from, to] = LOW[kit] ?? [-0.05, 0.05];
        expect(low, `${at}: foot`).toBeGreaterThanOrEqual(from);
        expect(low, `${at}: foot`).toBeLessThanOrEqual(to);
        tall.push(high);
        // Only the finest level looks at the sheet, and stays on it. Faces of a cut have no picture.
        if (l) expect(g.uv, at).toBeNull();
        else if (kit in sheets) expect(g.uv!.every((v, i) => g.uv![i - (i % 2)]! < -0.99 || (v >= -0.001 && v <= 1.001)), at).toBe(true);
      }
      // One level goes over into the next without a jump.
      for (const h of tall) expect(Math.abs(h - tall[0]!), `${kit}: heights ${tall}`).toBeLessThan(0.14);
      if (ORDERS.includes(kit)) expect(Math.abs(tall[0]! - ORDER), `${kit}: ${tall[0]}`).toBeLessThan(0.05);
    }
  });

  it('have a simple shape of the same purpose for when a file is missing', async () => {
    const none = new Models(async () => () => Promise.reject(new Error('gone')));
    await none.load(files);
    for (const f of files) expect(none.lods(f)).toBeNull();
    for (const kit of kits)
      for (const fine of [0, 1, 2] as Fine[]) {
        const g = plain(kit, fine);
        const p = g.getAttribute('position');
        expect(p.count, kit).toBeGreaterThan(3);
        expect(g.getAttribute('aMat').count, kit).toBe(p.count);
        expect([...(p.array as Float32Array)].every(Number.isFinite), kit).toBe(true);
        g.computeBoundingBox();
        if (!LOW[kit] && !NO_FILE.includes(kit)) expect(Math.abs(g.boundingBox!.min.y), `${kit}: foot`).toBeLessThan(0.06);
        if (ORDERS.includes(kit)) expect(Math.abs(g.boundingBox!.max.y - ORDER), kit).toBeLessThan(0.05);
        g.dispose();
      }
  });
});

/* ------------------------------------------------------------ places */

const LANDS = Object.keys(BiomeRegistry) as BiomeId[];
const places = new Map<string, Place>();
const place = (biome: BiomeId, seed: number): Place => {
  const key = `${biome} ${seed}`;
  if (!places.has(key)) places.set(key, dig({ biome, tier: 3, seed }));
  return places.get(key)!;
};
const all = (p: Place): Piece[] => [...p.pieces!, ...furnished(p)];
/** What only halls wear. */
const GOTHIC: ReadonlySet<Kit> = new Set<Kit>(['column', 'corner', 'pillar', 'shaft', 'halfshaft', 'crown', 'halfcrown', 'arch', 'archbroken', 'niche', 'mourner', 'window', 'carving', 'carvingup', 'tracery', 'dado', 'swag', 'gate', 'gatehead']);
/** At least one of these has to be there, or the land would look like any other. */
const OWN: Record<BiomeId, readonly Kit[]> = {
  crypts: ['arch', 'niche', 'column'], catacombs: ['arch', 'niche', 'column'], nave: ['arch', 'niche', 'column'], foundry: ['ironarch', 'ironpost', 'pipes'],
  citadel: ['roundarch', 'fluted'], canals: ['roundarch', 'fluted'], astral: ['fluted', 'fluted-broken'], dunes: ['obelisk'], jungle: ['temple', 'mask', 'drumcolumn', 'drums'], fungal: ['mask', 'drumcolumn', 'drums'],
  pinewood: ['portal', 'ruin', 'ruin-corner', 'drums'], ashwood: ['portal', 'ruin', 'ruin-corner', 'drumcolumn'], coast: ['portal', 'ruin', 'ruin-corner', 'span-broken'], glacier: ['portal', 'ruin', 'ruin-corner', 'drumcolumn'],
};
/** Of what `settle` alone puts in the way. */
function added(p: Place): { mine: Post[]; pieces: Piece[] } {
  const [pieces, posts] = [p.pieces!, [...p.posts]];
  // The last ones came from it, or from whoever came later: do it again on the same ground.
  delete p.pieces;
  settle(p);
  const out = { mine: p.posts.slice(posts.length), pieces: p.pieces! };
  p.pieces = pieces;
  p.posts.length = posts.length;
  return out;
}

describe('what is set up in a place', () => {
  it('is the same every time', () => {
    for (const land of LANDS) {
      const [p, q] = [place(land, 7), dig({ biome: land, tier: 3, seed: 7 })];
      expect(q.pieces, land).toEqual(p.pieces);
      expect(q.posts, land).toEqual(p.posts);
      expect(furnished(q), land).toEqual(furnished(p));
      expect(place(land, 11).pieces, land).not.toEqual(p.pieces);
    }
  });

  it('tells each land from the others: no pointed arches in the desert, no lotus in a crypt', () => {
    for (const land of LANDS) {
      const gothic = land === 'crypts' || land === 'catacombs' || land === 'nave';
      const seen = new Set<Kit>();
      for (const seed of [7, 11]) {
        const p = place(land, seed);
        const mine = all(p).filter((q) => q.zone === 0);
        for (const q of mine) seen.add(q.kit);
        const foreign = mine.filter((q) => (gothic ? /^(lotus|lintel|iron(?:post|up|arch)|fluted|roundarch|mask|temple|pylon)/.test(q.kit) : GOTHIC.has(q.kit)));
        expect(foreign.map((q) => q.kit), land).toEqual([]);
      }
      expect(OWN[land].filter((k) => seen.has(k)).length, `${land}: ${[...seen]}`).toBeGreaterThan(0);
    }
  });

  it('stands on the ground', () => {
    const hangs = new Set<Kit>(['balustrade', 'balustrade-broken', 'stairrail', 'post']);
    for (const land of LANDS) {
      const p = place(land, 7);
      for (const q of all(p)) {
        expect([q.x, q.y, q.z, q.turn].every(Number.isFinite), q.kit).toBe(true);
        if (q.foot !== undefined || hangs.has(q.kit)) continue;
        // In front of it, where one sees its foot; small stones lie on what is below them.
        const y = (/^(debris|block|heap)$/.test(q.kit) ? [0] : [0.3, 0.7]).map((d) => floorAt(p, q.x + Math.sin(q.turn) * d, q.z + Math.cos(q.turn) * d)).find(Number.isFinite);
        // A niche may look out over a pit that has eaten its way up to the wall.
        if (y === undefined || (pitAt(p, q.x + Math.sin(q.turn) * 0.7, q.z + Math.cos(q.turn) * 0.7) <= 0 && wallAt(p, q.x, q.z) < 0.5)) continue;
        expect(q.y - y, `${land}: ${q.kit} at ${q.x.toFixed(1)} ${q.z.toFixed(1)} hangs in the air`).toBeLessThan(0.3);
        expect(q.y - y, `${land}: ${q.kit} at ${q.x.toFixed(1)} ${q.z.toFixed(1)} is buried`).toBeGreaterThan(-0.75);
      }
    }
  });

  it('leaves ways of 2.2 m around whatever stands free', () => {
    let free = 0;
    for (const land of LANDS)
      for (const seed of [7, 11]) {
        const p = place(land, seed);
        const { mine } = added(p);
        // What touches, or has a gap too thin for anybody, is one thing.
        const near = (a: Post, b: Post): number => Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r;
        const group = new Map<Post, number>();
        const spread = (first: Post, n: number): void => {
          const list = [first];
          for (let a = list.pop(); a; a = list.pop()) {
            group.set(a, n);
            for (const b of mine) if (!group.has(b) && near(a, b) < 0.8) list.push(b);
          }
        };
        for (const [n, q] of mine.entries()) if (!group.has(q)) spread(q, n);
        for (const q of mine) {
          if (wallAt(p, q.x, q.z) < q.r + WAY) continue;
          free++;
          // Through a gap in a balustrade over a pit goes no way.
          const rim = pitAt(p, q.x, q.z) < 0.9;
          for (const o of mine) if (group.get(o) !== group.get(q) && wallAt(p, o.x, o.z) > o.r + WAY && !(rim && pitAt(p, o.x, o.z) < 0.9)) expect(near(q, o), `${land} ${seed} at ${q.x.toFixed(1)} ${q.z.toFixed(1)}`).toBeGreaterThan(WAY - 0.06);
        }
      }
    expect(free).toBeGreaterThan(60);
  });

  it('never stands between the start and the master, a pack or a chest', () => {
    for (const land of LANDS)
      for (const seed of [7, 11]) {
        const p = place(land, seed);
        const from = reach(p, p.start.x, p.start.z);
        expect(from.has(p.boss!.x, p.boss!.z), `${land} ${seed}`).toBe(true);
        for (const q of p.packs) expect(from.has(q.x, q.z), `${land} ${seed}: a pack`).toBe(true);
        for (const r of p.rooms) {
          const [i, k] = [Math.floor(r.x + r.w / 2), Math.floor(r.z + r.d / 2)];
          // Somewhere the middle is a high spot: nobody gets up there on foot, on purpose.
          if (p.kind[k * p.w + i] === 1 && !p.loft[k * p.w + i] && p.level[k * p.w + i] === r.level) expect(from.cell(i, k), `${land} ${seed}: room ${r.id}`).toBe(true);
        }
      }
  });

  it('is decided in steps of a few milliseconds', () => {
    for (const land of ['crypts', 'citadel', 'dunes'] as const) {
      const p = place(land, 7);
      const runs = Array.from({ length: 9 }, () => {
        const [pieces, posts] = [p.pieces, p.posts.length];
        delete p.pieces;
        let [longest, t] = [0, performance.now()];
        for (const _ of settling(p)) {
          longest = Math.max(longest, performance.now() - t);
          t = performance.now();
        }
        longest = Math.max(longest, performance.now() - t);
        p.pieces = pieces!;
        p.posts.length = posts;
        return longest;
      }).sort((a, b) => a - b);
      // The middle one: others work on the same machine.
      expect(runs[4]!, land).toBeLessThan(12 * PACE);
    }
  });
});

describe('the sanctuary', () => {
  it('is built like the other halls: columns, niches with somebody in them, a carved window, light from the vault', () => {
    const p = haven();
    const n = (...kits: Kit[]): number => (p.pieces ?? []).filter((q) => kits.includes(q.kit)).length;
    expect(n('column', 'corner')).toBeGreaterThan(7);
    expect(n('niche')).toBeGreaterThan(2);
    expect(n('keeper', 'mourner', 'warden')).toBeGreaterThan(1);
    expect(n('carving', 'carvingup')).toBeGreaterThan(0);
    expect(p.breaches.length).toBeGreaterThan(0);
    expect(haven().pieces).toEqual(p.pieces);
  });
  it('leaves everything within reach that one goes there for', () => {
    const p = haven();
    const from = reach(p, p.start.x, p.start.z);
    for (const q of [...p.pedestals.map((e) => ({ x: e.x, z: e.z + 1.5 })), ...p.portals, ...p.dummies.map((e) => ({ x: e.x, z: e.z + 1.2 })), { x: p.forge.x + 1.4, z: p.forge.z }]) expect(from.has(q.x, q.z), `${q.x} ${q.z}`).toBe(true);
    // Nothing new stands where somebody steps through a portal or picks a hero.
    for (const q of [...p.portals, ...p.pedestals.map((e) => ({ x: e.x, z: e.z + 1.6 }))]) expect(p.posts.filter((o) => Math.hypot(o.x - q.x, o.z - q.z) < o.r + 0.5), `${q.x} ${q.z}`).toEqual([]);
  });
});
