import { describe, expect, it } from 'vitest';
import { around, bedded, CROWNS, drawnAt, footOf, hugs, pierces, ROOT } from '../art/vegetation';
import baked from '../stage/grove/baked.json';
import type { Corners } from '../stage/grove/crown';
import { FEET, footing, girth, strands } from '../stage/grove/roots';
import { outside } from '../stage/relief/beyond';
import { ground } from '../stage/relief/ground';
import { Masses, type Mass } from '../stage/relief/mass';
import { craftOf } from '../stage/relief/site';
import { covered } from '../world/beyond';
import { dig } from '../world/dig';
import { cellAt, floorAt } from '../world/ground';
import { bedsOf, kerbOf, wideOf } from '../world/beds';
import { growsAt, meadowOf } from '../world/meadow';
import { BIOMES, FLOOR, RAMP, type BiomeId, type Place } from '../world/plan';
import { reliefOf } from '../world/reliefCraft';
import { wholeAt } from '../world/soil';
import { FLORA, planted, reachOf, stemOf, STEMS, type Standing } from '../world/thicket';

type Baked = { kind: string; low: number; high: number; wide: number };
const MODELS = baked as unknown as Record<string, Baked>;
const digs = (biomes: readonly BiomeId[], seeds: readonly number[]): Place[] => biomes.flatMap((biome) => seeds.map((seed, n) => dig({ biome, tier: 2 + (n % 3) * 4, seed })));
const every = digs(BIOMES, [3, 77, 409, 1200]);
const where = (p: Place, q: { sort: string; x: number; z: number }): string => `${p.biome} ${p.tier}: ${q.sort} at ${q.x.toFixed(1)} / ${q.z.toFixed(1)}`;
/** What stands in the ground. Ivy on walls, what hangs and what swims are asked elsewhere. */
const standing = (p: Place): Standing[] => planted(p).filter((q) => !q.hung && MODELS[q.sort]!.kind !== 'wall' && q.sort !== 'lily' && q.sort !== 'beard' && !/roots$|ledge$/.test(q.sort));

/** All faces of the drawn ground that look up, sorted by the metre they lie in. */
function facesOf(p: Place, fine: 1 | 3): (x: number, z: number) => number[] {
  const masses = new Masses();
  const yard = { p, r: reliefOf(p), masses, fine, craft: craftOf(p) };
  for (const part of [ground, outside]) for (const work = part(yard); !work.next().done; );
  const cells = new Map<string, [Mass, number][]>();
  for (const m of masses.all.values()) for (let f = 0; f < m.m; f += 3) {
    const [a, b, c] = [0, 1, 2].map((q) => m.idx[f + q]! * 3) as [number, number, number];
    const [x0, x1] = [Math.min(m.pos[a]!, m.pos[b]!, m.pos[c]!), Math.max(m.pos[a]!, m.pos[b]!, m.pos[c]!)];
    const [z0, z1] = [Math.min(m.pos[a + 2]!, m.pos[b + 2]!, m.pos[c + 2]!), Math.max(m.pos[a + 2]!, m.pos[b + 2]!, m.pos[c + 2]!)];
    for (let k = Math.floor(z0); k <= Math.floor(z1); k++) for (let i = Math.floor(x0); i <= Math.floor(x1); i++) {
      const key = `${i} ${k}`;
      const list = cells.get(key);
      if (list) list.push([m, f]);
      else cells.set(key, [[m, f]]);
    }
  }
  return (x, z) => {
    const out: number[] = [];
    for (const [m, f] of cells.get(`${Math.floor(x)} ${Math.floor(z)}`) ?? []) {
      const [a, b, c] = [0, 1, 2].map((q) => m.idx[f + q]! * 3) as [number, number, number];
      const P = m.pos;
      const [ux, uz, vx, vz] = [P[b]! - P[a]!, P[b + 2]! - P[a + 2]!, P[c]! - P[a]!, P[c + 2]! - P[a + 2]!];
      const det = ux * vz - uz * vx;
      // Up: seen from above it goes against the clock.
      if (det > -1e-9) continue;
      const [s, t] = [((x - P[a]!) * vz - (z - P[a + 2]!) * vx) / det, ((z - P[a + 2]!) * ux - (x - P[a]!) * uz) / det];
      if (s < -1e-4 || t < -1e-4 || s + t > 1.0001) continue;
      out.push(P[a + 1]! + s * (P[b + 1]! - P[a + 1]!) + t * (P[c + 1]! - P[a + 1]!));
    }
    return out;
  };
}

