import { floorAt, openAt } from '../world/ground';
import { drain, type Slices } from '../rendering/slices';
import { CELL, RISE, VOID, type Lamp, type LampKind, type Place } from '../world/plan';
import type { Crown } from './build';
import { LIGHT } from '../rendering/light';
import { LOOKS, sunWay } from './looks';
import { landOf, PAD, roofed, type Rims } from './rims';

/** Metres between two points at which the light is known. */
export const STEP = 1;

export interface Glow {
  colour: readonly [number, number, number];
  /** How strong, how far it reaches, and from where on it fades, in metres. */
  power: number;
  reach: number;
  soft: number;
}
export const LAMPS: Record<LampKind, Glow> = {
  hearth: { colour: [1, 0.46, 0.15], power: 4.4, reach: 25, soft: 4.6 },
  brazier: { colour: [1, 0.48, 0.18], power: 2.9, reach: 16, soft: 3 },
  torch: { colour: [1, 0.54, 0.23], power: 2.2, reach: 12, soft: 2.6 },
  candles: { colour: [1, 0.6, 0.3], power: 1.2, reach: 8, soft: 1.6 },
  lava: { colour: [1, 0.24, 0.045], power: 2.8, reach: 12, soft: 3 },
  lantern: { colour: [1, 0.54, 0.2], power: 2.6, reach: 15, soft: 2.8 },
  // These two take their colour from the land they grow in.
  glowcap: { colour: [1, 1, 1], power: 1.5, reach: 12, soft: 2.6 },
  crystal: { colour: [1, 1, 1], power: 1.5, reach: 13, soft: 2.6 },
};
function hueOf(p: Place, l: Lamp): Glow['colour'] {
  if (l.kind !== 'glowcap' && l.kind !== 'crystal') return LAMPS[l.kind].colour;
  const c = Math.floor(l.z / CELL) * p.w + Math.floor(l.x / CELL);
  const look = LOOKS[landOf(p, c).id];
  // Every third one has the other colour.
  return Math.floor(l.x * 7 + l.z * 3) % 3 ? look.glow : look.glow2;
}
export const fade = (g: Glow, d2: number): number => {
  const k = Math.max(0, 1 - (d2 / (g.reach * g.reach)) ** 2);
  return (g.power * k * k) / (1 + d2 / (g.soft * g.soft));
};

/**
 * The light of every lamp in a place, reckoned once: how much of it arrives at each metre of the ground, from where, and what
 * stands in its way. So a hundred torches cost as much as none.
 *
 * a: red, green, blue, and how much of it comes from one side. b: the way to the lamp (x, z), its height, and the floor there.
 */
export interface Field {
  w: number;
  d: number;
  a: Float32Array;
  b: Float32Array;
  /** What comes back from the ground and the walls, in the colour of the ground: soft, and it reaches where no lamp shines. */
  c: Float32Array;
}

