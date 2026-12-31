import { describe, expect, it } from 'vitest';
import { craneAt, WALLS } from '../art/orders';
import { RELICS, settle, type Kit, type Piece } from '../art/plan';
import { plain } from '../stage/kits';
import { PARTS } from '../stage/parts';
import { rigged } from '../stage/rigging';
import { bedAt } from '../world/beds';
import { BiomeRegistry, landAt } from '../world/biomes/registry';
import { dig } from '../world/dig';
import { cellAt, wallAt } from '../world/ground';
import { CELL, type Bay, type BiomeId, type Place, type Post } from '../world/plan';
import { reach } from '../world/ways';

const LANDS = Object.keys(BiomeRegistry) as BiomeId[];
const HALLS = LANDS.filter((id) => WALLS[id]);
const places = new Map<string, Place>();
const place = (biome: BiomeId, seed = 5): Place => {
  const key = `${biome} ${seed}`;
  if (!places.has(key)) places.set(key, dig({ biome, tier: 5, seed }));
  return places.get(key)!;
};
/** What `settle` puts in the way, without what others have put there. */
function added(p: Place): Post[] {
  const [pieces, n] = [p.pieces!, p.posts.length];
  delete p.pieces;
  settle(p);
  const mine = p.posts.slice(n);
  p.pieces = pieces;
  p.posts.length = n;
  return mine;
}
const sizes = new Map<Kit, { x: number; y0: number; y: number; z: number }>();
const sizeOf = (kit: Kit): { x: number; y0: number; y: number; z: number } => {
  let s = sizes.get(kit);
  if (!s) {
    const g = plain(kit, 0);
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    sizes.set(kit, (s = { x: Math.max(-min.x, max.x), y0: min.y, y: max.y, z: Math.max(-min.z, max.z) }));
    g.dispose();
  }
  return s;
};
const GREAT: ReadonlySet<Kit> = new Set<Kit>(['altar', 'throne', 'well', 'bell', 'fallen', 'ladle', 'hammer', 'orrery']);
/** What stands on the ground and is too high to be stepped over. */
const STANDS: ReadonlySet<Kit> = new Set<Kit>([...GREAT, 'bench', 'spout', 'stonedoor', 'ossuary', 'crystals']);
const away = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);
const whole = (q: Piece): string => `${q.kit} at ${q.x.toFixed(1)} ${q.y.toFixed(1)} ${q.z.toFixed(1)}`;

