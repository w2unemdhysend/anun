import type { Slices } from '../../rendering/slices';
import { beyondAt, covered, mouthsOf, type Mouth } from '../../world/beyond';
import { BiomeRegistry } from '../../world/biomes/registry';
import { hills, luck } from '../../world/chance';
import { floorAt, wallAt } from '../../world/ground';
import { gridHeight } from '../../world/outline';
import { CELL } from '../../world/plan';
import { CAP } from '../../world/reliefCraft';
import { openingOf, passingsOf, portalOf, spanOf, type Gateway, type Passing } from '../../world/transitions';
import { blocks } from './blocks';
import { crag } from './crags';
import { archOf, band, battlements, boulder, box, face, frameOf, FRONT, gap, grown, lid, ring, room, soffit, solid, SPRING, stony, tube, type Frame, type Knot } from './fronts';
import { clamp, ease, lerp, type Yard } from './site';
import { crest, masonry, type Edge } from './walls';

/**
 * Where a tunnel comes out under the sky, and where two lands meet in the middle of one: world/transitions.ts says what stands there.
 * Everything here stands beside the way, leans over it above the heads, or is as low as a pebble.
 */
export function* gates(y: Yard, first: number): Slices {
  const { p } = y;
  let id = first;
  const next = (): number => id++;
  const passings = passingsOf(p);
  const left = mouthsOf(p);
  for (const q of passings) {
    for (const e of q.ends) {
      if (!e.airy) continue;
      const s = e.zone ? -1 : 1;
      const [x, z] = [q.x + q.nx * s * e.long, q.z + q.nz * s * e.long];
      const near = left.findIndex((m) => m.nx === q.nx * s && m.nz === q.nz * s && Math.abs(m.x - x) + Math.abs(m.z - z) < m.wide / 2 + 3);
      const cell = Math.floor((z - q.nz * s * 0.5) / CELL) * p.w + Math.floor((x - q.nx * s * 0.5) / CELL);
      // Among houses and over an abyss there is no hill the way comes out of: there the gate stands by itself.
      const g: Mouth = near >= 0 ? left.splice(near, 1)[0]! : { x, z, nx: q.nx * s, nz: q.nz * s, wide: q.wide, y: gridHeight(p, cell, x - q.nx * s * 0.05, z - q.nz * s * 0.05), top: p.high[cell]!, cell };
      if (near < 0 && q.kind === 'portal') continue;
      yield* front(frameOf(y, g, next), q.kind === 'portal' ? (BiomeRegistry[e.land].kin === 'city' ? 'gatehouse' : 'cave') : q.kind, near < 0 ? Math.min(9, e.long + q.ends[e.zone ? 0 : 1].long) : 0);
    }
    if (q.kind === 'portal') yield* portal(y, q, next);
    else yield* joint(y, q, next);
  }
  for (const g of left) yield* front(frameOf(y, g, next), openingOf(p, g.cell), 0);
}

/** `alone`: how many metres of tunnel there are behind it with no hill over them. */
function* front(f: Frame, kind: Gateway, alone: number): Slices {
  if (kind === 'cave' || kind === 'roots') {
    yield* hole(f);
    if (kind === 'roots') yield* rooted(f);
    return;
  }
  yield* house(f, kind, alone);
}

/* ------------------------------------------------------------------ hewn stone */

const pointed = ({ g, y }: Frame): boolean => {
  const land = y.p.zone[g.cell] ? y.p.from! : y.p.biome;
  return land === 'pinewood' || land === 'ashwood' || land === 'glacier';
};

