import { describe, expect, it } from 'vitest';
import { AIR_HEAD, CROSSES, crossed, endOf, fogged, FOGGED, hidden, HIGH, layer, reachOf, rimOf, SKYLIKE, type Paint } from '../rendering/atmosphere';
import { viewOf } from '../rendering/cameraMask';
import { glassAt, landsAt, LEAN, litWindows, shaft, shift, wellOf } from '../rendering/skylightParallax';
import { GRADES } from '../rendering/tiers';
import { FADES, gusty, lightOf, manyOf, rainsAt, rooflessOf, Turning, weathered, type Scape } from '../rendering/weatherLook';
import { LOOKS, sunWay, type Look } from '../stage/looks';
import { arch, baysOf, groin, linesOf } from '../stage/relief/bays';
import { drain } from '../rendering/slices';
import { DAMP } from '../stage/glsl';
import { CURTAIN, FALLING, SPLASH } from '../stage/glsl-weather';
import { BiomeRegistry } from '../world/biomes/registry';
import { Mass, Masses } from '../stage/relief/mass';
import { craftOf, type Yard } from '../stage/relief/site';
import { arches, Ceiling } from '../stage/relief/vault';
import { covered, roofedAt } from '../world/beyond';
import { dig } from '../world/dig';
import { BIOMES, CELL, VOID, type BiomeId, type Place } from '../world/plan';
import { reliefOf } from '../world/reliefCraft';

const OPEN = BIOMES.filter((b) => LOOKS[b].heaven);
const HALLS = BIOMES.filter((b) => !LOOKS[b].heaven);
const TIERS = Object.values(GRADES);
const paintOf = (b: BiomeId): Paint => {
  const l: Look = LOOKS[b];
  return { horizon: l.heaven!.horizon, zenith: l.heaven!.zenith, nadir: l.heaven!.nadir, sun: sunWay(l), hue: l.sun?.hue ?? [0, 0, 0] };
};
const way = (yaw: number, up: number): [number, number, number] => [Math.cos(yaw) * Math.cos(up), Math.sin(up), Math.sin(yaw) * Math.cos(up)];
const bright = (c: readonly number[]): number => c[0]! * 0.2126 + c[1]! * 0.7152 + c[2]! * 0.0722;

