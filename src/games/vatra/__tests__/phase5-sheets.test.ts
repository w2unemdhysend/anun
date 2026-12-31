import { closeSync, openSync, readSync } from 'node:fs';
import { resolve } from 'node:path';
import type { BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import type { Piece } from '../art/plan';
import { build } from '../stage/build';
import { litWindows } from '../rendering/skylightParallax';
import { FRONTS } from '../stage/kits';
import { CLOTH, FRONT_DOORS, FRONT_WINDOWS, PANEL, SHEET_NAMES, SHEETS, sheetsOf, SHUTTERS, TORN, WINDOW } from '../stage/sheetPlan';
import { carvedPanel, cloth, glass, lancetFrame, leaf, rod } from '../stage/sheets';
import type { Fine } from '../stage/pieces';
import { BiomeRegistry } from '../world/biomes/registry';
import { dig } from '../world/dig';
import type { BiomeId, Place } from '../world/plan';

const LANDS = Object.keys(BiomeRegistry) as BiomeId[];
const HALLS: readonly BiomeId[] = ['crypts', 'catacombs', 'nave'];
const TOWNS: readonly BiomeId[] = ['citadel', 'canals'];
const places = new Map<string, Place>();
const place = (biome: BiomeId, seed: number): Place => {
  const key = `${biome} ${seed}`;
  if (!places.has(key)) places.set(key, dig({ biome, tier: 3, seed }));
  return places.get(key)!;
};
const of = (p: Place, kit: string): Piece[] => p.pieces!.filter((q) => q.kit === kit && q.zone === 0);
/** Width and height of a .webp, from its head. */
function sizeOf(file: string): [number, number] {
  const b = Buffer.alloc(40);
  const f = openSync(file, 'r');
  readSync(f, b, 0, 40, 0);
  closeSync(f);
  const kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === 'VP8L') return [1 + (b.readUInt32LE(21) & 0x3fff), 1 + ((b.readUInt32LE(21) >> 14) & 0x3fff)];
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}
/** The faces of a shape: do they look the way their corners say. */
function wrong(g: BufferGeometry): number {
  const [p, n, x] = [g.getAttribute('position'), g.getAttribute('normal'), g.getIndex()!];
  let bad = 0;
  for (let i = 0; i < x.count; i += 3) {
    const [a, b, c] = [x.getX(i), x.getX(i + 1), x.getX(i + 2)];
    const u = [p.getX(b) - p.getX(a), p.getY(b) - p.getY(a), p.getZ(b) - p.getZ(a)] as const;
    const v = [p.getX(c) - p.getX(a), p.getY(c) - p.getY(a), p.getZ(c) - p.getZ(a)] as const;
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const;
    const l = Math.hypot(...f);
    if (l < 1e-7) continue;
    if ((f[0] * n.getX(a) + f[1] * n.getY(a) + f[2] * n.getZ(a)) / l < 0.1) bad++;
  }
  return bad;
}

describe('the shapes pictures are hung on', () => {
  const shapes: Record<string, (f: Fine) => BufferGeometry> = { glass, frame: lancetFrame, cloth, rod, panel: carvedPanel, leaf };
  for (const [name, make] of Object.entries(shapes))
    it(`${name}: every face looks the way it should, and every corner is somewhere on the picture`, () => {
      for (const f of [0, 1, 2] as Fine[]) {
        const g = make(f);
        expect([...(g.getAttribute('position').array as Float32Array)].every(Number.isFinite), `${f}`).toBe(true);
        expect(wrong(g), `${f}`).toBe(0);
        const uv = g.getAttribute('uv');
        if (uv) for (const q of uv.array) expect(q >= -1e-6 && q <= 1 + 1e-6, `${f}: ${q}`).toBe(true);
        else expect(g.getAttribute('aMat').count).toBe(g.getAttribute('position').count);
      }
    });
  it('are as wide and as high as what is painted on them', () => {
    const folder = resolve(__dirname, '../../../../public/textures/vatra');
    for (const [name, wide, high] of [['glass', WINDOW.wide, WINDOW.high], ['banners', CLOTH.wide, CLOTH.high], ['panels', PANEL.wide, PANEL.high]] as const) {
      const [w, h] = sizeOf(resolve(folder, name, 'albedo.webp'));
      const s = SHEETS[name];
      const drawn = ((w / s.wide) * s.cell[0]) / ((h / s.high) * s.cell[1]);
      expect(Math.abs(drawn / (wide / high) - 1), name).toBeLessThan(0.02);
    }
  });
  it('keep to the wall', () => {
    const g = cloth(2);
    g.computeBoundingBox();
    expect(g.boundingBox!.min.z).toBeGreaterThan(0.06);
    expect(g.boundingBox!.max.z).toBeLessThan(0.35);
  });
});