describe('the ground under a foot', () => {
  it('is the one the picture draws, inside and outside, on every kind of device', () => {
    const off: string[] = [];
    let [inside, outside] = [0, 0];
    for (const fine of [3, 1] as const) for (const p of digs(['jungle', 'dunes', 'coast', 'pinewood', 'citadel'], [3])) {
      const faces = facesOf(p, fine);
      const step = fine < 2 ? 2 : 1;
      for (let k = 0; k < 110; k++) for (let i = 0; i < 110; i++) {
        const [x, z] = [-20 + ((i + 0.37) / 110) * (p.w * 4 + 40), -20 + ((k + 0.61) / 110) * (p.d * 4 + 40)];
        const h = drawnAt(p, x, z, step);
        if (h !== h) continue;
        const c = cellAt(p, x, z);
        const own = c >= 0;
        // Steps of stone are laid on top of it.
        if (own && p.kind[c] === RAMP) continue;
        own ? inside++ : outside++;
        // Something is drawn there, not lower than it was said to be (rims of pits: a hand's breadth) and not much higher.
        const best = Math.min(...faces(x, z).filter((y) => y > h - 0.07).map((y) => y - h), 99);
        if (best > 0.2) off.push(`${p.biome} ${fine} ${own ? 'in' : 'out'} ${x.toFixed(1)} / ${z.toFixed(1)}: ${faces(x, z).map((y) => (y - h).toFixed(2)).join(' ')}`);
      }
    }
    // A corner of a square may be missing where a rim turns.
    expect(off.length, off.slice(0, 20).join('\n')).toBeLessThan(5);
    expect(inside).toBeGreaterThan(5000);
    expect(outside).toBeGreaterThan(5000);
  });
});

describe('what grows', () => {
  it('stands in the ground: its roots end below the lowest ground under its foot, in all lands', () => {
    const off: string[] = [];
    let [trees, tufts] = [0, 0];
    for (const p of every) for (const q of standing(p)) {
      const stem = STEMS[q.sort];
      const foot = footOf(p, q.x, q.z, stemOf(q.sort, q.size));
      // What the picture shows of it: bark goes on below its foot, a tuft has nothing below it.
      const bottom = q.y + Math.min(0, MODELS[q.sort]!.low) * q.size;
      stem ? trees++ : tufts++;
      if (!(bottom < foot.low) || !(q.y < foot.low)) off.push(`${where(p, q)}: ${(q.y - foot.low).toFixed(2)}`);
      else if (stem && MODELS[q.sort]!.high * q.size > 2.4 && MODELS[q.sort]!.low < 0 && bottom > foot.low - ROOT[0]) off.push(`${where(p, q)} has short roots: ${(foot.low - bottom).toFixed(2)}`);
    }
    expect(off.slice(0, 20)).toEqual([]);
    expect(trees).toBeGreaterThan(5000);
    expect(tufts).toBeGreaterThan(20000);
  });

  it('follows the ground with its roots as far as they reach', () => {
    let [seen, wrong] = [0, 0];
    for (const p of every) for (const q of standing(p)) {
      if (!STEMS[q.sort] || MODELS[q.sort]!.high * q.size < 2.4) continue;
      const reach = reachOf(q.sort, q.size);
      const h = around(p, q.x, q.y, q.z, reach);
      for (let n = 0; n < 10; n++) {
        const [a, r] = [n * 2.4, reach * (0.15 + 0.08 * n)];
        const [dx, dz] = [Math.cos(a) * r, Math.sin(a) * r];
        const g = drawnAt(p, q.x + dx, q.z + dz) - q.y;
        // Over a pit, and where the ground climbs like a wall, roots go their own way.
        if (g !== g || g > hugs(h, reach, dx, dz)) continue;
        seen++;
        // Roots have so much below the ground: only more than that would show air.
        if (hugs(h, reach, dx, dz) - g > 0.34) wrong++;
      }
    }
    expect(seen).toBeGreaterThan(20000);
    expect(wrong / seen).toBeLessThan(0.02);
  });

  it('never goes through a ceiling, a terrace or a gallery over it', () => {
    const off: string[] = [];
    for (const p of every) for (const q of standing(p)) {
      const c = cellAt(p, q.x, q.z);
      if (c < 0 || q.out) continue;
      const high = MODELS[q.sort]!.high * q.size;
      if (covered(p, c) && q.y + high > p.high[c]!) off.push(`${where(p, q)} is ${high.toFixed(1)} high under ${(p.high[c]! - q.y).toFixed(1)}`);
    }
    expect(off.slice(0, 20)).toEqual([]);
  });
});