export const lightField = (p: Place, light = 1): Field => drain(lighting(p, light));
/** The same in slices. */
export function* lighting(p: Place, light = 1): Slices<Field> {
  const per = CELL / STEP;
  const [w, d] = [p.w * per, p.d * per];
  const a = new Float32Array(w * d * 4);
  const b = new Float32Array(w * d * 4);
  const sum = new Float32Array(w * d);
  const ground = new Float32Array(w * d).fill(NaN);
  for (let k = 0; k < d; k++) for (let i = 0; i < w; i++) {
    if (!i && k % 16 === 15) yield;
    // Rooms may reach a little into the rock, and rock into rooms: only the ground itself knows.
    const f = floorAt(p, (i + 0.5) * STEP, (k + 0.5) * STEP);
    if (Number.isFinite(f)) ground[k * w + i] = f;
  }
  yield;
  for (const lamp of p.lamps) {
    const g = LAMPS[lamp.kind];
    const hue = hueOf(p, lamp);
    const r = g.reach;
    const [i0, i1] = [Math.max(0, Math.floor((lamp.x - r) / STEP)), Math.min(w - 1, Math.floor((lamp.x + r) / STEP))];
    const [k0, k1] = [Math.max(0, Math.floor((lamp.z - r) / STEP)), Math.min(d - 1, Math.floor((lamp.z + r) / STEP))];
    for (let k = k0; k <= k1; k++)
      for (let i = i0; i <= i1; i++) {
        const c = k * w + i;
        const f = ground[c]!;
        if (f !== f) continue;
        const [dx, dy, dz] = [lamp.x - (i + 0.5) * STEP, lamp.y - f - 1, lamp.z - (k + 0.5) * STEP];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > r * r) continue;
        const s = fade(g, d2) * light;
        if (s < 0.004 || !lights(p, lamp.x, lamp.y, lamp.z, -dx, -dy, -dz, Math.sqrt(d2))) continue;
        const n = Math.sqrt(d2) || 1;
        for (let q = 0; q < 3; q++) a[c * 4 + q]! += s * hue[q]!;
        b[c * 4]! += (dx / n) * s;
        b[c * 4 + 1]! += (lamp.y - f) * s;
        b[c * 4 + 2]! += (dz / n) * s;
        // For now: how far the lamp is.
        b[c * 4 + 3]! += n * s;
        sum[c]! += s;
      }
    yield;
  }
  for (let c = 0; c < w * d; c++) {
    const s = sum[c]!;
    const o = c * 4;
    const f = ground[c]!;
    if (s > 0) {
      const [x, z] = [b[o]! / s, b[o + 2]! / s];
      const far = b[o + 3]! / s;
      const sure = Math.hypot(x, z);
      a[o + 3] = Math.min(1, sure + 0.25);
      // The way to the lamps as a length in metres.
      b[o] = x * far;
      b[o + 2] = z * far;
      b[o + 1] = f + b[o + 1]! / s;
    } else if (f === f) b[o + 1] = f + 3;
    b[o + 3] = f === f ? f : 0;
  }
  yield;
  const c = yield* returned(p, a, ground, w, d);
  yield* blur(a, b, ground, w, d);
  // Under the sky one sees far more than the first metre of the rock.
  yield* spread(a, b, ground, w, d, 2, 1);
  if (p.kind.some((k, c) => k !== VOID && landOf(p, c).open)) yield* spread(a, b, ground, w, d, 8, 0.86);
  return { w, d, a, b, c };
}

/** Light goes to the ground, and from there everywhere: three times over a few metres, and never through rock. */
function* returned(p: Place, a: Float32Array, ground: Float32Array, w: number, d: number): Slices<Float32Array> {
  const c = new Float32Array(w * d * 4);
  const open = new Float32Array(w * d);
  const per = CELL / STEP;
  for (let k = 0; k < d; k++) for (let i = 0; i < w; i++) {
    const o = k * w + i;
    if (ground[o] !== ground[o]) continue;
    open[o] = 1;
    const hue = LIGHT[landOf(p, Math.floor(k / per) * p.w + Math.floor(i / per)).id].bounce;
    for (let q = 0; q < 3; q++) c[o * 4 + q] = a[o * 4 + q]! * hue[q]! * 0.3;
  }
  yield;
  const line = new Float32Array(Math.max(w, d) * 4);
  const run = (from: number, by: number, n: number, r: number): void => {
    // Rock counts for nothing, so what stands before it keeps its light, and the first metres of it get some.
    const sum = [0, 0, 0, 0];
    const add = (i: number, s: number): void => {
      if (i < 0 || i >= n) return;
      const o = from + i * by;
      const k = open[o]! * s;
      if (!k) return;
      for (let q = 0; q < 3; q++) sum[q]! += c[o * 4 + q]! * k;
      sum[3]! += k;
    };
    for (let i = -r; i < r; i++) add(i, 1);
    for (let i = 0; i < n; i++) {
      add(i + r, 1);
      for (let q = 0; q < 3; q++) line[i * 4 + q] = sum[3]! > 0.5 ? sum[q]! / Math.max(sum[3]!, r * 0.8) : 0;
      add(i - r, -1);
    }
    for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) c[(from + i * by) * 4 + q] = line[i * 4 + q]!;
  };
  for (const r of [2, 3, 4]) {
    for (let k = 0; k < d; k++) {
      run(k * w, 1, w, r);
      if (k % 32 === 31) yield;
    }
    for (let i = 0; i < w; i++) {
      run(i, w, d, r);
      if (i % 32 === 31) yield;
    }
  }
  return c;
}