describe('where they hang', () => {
  it('only in lands that have them', () => {
    for (const land of LANDS) {
      const p = place(land, 7);
      const [halls, colours] = [HALLS.includes(land), sheetsOf(land)];
      if (!halls) for (const kit of ['glass', 'lancet', 'gothic']) expect(of(p, kit).length, `${land}: ${kit}`).toBe(0);
      if (!colours.includes('banners')) expect(of(p, 'banner').length, land).toBe(0);
    }
  });
  it('every hall has coloured glass, cloths and carved slabs, and none of them is everywhere', () => {
    for (const land of HALLS) {
      const all = [7, 11, 23].map((s) => place(land, s));
      for (const [kit, least] of [['glass', land === 'nave' ? 4 : 2], ['banner', 2], ['gothic', 2]] as const) {
        const n = all.map((p) => of(p, kit).length);
        expect(n.reduce((a, b) => a + b, 0) / 3, `${land}: ${kit} ${n}`).toBeGreaterThanOrEqual(least);
      }
      const bays = all.flatMap((p) => p.bays.filter((b) => b.zone === 0 && b.wide > 2 && ['wall', 'window', 'tapestry', 'torch'].includes(b.kind)).concat(p.upper.filter((b) => b.zone === 0))).length;
      expect(all.reduce((n, p) => n + of(p, 'glass').length, 0) / bays, land).toBeLessThan(0.45);
    }
  });
  it('a window has its frame, a cloth has its rod', () => {
    for (const land of [...HALLS, ...TOWNS]) {
      const p = place(land, 7);
      for (const [a, b] of [['glass', 'lancet'], ['banner', 'rod']] as const) {
        expect(of(p, a).length, `${land} ${a}`).toBe(of(p, b).length);
        for (const q of of(p, a)) expect(of(p, b).some((o) => Math.hypot(o.x - q.x, o.y - q.y, o.z - q.z) < 1e-6 && o.turn === q.turn), land).toBe(true);
      }
    }
  });
  it('coloured light lies before its window, and is as large as it', () => {
    for (const land of HALLS) {
      const p = place(land, 7);
      const lights = of(p, 'gleam');
      // High windows have a light of their own that falls through the whole hall (rendering/skylightParallax.ts).
      expect(lights.length + litWindows(p).length, land).toBeGreaterThan(0);
      for (const q of lights) {
        const w = of(p, 'glass').find((o) => o.turn === q.turn && o.cell === q.cell && Math.hypot(o.x - q.x, o.z - q.z) < 3)!;
        expect(w, land).toBeDefined();
        const s = w.sx ?? 1;
        expect(q.sz! / (WINDOW.high * s), land).toBeCloseTo(1, 1);
        expect(q.sx! / (WINDOW.wide * s), land).toBeGreaterThan(1);
        expect((q.x - w.x) * Math.sin(w.turn) + (q.z - w.z) * Math.cos(w.turn), land).toBeGreaterThan(q.sz! / 2);
      }
    }
  });
  it('ends below the vault and above the floor, and nothing hangs into anything else', () => {
    for (const land of HALLS)
      for (const seed of [7, 11]) {
        const p = place(land, seed);
        const list = [...of(p, 'glass').map((q) => ({ q, half: (WINDOW.wide / 2 + WINDOW.frame) * (q.sx ?? 1), low: 0, high: WINDOW.high * (q.sy ?? 1) })), ...of(p, 'banner').map((q) => ({ q, half: (CLOTH.wide / 2) * (q.sx ?? 1), low: -CLOTH.high * (q.sy ?? 1), high: 0 })), ...of(p, 'gothic').map((q) => ({ q, half: (PANEL.wide / 2) * (q.sx ?? 1), low: 0, high: PANEL.high * (q.sy ?? 1) }))];
        for (const { q, half, low, high } of list) {
          const bay = p.bays.filter((b) => Math.cos(b.turn - q.turn) > 0.99).sort((a, b) => Math.hypot(a.x - q.x, a.z - q.z) - Math.hypot(b.x - q.x, b.z - q.z))[0]!;
          expect(q.y + high, `${land}: ${q.kit} under the vault`).toBeLessThan(bay.high - 0.15);
          expect(q.y + low, `${land}: ${q.kit} over the floor`).toBeGreaterThan(q.foot! - 0.1);
          for (const o of list) {
            if (o.q === q || Math.cos(o.q.turn - q.turn) < 0.99) continue;
            const [dx, dz] = [o.q.x - q.x, o.q.z - q.z];
            if (Math.abs(dx * Math.sin(q.turn) + dz * Math.cos(q.turn)) > 0.3) continue;
            const [far, up] = [Math.abs(dx * Math.cos(q.turn) - dz * Math.sin(q.turn)), o.q.y + o.low < q.y + high && q.y + low < o.q.y + o.high];
            if (up) expect(far, `${land}: ${q.kit} beside ${o.q.kit}`).toBeGreaterThan(half + o.half - 0.02);
          }
          for (const o of p.pieces!.filter((o) => ['column', 'corner', 'niche', 'carving', 'window'].includes(o.kit) && Math.abs(o.y - q.foot!) < 1)) {
            // One of them stands on the ground, the other one hangs above it.
            if (o.y + 3.4 < q.y + low) continue;
            const [dx, dz] = [o.x - q.x, o.z - q.z];
            if (Math.abs(dx * Math.sin(q.turn) + dz * Math.cos(q.turn)) > 0.7) continue;
            const wide = o.kit === 'niche' ? 1 : o.kit === 'carving' ? 1.7 : o.kit === 'window' ? 0.75 : 0.4;
            expect(Math.abs(dx * Math.cos(q.turn) - dz * Math.sin(q.turn)), `${land}: ${q.kit} beside ${o.kit}`).toBeGreaterThan(half + wide - 0.1);
          }
        }
      }
  });
  it('broken slabs are seldom', () => {
    const all = HALLS.flatMap((l) => [7, 11, 23].flatMap((s) => of(place(l, s), 'gothic')));
    const torn = all.filter((q) => (TORN as readonly number[]).includes(q.cell!)).length / all.length;
    expect(torn).toBeGreaterThan(0.03);
    expect(torn).toBeLessThan(0.25);
  });
});