describe('levels of 1.9 m', () => {
  it('are kept clear of crowns: hardly a tree has its thick boughs in a terrace or a roof', () => {
    for (const [sort, [from, wide]] of Object.entries(CROWNS)) expect(MODELS[sort]!.high > from && wide <= MODELS[sort]!.wide + 0.1, sort).toBe(true);
    let [trees, through] = [0, 0];
    for (const p of every) for (const q of standing(p)) if (q.firm && !q.out && CROWNS[q.sort]) {
      trees++;
      if (pierces(p, q.sort, q.x, q.y, q.z, q.size)) through++;
    }
    expect(trees).toBeGreaterThan(500);
    expect(through / trees).toBeLessThan(0.03);
  });
  it('show where one can climb: every wall with that sign has strands from the ground to its rim', () => {
    let [cues, grown] = [0, 0];
    for (const p of [...every, ...digs(['jungle', 'pinewood', 'ashwood', 'citadel', 'canals'], [5005, 90210, 31, 8])]) for (const q of p.cues) if (q.kind === 'vine') {
      cues++;
      const up = planted(p).filter((o) => o.sort === 'vine' && Math.hypot(o.x - q.x, o.z - q.z) < 0.2);
      if (!up.length) continue;
      grown++;
      const [nx, nz] = [Math.sin(q.turn), Math.cos(q.turn)];
      const low = Math.min(...up.map((o) => o.y));
      const high = Math.max(...up.map((o) => o.y + 3.8 * o.size));
      expect(low, `${p.biome}: from the air`).toBeLessThan(floorAt(p, q.x + nx * 0.45, q.z + nz * 0.45));
      expect(Math.abs(high - q.y), `${p.biome}: not to the rim`).toBeLessThan(0.15);
      for (const o of up) expect(o.size).toBeGreaterThan(0.6), expect(o.size).toBeLessThan(1.5);
    }
    expect(cues).toBeGreaterThan(5);
    expect(grown / cues).toBeGreaterThan(0.95);
  });
  it('has strands that hold on to the wall and go over the rim', () => {
    let last = 1e9;
    for (const level of [0, 1, 2]) {
      const { position: P, index, normal } = strands(level);
      let [top, back, front] = [0, 0, 0];
      for (let v = 0; v < P.length; v += 3) {
        top = Math.max(top, P[v + 1]!);
        if (P[v + 2]! > -0.1 && P[v + 1]! < 3.5) back = Math.min(back, P[v + 2]!);
        else front = Math.min(front, P[v + 2]!);
      }
      expect(top).toBeGreaterThan(3.7), expect(top).toBeLessThan(4);
      expect(back).toBeGreaterThan(-0.02);
      expect(front).toBeLessThan(-0.3);
      expect(index.length / 3).toBeLessThan(last);
      last = index.length / 3;
      expect(Math.max(...index)).toBeLessThan(P.length / 3);
      for (let v = 0; v < normal.length; v += 4) expect(Math.hypot(normal[v]!, normal[v + 1]!, normal[v + 2]!)).toBeGreaterThan(120);
    }
  });
  it('has flowers of its own in every open land, a few and never on the way', () => {
    for (const p of digs(['jungle', 'pinewood', 'ashwood', 'citadel', 'canals', 'coast', 'dunes', 'glacier'], [3, 77])) {
      const own = new Set((FLORA[p.biome].bloom ?? []).map((q) => q[0]));
      expect(own.size, p.biome).toBeGreaterThan(0);
      const n = planted(p).filter((q) => own.has(q.sort)).length;
      expect(n, p.biome).toBeGreaterThan(3);
      expect(n / planted(p).length, p.biome).toBeLessThan(0.2);
    }
  });
});