/** Points to a cell in the picture of the sky: half a metre each. */
const FINE = 8;
/**
 * What the sun and the sky do to a place, reckoned once. Red: up to which height it lies in the shadow of a hill, a house or a wall.
 * Green: how much of the sun the leaves above take away. Blue: which land it is. Alpha: how much of the sky one sees.
 */
export const skyField = (p: Place, rims: Rims, crowns: readonly Crown[], posts: boolean): { w: number; d: number; data: Float32Array } => drain(skies(p, rims, crowns, posts));
export function* skies(p: Place, rims: Rims, crowns: readonly Crown[], posts: boolean): Slices<{ w: number; d: number; data: Float32Array }> {
  const [w, d] = [p.w * FINE, p.d * FINE];
  const data = new Float32Array(w * d * 4);
  const step = CELL / FINE;
  // What throws a shadow, one point for every metre, with the ground beyond the edge of the map.
  const per = CELL;
  const [hw, hd] = [(p.w + 2 * PAD) * per, (p.d + 2 * PAD) * per];
  const high = new Float32Array(hw * hd);
  for (let k = 0; k < hd; k++) {
    if (k % 16 === 0) yield;
    for (let i = 0; i < hw; i++) {
      const [a, b] = [Math.floor(i / per) - PAD, Math.floor(k / per) - PAD];
      const inside = a >= 0 && b >= 0 && a < p.w && b < p.d;
      const c = b * p.w + a;
      if (inside && p.kind[c] !== VOID) {
        const f = floorAt(p, (i + 0.5) - PAD * CELL, (k + 0.5) - PAD * CELL);
        // Where rock has grown into the cell it is as high as a wall.
        high[k * hw + i] = !landOf(p, c).open || roofed(p, c) ? p.high[c]! + 1.6 : Number.isFinite(f) ? f : p.level[c]! * RISE + 3.4;
      }
      else {
        const e = rims.at(a, b);
        high[k * hw + i] = rims.ring[e] ? rims.top[e]! : -99;
      }
    }
  }
  if (posts)
    for (const q of p.posts) {
      if (q.y > 20) continue;
      const r = q.r * 0.8;
      for (let k = Math.floor(q.z - r); k <= q.z + r; k++) for (let i = Math.floor(q.x - r); i <= q.x + r; i++) {
        const o = (k + PAD * CELL) * hw + i + PAD * CELL;
        if (Math.hypot(i + 0.5 - q.x, k + 0.5 - q.z) < r + 0.4) high[o] = Math.max(high[o]!, q.y - 0.3);
      }
    }
  const ways = [p.biome, p.from ?? p.biome].map((id) => ({ way: sunWay(LOOKS[id]), sun: LOOKS[id].sun !== null }));
  for (let k = 0; k < d; k++) {
    if (k % 8 === 0) yield;
    for (let i = 0; i < w; i++) {
      const c = Math.floor(k / FINE) * p.w + Math.floor(i / FINE);
      const o = (k * w + i) * 4;
      const e = rims.at(Math.floor(i / FINE), Math.floor(k / FINE));
      const walk = p.kind[c] !== VOID;
      const ring = rims.ring[e]!;
      const zone = p.from && (walk ? p.zone[c] : rims.zone[e]) === 1 ? 1 : 0;
      data[o + 2] = zone;
      const { way, sun } = ways[zone]!;
      const roof = walk && (!landOf(p, c).open || roofed(p, c));
      data[o + 3] = roof && landOf(p, c).open ? 0 : 1;
      if (!sun || roof) {
        data[o] = sun || roof ? 99 : -99;
        continue;
      }
      if (!walk && !ring) continue;
      const [x, z] = [(i + 0.5) * step + PAD * CELL, (k + 0.5) * step + PAD * CELL];
      const flat = Math.hypot(way[0], way[2]);
      const [dx, dz, up] = [way[0] / flat, way[2] / flat, way[1] / flat];
      let top = -99;
      for (let t = 0.7; t < 24; t += t < 6 ? 0.8 : 1.3) {
        const [a, b] = [Math.floor(x + dx * t), Math.floor(z + dz * t)];
        if (a < 0 || b < 0 || a >= hw || b >= hd) break;
        top = Math.max(top, high[b * hw + a]! - t * up);
      }
      data[o] = top;
    }
  }
  yield* edges(p, data, w, d);
  // The shade of a crown falls where the sun pushes it.
  for (const q of crowns) {
    const zone = p.from && p.zone[Math.floor(q.z / CELL) * p.w + Math.floor(q.x / CELL)] === 1 ? 1 : 0;
    const { way, sun } = ways[zone]!;
    if (!sun) continue;
    const far = q.y - floorOf(p, rims, q.x, q.z);
    const [x, z] = [q.x - (way[0] / way[1]) * far, q.z - (way[2] / way[1]) * far];
    const r = q.r * 1.15;
    for (let k = Math.max(0, Math.floor((z - r) / step)); k <= Math.min(d - 1, (z + r) / step); k++)
      for (let i = Math.max(0, Math.floor((x - r) / step)); i <= Math.min(w - 1, (x + r) / step); i++) {
        const l = Math.hypot((i + 0.5) * step - x, (k + 0.5) * step - z) / r;
        const o = (k * w + i) * 4 + 1;
        if (l < 1) data[o] = 1 - (1 - data[o]!) * (1 - (posts ? 0.94 : 0.5) * Math.min(1, (1 - l) * 2.4));
      }
  }
  yield;
  yield* soften(data, w, d, 2, 3);
  yield* soften(data, w, d, 3, 5);
  return { w, d, data };
}
/** Next to a shadow the light lies as deep below the ground as the shadow stands above it. So its edge runs straight between two points and not in steps. */
function* edges(p: Place, data: Float32Array, w: number, d: number): Slices {
  const over = new Float32Array(w * d);
  const ground = new Float32Array(w * d);
  for (let k = 0; k < d; k++)
    for (let i = 0; i < w; i++) {
      if (!i && k % 32 === 31) yield;
      const c = Math.floor(k / FINE) * p.w + Math.floor(i / FINE);
      const o = k * w + i;
      ground[o] = p.kind[c] === VOID ? 0 : p.level[c]! * RISE;
      over[o] = Math.min(24, data[o * 4]! - ground[o]!);
    }
  const deep = over.slice();
  for (let k = 1; k < d - 1; k++)
    for (let i = 1; i < w - 1; i++) {
      if (i === 1 && k % 24 === 23) yield;
      const o = k * w + i;
      if (over[o]! > 0) continue;
      const near = Math.max(over[o - 1]!, over[o + 1]!, over[o - w]!, over[o + w]!, over[o - w - 1]!, over[o - w + 1]!, over[o + w - 1]!, over[o + w + 1]!);
      deep[o] = near > 0 ? -near : Math.max(over[o]!, -3);
    }
  for (let k = 1; k < d - 1; k++)
    for (let i = 1; i < w - 1; i++) {
      if (i === 1 && k % 24 === 23) yield;
      const o = k * w + i;
      const sum = deep[o]! * 4 + (deep[o - 1]! + deep[o + 1]! + deep[o - w]! + deep[o + w]!) * 2 + deep[o - w - 1]! + deep[o - w + 1]! + deep[o + w - 1]! + deep[o + w + 1]!;
      data[o * 4] = ground[o]! + sum / 16;
    }
}
const floorOf = (p: Place, rims: Rims, x: number, z: number): number => {
  const f = floorAt(p, x, z);
  return Number.isFinite(f) ? f : rims.ground(x, z);
};
/** Lets one channel fade over a few points, first along the rows and then down the columns. */
function* soften(data: Float32Array, w: number, d: number, q: number, r: number): Slices {
  const line = new Float32Array(Math.max(w, d));
  const run = (from: number, by: number, n: number) => {
    let sum = 0;
    const v = (i: number): number => line[Math.max(0, Math.min(n - 1, i))]!;
    for (let i = 0; i < n; i++) line[i] = data[from + i * by]!;
    for (let i = -r; i <= r; i++) sum += v(i);
    for (let i = 0; i < n; i++) {
      data[from + i * by] = sum / (2 * r + 1);
      sum += v(i + r + 1) - v(i - r);
    }
  };
  for (let round = 0; round < 2; round++) {
    for (let k = 0; k < d; k++) {
      run(k * w * 4 + q, 4, w);
      if (k % 48 === 47) yield;
    }
    for (let i = 0; i < w; i++) {
      run(i * 4 + q, w * 4, d);
      if (i % 48 === 47) yield;
    }
  }
}