/** Hewn stone with an arch over the way. What is over and beside that depends on its kind. */
function* house(f: Frame, kind: Gateway, alone: number): Slices {
  const { y, g, craft, steps, left, right, mid, half, deep, seed, hill } = f;
  const { fine } = y;
  const crown = g.top + 0.75 - g.y - SPRING;
  const arch = archOf(mid, half, g.y + SPRING, crown, pointed(f));
  /** The broken upper edge, in single courses. */
  const torn = (a: number, base: number, most: number): number => {
    const n = hills(a * 0.55 + seed, 3, 651) * 0.7 + luck(Math.floor(a * 1.15 + 40), seed, 652) * 0.3;
    return base + most * (Math.round(ease(0.28, 0.72, n) * 5) / 5);
  };
  const tidy = kind === 'citygate' || kind === 'tollhouse' || kind === 'viaduct';
  const over = kind === 'tollhouse' ? g.top + 4.3 : g.top + 2.7;
  // Whole blocks lie there or none: half a row more, and it never ends below the hill behind it.
  const top = (a: number): number => (tidy ? over : Math.max(hill(a) + 0.2, torn(a, g.top + 1.9, 2.6)) + craft.course[1] / 2);
  const floor: Edge = () => g.y - 0.4;
  const long = craft.stone;
  const wide = 2.5 + 0.8 * luck(seed, 1, 653);
  // The front above the arch, and its other side, for whoever looks out of the tunnel.
  {
    const [from, to] = [left - 1.1, right + 1.1];
    const run = face(f, g.cell, from, FRONT, to, FRONT);
    const lo = (a: number): number => (a > left && a < right ? arch(a) + 0.2 : g.y + CAP - 0.05);
    const windows = kind === 'tollhouse' ? [-0.52, 0, 0.52].map((k) => mid + k * half * 1.2) : [];
    const holes = windows.map((a) => ({ a: a - from - 0.36, b: a - from + 0.36, y0: g.top + 2.15, y1: g.top + 3.35 }));
    if (tidy) {
      yield* masonry(y, run, { lo: (s) => lo(from + s), hi: (s) => top(from + s), steps, long, craft, stands: false, ...(holes.length ? { holes } : {}) });
      for (const a of windows) window(f, a, g.top + 2.15, 0.72, 1.2);
      yield* crest(y, run, { top: (s) => top(from + s) - 0.06, deep: 1.1, over: 0.1, long: [0.42, 0.52], thick: 0.24, wild: 0.05, craft, tint: 0.85 });
    } else yield* blocks(y, run, { lo: (s) => lo(from + s), hi: (s) => top(from + s), steps, long, craft, deep: 1.1 });
    if (kind === 'citygate') battlements(f, left - 0.9, right + 0.9, FRONT - 0.52, FRONT + 0.02, () => over, seed);
    yield* masonry(y, face(f, g.cell, right, -0.5, left, -0.5), { lo: (s) => arch(right - s) + 0.1, hi: () => g.top + 2, steps, long, craft, stands: false });
    // A row of longer stones over it.
    if (fine > 1) band(f, left - 0.2, right + 0.2, g.y + SPRING + crown + 0.95, 0.34);
    if (fine > 1 && tidy && kind !== 'viaduct') band(f, left - 1.1, right + 1.1, over - 0.42, 0.3, 0.2, 0.04);
    yield;
  }
  // Beside the way down to the ground.
  for (const [from, to] of [[left - 1.1, left], [right, right + 1.1]] as const) {
    yield* masonry(y, face(f, g.cell, from, FRONT, to, FRONT), { lo: floor, hi: () => g.y + CAP, steps, long, craft });
    // The side one passes.
    const [a, b0, b1] = from < left ? [left, FRONT, deep - 0.6] : [right, deep - 0.6, FRONT];
    yield* masonry(y, face(f, g.cell, a, b0, a, b1, -1.57, -1.57), { lo: floor, hi: () => g.y + SPRING + 0.1, steps, long: [0.5, 1], craft });
  }
  yield* ring(f, { mid, half, arch, wide: 0.72, out: FRONT + 0.1, deep: 1.05, seed });
  if (fine > 1) yield* ring(f, { mid, half: half - 0.02, arch: (a) => arch(a) - 0.3, wide: 0.34, out: FRONT - 0.32, deep: 0.6, seed: seed + 5 });
  yield;
  yield* ragged(f, !alone);
  yield* ribs(f);
  if (alone) yield* body(f, alone, top);
  if (kind === 'viaduct') yield* viaduct(f);
  if (kind === 'tollhouse') yield* slates(f, over, alone ? Math.min(alone, 5) : 3.4);
  // On both sides a tower, or what is left of it. An aqueduct has its own piers.
  for (const side of [-1, 1] as const) {
    if (kind === 'viaduct') continue;
    const inner = side < 0 ? left - 0.55 : right + 0.55;
    const outer = inner + side * wide;
    // So far out that nobody walks through it.
    const out = room(f, inner, outer);
    const fallen = kind === 'citygate' && side === (luck(seed, 9, 654) < 0.5 ? -1 : 1);
    const tall = kind === 'citygate' ? 4.4 : 1.4 + 2.8 * luck(seed, side + 3, 654);
    const lower = fallen ? g.y + (g.top - g.y) * 0.45 : g.y + (g.top - g.y) * lerp(0.62, 0.8, luck(seed, side + 5, 655));
    // Two storeys: the upper one steps back.
    for (const [stage, inset] of [[0, 0], [1, 0.32]] as const) {
      if (kind === 'tollhouse' && stage) continue;
      const [a0, a1] = side < 0 ? [outer + inset, inner - inset] : [inner + inset, outer - inset];
      const b1 = FRONT + 0.1 + out - inset;
      const end = (a: number, b: number): number => {
        if (!stage) return lower;
        const n = hills(a * 0.7 + seed, b * 0.7 + side * 5, 656) * 0.65 + luck(Math.floor(a * 1.3 + 60), Math.floor(b * 1.3 + 60), seed) * 0.35;
        // What has fallen ends in steps, down to the outside.
        if (fallen) return Math.max(hill(clamp(a, left - 1, right + 1)) - 2, lower + (g.top + 1.6 - lower) * (1 - ease(0, 1, Math.abs(a - inner) / wide)) * (0.5 + 0.7 * n));
        if (kind === 'citygate') return Math.max(hill(clamp(a, left - 1, right + 1)) - 1, g.top + tall);
        return Math.max(hill(clamp(a, left - 1, right + 1)) + 0.4, g.top + 1.6 + tall * (Math.round(ease(0.2, 0.75, n) * 6) / 6));
      };
      const sides = box(f, a0, a1, -0.8, b1);
      const ways = [[a0, -0.8, a0, b1], [a0, b1, a1, b1], [a1, b1, a1, -0.8]] as const;
      for (const [n, run] of sides.entries()) {
        const [sa, sb, ea, eb] = ways[n]!;
        const up: Edge = (s) => end(lerp(sa, ea, s / run.long), lerp(sb, eb, s / run.long));
        if (!stage) {
          yield* masonry(y, run, { lo: floor, hi: () => Math.min(lower, g.y + CAP), steps, long, craft });
          if (lower > g.y + CAP) {
            yield* masonry(y, run, { lo: () => g.y + CAP, hi: up, steps, long, craft, stands: false });
            yield* crest(y, run, { top: () => g.y + CAP, deep: 1, over: -0.04, long: [0.6, 1.3], thick: 0.2, wild: 0.05, craft, tint: 0.9 });
          }
        } else if (kind === 'citygate' && !fallen) yield* masonry(y, run, { lo: () => lower - 0.2, hi: up, steps, long, craft, stands: false });
        else {
          yield* blocks(y, run, { lo: () => lower - 0.2, hi: up, steps, long, craft, deep: Math.min(1.2, (a1 - a0) / 2 - 0.02) });
          continue;
        }
        yield* crest(y, run, { top: (s) => up(s) - (stage ? 0.08 : 0.02), deep: stage ? 1.2 : 0.7, over: stage ? 0.03 : 0.09, long: [0.5, 1.2], thick: stage ? 0.4 : 0.26, wild: 0.04, craft, tint: 0.95 });
      }
      if (stage && kind === 'citygate' && !fallen) {
        const high = (): number => end((a0 + a1) / 2, 0);
        lid(f, a0 + 0.2, a1 - 0.2, -0.8, b1 - 0.2, high() - 0.04);
        battlements(f, a0, a1, b1 - 0.5, b1, high, seed + side);
        for (const [n, [l, r]] of ([[a0, a0 + 0.5], [a1 - 0.5, a1]] as const).entries()) battlements(f, l, r, -0.8, b1 - 0.7, high, seed + side + 3 + n);
      }
      yield;
    }
    // What came down lies at its foot.
    if (fallen) strew(f, inner, outer, out, 14, true);
    else if (kind === 'gatehouse') strew(f, inner, outer, out, 4, true);
  }
}