describe('a tree in a town', () => {
  const towns = digs(['citadel', 'canals', 'astral', 'nave'], [3, 77, 409, 1200, 5005, 90210]);
  it('grows out of a bed of earth, never out of paving, stairs, bridges or roofs', () => {
    let trees = 0;
    for (const p of [...every, ...towns]) for (const q of p.plants ?? []) {
      const c = cellAt(p, q.x, q.z);
      const name = where(p, q);
      expect(p.kind[c], name).toBe(FLOOR);
      expect(p.loft[c], name).toBe(0);
      if (/roots$|ledge$/.test(q.sort)) continue;
      trees++;
      for (let n = 0; n < 12; n++) for (const r of [0, 0.5, 0.9]) {
        const [x, z] = [q.x + Math.cos(n * 0.5236) * r, q.z + Math.sin(n * 0.5236) * r];
        expect(p.kind[cellAt(p, x, z)], name).toBe(FLOOR);
        expect(wholeAt(p, x, z), name).toBeLessThan(0.1);
      }
    }
    expect(trees).toBeGreaterThan(40);
  });
  it('has stones around it that lie in the ground, and paving behind them', () => {
    let [beds, behind] = [0, 0];
    for (const p of towns) for (const b of bedsOf(p)) {
      if (b.kerb === 'none') continue;
      beds++;
      const stones = kerbOf(b);
      expect(stones.length).toBeGreaterThan(5);
      for (const q of stones) {
        const c = cellAt(p, q.x, q.z);
        expect(p.kind[c]).toBe(FLOOR);
        expect(p.level[c]).toBe(p.level[cellAt(p, b.x, b.z)]);
      }
      for (let n = 0; n < 12; n++) if (wholeAt(p, b.x + Math.cos(n * 0.5236) * (wideOf(b) + 0.8), b.z + Math.sin(n * 0.5236) * (wideOf(b) + 0.8)) > 0.5) behind++;
    }
    expect(beds).toBeGreaterThan(20);
    expect(behind / beds).toBeGreaterThan(3);
  });
  it('has grass, moss and small plants at its foot, in woods as well', () => {
    let [seen, bare] = [0, 0];
    for (const p of digs(['citadel', 'canals', 'pinewood', 'jungle', 'ashwood', 'coast', 'dunes'], [3, 77])) {
      const m = meadowOf(p);
      for (const q of planted(p)) {
        if (!q.firm || q.out || !STEMS[q.sort] || MODELS[q.sort]!.high * q.size < 2.4 || /roots$|ledge$/.test(q.sort)) continue;
        seen++;
        let green = 0;
        const r = STEMS[q.sort]![0] * q.size + 0.35;
        for (let n = 0; n < 16; n++) if (growsAt(m, q.x + Math.cos(n * 0.3927) * r, q.z + Math.sin(n * 0.3927) * r).thick > 0.25) green++;
        if (green < 6) bare++;
      }
    }
    expect(seen).toBeGreaterThan(300);
    expect(bare / seen).toBeLessThan(0.05);
  });
});

describe('what only lies there', () => {
  it('lies in the ground with all of it, on slopes as well', () => {
    let [seen, tilted] = [0, 0];
    for (const p of digs(['dunes', 'pinewood', 'coast'], [3, 77])) for (let n = 0; n < 3000; n++) {
      const [x, z] = [((n * 0.6180339) % 1) * p.w * 4, ((n * 0.7548776) % 1) * p.d * 4];
      if (!Number.isFinite(floorAt(p, x, z))) continue;
      const [r, long, turn] = [0.3 + (n % 5) * 0.15, 0.4 + (n % 7) * 0.3, n];
      const q = bedded(p, x, z, r, 0.06, long, turn);
      if (!q) continue;
      seen++;
      if (Math.hypot(q.tx, q.tz) > 0.1) tilted++;
      for (let k = 0; k < 12; k++) {
        const [u, v] = [Math.cos(k * 0.5236) * long, Math.sin(k * 0.5236) * r];
        const [dx, dz] = [u * Math.cos(turn) + v * Math.sin(turn), -u * Math.sin(turn) + v * Math.cos(turn)];
        const h = drawnAt(p, x + dx, z + dz);
        if (h === h) expect(q.y + q.tx * dx + q.tz * dz).toBeLessThan(h - 0.05);
      }
    }
    expect(seen).toBeGreaterThan(3000);
    expect(tilted).toBeGreaterThan(50);
  });
});

