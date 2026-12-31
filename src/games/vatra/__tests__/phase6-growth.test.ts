import { describe, expect, it } from 'vitest';
import { haven, type Haven } from '../hideout/haven';
import { BARE, grow, growthOf, isGrown, MASTERS, POTS, RACKS, type Grown } from '../hideout/sanctuaryGrowth';
import { ledgerOf, type Ledger } from '../progression/forge';
import { satchel } from '../maps/satchel';
import { floorAt, openAt } from '../world/ground';
import { BIOMES } from '../world/plan';

const book = (more: Partial<Ledger> = {}): Ledger => ({ ...ledgerOf(null, satchel(null)), ...more });
const land = { first: '2026-12-30', runs: 1, won: 0, foes: 0, masters: 0, best: 0, tier: 0 };
const FULL: Grown = { masters: 2 ** MASTERS.length - 1, lands: 2 ** BIOMES.length - 1, fire: 3, racks: RACKS, pots: POTS };
const count = (p: Haven, kit: string): number => p.pieces!.filter((q) => q.kit === kit).length;

describe('the sanctuary grows', () => {
  it('has nothing for somebody new', () => {
    expect(growthOf(book())).toEqual(BARE);
    const [bare, grown] = [haven(), grow(haven(), BARE)];
    expect(grown.pieces).toEqual(bare.pieces);
    expect(grown.posts).toEqual(bare.posts);
    expect(grown.urns).toEqual(bare.urns);
  });
  it('is worked out of the ledger alone', () => {
    const g = growthOf(book({ masters: { [MASTERS[1]!]: 2 }, lands: { crypts: land, dunes: { ...land, runs: 4 } }, tier: 6, loop: 2, items: { a: 30, b: 1, c: 0, d: 2 } }));
    expect(g.masters).toBe(0b10);
    expect(g.lands).toBe((1 << BIOMES.indexOf('crypts')) | (1 << BIOMES.indexOf('dunes')));
    expect(g.fire).toBe(2);
    expect(g.racks).toBe(2);
    expect(g.pots).toBe(1);
    for (const [tier, loop, fire] of [[4, 1, 0], [5, 0, 1], [5, 2, 2], [9, 3, 3]] as const) expect(growthOf(book({ tier, loop })).fire).toBe(fire);
  });
  it('checks what comes over the line', () => {
    for (const g of [BARE, FULL]) expect(isGrown(JSON.parse(JSON.stringify(g)))).toBe(true);
    for (const bad of [null, {}, { ...BARE, fire: 4 }, { ...BARE, masters: -1 }, { ...BARE, lands: 1e9 }, { ...BARE, racks: 1.5 }, { ...BARE, pots: 1e6 }]) expect(isGrown(bad)).toBe(false);
  });
  it('hangs one cloth and sets one figure for each master, one window for each land, and the racks and pots', () => {
    const bare = haven();
    let glass = count(bare, 'glass');
    for (let i = 0; i < BIOMES.length; i++) {
      const p = grow(haven(), { ...BARE, lands: 2 ** (i + 1) - 1 });
      // One that was there already may have to make room.
      expect(count(p, 'glass')).toBeGreaterThanOrEqual(glass);
      glass = count(p, 'glass');
      // Only those of the upper row are earned: a balcony has a window of its own.
      expect(p.pieces!.filter((q) => q.kit === 'glass' && p.upper.some((b) => Math.hypot(b.x - q.x, b.z - q.z) < 0.7 && Math.abs(q.y - b.y) < 0.6)).length).toBe(i + 1);
    }
    for (let i = 0; i < MASTERS.length; i++) {
      const p = grow(haven(), { ...BARE, masters: 2 ** (i + 1) - 1 });
      expect(count(p, 'post') - count(bare, 'post')).toBe(i + 1);
    }
    const p = grow(haven(), FULL);
    expect(count(p, 'rack')).toBe(RACKS);
    expect(p.urns.length - bare.urns.length).toBe(POTS);
  });
  it('stands in nobody’s way: everything one goes to stays free, and one gets everywhere as before', () => {
    const [bare, p] = [haven(), grow(haven(), FULL)];
    const fresh = p.posts.slice(bare.posts.length);
    expect(fresh.length).toBeGreaterThan(10);
    for (const q of fresh) for (const t of [p.altar, p.forge, p.start, ...p.pedestals, ...p.portals, ...p.dummies]) if (Math.abs(t.y - (q.y - 1.9)) < 2) expect(Math.hypot(q.x - t.x, q.z - t.z)).toBeGreaterThan(2.4);
    // A hero is 0.42 m thick: from the start, in steps of half a metre.
    const reach = (h: Haven): Set<string> => {
      const seen = new Set<string>();
      const line: [number, number][] = [[h.start.x, h.start.z]];
      while (line.length) {
        const [x, z] = line.pop()!;
        const id = `${x},${z}`;
        const y = floorAt(h, x, z);
        if (seen.has(id) || !Number.isFinite(y) || !openAt(h, x, y + 0.9, z, 0.42)) continue;
        seen.add(id);
        for (const [a, b] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]] as const) if (Math.abs(floorAt(h, x + a, z + b) - y) < 0.6) line.push([x + a, z + b]);
      }
      return seen;
    };
    const [was, now] = [reach(bare), reach(p)];
    // What is lost are only the places on which something stands, all of them at a wall.
    let lost = 0;
    for (const id of was) if (!now.has(id)) {
      lost++;
      const [x, z] = id.split(',').map(Number) as [number, number];
      expect(fresh.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 0.43)).toBe(true);
    }
    expect(lost / was.size).toBeLessThan(0.04);
  });
});