/** How deep behind the line of a wall stone may begin and not be seen: between blocks of rock one looks farther in than between hewn ones. */
function depthAt(f: Frame, a: number, b: number): number {
  const [x, z] = [f.X(a, b), f.Z(a, b)];
  let [near, rock] = [4, 0];
  for (const l of f.y.r.lines) if (l.kind === 'wall') for (const q of l.pts) {
    const h = Math.hypot(q.x - x, q.z - z);
    if (h < near) [near, rock] = [h, q.rock];
  }
  return rock || BiomeRegistry[f.y.p.zone[f.g.cell] ? f.y.p.from! : f.y.p.biome].kin === 'woods' ? f.craft.crag.out * 1.1 + 0.05 : 0.06;
}
/** The rock beside the way is ragged at the mouth: what one sees past its edge is stone, and not the sky. */
function* ragged(f: Frame, hidden: boolean): Slices {
  const { y, g, X, Z, steps, craft } = f;
  if (!hidden) return;
  for (const b of [-0.85, -2.2, -3.6]) {
    const [l, r] = gap(y, g, X, Z, b);
    if (r - l > g.wide + 3) continue;
    for (const [from, to] of [[l - 3, l - depthAt(f, l, b)], [r + depthAt(f, r, b), r + 3]] as const) {
      let free = false;
      for (let a = from + 0.3; a < to - 0.2; a += 0.3) free ||= wallAt(y.p, X(a, b), Z(a, b)) > 0.05;
      if (free) continue;
      // From above one would see them stand alone in the dark.
      yield* masonry(y, face(f, g.cell, from, b, to, b), { lo: () => g.y - 0.4, hi: () => g.top + 1.4, steps, long: craft.stone, craft, high: true, stands: false });
    }
  }
}

/** Ribs across the tunnel behind the front, as far as it goes on straight and is of one height. */
function* ribs(f: Frame): Slices {
  const { y, g, X, Z } = f;
  const { p } = y;
  for (let b = -3.2; y.fine > 1 && b > -17; b -= 3.2) {
    const c = Math.floor(Z(0, b) / CELL) * p.w + Math.floor(X(0, b) / CELL);
    if (!p.kind[c] || !covered(p, c) || p.high[c] !== g.top || p.zone[c] !== p.zone[g.cell]) break;
    yield* rib(f, c, b, g.top + 1.25, 0.5, 0.26);
  }
}
/** One arch from wall to wall on half pillars. `b`: how far before the mouth; `far`: half of how thick it is. */
function* rib(f: Frame, cell: number, b: number, top: number, wide: number, far: number, sharp = pointed(f)): Slices {
  const { y, g, X, Z, steps, craft, seed } = f;
  const [l, r] = gap(y, g, X, Z, b);
  if (r - l > g.wide + 2 || r - l < 4) return;
  const [m, h] = [(l + r) / 2, (r - l) / 2];
  const curve = archOf(m, h, g.y + SPRING, top - g.y - SPRING, sharp);
  const at = { ...f, X: (a: number, o: number) => X(a, b + o), Z: (a: number, o: number) => Z(a, b + o) };
  yield* ring(at, { mid: m, half: h, arch: curve, wide, out: far, deep: far + 0.01, seed: seed + 9 });
  yield* ring(at, { mid: m, half: h, arch: curve, wide, out: far, deep: far + 0.01, seed: seed + 9, back: true });
  // It stands on half pillars.
  for (const [a, side] of [[l, 1], [r, -1]] as const) {
    const legs = [[a + side * 0.02, -far, a + side * 0.42, -far], [a + side * 0.42, -far, a + side * 0.42, far], [a + side * 0.42, far, a + side * 0.02, far]];
    for (const q of side > 0 ? legs.map(([sa, sb, ea, eb]) => [ea, eb, sa, sb]) : legs) yield* masonry(y, face(at, cell, q[0]!, q[1]!, q[2]!, q[3]!), { lo: () => g.y - 1.6, hi: () => g.y + CAP, steps, long: [0.5, 0.9], craft });
  }
}