describe('houses', () => {
  const EACH = 24;
  const stones = (land: BiomeId, plain = false) => build(place(land, 7), { much: 1, plain }).zones[0];
  it('have a leaf in every door, and shutters of one colour', () => {
    for (const land of TOWNS) {
      const { front, leaf: leaves } = stones(land);
      let [doors, windows] = [0, 0];
      for (let o = 0; o < front.length; o += EACH) {
        doors += FRONT_DOORS[front[o + 19]!]?.length ?? 0;
        windows += FRONT_WINDOWS[front[o + 19]!]?.length ?? 0;
      }
      const cells: number[] = [];
      for (let o = 0; o < leaves.length; o += EACH) cells.push(leaves[o + 16]!);
      const [mine, shut] = [cells.filter((c) => c < 4).length, cells.filter((c) => c > 3)];
      expect(doors, land).toBeGreaterThan(3);
      expect(mine, land).toBe(doors);
      expect(shut.length, land).toBeGreaterThan(windows);
      expect(shut.length, land).toBeLessThanOrEqual(windows * 2);
      expect(new Set(shut).size, land).toBeGreaterThan(1);
      for (const c of shut) expect(SHUTTERS as readonly number[]).toContain(c);
    }
    expect(stones('crypts').leaf.length).toBe(0);
    // Weak machines do without shutters.
    const bare = stones('citadel', true).leaf;
    for (let o = 0; o < bare.length; o += EACH) expect(bare[o + 16]).toBeLessThan(4);
  });
  it('some of them have hung out their colours', () => {
    for (const land of TOWNS) {
      const { front, 'k-banner': cloths } = stones(land);
      let arches = 0;
      for (let o = 0; o < front.length; o += EACH) if (front[o + 19] === 3) arches++;
      expect(cloths.length / EACH, land).toBeGreaterThan(0);
      expect(cloths.length / EACH, land).toBeLessThanOrEqual(arches);
    }
    expect(FRONTS.tall).toBe(4);
  });
});

it('every sheet is needed somewhere', () => {
  for (const n of SHEET_NAMES) expect(LANDS.some((l) => sheetsOf(l).includes(n)), n).toBe(true);
});