describe('fog that ends in the sky', () => {
  it('has the colour of the sky behind it wherever one looks, in every open land and on every tier', () => {
    expect(OPEN.length).toBe(9);
    for (const b of OPEN) for (const g of TIERS) for (let yaw = 0; yaw < 6.2; yaw += 0.5) for (const up of [-0.1, -0.01, 0, 0.06, 0.2, 0.4]) {
      const [s, d] = [paintOf(b), way(yaw, up)];
      const [there, sky] = [fogged([0.9, 0.05, 0.4], s, LOOKS[b], g, d, endOf(g)), rimOf(s, d)];
      for (const i of [0, 1, 2]) expect(there[i], `${b} ${g.tier} ${yaw} ${up}`).toBeCloseTo(sky[i]!, 6);
    }
  });
  it('is brighter towards the sun or the moon than away from it', () => {
    for (const b of OPEN) {
      const { yaw, up } = LOOKS[b].sun!;
      const [to, from] = [rimOf(paintOf(b), way(yaw, Math.min(up, 0.3))), rimOf(paintOf(b), way(yaw + Math.PI, Math.min(up, 0.3)))];
      expect(bright(to), b).toBeGreaterThan(bright(from) * 1.02);
    }
  });
  it('hides more the farther away a thing is, and all of it before the picture ends', () => {
    for (const b of OPEN) for (const g of TIERS) {
      let was = 0;
      for (let l = 0; l < endOf(g) + 20; l += 2) {
        const k = hidden(LOOKS[b], g, l);
        expect(k).toBeGreaterThanOrEqual(was - 1e-9);
        was = k;
      }
      expect(hidden(LOOKS[b], g, endOf(g), 1.7, 60), `${b} ${g.tier}`).toBe(1);
      expect(viewOf(0, reachOf(g)).far).toBeGreaterThan(endOf(g));
    }
  });
  it('leaves the far land to be seen: about a quarter is gone at 65 m on the best tier, about three quarters at 150 m', () => {
    for (const b of ['citadel', 'coast', 'dunes', 'canals'] as const) {
      const g = GRADES.ultra;
      expect(hidden(LOOKS[b], g, 65)).toBeGreaterThan(0.12);
      expect(hidden(LOOKS[b], g, 65)).toBeLessThan(0.36);
      expect(hidden(LOOKS[b], g, 150)).toBeGreaterThan(0.5);
      expect(hidden(LOOKS[b], g, 150)).toBeLessThan(0.85);
      expect(hidden(LOOKS[b], g, 8), 'nothing before the hands').toBe(0);
    }
  });
  it('lies on the ground: the top of a tower stands clearer in it than its foot', () => {
    const g = GRADES.ultra;
    for (const b of OPEN) expect(hidden(LOOKS[b], g, 160, 1.7, 60), b).toBeLessThan(hidden(LOOKS[b], g, 160, 1.7, 0) - 0.08);
    // The mean of a curve on a straight way through it, against a sum of many small steps.
    for (const [a, b, h] of [[1.7, 60, HIGH.open], [20, 0, HIGH.hall], [3, 3, HIGH.open], [5, 5.2, HIGH.hall]] as const) {
      let sum = 0;
      for (let n = 0; n < 4000; n++) sum += Math.exp(-(a + ((b - a) * (n + 0.5)) / 4000) / h) / 4000;
      expect(layer(a, b, 1 / h)).toBeCloseTo(sum, 3);
    }
  });
  it('is dust in a hall, and there no sky', () => {
    for (const b of HALLS) {
      expect(hidden(LOOKS[b], GRADES.ultra, 60), b).toBeGreaterThan(0.6);
      expect(hidden(LOOKS[b], GRADES.ultra, 14), b).toBeLessThan(0.25);
    }
  });
  it('crosses over into the next land in 2.2 s, and never goes past', () => {
    expect(CROSSES).toBe(2.2);
    let [at, t] = [0, 0];
    for (; at < 1 && t < 10; t += 1 / 60) at = crossed(at, 1, 1 / 60);
    expect(at).toBe(1);
    expect(t).toBeCloseTo(2.2, 1);
    expect(crossed(0.99, 1, 5)).toBe(1);
    expect(crossed(0.5, 0, 0.022)).toBeCloseTo(0.49, 6);
  });
  it('asks no more pictures of a shader than before', () => {
    for (const text of [SKYLIKE, AIR_HEAD, FOGGED]) expect(text).not.toMatch(/sampler/);
  });
});