/** A window: dark behind it, with a sill and a stone over it. */
function window(f: Frame, a: number, low: number, wide: number, tall: number): void {
  const { y, X, Z, zone } = f;
  const m = y.masses.at(X(a, FRONT), Z(a, FRONT), zone);
  const [l, r, hi, deep] = [a - wide / 2, a + wide / 2, low + tall, 0.42];
  const v = (q: number, h: number, b: number, na: number, nh: number, nb: number, ao: number): number => m.v(X(q, FRONT + b), h, Z(q, FRONT + b), X(na, nb) - X(0, 0), nh, Z(na, nb) - Z(0, 0), ao);
  stony(m, 0, 0.1, 0);
  m.seed = 0;
  m.q(v(l, low, -deep, 0, 0, 1, 0.05), v(r, low, -deep, 0, 0, 1, 0.05), v(r, hi, -deep, 0, 0, 1, 0.05), v(l, hi, -deep, 0, 0, 1, 0.05));
  m.tint = 0.4;
  m.q(v(l, low, 0, 1, 0, 0, 0.8), v(l, low, -deep, 1, 0, 0, 0.2), v(l, hi, -deep, 1, 0, 0, 0.2), v(l, hi, 0, 1, 0, 0, 0.8));
  m.q(v(r, low, -deep, -1, 0, 0, 0.2), v(r, low, 0, -1, 0, 0, 0.8), v(r, hi, 0, -1, 0, 0, 0.8), v(r, hi, -deep, -1, 0, 0, 0.2));
  m.q(v(l, low, 0, 0, 1, 0, 0.8), v(r, low, 0, 0, 1, 0, 0.8), v(r, low, -deep, 0, 1, 0, 0.2), v(l, low, -deep, 0, 1, 0, 0.2));
  m.q(v(l, hi, -deep, 0, -1, 0, 0.2), v(r, hi, -deep, 0, -1, 0, 0.2), v(r, hi, 0, 0, -1, 0, 0.7), v(l, hi, 0, 0, -1, 0, 0.7));
  if (y.fine < 2) return;
  band(f, l - 0.14, r + 0.14, low - 0.17, 0.17, 0.1, -1);
  band(f, l - 0.14, r + 0.14, hi, 0.22, 0.05, -1);
}

/** A tunnel without a hill over it is a building: its sides, its back and what lies on it. */
function* body(f: Frame, long: number, top: (a: number) => number): Slices {
  const { y, g, left, right, steps, craft } = f;
  const [a0, a1] = [left - 1.1, right + 1.1];
  // Below the lowest point of the front, whose upper edge may end half a row lower than it should.
  let high = Infinity;
  for (let a = left; a <= right; a += 0.25) high = Math.min(high, top(a));
  high -= 0.3 + craft.course[1] / 2;
  for (const [n, run] of [face(f, g.cell, a0, -long, a0, FRONT), face(f, g.cell, a1, FRONT, a1, -long), face(f, g.cell, a1, -long, a0, -long)].entries())
    yield* masonry(y, run, { lo: () => (n > 1 ? g.top + 0.6 : g.y - 0.4), hi: () => high, steps, long: craft.stone, craft, stands: false });
  lid(f, a0, a1, -long, FRONT, high - 0.06);
}

/** A roof of thick slates over the front, with its ridge across the way. */
function* slates(f: Frame, at: number, deep: number): Slices {
  const { y, g, left, right, steps, craft } = f;
  const [a0, a1] = [left - 1.45, right + 1.45];
  const rows = y.fine > 1 ? 6 : 4;
  const [front, back] = [FRONT + 0.4, FRONT - deep];
  const mid = (front + back) / 2;
  const [dp, dh] = [(front - mid) / rows, 0.36];
  for (let n = 0; n < rows; n++) for (const s of [1, -1] as const) {
    const b = s > 0 ? front - n * dp : back + n * dp;
    const run = s > 0 ? face(f, g.cell, a0, b, a1, b) : face(f, g.cell, a1, b, a0, b);
    yield* crest(y, run, { top: () => at + 0.08 + n * dh, deep: dp + 0.24, over: 0.02, long: [0.4, 0.9], thick: dh + 0.06, wild: 0.05, craft, tint: 0.72 });
  }
  yield* crest(y, face(f, g.cell, a0, mid + 0.18, a1, mid + 0.18), { top: () => at + 0.06 + rows * dh, deep: 0.36, over: 0, long: [0.5, 0.8], thick: 0.2, wild: 0.04, craft, tint: 0.6 });
  // Its two ends.
  for (const [a, b0, b1] of [[left - 1.1, back + 0.2, front - 0.4], [right + 1.1, front - 0.4, back + 0.2]] as const) {
    const run = face(f, g.cell, a, b0, a, b1);
    yield* masonry(y, run, { lo: () => at - 1.6, hi: (s) => at + 0.1 + Math.min(s, run.long - s) / dp * dh * 0.92, steps, long: craft.stone, craft, stands: false });
  }
}

