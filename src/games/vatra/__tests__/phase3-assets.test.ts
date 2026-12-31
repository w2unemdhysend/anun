import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import assets from 'virtual:vatra-assets';
import packs from 'virtual:vatra-textures';
import { describe, expect, it } from 'vitest';
import { FAMILIES, KINDS, SETS, SKIES, kindsIn, kindsOfSlot, modelHere, sheetOf, skyFor, skyOf, spaceOf, type PictureSet, type SetId, type SkyId } from '../art/assetManifest';
import { leftIn } from '../art/leavings';
import { fitting } from '../art/strewn';
import { SCANS, type Family, type ScanId } from '../art/scanList';
import { LOOKS, type Slot } from '../stage/looks';
import { SHEET_NAMES } from '../stage/sheetPlan';
import { dig } from '../world/dig';
import { cellAt, floorAt, pitAt, wallAt } from '../world/ground';
import { BIOMES, CELL } from '../world/plan';

const PUBLIC = resolve(import.meta.dirname, '../../../../public');
const TEXTURES = resolve(PUBLIC, 'textures/vatra');
const MODELS = resolve(PUBLIC, 'assets/vatra/models');
const filesIn = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name);
const foldersIn = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
const size = (path: string): number => statSync(resolve(PUBLIC, path)).size;
const sets = Object.keys(SETS) as SetId[];
const ids = Object.keys(SCANS) as ScanId[];
const families = [...new Set(ids.map((id) => SCANS[id].family))];
const fetched = sets.filter((q) => SETS[q].licence === 'cc0');
const credits = readFileSync(resolve(TEXTURES, 'CREDITS.txt'), 'utf8');

describe('the list of files the game is given', () => {
  it('names every picture and model that is there, and nothing else', () => {
    const under = (dir: string): string[] => readdirSync(resolve(PUBLIC, dir), { recursive: true, encoding: 'utf8' }).map((f) => `${dir}/${f.replaceAll('\\', '/')}`);
    const there = [...under('textures/vatra').filter((f) => /\.(webp|png|jpg)$/.test(f)), ...under('assets/vatra/models').filter((f) => f.endsWith('.glb'))];
    expect(there.length).toBeGreaterThan(400);
    expect(assets).toEqual(there.sort());
  });
  it('knows the packs of single lands among them', () => {
    expect(packs).toContain('models/cliffs-albedo.webp');
    for (const f of packs) expect(assets).toContain(`textures/vatra/${f}`);
    expect(packs).not.toContain('ashlar/albedo.webp');
  });
});

describe('pictures of VATRA', () => {
  it('bends colours and nothing else', () => {
    expect(KINDS.filter((k) => spaceOf(k) === 'srgb')).toEqual(['albedo', 'emissive']);
  });

  it('has every file of its list, and no other', () => {
    // What somebody has laid beside them by hand is welcome.
    for (const q of sets) expect(filesIn(resolve(TEXTURES, q)), q).toEqual(expect.arrayContaining(SETS[q].kinds.map((k) => `${k}.webp`)));
    const homes: string[] = [...sets, 'models', 'sky', 'grove', ...SHEET_NAMES, ...BIOMES];
    expect(foldersIn(TEXTURES).filter((q) => !homes.includes(q))).toEqual([]);
    expect(filesIn(resolve(TEXTURES, 'sky')).sort()).toEqual(Object.keys(SKIES).map((q) => `${q}.webp`).sort());
    const sheets = families.flatMap((f) => FAMILIES[f].kinds.map((k) => `${f}-${k}.webp`));
    expect(filesIn(resolve(TEXTURES, 'models')).filter((f) => f.split('-')[0]! in FAMILIES).sort()).toEqual(sheets.sort());
  });

  it('gives every slot of every land something, with files, without them, and on weak machines', () => {
    for (const land of BIOMES)
      for (const slot of Object.keys(LOOKS[land].skins) as Slot[]) {
        const { set, plain } = LOOKS[land].skins[slot]!;
        // Nobody lays a picture there: what grows brings its own.
        if (set === '' && !plain) continue;
        expect(kindsOfSlot(land, slot), `${land} ${slot}`).not.toBeNull();
        if (typeof set !== 'string' || !set) continue;
        expect(set in SETS, `${land} ${slot}: ${set}`).toBe(true);
        // A picture painted for this one land goes before the one it shares with others.
        const own = `${land}/${slot}-albedo.webp`;
        expect(kindsOfSlot(land, slot, 0), `${land} ${slot}`).toEqual({ albedo: existsSync(resolve(TEXTURES, own)) ? own : `${set}/albedo.webp` });
        // Not one request for what is not there: another recipe, or nothing.
        const none = kindsOfSlot(land, slot, 2, () => false);
        expect(none).toBe(plain ?? null);
        if (SETS[set as SetId].licence === 'cc0') expect(none, `${land} ${slot}`).not.toBeNull();
      }
  });

  it('takes the picture somebody laid there by hand before ours', () => {
    const here = new Set(['textures/vatra/snow/albedo.webp', 'textures/vatra/snow/albedo.png', 'textures/vatra/snow/normal.webp', 'textures/vatra/glacier/floor-albedo.jpg']);
    expect(kindsIn('snow', 2, (f) => here.has(f))).toEqual({ albedo: 'snow/albedo.png', normal: 'snow/normal.webp' });
    expect(kindsOfSlot('glacier', 'floor', 2, (f) => here.has(f))).toEqual({ albedo: 'glacier/floor-albedo.jpg' });
    // A kind that a set came without counts from the moment it lies there.
    const more = new Set(['textures/vatra/slate-wall/albedo.webp', 'textures/vatra/slate-wall/height.png']);
    expect(kindsIn('slate-wall', 2, (f) => more.has(f))).toEqual({ albedo: 'slate-wall/albedo.webp', height: 'slate-wall/height.png' });
    expect(kindsIn('slate-wall', 0, (f) => more.has(f))).toEqual({ albedo: 'slate-wall/albedo.webp' });
  });

  it('knows who stands in for whom, and never runs in a circle', () => {
    for (const q of sets) {
      const { instead } = SETS[q] as PictureSet;
      if (instead) expect(instead in SETS, q).toBe(true);
      expect(kindsIn(q, 2, () => false)).toBeNull();
      if (instead) expect(kindsIn(q, 0, (f) => f === `textures/vatra/${instead}/albedo.webp`)).toEqual({ albedo: `${instead}/albedo.webp` });
    }
  });

  it('finds a sky for whoever has one', () => {
    for (const q of Object.keys(SKIES) as SkyId[]) expect(skyOf(q)).toBe(`sky/${q}.webp`);
    expect(skyFor('coast')).toBe('storm');
    expect(skyFor('crypts')).toBeNull();
  });
});