describe('shafts over holes in vaults', () => {
  const place = (): Place => {
    const p = [11, 12, 13, 14].map((seed) => dig({ biome: 'crypts', tier: 6, seed })).find((q) => q.breaches.length)!;
    expect(p).toBeTruthy();
    return p;
  };
  it('stand 16 to 20 m above the vault', () => {
    const p = place();
    for (const b of p.breaches) {
      const w = wellOf(p, b);
      expect(w.top - w.y).toBeGreaterThanOrEqual(16);
      expect(w.top - w.y).toBeLessThanOrEqual(20);
    }
  });
  it('shift their rim against the sky by 11 degrees and more on a way of 4 m, under every vault', () => {
    // The eye stands 2 m over the ground.
    for (const high of [9, 12, 15]) expect(shift(high - 2, 4), `${high} m`).toBeGreaterThan(11);
    // The lower rim against the upper one: that is how deep it looks.
    for (const high of [9, 12]) expect(shift(high - 2, 4, 18), `${high} m`).toBeGreaterThan(11);
  });
  it('are walls that look inwards, with ledges, and wide enough for the light that comes down aslant', () => {
    const p = place();
    for (const rock of [false, true]) for (const fine of [1, 2]) {
      const b = p.breaches[0]!;
      const w = wellOf(p, b);
      const m = new Mass(0, true);
      for (const _ of shaft(p, b, w, m, rock, () => w.y, fine)) void _;
      expect(m.m / 3).toBeGreaterThan(400);
      expect(m.m / 3).toBeLessThan(4500);
      let [lo, hi] = [Infinity, -Infinity];
      for (let i = 0; i < m.n; i++) {
        lo = Math.min(lo, m.pos[i * 3 + 1]!);
        hi = Math.max(hi, m.pos[i * 3 + 1]!);
        for (const k of [0, 1, 2]) expect(Number.isFinite(m.pos[i * 3 + k]!)).toBe(true);
      }
      expect(lo).toBeGreaterThan(w.y - 2.5);
      expect(hi - w.y).toBeGreaterThan(15);
      // The corners go round so that the side with the normal is the front.
      let wrong = 0;
      for (let o = 0; o < m.m; o += 3) {
        const [a, c, d] = [m.idx[o]!, m.idx[o + 1]!, m.idx[o + 2]!].map((i) => [m.pos[i * 3]!, m.pos[i * 3 + 1]!, m.pos[i * 3 + 2]!]) as [number[], number[], number[]];
        const [u, v] = [[0, 1, 2].map((k) => c[k]! - a[k]!), [0, 1, 2].map((k) => d[k]! - a[k]!)] as [number[], number[]];
        const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
        const i = m.idx[o]! * 4;
        if (n[0]! * m.nor[i]! + n[1]! * m.nor[i + 1]! + n[2]! * m.nor[i + 2]! < -1e-3) wrong++;
      }
      expect(wrong / (m.m / 3), `rock ${rock} fine ${fine}`).toBeLessThan(0.02);
      // Out of the middle of the hole along the light there is no stone on the way up.
      const { x, z } = LEAN;
      expect(Math.hypot(x, z) * (w.top - w.y)).toBeLessThan(w.wide + w.r * 1.1);
    }
  });
});

describe('high vaults', () => {
  it('goes through the columns with its lines, and leaves no bay too narrow or too wide', () => {
    expect(linesOf(44, [8, 16, 24, 32])).toEqual([0, 8, 16, 24, 32, 38, 44]);
    for (const long of [20, 24, 28, 32, 36, 40, 44]) for (const stands of [[], [8], [12, 24], [8, 16, 24], [20], [long - 4]]) {
      const l = linesOf(long, stands);
      expect(l[0]).toBe(0);
      expect(l[l.length - 1]).toBe(long);
      for (let i = 1; i < l.length; i++) {
        expect(l[i]! - l[i - 1]!, `${long} ${stands}`).toBeGreaterThanOrEqual(5);
        expect(l[i]! - l[i - 1]!, `${long} ${stands}`).toBeLessThanOrEqual(11.9);
      }
      for (const s of stands) if (s >= 5 && long - s >= 5) expect(l).toContain(s);
    }
  });
  it('is a pointed arch, steep where it begins', () => {
    expect(arch(0)).toBe(0);
    expect(arch(1)).toBeCloseTo(1);
    expect(arch(0.06)).toBeGreaterThan(0.25);
    expect(arch(1) - arch(0.9)).toBeGreaterThan(0.02);
  });
  it('comes down onto columns and walls, never under the height the rules know, and has no steps in it', () => {
    for (const biome of ['nave', 'crypts'] as const) {
      const p = dig({ biome, seed: 77, tier: 6 });
      const all = baysOf(p).filter((b) => b);
      expect(all.length).toBeGreaterThan(2);
      for (const b of all) {
        const [w, d] = [b!.x[b!.x.length - 1]!, b!.z[b!.z.length - 1]!];
        let most = 0;
        for (let u = 0.5; u < w; u += 0.5) for (let v = 0.5; v < d; v += 0.5) {
          const h = groin(b!, b!.x0 + u, b!.z0 + v);
          expect(h).toBeGreaterThanOrEqual(0);
          expect(h).toBeLessThanOrEqual(1);
          most = Math.max(most, Math.abs(groin(b!, b!.x0 + u + 0.01, b!.z0 + v) - h));
        }
        expect(most).toBeLessThan(0.12);
        for (const q of p.decor) if (q.kind === 'column' && p.room[Math.floor(q.z / 4) * p.w + Math.floor(q.x / 4)] === b!.room.id) expect(groin(b!, q.x, q.z), `${biome} column`).toBeLessThan(0.75);
      }
    }
  });
});