/** What is left of an aqueduct: it crosses the way in two storeys and goes on to both sides until it breaks off. */
function* viaduct(f: Frame): Slices {
  const { y, g, X, Z, left, right, mid, seed, craft, steps } = f;
  const { p } = y;
  const [b1, b0] = [FRONT, FRONT - 1.7];
  const base = g.top + 2.7;
  const own = (right - left) / 2 + 1.1;
  // Small arches over the whole length, three over the way.
  const w = (2 * own) / 3;
  const pier = 0.42;
  /** The crown of the small arches. There is always more than a course of stone over it. */
  const crown = base + 1.7 + w / 2 - pier;
  const deck = crown + 1.35;
  const many = [3 + Math.floor(luck(seed, 1, 665) * 3), 3 + Math.floor(luck(seed, 2, 665) * 3)];
  const [from, to] = [mid - own - many[0]! * w, mid + own + many[1]! * w];
  /** The broken ends. */
  const end = (a: number): number => {
    const out = Math.max(0, mid - own - a, a - mid - own) / (many[a < mid ? 0 : 1]! * w);
    return deck - 0.4 * Math.round(3 * hills(a * 0.6 + seed, 2, 666)) * ease(0, 0.3, out) - (deck - base + 5) * ease(0.72, 1, out + 0.12 * (luck(Math.floor(a * 1.4 + 90), seed, 667) - 0.5));
  };
  const bay = (a: number): number => Math.floor((a - from) / w);
  const small = (a: number): number => {
    const m = from + (bay(a) + 0.5) * w;
    return Math.abs(a - m) < w / 2 - pier ? base + 1.7 + Math.sqrt(Math.max(0, (w / 2 - pier) ** 2 - (a - m) ** 2)) : base - 0.1;
  };
  yield* blocks(y, face(f, g.cell, from, b1, to, b1), { lo: (q) => small(from + q), hi: (q) => end(from + q), steps, long: craft.stone, craft, deep: b1 - b0, behind: true });
  for (let n = 0; n < many[0]! + many[1]! + 3; n++) {
    const m = from + (n + 0.5) * w;
    if (end(m) < crown + 0.4 + craft.course[1]) continue;
    if (y.fine > 1) for (const back of [false, true]) yield* ring(f, { mid: m, half: w / 2 - pier, arch: (a) => base + 1.7 + Math.sqrt(Math.max(0, (w / 2 - pier) ** 2 - (a - m) ** 2)), wide: 0.34, out: back ? 0.06 - b0 : b1 + 0.06, deep: 0.3, seed: seed + n, back });
  }
  // The way is crossed on the lower storey; beside it stand high piers under every third part of the upper one, down to the ground there is.
  lid(f, mid - own, mid + own, b0, b1, base - 0.05);
  yield* masonry(y, face(f, g.cell, mid + own, b0, mid - own, b0), { lo: () => g.top + 1, hi: () => base + 0.05, steps, long: craft.stone, craft, stands: false });
  for (const [side, n] of [[-1, many[0]!], [1, many[1]!]] as const) for (let q = 0; q < n; q++) {
    const a = mid + side * (own + q * w + (q ? 0 : 0.3));
    if (end(a) < base + 0.6) continue;
    const [a0, a1] = [a - 0.62, a + 0.62];
    let low = Infinity;
    for (const e of [a0, a1]) for (const b of [b0, b1]) {
      const h = beyondAt(p, X(e, b), Z(e, b));
      low = Math.min(low, h === h ? h : g.y);
    }
    if (!solid(f, a0, a1, b0 - 0.1, b1 + 0.1)) continue;
    for (const run of box(f, a0, a1, b0 - 0.08, b1 + 0.08, true)) yield* masonry(y, run, { lo: () => low - 0.8, hi: () => base + 0.1, steps, long: [0.5, 1], craft, stands: false });
    if (q < n - 1) {
      // From pier to pier a flat arch carries the storey above.
      const e = a + side * w;
      const [l, r] = side > 0 ? [a1, e - 0.62] : [e + 0.62, a0];
      if (r - l > 0.4) {
        const flat = archOf((l + r) / 2, (r - l) / 2, base - 1.1, 0.75);
        yield* masonry(y, face(f, g.cell, l, b1, r, b1), { lo: (s) => flat(l + s), hi: () => base + 0.05, steps, long: craft.stone, craft, stands: false });
        yield* masonry(y, face(f, g.cell, r, b0, l, b0), { lo: (s) => flat(r - s), hi: () => base + 0.05, steps, long: craft.stone, craft, stands: false });
        soffit(f, flat, l, r, b0, b1);
      }
    }
    yield;
  }
}

/* ------------------------------------------------------------------ rock and roots */