describe('scans of VATRA', () => {
  it('has a model for every name, a name for every model, and a sheet for every family', () => {
    for (const id of ids) expect(modelHere(id), id).toBe(true);
    expect(filesIn(MODELS).filter((f) => f.endsWith('.glb') && !/^(k|g|kits|grove)-/.test(f)).sort()).toEqual(ids.map((id) => `${id}.glb`).sort());
    expect(families.sort()).toEqual(Object.keys(FAMILIES).sort());
    for (const f of families) expect(sheetOf(f), f).toEqual(Object.fromEntries(FAMILIES[f].kinds.map((k) => [k, `models/${f}-${k}.webp`])));
    expect(sheetOf('rocks', 0)).toEqual({ albedo: 'models/rocks-albedo.webp' });
  });

  it('has three levels in each, no pictures and no materials inside, and says rightly how large they are', () => {
    for (const id of ids) {
      const raw = readFileSync(resolve(MODELS, `${id}.glb`));
      expect(raw.toString('latin1', 0, 4)).toBe('glTF');
      const { nodes, meshes, accessors, images, extensionsRequired } = JSON.parse(raw.toString('utf8', 20, 20 + raw.readUInt32LE(12))) as {
        nodes: { name: string; mesh: number }[]; meshes: { primitives: { indices: number; attributes: Record<string, number> }[] }[]; accessors: { count: number; min?: number[]; max?: number[] }[]; images?: unknown; extensionsRequired: string[];
      };
      expect(nodes.map((q) => q.name).sort(), id).toEqual(['lod0', 'lod1', 'lod2']);
      expect(images).toBeUndefined();
      expect(extensionsRequired).toContain('KHR_draco_mesh_compression');
      nodes.forEach((node) => {
        const [part] = meshes[node.mesh]!.primitives;
        expect(Object.keys(part!.attributes).sort()).toEqual(['NORMAL', 'POSITION', 'TEXCOORD_0']);
        expect(accessors[part!.indices]!.count / 3, `${id} ${node.name}`).toBe(SCANS[id].tris[+node.name[3]!]);
      });
      const { min, max } = accessors[meshes[nodes.find((q) => q.name === 'lod0')!.mesh]!.primitives[0]!.attributes.POSITION!]!;
      SCANS[id].size.forEach((metres, axis) => expect(Math.abs(max![axis]! - min![axis]! - metres), `${id} ${axis}`).toBeLessThan(0.06 + metres * 0.03));
    }
  });

  it('gets coarser with every level', () => {
    for (const id of ids) {
      const [a, b, c] = SCANS[id].tris;
      // Thin things fall apart with few triangles, and there are never many of them.
      const [near, far] = SCANS[id].family === 'things' ? [0.85, 0.9] : [0.6, 0.6];
      expect(a, id).toBeLessThanOrEqual(7100);
      expect(b, id).toBeLessThan(a * near);
      expect(c, id).toBeLessThan(b * far);
    }
  });

  it('puts a rock into the place of a boulder and hardly bends it', () => {
    const boulders = ids.filter((id) => id.startsWith('boulder'));
    expect(boulders.length).toBeGreaterThan(3);
    const seen = new Set<string>();
    for (let n = 0; n < 60; n++) {
      const { id, k } = fitting(boulders, 2.6, 2, n / 60)!;
      seen.add(id);
      expect(Math.max(...k) / Math.min(...k)).toBeLessThan(1.7);
      const [w, h, d] = SCANS[id].size.map((m, i) => m * k[i]!) as [number, number, number];
      // Nobody walks into thin air, and nobody walks through stone.
      expect(Math.max(w, d), id).toBeGreaterThan(1.9);
      expect(Math.max(w, d), id).toBeLessThan(3.6);
      expect(h, id).toBeGreaterThan(1.2);
    }
    expect(seen.size).toBeGreaterThan(2);
    expect(fitting([], 1, 1, 0)).toBeNull();
  });
});