describe('what the weather looks like', () => {
  const scape = (): Scape => ({ horizon: [0.2, 0.22, 0.24], zenith: [0.08, 0.1, 0.13], nadir: [0.05, 0.06, 0.07], cloud: [0.3, 0.3, 0.32], clouds: 0.5, sun: [1, 0.7, 0.4], disc: 0.04, stars: 0.3 });
  it('turns in four seconds, clouds first and rain after them, and the rain is over before the clouds go', () => {
    const t = new Turning();
    t.turn('storm');
    let [clouds, rain] = [0, 0];
    for (let s = 0; s < FADES; s += 0.05) {
      t.move(0.05);
      if (!clouds && t.clouds('storm') > 0.3) clouds = s;
      if (!rain && t.rain > 0.3) rain = s;
    }
    expect(rain).toBeGreaterThan(clouds + 0.5);
    expect(t.at.storm).toBeCloseTo(1, 1);
    t.turn('clear');
    let [gone, left] = [0, 0];
    for (let s = 0; s < FADES + 0.2; s += 0.05) {
      t.move(0.05);
      if (!gone && t.rain < 0.05) gone = s;
      if (!left && t.clouds('storm') < 0.05) left = s;
    }
    expect(left).toBeGreaterThan(gone + 0.5);
    expect(t.at.clear).toBeCloseTo(1, 1);
  });
  it('leaves the ground wet for a while, and is there at once for whoever has just come', () => {
    const t = new Turning();
    t.turn('storm', true);
    expect([t.rain, t.clouds('storm'), t.soaked]).toEqual([1, 1, 1]);
    t.turn('clear');
    for (let s = 0; s < 10; s += 0.05) t.move(0.05);
    expect(t.rain).toBe(0);
    expect(t.soaked).toBeGreaterThan(0.4);
    for (let s = 0; s < 14; s += 0.05) t.move(0.05);
    expect(t.soaked).toBe(0);
  });
  it('changes nothing where there is none, and what it changes stays a part of the land', () => {
    const none = new Turning();
    expect(weathered(scape(), none)).toEqual(scape());
    const l = lightOf(none);
    expect([...l.sky, ...l.sun, l.colour, l.thick, l.wind]).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 0]);
    for (const id of ['storm', 'ash', 'clear'] as const) {
      const t = new Turning();
      t.turn(id, true);
      const s = weathered(scape(), t);
      expect(Math.max(...s.horizon)).toBeLessThan(Math.max(...scape().horizon) * 1.4);
      expect(Math.min(...s.horizon, ...s.zenith)).toBeGreaterThan(0.01);
    }
    const [storm, ash] = [new Turning(), new Turning()];
    storm.turn('storm', true);
    ash.turn('ash', true);
    // No sun in a storm; through ash it can always be seen, red, whatever the land has.
    expect(weathered(scape(), storm).disc).toBe(0);
    expect(weathered({ ...scape(), disc: 0 }, ash).disc).toBeGreaterThanOrEqual(0.05);
    const s = weathered(scape(), ash).sun;
    expect(s[0]).toBeGreaterThan(s[2] * 2.5);
  });
  it('rains where the rules say one gets wet, and nowhere under a vault, in maps of two lands as well', () => {
    const bad: string[] = [];
    let [wet, dry] = [0, 0];
    // Halls before woods, woods before halls, two open lands, and halls that have lost their vaults.
    for (const b of ['crypts', 'fungal', 'pinewood', 'coast', 'astral'] as const) {
      const p = dig({ biome: b, seed: 4242, tier: 6 });
      expect(p.from).toBeTruthy();
      const open = rooflessOf(p);
      const lost = BiomeRegistry[b].rim === 'abyss';
      for (let c = 0; c < p.kind.length; c++) {
        if (p.kind[c] === VOID) continue;
        // The rules know nothing of the gatehouse over an abyss: two cells of it are dry in the picture only.
        if (lost && roofedAt(p, c)) continue;
        const roof = covered(p, c);
        if (roof) dry++;
        else wet++;
        if (rainsAt(p, c, open) === roof) bad.push(`${b} ${p.from} ${c % p.w} ${Math.floor(c / p.w)}`);
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
    expect(Math.min(wet, dry)).toBeGreaterThan(1000);
    // Without the numbers for each land rain would be drawn in the halls behind every gate.
    for (const code of [FALLING.vertex, SPLASH.vertex, CURTAIN.fragment(''), DAMP]) expect(code).toContain('uRoofless');
  });
  it('gives the weakest machines nothing new to draw, and gusts that never end', () => {
    expect(manyOf(GRADES.lite)).toEqual({ drops: 0, flakes: 0, splashes: 0, curtains: 0 });
    expect(manyOf(GRADES.ultra).drops).toBeGreaterThan(manyOf(GRADES.balanced).drops);
    for (let t = 0; t < 60; t += 0.3) {
      expect(gusty(t)).toBeGreaterThan(0.3);
      expect(gusty(t)).toBeLessThanOrEqual(1.01);
    }
  });
});