/** A hole in the rock: its brow hangs over the way in blocks, and shoulders of rock stand on both sides. */
function* hole(f: Frame): Slices {
  const { y, g, left, right, mid, half, deep, seed, hill } = f;
  const rise = g.top + 0.6 - g.y - SPRING;
  const smooth = archOf(mid, half, g.y + SPRING, rise);
  /** The blocks of the brow end at different heights, never where a head could be. */
  const brow = (a: number): number => Math.max(g.y + SPRING, smooth(a) - 0.9 * luck(Math.floor(a * 1.1 + 40), seed, 668) * ease(1, 0.55, Math.abs(a - mid) / half));
  const floor: Edge = () => g.y - 0.5;
  const up = (a: number): number => hill(a) + 0.2 + 0.9 * hills(a * 0.5 + seed, 1, 669);
  const [from, to] = [left - 1.2, right + 1.2];
  const lean = (yy: number): number => 0.55 * ease(g.y + SPRING, g.top + 1.2, yy) * ease(g.top + 5, g.top + 1.4, yy) - 0.13 * Math.max(0, yy - g.top - 1.2);
  yield* crag(y, face(f, g.cell, from, FRONT, to, FRONT), {
    lo: (s) => (from + s > left && from + s < right ? brow(from + s) + 0.15 : g.y + 2.6), hi: (s) => up(from + s),
    out: (yy, s) => lean(yy) + 0.35 * hills(s * 0.6 + seed, yy * 0.5, 670) - 0.1, mean: (yy) => lean(yy) - 0.1, ao: (yy) => lerp(0.6, 1, ease(g.top, g.top + 1.5, yy)), size: 0.95, deep: 1.1, back: true, hangs: true,
  });
  // What one sees of it from inside.
  yield* crag(y, face(f, g.cell, right, -0.5, left, -0.5), { lo: (s) => smooth(right - s) + 0.05, hi: () => g.top + 2, out: () => 0, ao: () => 0.6, size: 0.9, deep: 0.8, hangs: true });
  yield;
  for (const [a, b0, b1] of [[left, FRONT + 0.2, deep - 0.6], [right, deep - 0.6, FRONT + 0.2]] as const) {
    // Above the heads the sides lean in.
    const over = (yy: number): number => 0.5 * ease(g.y + 2.4, g.y + 4.4, yy);
    yield* crag(y, face(f, g.cell, a, b0, a, b1), { lo: floor, hi: () => g.top + 0.8, out: (yy) => -0.18 + over(yy), mean: (yy) => -0.12 + over(yy), ao: (yy) => lerp(0.45, 0.85, ease(g.y, g.y + 1.4, yy)), size: 0.75, deep: 0.8 });
  }
  yield* ragged(f, true);
  for (const side of [-1, 1] as const) {
    const inner = side < 0 ? left - 0.15 : right + 0.15;
    const outer = inner + side * (2.8 + 1.6 * luck(seed, side + 2, 671));
    const out = room(f, inner, outer);
    const [a0, a1] = side < 0 ? [outer, inner] : [inner, outer];
    const tall = Math.max(g.top + 0.6, hill(inner)) - g.y;
    // Wide at its foot, and it steps back with every ledge, but never by more than it is thick: its sides would cross.
    const back = (yy: number): number => Math.max(-0.55, -0.1 - 0.15 * Math.floor(Math.max(0, yy - g.y) / 1.5 + 0.4 * luck(Math.floor(yy), seed, 672)));
    const edge = (a: number): number => g.y + tall * lerp(0.95, 0.55, ease(0, 1, Math.abs(a - inner) / Math.abs(outer - inner))) + 0.8 * hills(a * 0.8 + seed, side, 673);
    const runs = box(f, a0, a1, -0.8, FRONT + 0.35 + out);
    const at = [() => a0, (s: number) => a0 + s, () => a1];
    for (const [n, run] of runs.entries()) yield* crag(y, run, { lo: floor, hi: (s) => edge(at[n]!(s)), out: back, mean: back, ao: (yy) => lerp(0.5, 1, ease(g.y, g.y + 1.2, yy)), size: 0.95, deep: 1.2, mossy: 1.5 });
    // Its top is no plate: broken stones lie on it.
    lid(f, a0 + 0.5, a1 - 0.5, -0.8, FRONT + out - 0.4, g.y + tall * 0.5);
    strew(f, inner, outer, out, 7, false);
    yield;
  }
}

/** Stones at the foot of what stands beside the way, where nobody walks. */
function strew(f: Frame, inner: number, outer: number, out: number, many: number, built: boolean): void {
  const { y, X, Z, zone, seed, craft } = f;
  if (y.fine < 1) return;
  for (let n = 0; n < many; n++) {
    const a = lerp(inner, outer, luck(seed, n, 674) * 1.25);
    const b = FRONT + out + lerp(-0.2, 1.4, luck(seed, n, 675) ** 1.5);
    const g = luck(seed, n, 676);
    const r = lerp(0.2, built ? 0.5 : 0.85, g * g);
    const [x, z] = [X(a, b), Z(a, b)];
    // Low ones may lie in the way: they are pebbles.
    if (r > 0.3 && wallAt(y.p, x, z) > r * 0.4) continue;
    const h = floorAt(y.p, x, z);
    const low = Number.isFinite(h) ? h : f.g.y;
    if (wallAt(y.p, x, z) > 0.1 && r > 0.24) continue;
    boulder(y.masses.at(x, z, zone), x, low + r * 0.22, z, r, seed + n * 13, built, craft.mossy * 0.5 * luck(seed, n, 677), y.fine);
  }
}