describe('what was left behind', () => {
  const places = BIOMES.map((biome, n) => dig({ biome, tier: 3, seed: 40 + n }));

  it('names only things there are', () => {
    for (const land of BIOMES) for (const id of leftIn([land])) expect(ids, `${land} ${id}`).toContain(id);
  });

  it('is the same for everybody in a party', () => {
    for (const p of places.slice(0, 5)) expect(dig({ biome: p.biome, tier: 3, seed: 40 + BIOMES.indexOf(p.biome) }).left).toEqual(p.left);
  });

  it('lies in most lands, along walls, and never in the way of the master or of the first steps', () => {
    expect(places.filter((p) => p.left!.length > 3).length).toBeGreaterThan(9);
    for (const p of places) {
      expect(p.left!.length, p.biome).toBeLessThan(60);
      for (const q of p.left!) {
        const c = cellAt(p, q.x, q.z);
        expect(c, `${p.biome} ${q.id}`).toBeGreaterThanOrEqual(0);
        expect(['boss', 'entry'], `${p.biome} ${q.id}`).not.toContain(p.rooms[p.room[c]!]?.kind);
        expect(wallAt(p, q.x, q.z), `${p.biome} ${q.id}`).toBeLessThan(3);
      }
    }
  });

  it('leans on the wall and not into it, and lies on what it lies on', () => {
    let leaning = 0;
    for (const p of places)
      for (const q of p.left!.filter((l) => l.tip)) {
        leaning++;
        const long = SCANS[q.id].size[1] * q.size;
        const out = Math.sin(q.tip) * long;
        const end = { x: q.x + Math.sin(q.turn) * out, y: q.up + Math.cos(q.tip) * long, z: q.z + Math.cos(q.turn) * out };
        expect(wallAt(p, end.x, end.z), `${p.biome} ${q.id}`).toBeGreaterThan(0.03);
        expect(Math.min(q.up, end.y), `${p.biome} ${q.id}`).toBeGreaterThan(-0.05);
      }
    expect(leaning).toBeGreaterThan(3);
  });

  it('floats nowhere: under every corner is ground', () => {
    for (const p of places)
      for (const q of p.left!.filter((l) => !l.tip && l.up <= 0)) {
        const [w, , d] = SCANS[q.id].size.map((v) => v * 0.42 * q.size) as [number, number, number];
        for (const [u, v] of [[-w, -d], [w, -d], [-w, d], [w, d]] as const) {
          const [x, z] = [q.x + Math.cos(q.turn) * u + Math.sin(q.turn) * v, q.z - Math.sin(q.turn) * u + Math.cos(q.turn) * v];
          const gap = q.y + q.up + q.slope[0] * u + q.slope[1] * v - floorAt(p, x, z);
          expect(gap, `${p.biome} ${q.id}`).toBeLessThan(0.05);
          expect(gap, `${p.biome} ${q.id}`).toBeGreaterThan(-0.4);
        }
      }
    // And whatever stands on a table stands on its board.
    for (const p of places)
      for (const q of p.left!.filter((l) => !l.tip && l.up > 0)) {
        const board = p.left!.find((l) => l.id === 'table' && Math.hypot(l.x - q.x, l.z - q.z) < 0.9);
        expect(board, `${p.biome} ${q.id}`).toBeDefined();
        expect(Math.abs(q.y + q.up - board!.y - SCANS.table.size[1]), `${p.biome} ${q.id}`).toBeLessThan(0.02);
      }
  });

  it('cuts nothing off: a body gets wherever it got before, but for the spots where things stand', () => {
    const STEP = 0.4;
    const BODY = 0.42;
    let checked = 0;
    for (const p of places)
      for (const r of p.rooms) {
        const left = p.left!.filter((q) => p.room[cellAt(p, q.x, q.z)] === r.id);
        const mine = p.posts.filter((q) => left.some((l) => Math.hypot(l.x - q.x, l.z - q.z) < 1.6));
        if (!mine.length) continue;
        checked++;
        const others = p.posts.filter((q) => !mine.includes(q));
        const [w, d] = [Math.round((r.w * CELL) / STEP), Math.round((r.d * CELL) / STEP)];
        const at = (n: number): [number, number] => [(r.x * CELL) + ((n % w) + 0.5) * STEP, (r.z * CELL) + (Math.floor(n / w) + 0.5) * STEP];
        const inside = (posts: readonly { x: number; z: number; r: number }[], x: number, z: number): boolean => posts.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + BODY);
        const free = Array.from({ length: w * d }, (_, n) => { const [x, z] = at(n); return wallAt(p, x, z) > BODY && pitAt(p, x, z) > 0 && !inside(others, x, z); });
        const flood = (from: number, open: (n: number) => boolean): Set<number> => {
          const seen = new Set([from]);
          for (const n of seen) for (const q of [n % w ? n - 1 : -1, n % w < w - 1 ? n + 1 : -1, n - w, n + w]) if (q >= 0 && q < w * d && open(q)) seen.add(q);
          return seen;
        };
        const now = (n: number): boolean => { const [x, z] = at(n); return free[n]! && !inside(mine, x, z); };
        // From the largest piece of open ground.
        let whole = new Set<number>();
        for (let n = 0; n < w * d; n += 7) if (now(n) && !whole.has(n)) { const s = flood(n, now); if (s.size > whole.size) whole = s; }
        const before = flood([...whole][0]!, (n) => free[n]!);
        const lost = [...before].filter((n) => !whole.has(n) && !inside(mine, ...at(n)));
        // A corner between a table and a wall where nobody fits in is no loss.
        expect(lost.length * STEP * STEP, `${p.biome} room ${r.id}: ${lost.slice(0, 3).map((n) => at(n).map(Math.round).join())}`).toBeLessThan(1.5);
      }
    expect(checked).toBeGreaterThan(12);
  });
});