describe('the two orders of a wall', () => {
  it('have at least three things for every kind of bay, in every land that somebody has built', () => {
    expect(HALLS.length).toBeGreaterThan(3);
    for (const land of HALLS)
      for (const [part, lists] of Object.entries({ low: WALLS[land]!.low, high: WALLS[land]!.high }))
        for (const [kind, list] of Object.entries(lists)) expect(new Set([...list, ...(kind === 'torch' ? ['torch'] : [])]).size, `${land}, ${part}, ${kind}`).toBeGreaterThan(2);
  });

  it('are the same on both halves of a wall', () => {
    let [same, other] = [0, 0];
    for (const land of HALLS) {
      const p = place(land);
      const doors = p.bays.filter((b) => b.kind === 'opening');
      const left = new Set(p.upper.filter((b) => b.wide < 40));
      const end = (b: Bay, s: number): { x: number; z: number } => ({ x: b.x + (Math.cos(b.turn) * b.wide * s) / 2, z: b.z - (Math.sin(b.turn) * b.wide * s) / 2 });
      for (const first of p.upper) {
        if (!left.delete(first)) continue;
        const wall = [first];
        for (const s of [1, -1])
          for (;;) {
            const e = end(s > 0 ? wall.at(-1)! : wall[0]!, s);
            const next = [...left].find((b) => b.room === first.room && Math.abs(b.y - first.y) < 0.1 && Math.cos(b.turn - first.turn) > 0.999 && away(end(b, -s), e) < 0.5);
            if (!next) break;
            left.delete(next);
            if (s > 0) wall.push(next);
            else wall.unshift(next);
          }
        // From a door on it is counted from the door.
        if (wall.length < 3 || doors.some((d) => away(d, end(wall[0]!, -1)) < d.wide || away(d, end(wall.at(-1)!, 1)) < d.wide)) continue;
        const worn = (b: Bay): string => p.pieces!.filter((q) => q.up && q.kit !== 'cornice' && !/shaft|post|up$|crown|head/.test(q.kit) && Math.cos(q.turn - b.turn) > 0.999 && Math.abs((q.x - b.x) * Math.sin(b.turn) + (q.z - b.z) * Math.cos(b.turn)) < 0.4 && Math.abs((q.x - b.x) * Math.cos(b.turn) - (q.z - b.z) * Math.sin(b.turn)) < b.wide / 2 - 0.3).map((q) => q.kit).sort().join(' ');
        for (let i = 0; i < Math.floor(wall.length / 2); i++) {
          const [a, b] = [wall[i]!, wall[wall.length - 1 - i]!];
          if (a.kind !== b.kind || Math.abs(a.wide - b.wide) > 0.3 || Math.abs(a.top - b.top) > 0.3 || Math.abs(a.high - b.high) > 0.3) continue;
          if (worn(a) === worn(b)) same++;
          else other++;
        }
      }
    }
    expect(same).toBeGreaterThan(12);
    // A beam, a chain or a hidden room may leave one of the two bare.
    expect(other / (same + other)).toBeLessThan(0.1);
  });

  it('leave some of every high wall bare, and dress the most of it', () => {
    for (const land of HALLS) {
      const p = place(land);
      const bays = p.upper.filter((b) => b.room >= 0 && b.wide < 40 && WALLS[b.zone ? p.from! : p.biome]);
      const worn = bays.filter((b) => p.pieces!.some((q) => q.up === 1 && q.kit !== 'cornice' && away(q, b) < b.wide / 2 - 0.4 && Math.cos(q.turn - b.turn) > 0.99));
      expect(worn.length / bays.length, land).toBeGreaterThan(0.45);
      expect(worn.length / bays.length, land).toBeLessThan(0.97);
    }
  });

  it('stay below the vault', () => {
    for (const land of HALLS) {
      const p = place(land);
      for (const q of p.pieces!) {
        if (!q.up || q.kit === 'tympan') continue;
        const c = cellAt(p, q.x + Math.sin(q.turn) * 0.8, q.z + Math.cos(q.turn) * 0.8);
        if (c < 0) continue;
        // A cloth hangs down from its rod and has no height of its own.
        const top = q.y + (q.kit === 'banner' || q.kit === 'roots' ? 0 : sizeOf(q.kit).y * (q.sy ?? 1));
        expect(top, `${land}: ${whole(q)} under ${p.high[c]!.toFixed(1)}`).toBeLessThan(p.high[c]! + 1.3);
      }
    }
  });
});