/** Roots that hold a hill together: down its front beside the way, across it above the heads, and thin ends that hang. */
function* rooted(f: Frame): Slices {
  const { y, g, X, Z, zone, left, right, mid, half, seed, hill, craft } = f;
  if (y.fine < 1) return;
  const at = (a: number, h: number, b: number, r: number): Knot => [X(a, b), h, Z(a, b), r];
  const root = (pts: readonly Knot[], n: number, wild: number): void => tube(y, zone, grown(pts, seed + n * 17, wild, y.fine > 1 ? 0.3 : 0.6), 0.36 + 0.1 * luck(seed, n, 678), craft.mossy * 0.5 * luck(seed, n, 679), seed + n);
  for (const side of [-1, 1] as const) for (let n = 0; n < (y.fine > 1 ? 4 : 2); n++) {
    const e = side < 0 ? left : right;
    const a = e + side * (0.1 + n * 0.75 + 0.5 * luck(seed, n + side * 7, 680));
    const out = room(f, a - 0.3, a + 0.3, [1.5, 1.2, 0.9, 0.6], 0.3);
    const [top, r] = [hill(clamp(a, left - 1, right + 1)) + 0.3, lerp(0.16, 0.34, luck(seed, n + side * 9, 681))];
    const away = side * (0.8 + 1.4 * luck(seed, n + side * 5, 682));
    const low = floorAt(y.p, X(a, 0.6), Z(a, 0.6));
    const ground = Number.isFinite(low) ? low : g.y;
    root([at(a - side * 0.6, top + 0.2, -1.6, r * 0.8), at(a - side * 0.3, top, 0.2, r), at(a, lerp(top, g.y, 0.4), FRONT + 0.75, r), at(a + side * 0.2, g.y + 1.2, FRONT + 0.3 + out, r * 0.9), at(a + side * 0.35, ground + 0.12, FRONT + 0.55 + out, r * 0.8), at(a + away, ground - 0.1, FRONT + 0.9 + out, r * 0.35)], n + (side > 0 ? 10 : 0), 0.35);
    if (n % 2) yield;
  }
  // Across the opening.
  const roof = archOf(mid, half, g.y + SPRING, g.top + 0.6 - g.y - SPRING);
  for (let n = 0; n < (y.fine > 1 ? 4 : 2); n++) {
    const [from, to] = n % 2 ? [right + 0.7, left - 0.4] : [left - 0.7, right + 0.4];
    const [r, b] = [lerp(0.1, 0.24, luck(seed, n, 683)), FRONT + lerp(0.1, 0.9, luck(seed, n, 684))];
    const low = (a: number, k: number): number => Math.max(g.y + SPRING, roof(clamp(a, left, right)) - k);
    const [h0, h1] = [g.top + 1.6 * luck(seed, n, 685), g.y + SPRING + 0.4 + (g.top - g.y - SPRING) * luck(seed, n, 686)];
    const [a1, a2] = [lerp(from, to, 0.33), lerp(from, to, 0.68)];
    root([at(from, h0 + 0.8, b - 0.7, r), at(lerp(from, to, 0.08), h0, b, r), at(a1, low(a1, 0.5 + 0.7 * luck(seed, n, 687)), b + 0.15, r * 0.85), at(a2, low(a2, 0.4 + 0.9 * luck(seed, n, 688)), b, r * 0.7), at(to, h1, b - 0.5, r * 0.4)], n + 20, 0.3);
  }
  yield;
  for (let n = 0; n < (y.fine > 1 ? 11 : 4); n++) {
    const a = lerp(left + 0.3, right - 0.3, luck(seed, n, 689));
    const [h, b] = [roof(a) + 0.1, FRONT + lerp(-0.6, 0.5, luck(seed, n, 690))];
    const long = Math.min(h - g.y - 2.5, 0.5 + 1.3 * luck(seed, n, 691));
    if (long > 0.3) root([at(a, h + 0.3, b, 0.05), at(a + 0.08, h - long * 0.5, b + 0.05, 0.036), at(a - 0.05, h - long, b, 0.012)], n + 40, 0.2);
  }
}

/* ------------------------------------------------------------------ the border itself */

/** Over the line where two lands meet: an arch from wall to wall and a row of long slabs where somebody has built, else rock, roots and stones. */
function* joint(y: Yard, q: Passing, next: () => number): Slices {
  const { p } = y;
  const into = q.cell + q.nx + q.nz * p.w;
  if (!covered(p, q.cell) && !covered(p, into)) return;
  const high = Math.min(p.high[q.cell]!, p.high[into]!);
  const g: Mouth = { x: q.x, z: q.z, nx: q.nx, nz: q.nz, wide: q.wide, y: q.y, top: high, cell: q.cell };
  const f = frameOf(y, g, next);
  const { left, right, mid, half, seed, craft, steps } = f;
  const wild = q.kind === 'cave' || q.kind === 'roots';
  const most = Math.max(p.high[q.cell]!, p.high[into]!) + 1.9;
  if (!wild) {
    yield* rib(f, q.cell, 0, high + 1.25, 0.62, 0.42);
    // One vault is higher than the other one: a wall stands between them.
    if (most - high > 2.2) {
      const curve = archOf(mid, half, g.y + SPRING, high + 1.25 - g.y - SPRING, pointed(f));
      yield* masonry(y, face(f, q.cell, left, 0.2, right, 0.2), { lo: (s) => curve(left + s) + 0.5, hi: () => most, steps, long: craft.stone, craft, stands: false, high: true });
      yield* masonry(y, face(f, q.cell, right, -0.2, left, -0.2), { lo: (s) => curve(right - s) + 0.5, hi: () => most, steps, long: craft.stone, craft, stands: false, high: true });
    }
    yield* threshold(f);
    return;
  }
  const smooth = archOf(mid, half, g.y + SPRING, high + 0.4 - g.y - SPRING);
  for (const s of [1, -1] as const) {
    const [from, to] = s > 0 ? [left - 0.6, right + 0.6] : [right + 0.6, left - 0.6];
    // Two rows of blocks back to back: they hang from the vault over the joint, and stand out of the walls a little.
    yield* crag(y, face(f, q.cell, from, 0.5 * s, to, 0.5 * s), { lo: (e) => { const a = from + s * e; return a > left && a < right ? smooth(a) - 0.5 * luck(Math.floor(a * 1.2 + 50), seed, 692) : g.y + 2; }, hi: () => most, hangs: true, out: (yy, e) => 0.3 * hills(e * 0.7 + seed, yy * 0.5, 693) - 0.1, ao: () => 0.6, size: 0.8, deep: 0.7, high: true });
    const a = s > 0 ? left : right;
    const [b0, b1] = s > 0 ? [1.1, -1.1] : [-1.1, 1.1];
    yield* crag(y, face(f, q.cell, a, b0, a, b1), { lo: () => g.y - 0.5, hi: () => high + 1, out: (yy, e) => 0.06 + 0.12 * Math.sin(Math.min(1, e / 2.2) * Math.PI) + 0.5 * ease(g.y + 2.6, g.y + 4.6, yy), mean: () => -0.05, ao: (yy) => lerp(0.45, 0.85, ease(g.y, g.y + 1.4, yy)), size: 0.7, deep: 0.9 });
  }
  yield;
  yield* litter(f, q.kind === 'roots');
}