describe('what all of it weighs, and whose it is', () => {
  const weight = [
    ...fetched.flatMap((q) => SETS[q].kinds.map((k) => `textures/vatra/${q}/${k}.webp`)),
    ...(['steel', 'leather', 'cloth', 'bone'] as const).flatMap((q) => SETS[q].kinds.map((k) => `textures/vatra/${q}/${k}.webp`)),
    ...Object.keys(SKIES).map((q) => `textures/vatra/sky/${q}.webp`),
    ...families.flatMap((f: Family) => FAMILIES[f].kinds.map((k) => `textures/vatra/models/${f}-${k}.webp`)),
    ...ids.map((id) => `assets/vatra/models/${id}.glb`),
  ];

  it('stays under 24 MB, and no file is a burden by itself', () => {
    expect(weight.reduce((sum, f) => sum + size(f), 0) / 2 ** 20).toBeLessThan(24);
    for (const f of weight) expect(size(f) / 1024, f).toBeLessThan(f.endsWith('.glb') ? 60 : f.includes('/models/') ? 1000 : 320);
  });

  it('names a source and a licence for every file', () => {
    const blocks = credits.split(/\n(?=(?:textures|assets)\/)/);
    const about = (start: string): string => blocks.find((b) => b.startsWith(start)) ?? '';
    for (const path of [...fetched.map((q) => `textures/vatra/${q}/`), ...Object.keys(SKIES).map((q) => `textures/vatra/sky/${q}.webp`), ...ids.map((id) => `assets/vatra/models/${id}.glb`)])
      expect(about(path), path).toMatch(/" by .+, CC0 1\.0, https:\/\/(polyhaven|ambientcg)\.com\/a\/\w+/);
    for (const f of families) expect(credits).toContain(`textures/vatra/models/${f}-albedo.webp`);
    for (const q of [...sets.filter((s) => SETS[s].licence === 'own'), ...SHEET_NAMES, ...BIOMES.filter((b) => foldersIn(TEXTURES).includes(b))]) expect(credits, q).toMatch(new RegExp(`(textures/vatra/|, )${q}[,:]`));
    // And nothing that is not there any more.
    for (const [, path] of credits.matchAll(/^(assets\/vatra\/models\/[\w-]+\.glb)$/gm)) expect(size(path!)).toBeGreaterThan(0);
  });
});
