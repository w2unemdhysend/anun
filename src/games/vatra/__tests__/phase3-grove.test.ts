import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error A script in plain JavaScript.
import { GROVE } from '../../../../scripts/vatra/grove-list.js';
import { drawnAt } from '../art/vegetation';
import baked from '../stage/grove/baked.json';
import { sawn, stumpOf, type Corners } from '../stage/grove/crown';
import { LAWNS } from '../stage/grove/grass';
import { SORTS } from '../stage/grove/kinds';
import { beyondAt } from '../world/beyond';
import { dig } from '../world/dig';
import { cellAt, floorAt, pitAt } from '../world/ground';
import { FINE } from '../world/reliefCraft';
import { GRASS, meadowOf, paint, waysOf, type Meadow } from '../world/meadow';
import { BIOMES, type Place } from '../world/plan';
import { carries, CLEAR, FLORA, planted, PLANKS, sortsOf, thinned, type Standing } from '../world/thicket';

type Baked = { kind: string; low: number; high: number; wide: number; tris: number[]; crown: { n: number[] } | null; bark?: string; leaf?: string; spray?: string };
const MODELS = baked as unknown as Record<string, Baked>;
const places = BIOMES.flatMap((biome) => [3, 409].map((seed, n) => dig({ biome, tier: 2 + n * 5, seed })));
/** Below a hand nobody sees that something does not touch the ground. */
const HAND = 0.1;
const HANGS = new Set(['pothos', 'ivyfall', 'beard']);
const CLIMBS = new Set(['ivy', 'creeper', 'vine']);
const offWays = (p: Place, x: number, z: number): number =>
  Math.min(99, ...waysOf(p).map((s) => {
    const [dx, dz] = [s.bx - s.ax, s.bz - s.az];
    const t = Math.min(1, Math.max(0, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - s.ax - dx * t, z - s.az - dz * t);
  }));
const where = (p: Place, q: Standing): string => `${p.biome} ${p.tier}: ${q.sort} at ${q.x.toFixed(1)} / ${q.z.toFixed(1)}`;

describe('what grows', () => {
  it('is the same for everybody who digs the same place', () => {
    for (const biome of BIOMES) {
      const [a, b] = [1, 1].map(() => dig({ biome, tier: 4, seed: 77 }));
      expect(Buffer.compare(Buffer.from(meadowOf(a!).data), Buffer.from(meadowOf(b!).data)), biome).toBe(0);
      expect(planted(a!)).toEqual(planted(b!));
      expect(a!.plants).toEqual(b!.plants);
    }
  });

  it('stands on the ground: nothing is more than a hand above what lies below it', () => {
    let seen = 0;
    for (const p of places) for (const q of planted(p)) {
      if (q.hung || HANGS.has(q.sort) || CLIMBS.has(q.sort)) continue;
      const wet = p.water.some((w) => Math.abs(q.y - w.y) < 0.4 && Math.hypot(q.x - w.x, q.z - w.z) < 40) || (cellAt(p, q.x, q.z) >= 0 && pitAt(p, q.x, q.z) < 0);
      if (q.sort === 'lily' && wet) continue;
      const ground = q.out ? beyondAt(p, q.x, q.z) : floorAt(p, q.x, q.z);
      seen++;
      // Out there the picture is made of triangles two of which meet over a hollow: what they show counts, not the smooth sum.
      const shown = q.out ? Math.max(ground, drawnAt(p, q.x, q.z) || ground) : ground;
      if (!(q.y <= shown + HAND)) throw new Error(`${where(p, q)} hovers ${(q.y - shown).toFixed(2)} m over the ground`);
      if (!(q.y > ground - 1.6)) throw new Error(`${where(p, q)} is ${(ground - q.y).toFixed(2)} m below the ground`);
    }
    expect(seen).toBeGreaterThan(5000);
  });

  it('has no roots in the air over the edge of a pit or a terrace', () => {
    let wide = 0;
    for (const p of places) for (const q of planted(p)) if (PLANKS[q.sort] && !q.out) {
      wide++;
      expect(carries(p, q.x, q.y + 0.05, q.z, PLANKS[q.sort]! * q.size), where(p, q)).toBe(true);
    }
    expect(wide).toBeGreaterThan(5);
  });

  it('hangs only from an edge or in a crown, and never so low that somebody runs into it', () => {
    for (const p of places) for (const q of planted(p)) {
      const [nx, nz] = [Math.sin(q.turn), Math.cos(q.turn)];
      if (q.hung) {
        const ground = floorAt(p, q.x, q.z);
        // Over rock nobody walks.
        if (Number.isFinite(ground)) expect(q.y + MODELS[q.sort]!.low * q.size - ground, where(p, q)).toBeGreaterThan(1.7);
        const tree = planted(p).some((t) => !t.hung && t.firm && Math.hypot(t.x - q.x, t.z - q.z) < 0.42 * MODELS[t.sort]!.high * t.size);
        expect(tree, `${where(p, q)} hangs in no crown`).toBe(true);
      } else if (CLIMBS.has(q.sort)) {
        // Its foot is at the foot of the wall.
        const ground = floorAt(p, q.x + nx * 0.35, q.z + nz * 0.35);
        expect(Math.abs(q.y - ground), `${where(p, q)} climbs from the air`).toBeLessThan(0.3);
      } else if (HANGS.has(q.sort)) {
        // Behind it there is a wall, or ground that is as high as its upper end.
        const behind = [0.1, 0.3, 0.6, 0.9].some((d) => {
          const h = floorAt(p, q.x - nx * d, q.z - nz * d);
          return !Number.isFinite(h) || h > q.y - 0.3;
        });
        expect(behind, `${where(p, q)} hangs in the air`).toBe(true);
      }
    }
  });

  it('leaves the ways open', () => {
    for (const p of places) {
      for (const q of p.plants ?? []) expect(offWays(p, q.x, q.z), `${p.biome} ${q.sort}`).toBeGreaterThan(CLEAR - 0.01);
      for (const q of planted(p)) {
        // Brush that burns belongs to the rules and stands where they want it.
        if (q.out || q.hung || q.firm || HANGS.has(q.sort) || CLIMBS.has(q.sort)) continue;
        const high = MODELS[q.sort]!.high * q.size;
        if (high > 0.75) expect(offWays(p, q.x, q.z), where(p, q)).toBeGreaterThan(1.1);
      }
    }
  });

  it('is in the way where a trunk stands: the rules know every one of them', () => {
    let trees = 0;
    for (const p of places) for (const q of p.plants ?? []) {
      trees++;
      expect(p.posts.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 0.01 && o.r >= q.r * 0.9), `${p.biome} ${q.sort}`).toBe(true);
    }
    expect(trees).toBeGreaterThan(10);
  });

  it('leaves the air free where a pad throws somebody', () => {
    for (const p of places) for (const q of p.plants ?? []) for (const pad of p.pads) {
      const [dx, dz] = [pad.to.x - pad.x, pad.to.z - pad.z];
      const t = Math.min(1, Math.max(0, ((q.x - pad.x) * dx + (q.z - pad.z) * dz) / (dx * dx + dz * dz || 1)));
      expect(Math.hypot(q.x - pad.x - dx * t, q.z - pad.z - dz * t), `${p.biome} ${q.sort}`).toBeGreaterThan(q.r + 0.9);
    }
  });

  it('is less on weaker devices, but never what one can run into, burn or burst', () => {
    for (const p of places) {
      const all = planted(p);
      const many = [0.2, 0.45, 0.65, 0.85, 1].map((much) => thinned(all, much));
      for (let k = 1; k < many.length; k++) expect(many[k]!.length, p.biome).toBeGreaterThanOrEqual(many[k - 1]!.length);
      const firm = all.filter((q) => q.firm).length;
      for (const list of many) expect(list.filter((q) => q.firm).length).toBe(firm);
    }
    const blades = (['low', 'balanced', 'high', 'ultra'] as const).map((t) => LAWNS[t]!);
    for (let k = 1; k < blades.length; k++) for (const key of ['blades', 'far', 'shade'] as const) expect(blades[k]![key]).toBeGreaterThanOrEqual(blades[k - 1]![key]);
    expect(LAWNS.lite).toBeNull();
  });
});