describe('light through high windows', () => {
  it('comes in from one side only, in even steps, never through more than ten windows of a hall, and ends on its floor', () => {
    let seen = 0;
    for (const b of HALLS) for (const seed of [5, 21]) {
      const p = dig({ biome: b, seed, tier: 3 });
      const lit = litWindows(p);
      seen += lit.length;
      const per = new Map<number, number>();
      for (const w of lit) {
        per.set(w.room, (per.get(w.room) ?? 0) + 1);
        const g = glassAt(p, w, [1, 0.8, 0.5], 1);
        expect(g.nx * LEAN.x + g.nz * LEAN.z).toBeGreaterThan(0);
        expect(g.y + g.high / 2).toBeLessThanOrEqual(w.high);
        expect(g.y - g.floor).toBeGreaterThan(4);
        expect(g.high).toBeCloseTo(g.wide * 2, 5);
        const q = landsAt(g);
        expect(Math.hypot(q.x - g.x, q.z - g.z)).toBeLessThan(9);
      }
      for (const n of per.values()) expect(n).toBeLessThanOrEqual(10);
    }
    expect(seen).toBeGreaterThan(20);
  });
});

describe('vaults that close', () => {
  it('cover every point of a floor under a roof, up to and into its walls', () => {
    for (const biome of ['crypts', 'nave', 'fungal'] as const) {
      const p = dig({ biome, seed: 12, tier: 6 });
      const r = reliefOf(p);
      const top = new Ceiling(p);
      const it = top.measure({ r } as Yard);
      while (!it.next().done);
      let [seen, open] = [0, 0];
      const has = (i: number, k: number): boolean => top.far[k * top.w + i]! >= 0;
      for (let k = 1; k < top.d - 2; k++) for (let i = 1; i < top.w - 2; i++) {
        // Any of four points of a square a little before the wall: then the square has to be there, except where the sky begins.
        const c = r.own[(k * 2 + 1) * (r.w - 1) + i * 2 + 1]!;
        const inside = [[0, 0], [1, 0], [0, 1], [1, 1]].some(([a, b]) => r.wall[(k + b!) * 2 * r.w + (i + a!) * 2]! > 0.05);
        if (!inside || c < 0 || p.kind[c] === VOID || !covered(p, c)) continue;
        seen++;
        if (!has(i, k) || !has(i + 1, k) || !has(i, k + 1) || !has(i + 1, k + 1)) open++;
      }
      expect(seen, biome).toBeGreaterThan(1500);
      expect(open / seen, `${biome} ${open} of ${seen}`).toBeLessThan(0.002);
    }
  });

  it('leave no gap between two cells whose vaults are not equally high: a wall stands on every step', () => {
    let halls = 0;
    const [open, torn]: [string[], string[]] = [[], []];
    for (const biome of ['crypts', 'nave', 'foundry', 'fungal', 'jungle'] as const) {
      const p = dig({ biome, seed: 77, tier: 6 });
      const top = new Ceiling(p);
      const it = top.measure({ r: reliefOf(p) } as Yard);
      while (!it.next().done);
      for (let k = 0; k < p.d - 1; k++) for (let i = 0; i < p.w - 1; i++) for (const [dx, dz] of [[1, 0], [0, 1]] as const) {
        const [a, b] = [k * p.w + i, (k + dz) * p.w + i + dx];
        if (p.kind[a] === VOID || p.kind[b] === VOID || !covered(p, a) || !covered(p, b)) continue;
        if (p.room[a]! >= 0 && top.bays[p.room[a]!]) halls++;
        for (let s = 0; s <= 4; s++) {
          const [x, z] = [(i + dx) * CELL + dz * s, (k + dz) * CELL + dx * s];
          const step = top.over(b, x, z) - top.over(a, x, z);
          if ((step > 0.12 && !top.above(a, b, dx, dz)) || (step < -0.12 && !top.above(b, a, -dx, -dz))) open.push(`${biome} ${i} ${k} ${step}`);
          // One hall has one vault, also over its galleries.
          if (p.room[a]! >= 0 && p.room[a] === p.room[b] && p.zone[a] === p.zone[b] && biome !== 'jungle' && Math.abs(step) > 0.12) torn.push(`${biome} ${i} ${k} ${step}`);
        }
      }
    }
    expect(open).toEqual([]);
    expect(torn).toEqual([]);
    expect(halls).toBeGreaterThan(500);
  });

  it('carry an arch over a way from pier to pier, once for both of them', () => {
    const p = dig({ biome: 'crypts', seed: 77, tier: 6 });
    const y: Yard = { p, r: reliefOf(p), masses: new Masses(), fine: 4, craft: craftOf(p) };
    const top = new Ceiling(p);
    drain(top.measure(y));
    const piers = p.bays.filter((b) => b.kind === 'pier' && b.room < 0).length;
    const arches_ = drain(arches(y, top));
    expect(arches_).toBeGreaterThan(piers * 0.3);
    expect(arches_).toBeLessThanOrEqual(piers);
    // Nobody hits his head: what is drawn hangs over where the walls end.
    let low = 0;
    for (const m of y.masses.all.values()) for (let i = 0; i < m.n; i++) {
      // Its foot stands in the wall, and that may be the wall of a higher place next to it.
      const near = [-0.6, 0.6].flatMap((a) => [-0.6, 0.6].map((b) => Math.floor((m.pos[i * 3 + 2]! + a) / CELL) * p.w + Math.floor((m.pos[i * 3]! + b) / CELL))).filter((c) => p.kind[c] !== VOID);
      if (near.length) low = Math.min(low, m.pos[i * 3 + 1]! - Math.min(...near.map((c) => p.high[c]!)));
    }
    expect(low).toBeGreaterThan(-0.6);
  });
});