/** Whether light gets there. Like `sees`, but in larger steps and without the last one: the ground may be uneven. */
function lights(p: Place, x: number, y: number, z: number, dx: number, dy: number, dz: number, far: number): boolean {
  const n = Math.ceil(far / 0.7);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (!openAt(p, x + dx * t, y + dy * t, z + dz * t)) return false;
  }
  return true;
}

/** Soft edges, but not from one level to another. */
function* blur(a: Float32Array, b: Float32Array, ground: Float32Array, w: number, d: number): Slices {
  for (const list of [a, b]) {
    const from = list.slice();
    for (let k = 1; k < d - 1; k++)
      for (let i = 1; i < w - 1; i++) {
        if (i === 1 && k % 12 === 11) yield;
        const c = k * w + i;
        const f = ground[c]!;
        if (f !== f) continue;
        let n = 4;
        const o = c * 4;
        const v = [from[o]! * 4, from[o + 1]! * 4, from[o + 2]! * 4, from[o + 3]! * 4];
        for (const [e, much] of [[c - 1, 2], [c + 1, 2], [c - w, 2], [c + w, 2], [c - w - 1, 1], [c - w + 1, 1], [c + w - 1, 1], [c + w + 1, 1]] as const) {
          const g = ground[e]!;
          if (g !== g || Math.abs(g - f) > 0.8) continue;
          n += much;
          for (let q = 0; q < 4; q++) v[q]! += from[e * 4 + q]! * much;
        }
        for (let q = 0; q < 4; q++) list[o + q] = v[q]! / n;
      }
  }
}

/** Rock takes over the light in front of it: walls look it up there. */
function* spread(a: Float32Array, b: Float32Array, ground: Float32Array, w: number, d: number, rounds: number, keeps: number): Slices {
  for (let round = 0; round < rounds; round++) {
    yield;
    const known = ground.slice();
    for (let k = 1; k < d - 1; k++)
      for (let i = 1; i < w - 1; i++) {
        if (i === 1 && k % 24 === 23) yield;
        const c = k * w + i;
        if (known[c] === known[c]) continue;
        let n = 0;
        for (const e of [c - 1, c + 1, c - w, c + w, c - w - 1, c - w + 1, c + w - 1, c + w + 1]) {
          if (known[e] !== known[e]) continue;
          for (let q = 0; q < 4; q++) {
            a[c * 4 + q]! += a[e * 4 + q]!;
            b[c * 4 + q]! += b[e * 4 + q]!;
          }
          ground[c] = (n ? ground[c]! : 0) + known[e]!;
          n++;
        }
        if (!n) continue;
        ground[c]! /= n;
        for (let q = 0; q < 4; q++) {
          a[c * 4 + q]! *= (q < 3 ? keeps : 1) / n;
          b[c * 4 + q]! /= n;
        }
      }
  }
}