describe('the map of the grass', () => {
  it('changes only inside of the circle that is painted', () => {
    const m = meadowOf(places[0]!);
    const own: Meadow = { ...m, data: m.data.slice() };
    const s = { x: 30.3, z: 41.7, r: 2.4, density: 1, kind: 'lush' as const };
    paint(own, s);
    let changed = 0;
    for (let k = 0; k < m.d; k++) for (let i = 0; i < m.w; i++) {
      const at = (k * m.w + i) * 4;
      if ([0, 1, 2, 3].every((q) => own.data[at + q] === m.data[at + q])) continue;
      changed++;
      expect(Math.hypot(i * FINE - s.x, k * FINE - s.z)).toBeLessThan(s.r);
    }
    expect(changed).toBeGreaterThan(20);
    paint(own, { ...s, density: 0 });
    const mid = (Math.round(s.z / FINE) * m.w + Math.round(s.x / FINE)) * 4;
    expect(own.data[mid]).toBe(0);
  });
  it('knows how every kind of grass looks', () => {
    expect(Object.keys(SORTS).sort()).toEqual([...GRASS].sort());
    for (const [k, s] of Object.entries(SORTS)) if (k !== 'none') for (const v of [...s.form, ...s.root, ...s.tip, ...s.dry]) expect(v, k).toBeGreaterThan(0);
  });
});