describe('the foot of a stem', () => {
  /** A round post of twelve sides, half a metre thick. */
  const post = (what = 0): Corners => {
    const ring = Array.from({ length: 13 }, (_, k) => [Math.cos((k / 12) * 6.283185) * 0.25, Math.sin((k / 12) * 6.283185) * 0.25] as const);
    const heights = [-0.9, 0.2, 0.6, 1.4, 3];
    const position = Float32Array.from(heights.flatMap((y) => ring.flatMap(([x, z]) => [x, y, z])));
    const index = Uint32Array.from(heights.slice(1).flatMap((_, h) => ring.slice(1).flatMap((_, k) => { const [a, b] = [h * 13 + k, h * 13 + k + 1]; return [a, a + 13, b + 13, a, b + 13, b]; })));
    const n = position.length / 3;
    const how = new Uint8Array(n * 4);
    for (let v = 0; v < n; v++) how[v * 4 + 2] = what;
    return { position, normal: new Int8Array(n * 4), uv: new Float32Array(n * 2), how, tint: new Uint8Array(n * 4).fill(120), index };
  };
  it('knows the outline of the stem', () => {
    const g = girth(post(), 0.5, 16)!;
    expect(Math.hypot(g.x, g.z)).toBeLessThan(0.02);
    for (const r of g.r) expect(r).toBeGreaterThan(0.2), expect(r).toBeLessThan(0.27);
    expect(girth(post(), 9, 16)).toBeNull();
  });
  it('swells, sends its roots out over the ground and ends below it, at every distance', () => {
    let last = 1e9;
    for (const level of [0, 1, 2]) {
      const c = footing(post(), FEET.oak!, level, false)!;
      const P = c.position;
      let [low, far, top, up, faces] = [9, 0, 0, 0, 0];
      for (let v = 0; v < P.length; v += 3) {
        low = Math.min(low, P[v + 1]!);
        top = Math.max(top, P[v + 1]!);
        const r = Math.hypot(P[v]!, P[v + 2]!);
        if (P[v + 1]! > 0.02) far = Math.max(far, r);
        // Nothing of it stands out far above the ground, or one would trip over it.
        if (r > 1.1) expect(P[v + 1]!).toBeLessThan(0.3);
      }
      for (let f = 0; f < c.index.length; f += 3) {
        const [a, b, d] = [0, 1, 2].map((q) => c.index[f + q]! * 3) as [number, number, number];
        const [ux, uz, vx, vz] = [P[b]! - P[a]!, P[b + 2]! - P[a + 2]!, P[d]! - P[a]!, P[d + 2]! - P[a + 2]!];
        const mid = Math.hypot((P[a]! + P[b]! + P[d]!) / 3, (P[a + 2]! + P[b + 2]! + P[d + 2]!) / 3);
        if (mid < 0.8 || (P[a + 1]! + P[b + 1]! + P[d + 1]!) / 3 < 0) continue;
        faces++;
        if (uz * vx - ux * vz > -1e-6) up++;
      }
      expect(low).toBeLessThan(-0.3);
      expect(far).toBeGreaterThan(1.2);
      expect(top).toBeLessThan(1.6);
      expect(up / faces).toBeGreaterThan(0.9);
      const tris = c.index.length / 3;
      expect(tris).toBeLessThan(last);
      expect(tris).toBeLessThan([2200, 700, 90][level]!);
      last = tris;
      for (let v = 0; v < c.uv.length; v++) expect(Number.isFinite(c.uv[v]!)).toBe(true);
    }
  });
  it('begins under the bark, and the picture of the bark goes on', () => {
    const wood = post();
    // The bark goes twice around the post, one metre of it to a picture.
    const P = wood.position;
    for (let v = 0; v < P.length / 3; v++) wood.uv.set([((v % 13) / 12) * 2, P[v * 3 + 1]!], v * 2);
    const c = footing(wood, FEET.oak!, 0, false)!;
    const top = Math.max(...Array.from({ length: c.position.length / 3 }, (_, v) => c.position[v * 3 + 1]!));
    let us: number[] = [];
    for (let v = 0; v < c.position.length / 3; v++) if (c.position[v * 3 + 1]! > top - 1e-4) {
      expect(Math.hypot(c.position[v * 3]!, c.position[v * 3 + 2]!)).toBeLessThan(0.24);
      expect(Math.abs(c.uv[v * 2 + 1]! - top)).toBeLessThan(0.02);
      us.push(c.uv[v * 2]!);
    }
    us = us.map((u, k) => (k ? u - us[k - 1]! : 0)).slice(1);
    for (const d of us) expect(Math.abs(d)).toBeLessThan(0.2);
    expect(Math.abs(us.reduce((a, b) => a + b, 0) - 2)).toBeLessThan(0.01);
  });
  it('keeps the picture of a mushroom on its stem', () => {
    const c = footing(post(255), FEET.giant!, 0, true)!;
    for (let v = 0; v < c.uv.length; v += 2) expect(c.uv[v]! < 0.5 && c.uv[v + 1]! < 0.5).toBe(true);
    expect(c.how[2]).toBe(255);
  });
});