describe('what stands in a place', () => {
  it('cannot be walked into: whatever is higher than a knee is in the rules', () => {
    let n = 0;
    for (const land of LANDS) {
      const p = place(land);
      for (const q of p.pieces!) {
        if (!STANDS.has(q.kit) || q.up) continue;
        n++;
        expect(p.posts.some((o) => away(o, q) < o.r + 1.3), `${land}: ${whole(q)}`).toBe(true);
      }
    }
    expect(n).toBeGreaterThan(60);
  });

  it('leaves doors, gates, stairs, pads and trees alone', () => {
    for (const land of LANDS) {
      const p = place(land);
      const mine = p.pieces!.filter((q) => STANDS.has(q.kit) && !q.up);
      for (const q of mine) {
        const reachOf = Math.min(1.2, sizeOf(q.kit).x * (q.sx ?? 1) * 0.6);
        for (const b of p.bays) {
          if (b.kind !== 'opening' && b.kind !== 'stair') continue;
          const [nx, nz] = [Math.sin(b.turn), Math.cos(b.turn)];
          const [far, side] = [(q.x - b.x) * nx + (q.z - b.z) * nz, Math.abs((q.x - b.x) * nz - (q.z - b.z) * nx)];
          if (Math.abs((b.y2 ?? b.y) - q.y) > 4 && Math.abs(b.y - q.y) > 4) continue;
          const inside = b.kind === 'stair' ? far > -1.4 && far < CELL + 0.6 : Math.abs(far) < 1.6;
          expect(inside && side < b.wide / 2 - 0.2 + reachOf - 0.4, `${land}: ${whole(q)} in the way of a ${b.kind}`).toBe(false);
        }
        for (const d of p.pads) expect(away(d, q), `${land}: ${whole(q)} on a pad`).toBeGreaterThan(1.2);
        if (GREAT.has(q.kit)) expect(bedAt(p, q.x, q.z), `${land}: ${whole(q)} in a bed`).toBeLessThan(0.1);
      }
    }
  });

  it('keeps edges free that somebody jumps over', () => {
    let edges = 0;
    for (const land of LANDS) {
      const p = place(land);
      const mine = added(p);
      for (const b of p.bays) {
        if (b.kind !== 'edge') continue;
        edges++;
        const [ax, az, bx, bz] = [b.x, b.z, b.x2 ?? b.x, b.z2 ?? b.z];
        const long = Math.hypot(bx - ax, bz - az) || 1;
        for (const o of mine) {
          const t = Math.max(0.15, Math.min(0.85, ((o.x - ax) * (bx - ax) + (o.z - az) * (bz - az)) / long ** 2));
          expect(Math.hypot(o.x - ax - (bx - ax) * t, o.z - az - (bz - az) * t), `${land}: something at ${o.x.toFixed(1)} ${o.z.toFixed(1)} on an edge`).toBeGreaterThan(o.r + 0.1);
        }
      }
    }
    expect(edges).toBeGreaterThan(20);
  });

  it('gives most halls one great thing, never the same as in the hall before, and never where one climbs or falls', () => {
    for (const land of LANDS) expect(RELICS[land]?.[0].length, land).toBeGreaterThan(2);
    for (const land of HALLS)
      for (const seed of [5, 6]) {
        const p = place(land, seed);
        const great = p.pieces!.filter((q) => GREAT.has(q.kit));
        const rooms = p.rooms.filter((r) => r.kind !== 'entry' && !(p.from && p.zone[cellAt(p, (r.x + r.w / 2) * CELL, (r.z + r.d / 2) * CELL)]));
        const own = great.filter((q) => q.zone === 0);
        expect(own.length / rooms.length, `${land} ${seed}`).toBeGreaterThan(0.6);
        for (let i = 1; i < own.length; i++) expect(own[i]!.kit, `${land} ${seed}: twice in a row`).not.toBe(own[i - 1]!.kit);
        for (const q of great) {
          for (const l of p.lifts) expect(away(q, l), `${land}: ${whole(q)} under a chain`).toBeGreaterThan(2);
          for (const h of p.hangings) expect(away(q, h), `${land}: ${whole(q)} under a bowl`).toBeGreaterThan(1);
          for (const s of p.secrets) expect(away(q, s), `${land}: ${whole(q)} before a hidden room`).toBeGreaterThan(2.4);
          for (const c of p.cues) if (c.kind !== 'light') expect(away(q, c), `${land}: ${whole(q)} where one climbs`).toBeGreaterThan(1.6);
        }
      }
  });

  it('lets everybody get everywhere', () => {
    for (const land of LANDS) {
      const p = place(land);
      const from = reach(p, p.start.x, p.start.z);
      expect(from.has(p.boss!.x, p.boss!.z), land).toBe(true);
      for (const s of p.secrets) expect(from.has(s.x + Math.sin(s.turn) * 2, s.z + Math.cos(s.turn) * 2), `${land}: the hidden room`).toBe(true);
    }
  });
});