/** A row of long worn slabs across the way, over the line where one ground ends and the other one begins. */
function* threshold(f: Frame): Slices {
  const { y, g, left, right, craft } = f;
  // Its stones lie as high as the ground of both lands and a finger over it.
  yield* crest(y, face(f, g.cell, left - 0.3, 0.46, right + 0.3, 0.46), { top: () => g.y + 0.035, deep: 0.92, over: 0, long: [0.8, 1.7], thick: 0.3, wild: 0.03, craft, tint: 0.95, twice: true });
}

/** Over a joint nobody has built: flat stones half in the ground, and roots that go across. */
function* litter(f: Frame, roots: boolean): Slices {
  const { y, g, X, Z, zone, left, right, seed, craft } = f;
  if (y.fine < 1) return;
  const wide = right - left;
  for (let n = 0; n < wide * 2.2; n++) {
    const a = lerp(left - 0.1, right + 0.1, luck(seed, n, 694));
    const b = (luck(seed, n, 695) + luck(seed, n, 696) - 1) * 1.7;
    const [x, z] = [X(a, b), Z(a, b)];
    const r = lerp(0.1, 0.34, luck(seed, n, 697) ** 2);
    const h = floorAt(y.p, x, z);
    // No higher than a step of a hand: nobody stumbles over what the rules do not know.
    boulder(y.masses.at(x, z, luck(seed, n, 698) < 0.5 ? 0 : 1), x, (Number.isFinite(h) ? h : g.y) - r * 0.62, z, r, seed + n * 7, false, craft.mossy * luck(seed, n, 699), 2);
  }
  yield;
  for (let n = 0; roots && n < wide / 1.6; n++) {
    const a = lerp(left, right, (n + luck(seed, n, 700)) / (wide / 1.6));
    const r = lerp(0.05, 0.13, luck(seed, n, 701));
    const pts: Knot[] = [-2.2, -1.1, 0, 1.1, 2.3].map((b, i) => {
      const e = a + (luck(seed, n * 7 + i, 702) - 0.5) * 1.6;
      const [x, z] = [X(e, b), Z(e, b)];
      const h = floorAt(y.p, x, z);
      return [x, (Number.isFinite(h) ? h : g.y) + (i === 0 || i === 4 ? -0.12 : -r * 0.35), z, i === 0 || i === 4 ? r * 0.4 : r];
    });
    tube(y, zone, grown(pts, seed + n * 3, 0.12, 0.3), 0.36, craft.mossy * 0.4, seed + n);
    if (n % 3 === 2) yield;
  }
}

/* ------------------------------------------------------------------ the portal */

/** A round arch that stands by itself in the way to the land beyond the sky and back, with buttresses. Its upper stones have come loose: portal.ts lets them circle. */
function* portal(y: Yard, q: Passing, next: () => number): Slices {
  const { p } = y;
  const g: Mouth = { x: q.x, z: q.z, nx: q.nx, nz: q.nz, wide: q.wide, y: q.y, top: p.high[q.cell]!, cell: q.cell };
  const f = frameOf(y, g, next);
  const { craft, steps, seed } = f;
  const at = portalOf(p, q, ...spanOf(p, q));
  const { half, foot, gone } = at;
  const mid = at.a;
  const arch = archOf(mid, half, foot, at.top - foot);
  const thick = 0.62;
  for (const back of [false, true]) {
    yield* ring(f, { mid, half, arch, wide: 0.95, out: thick, deep: thick, seed, back, gone });
    if (y.fine > 1) yield* ring(f, { mid, half: half - 0.16, arch: (a) => arch(mid + ((a - mid) * half) / (half - 0.16)) - 0.16, wide: 0.2, out: thick - 0.3, deep: thick - 0.3, seed: seed + 3, back, gone: [gone[0] - 0.02, gone[1] + 0.03] });
  }
  yield;
  // Where there is nothing under them their feet go down into the rock the way lies on.
  for (const side of [-1, 1] as const) for (const [n, [from, to, top, deep]] of ([[0, 1.05, foot + 0.05, thick + 0.04], [1.05, 2.05, foot + (at.top - foot) * 0.62, 0.5], [2.05, 2.9, foot - 0.2, 0.42]] as const).entries()) {
    const [a0, a1] = side < 0 ? [mid - half - to, mid - half - from + (n ? 0.2 : 0)] : [mid + half + from - (n ? 0.2 : 0), mid + half + to];
    for (const run of box(f, a0, a1, -deep, deep, true)) {
      yield* masonry(y, run, { lo: () => g.y - (n === 2 ? 1.6 : 3.4), hi: () => top, steps, long: [0.45, 0.95], craft, stands: false });
      yield* crest(y, run, { top: () => top - 0.02, deep: Math.min(deep, (to - from) / 2) + 0.05, over: n ? 0.08 : 0.14, long: [0.5, 1], thick: 0.22, wild: 0.05, craft, tint: 1 });
    }
  }
  yield* threshold(f);
}