describe('the plants that are baked', () => {
  const MODEL = 'public/assets/vatra/models/';
  const PICTURE = 'public/textures/vatra/grove/';
  it('are all in the list, and all of the list is there', () => {
    expect(Object.keys(MODELS).sort()).toEqual(Object.keys(GROVE).sort());
    const pictures = new Set<string>();
    for (const [name, b] of Object.entries(MODELS)) {
      expect(existsSync(`${MODEL}g-${name}.glb`), name).toBe(true);
      if (b.crown) expect(existsSync(`${MODEL}g-${name}.leaf`), name).toBe(true);
      expect(b.tris.length, name).toBe(3);
      expect(b.tris[0]!, name).toBeGreaterThan(b.tris[2]!);
      expect(b.high - b.low, name).toBeGreaterThan(0);
      for (const q of [b.bark, b.leaf, b.spray]) if (q) pictures.add(q);
    }
    for (const q of pictures) for (const end of ['c', 'n']) expect(existsSync(`${PICTURE}${q}-${end}.webp`), `${q}-${end}`).toBe(true);
    for (const f of readdirSync(MODEL)) if (/^g-.*\.(glb|leaf)$/.test(f)) expect(Object.keys(MODELS), f).toContain(f.slice(2).replace(/\..*/, ''));
  });
  it('are all that the lands ask for', () => {
    for (const [land, f] of Object.entries(FLORA)) for (const list of Object.values(f)) if (Array.isArray(list)) for (const q of list) expect(Object.keys(MODELS), land).toContain(q[0]);
    for (const p of places) for (const s of sortsOf(planted(p))) expect(Object.keys(MODELS), p.biome).toContain(s);
  });
  it('do not weigh more than they may', () => {
    const size = (dir: string, of: RegExp): number => readdirSync(dir).filter((f) => of.test(f)).reduce((n, f) => n + statSync(dir + f).size, 0);
    expect((size(MODEL, /^g-/) + size(PICTURE, /webp$/)) / 1048576).toBeLessThan(12.6);
  });
  it('say where they come from', () => {
    const text = readFileSync('public/textures/vatra/CREDITS.txt', 'utf8');
    for (const line of ['assets/vatra/models/g-*.glb', 'textures/vatra/grove/', 'https://github.com/SamG-Coder/ProcThreeTree', 'Copyright (c) 2026 SamG-Coder and contributors', 'The above copyright notice and this permission notice shall be included in']) expect(text).toContain(line);
  });
});

describe('a tree that is cut for the view from above', () => {
  /** A square post, two metres high. */
  const post = (): Corners => {
    const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const position = Float32Array.from([0, 2].flatMap((y) => ring.flatMap(([x, z]) => [x! * 0.2, y, z! * 0.2])));
    const index = Uint32Array.from([0, 1, 2, 3].flatMap((k) => { const n = (k + 1) % 4; return [k, n, k + 4, n, n + 4, k + 4]; }));
    return { position, normal: new Int8Array(32), uv: new Float32Array(16), how: new Uint8Array(32), tint: new Uint8Array(32).fill(128), index };
  };
  it('gets a flat face that closes it', () => {
    const c = sawn(post(), 1.2, [0.6, 0.5, 0.4]);
    let area = 0;
    for (let f = post().index.length; f < c.index.length; f += 3) {
      const [a, b, d] = [0, 1, 2].map((k) => c.index[f + k]! * 3) as [number, number, number];
      for (const q of [a, b, d]) expect(c.position[q + 1]).toBeCloseTo(1.2);
      area += Math.abs((c.position[b]! - c.position[a]!) * (c.position[d + 2]! - c.position[a + 2]!) - (c.position[d]! - c.position[a]!) * (c.position[b + 2]! - c.position[a + 2]!)) / 2;
    }
    expect(area).toBeCloseTo(0.16);
  });
  it('is nothing more than its stump', () => {
    const c = post();
    const all = { ...c, index: Uint32Array.from([...c.index, 4, 5, 6]) };
    expect(stumpOf(all, 1.2)!.index.length).toBe(c.index.length);
    expect(stumpOf({ ...c, index: Uint32Array.from([4, 5, 6]) }, 1.2)).toBeNull();
  });
});