describe('houses', () => {
  it('stand where the rules have their wall, in round places too', () => {
    for (const land of ['citadel', 'canals'] as const)
      for (const seed of [5, 6, 23]) {
        const p = place(land, seed);
        const hidden = new Set(p.secrets.flatMap((s) => [...s.cells, ...s.shut]));
        let fronts = 0;
        p.kind.forEach((kind, c) => {
          const [i, k] = [c % p.w, Math.floor(c / p.w)];
          if (kind !== 1 || landAt(p, i, k).rim !== 'houses') return;
          for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            const n = c + a + b * p.w;
            if (i + a < 0 || k + b < 0 || i + a >= p.w || k + b >= p.d || p.kind[n] || hidden.has(n)) continue;
            fronts++;
            // Behind a front one would stand inside of the house, and see the town through its walls.
            expect(Math.abs(wallAt(p, (i + 0.5 + a / 2) * CELL, (k + 0.5 + b / 2) * CELL)), `${land} ${seed}: ${i} ${k}`).toBeLessThan(0.3);
          }
        });
        expect(fronts).toBeGreaterThan(100);
      }
  });
});

describe('what hangs and what gives way', () => {
  it('is drawn wherever the rules have it: bowl, chain and shards, crane, weight and the coil, the panel before a hidden room, the pale edges', () => {
    let [bowls, lifts, secrets, chips] = [0, 0, 0, 0];
    for (const land of LANDS)
      for (const seed of [5, 6]) {
        const p = place(land, seed);
        const list = rigged(p);
        const near = (kit: RegExp, q: { x: number; z: number }, d: number): Piece[] => list.filter((e) => kit.test(e.kit) && away(e, q) < d);
        for (const q of list) expect(PARTS[`k-${q.kit}`], q.kit).toBeDefined();
        for (const q of p.hangings) {
          bowls++;
          const [bowl] = near(/^bowl$/, q, 0.01);
          expect(bowl!.y).toBe(q.y);
          expect(near(/^bowl-torn$/, q, 0.01)).toHaveLength(1);
          // Its chain reaches the vault.
          expect(near(/^chain$/, q, 0.01).length * 2, `${land}: chain`).toBeGreaterThan(q.top - q.y - 2.1);
        }
        for (const l of p.lifts) {
          lifts++;
          expect(near(/^crane$/, l, 1.6), `${land}: crane`).toHaveLength(1);
          expect(near(/^(weight|coil)$/, l, 3).length, `${land}: weight and coil`).toBeGreaterThan(1);
          const c = craneAt(l);
          expect(p.posts.some((o) => away(o, c) < 0.02), `${land}: one walks through the crane`).toBe(true);
        }
        for (const s of p.secrets) {
          secrets++;
          const stone = near(/^(slab|crag)$/, s, 0.3);
          expect(stone, `${land}: what the mouth is shut with`).toHaveLength(1);
          expect(near(/^(shutpanel|shutdoor|rockdoor)$/, s, 0.3), `${land}: panel`).toHaveLength(1);
          // It closes all of the mouth, which is 2.8 m wide.
          expect(sizeOf(stone[0]!.kit).x).toBeGreaterThan(1.45);
        }
        for (const c of p.cues) if (c.kind === 'chip') chips += near(/^chips$/, c, 0.01).length;
        expect(near(/^chips$/, { x: 0, z: 0 }, Infinity)).toHaveLength(p.cues.filter((c) => c.kind === 'chip').length);
      }
    expect(Math.min(bowls, lifts, secrets, chips), `${bowls} ${lifts} ${secrets} ${chips}`).toBeGreaterThan(8);
  });

  it('hangs free in the room', () => {
    for (const land of LANDS)
      for (const q of place(land).hangings) expect(wallAt(place(land), q.x, q.z), land).toBeGreaterThan(1);
  });
});
