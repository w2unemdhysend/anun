import type { Slices } from '../../rendering/slices';
import { BiomeRegistry } from '../../world/biomes/registry';
import { hills, luck } from '../../world/chance';
import { liftAt } from '../../world/ground';
import { gridHeight } from '../../world/outline';
import { CELL, DX, DZ, PIT, RAMP, VOID, type Place, type RoomPlan } from '../../world/plan';
import { FINE } from '../../world/reliefCraft';
import { mossAt, wholeAt } from '../../world/soil';
import { endsAtBed } from './beds';
import { BED, footing, LAID } from './ground';
import type { Craft } from './lands';
import { clamp, ease, lerp, Steps, zoneOf, type Yard } from './site';
import { hew, trim, U, V, type Cut, type Plane } from './stone';

/** Which way the rows of a floor run. Rotundas are laid in rings, some rooms aslant. */
interface Pattern {
  id: number;
  how: 'rows' | 'rings';
  c: number;
  s: number;
  x: number;
  z: number;
}
const STRAIGHT: Pattern = { id: 0, how: 'rows', c: 1, s: 0, x: 0, z: 0 };

function patternOf(p: Place, r: RoomPlan): Pattern {
  const ring = r.rounds?.length === 1 ? r.rounds[0] : undefined;
  if (ring && ring.r > 6) return { id: r.id + 1, how: 'rings', c: 1, s: 0, x: ring.x, z: ring.z };
  if (luck(r.id, 5, p.seed) < 0.34 && r.kind !== 'entry') {
    const a = Math.PI / 4;
    return { id: r.id + 1, how: 'rows', c: Math.cos(a), s: Math.sin(a), x: (r.x + r.w / 2) * CELL, z: (r.z + r.d / 2) * CELL };
  }
  return STRAIGHT;
}

const flat: Plane = { ox: 0, oy: 0, oz: 0, ux: 1, uy: 0, uz: 0, vx: 0, vy: 0, vz: -1 };
const cut: Cut = { out: 0, tu: 0, tv: 0, bevel: 0.03, sink: 0.12, edge: 0.8, foot: 0.2 };
const keepU = new Float64Array(24);
const keepV = new Float64Array(24);

/** Every slab by itself: some have sunk, some are broken, some are gone. */
export function* paving(y: Yard): Slices {
  const { p, r } = y;
  const patterns = p.rooms.map((q) => patternOf(p, q));
  const of = (c: number): Pattern => (p.room[c]! >= 0 ? patterns[p.room[c]!]! : STRAIGHT);
  const sw = r.w - 1;
  const ownAt = (x: number, z: number): number => {
    const [i, k] = [Math.floor(x / FINE), Math.floor(z / FINE)];
    return i < 0 || k < 0 || i >= sw || k >= r.d - 1 ? -1 : r.own[k * sw + i]!;
  };
  const stony = (c: number): boolean => {
    const land = BiomeRegistry[p.zone[c] ? p.from! : p.biome];
    return !(land.kin === 'wilds' && land.id === 'glacier');
  };
  let work = 0;

  /** Lays the outline that stands in U and V (metres around x, z). */
  const lay = (n0: number, x: number, z: number, pt: Pattern, craft: Craft, a: number, b: number): void => {
    const c = ownAt(x, z);
    if (c < 0 || of(c).id !== pt.id || !stony(c)) return;
    const kind = p.kind[c];
    if (kind === VOID || kind === RAMP) return;
    const whole = wholeAt(p, x, z, c);
    if (whole < LAID * 0.55 || luck(Math.round(x * 9), Math.round(z * 9), 31) > ease(LAID * 0.4, LAID + 0.28, whole)) return;
    let n = n0;
    const at = Math.round(z / FINE) * r.w + Math.round(x / FINE);
    // Where a rim, a wall or a terrace is near, the slab ends there.
    const pit = r.pit[at]!;
    if (kind === PIT || pit < 1.5) {
      const [gx, gz] = [(r.pit[at + 1]! - r.pit[at - 1]!) / (2 * FINE), (r.pit[at + r.w]! - r.pit[at - r.w]!) / (2 * FINE)];
      const l = Math.hypot(gx, gz);
      if (l > 0.3) {
        // Its edge is broken in two places.
        const over = 0.02 + a * 0.2;
        for (const t of [-0.35 + b * 0.3, 0.1 + a * 0.4]) {
          const [cx, cz] = [Math.cos(t), Math.sin(t)];
          const [nx, nz] = [(gx * cx - gz * cz) / l, (gx * cz + gz * cx) / l];
          n = clip(n, -nx, -nz, pit + over, flat);
        }
      } else if (kind === PIT) return;
    }
    const wall = r.wall[at]!;
    if (wall < 1) {
      const [gx, gz] = [(r.wall[at + 1]! - r.wall[at - 1]!) / (2 * FINE), (r.wall[at + r.w]! - r.wall[at - r.w]!) / (2 * FINE)];
      const l = Math.hypot(gx, gz);
      if (l > 0.3) n = clip(n, -gx / l, -gz / l, wall + 0.12, flat);
    }
    const edge = r.edge[at]!;
    if (Math.abs(edge) < 1.6 && kind !== PIT) {
      const [gx, gz] = [(r.edge[at + 1]! - r.edge[at - 1]!) / (2 * FINE), (r.edge[at + r.w]! - r.edge[at - r.w]!) / (2 * FINE)];
      const l = Math.hypot(gx, gz);
      if (l > 0.3) n = edge > 0 ? clip(n, -gx / l, -gz / l, edge - COPING, flat) : clip(n, gx / l, gz / l, -edge + 0.03, flat);
    }
    // A tree has its own bed.
    const bed = endsAtBed(p, x, z);
    if (bed) n = clip(n, bed.nx, bed.nz, bed.far, flat);
    // Another pattern, or a flight of stairs.
    const [i, k] = [c % p.w, Math.floor(c / p.w)];
    for (let q = 0; q < 4 && n; q++) {
      const [a1, b1] = [i + DX[q]!, k + DZ[q]!];
      const o = a1 < 0 || b1 < 0 || a1 >= p.w || b1 >= p.d ? -1 : b1 * p.w + a1;
      if (o < 0 || p.kind[o] === VOID || (p.kind[o] !== RAMP && of(o).id === pt.id)) continue;
      const off = q === 0 ? (i + 1) * CELL - x : q === 1 ? (k + 1) * CELL - z : q === 2 ? x - i * CELL : z - k * CELL;
      if (off < 2) n = clip(n, DX[q]!, DZ[q]!, off - 0.012, flat);
    }
    if (n < 3) return;
    const zone = zoneOf(p, c);
    const m = y.masses.at(x, z, zone);
    const h = gridHeight(p, c, x, z) + liftAt(p, x, z);
    flat.ox = x;
    flat.oy = h;
    flat.oz = z;
    // It lies on uneven ground.
    const e = 0.4;
    const [sx, sz] = [(liftAt(p, x + e, z) - liftAt(p, x - e, z)) / (2 * e), (liftAt(p, x, z + e) - liftAt(p, x, z - e)) / (2 * e)];
    const [su, sv] = [sx * flat.ux + sz * flat.uz, sx * flat.vx + sz * flat.vz];
    const hurt = 1 - whole;
    const ao = footing(wall, edge);
    m.built = 1;
    m.rock = 0;
    m.wet = 0;
    // It creeps from slab to slab.
    const moss = mossAt(p, x, z, c) * craft.mossy;
    [m.mossX, m.mossZ] = [(mossAt(p, x + 0.4, z, c) * craft.mossy - moss) / 0.4, (mossAt(p, x, z + 0.4, c) * craft.mossy - moss) / 0.4];
    [m.fromX, m.fromZ] = [x, z];
    const one = (many: number, g: number, f: number): void => {
      cut.out = (g - 0.55) * 0.034 - (f > 0.93 ? 0.02 : 0);
      cut.tu = su + (f - 0.5) * 0.022;
      cut.tv = sv + (luck(Math.round(g * 4096), Math.round(f * 4096), 3) - 0.5) * 0.022;
      cut.bevel = craft.bevel * lerp(0.55, 1.25, g);
      cut.sink = BED + 0.05;
      cut.low = y.fine < 3 || !!craft.setts;
      cut.edge = 0.86;
      cut.foot = 0.22;
      m.seed = g * 0.98 + 0.01;
      m.tint = 0.5 * lerp(0.74, 1.22, luck(Math.round(f * 4096), Math.round(g * 4096), 4));
      m.moss = moss;
      hew(m, many, flat, cut, ao);
    };
    // Broken once, twice, or into many pieces.
    let pieces = 0;
    // Old floors are broken in patches, and along rims nearly every slab is.
    const tired = clamp(hurt * 1.15 + 0.62 * ease(0.46, 0.78, hills(x * 0.19 + 3, z * 0.19, 641)) * craft.tired + 0.45 * ease(2.2, 0.3, pit), 0, 1);
    if (!craft.setts) pieces = b < tired - 0.04 ? (a < tired * 0.85 ? (a < tired * 0.3 ? 3 : 2) : 1) : b > 0.965 ? 1 : 0;
    if (!pieces) {
      n = worn(n, y.fine, a, b, hurt);
      one(n, a, b);
      m.mossX = m.mossZ = 0;
      return;
    }
    split(n, pieces, a, b, (many, g, f) => {
      // Some of its pieces have gone.
      if (f * 7 % 1 < tired * 0.16) return;
      if (y.fine > 2) many = worn(many, 2, g, f, tired * 0.7);
      one(many, g, f);
    });
    m.mossX = m.mossZ = 0;
  };

  // Straight rows go through the whole place, so that ways and rooms fit together.
  for (const zone of [0, 1] as const) {
    if (zone && !p.from) continue;
    const craft = y.craft(zone);
    const rows = new Steps(0, p.d * CELL, craft.row[0], craft.row[1], p.seed + 21);
    flat.ux = 1;
    flat.uz = 0;
    flat.vx = 0;
    flat.vz = -1;
    const gap = craft.setts ? 0.016 : 0.014;
    for (let q = 0; q < rows.many; q++) {
      const [z0, z1] = [rows.line(q), rows.line(q + 1)];
      const mid = (z0 + z1) / 2;
      let x = -luck(q, 1, p.seed) * craft.slab[1];
      for (let n = 0; x < p.w * CELL; n++) {
        const g = luck(q, n, p.seed + 22);
        const e = x + lerp(craft.slab[0], craft.slab[1], g);
        const cx = (x + e) / 2;
        const c = ownAt(cx, mid);
        if (c >= 0 && zoneOf(p, c) === zone) {
          const [hu, hv] = [(e - x) / 2 - gap, (z1 - z0) / 2 - gap];
          [U[0], V[0], U[1], V[1], U[2], V[2], U[3], V[3]] = [-hu, -hv, hu, -hv, hu, hv, -hu, hv];
          lay(4, cx, mid, STRAIGHT, craft, g, luck(q, n, p.seed + 23));
          if (++work % 90 === 0) yield;
        }
        x = e;
      }
    }
  }
  for (const [n, room] of p.rooms.entries()) {
    const pt = patterns[n]!;
    if (pt === STRAIGHT) continue;
    const c0 = Math.floor(room.z + room.d / 2) * p.w + Math.floor(room.x + room.w / 2);
    const craft = y.craft(zoneOf(p, c0));
    const half = Math.hypot(room.w, room.d) * CELL * 0.5 + 2;
    const rows = new Steps(pt.how === 'rings' ? 0.9 : -half, half, craft.row[0], craft.row[1], p.seed + 31 + n);
    if (pt.how === 'rings') {
      flat.ux = 1;
      flat.uz = 0;
      flat.vx = 0;
      flat.vz = -1;
      // The stone in the middle.
      for (let q = 0; q < 8; q++) [U[q], V[q]] = [Math.cos((q * Math.PI) / 4) * 0.88, Math.sin((q * Math.PI) / 4) * 0.88];
      lay(8, pt.x, pt.z, pt, craft, 0.4, 0.5);
    } else {
      flat.ux = pt.c;
      flat.uz = pt.s;
      flat.vx = pt.s;
      flat.vz = -pt.c;
    }
    for (let q = 0; q < rows.many; q++) {
      const [v0, v1] = [rows.line(q), rows.line(q + 1)];
      const mid = (v0 + v1) / 2;
      if (pt.how === 'rings') {
        const many = Math.max(6, Math.round((mid * Math.PI * 2) / lerp(craft.slab[0], craft.slab[1], 0.5)));
        const turn = luck(q, 3, p.seed) * 6.28;
        for (let i = 0; i < many; i++) {
          const wide = (Math.PI * 2) / many;
          const a = turn + (i + 0.5 + (luck(i, q, p.seed + 34) - 0.5) * 0.3) * wide;
          const next = turn + (i + 1.5 + (luck((i + 1) % many, q, p.seed + 34) - 0.5) * 0.3) * wide;
          const m = (a + next) / 2;
          const [ca, sa] = [Math.cos(m), Math.sin(m)];
          const [x, z] = [pt.x + ca * mid, pt.z + sa * mid];
          const c = ownAt(x, z);
          if (c < 0) continue;
          // Its outline from the middle of the ring: u is x, v is -z.
          const g = 0.013;
          let k = 0;
          const put = (rr: number, w: number): void => {
            U[k] = Math.cos(w) * rr - ca * mid;
            V[k++] = -(Math.sin(w) * rr - sa * mid);
          };
          put(v0 + g, a + g / v0);
          put(v0 + g, next - g / v0);
          put(v1 - g, next - g / v1);
          put(v1 - g, m);
          put(v1 - g, a + g / v1);
          lay(k, x, z, pt, craft, luck(i, q, p.seed + 35), luck(i, q, p.seed + 36));
          if (++work % 90 === 0) yield;
        }
        continue;
      }
      let u = -half - luck(q, 1, p.seed + n) * craft.slab[1];
      for (let i = 0; u < half; i++) {
        const g = luck(q, i, p.seed + 32 + n);
        const e = u + lerp(craft.slab[0], craft.slab[1], g);
        const cu = (u + e) / 2;
        const [x, z] = [pt.x + pt.c * cu + pt.s * mid, pt.z + pt.s * cu - pt.c * mid];
        const c = ownAt(x, z);
        if (c >= 0 && of(c).id === pt.id) {
          const [hu, hv] = [(e - u) / 2 - 0.014, (v1 - v0) / 2 - 0.014];
          [U[0], V[0], U[1], V[1], U[2], V[2], U[3], V[3]] = [-hu, -hv, hu, -hv, hu, hv, -hu, hv];
          lay(4, x, z, pt, craft, g, luck(q, i, p.seed + 33 + n));
          if (++work % 90 === 0) yield;
        }
        u = e;
      }
    }
  }
}
/** So wide is the row of stones along the edge of a terrace. */
export const COPING = 0.46;

/** Cuts the outline along a line of the world: only what lies where (nx, nz) * way < far stays. */
function clip(n: number, nx: number, nz: number, far: number, f: Plane): number {
  if (!n) return 0;
  return trim(n, nx * f.ux + nz * f.uz, nx * f.vx + nz * f.vz, far);
}

/** Corners have chipped off, and edges are no longer straight. */
function worn(n: number, fine: number, a: number, b: number, hurt: number): number {
  if (fine < 2) return n;
  // On middling machines fewer corners are off: half of all triangles there are paving.
  if (b * 7 % 1 < (fine < 3 ? 0.06 : 0.22) + hurt * 0.6 && n < 9) {
    const j = Math.floor((a * 13) % 1 * n);
    const [q, o] = [(j - 1 + n) % n, (j + 1) % n];
    const size = 0.07 + 0.16 * ((a * 31) % 1);
    const cutAt = (e: number): [number, number] => {
      const l = Math.hypot(U[e]! - U[j]!, V[e]! - V[j]!) || 1;
      const t = Math.min(0.4, (size * (e === q ? 1 : 0.6 + ((b * 17) % 1))) / l);
      return [U[j]! + (U[e]! - U[j]!) * t, V[j]! + (V[e]! - V[j]!) * t];
    };
    const [x, z] = [cutAt(q), cutAt(o)];
    for (let i = n; i > j + 1; i--) [U[i], V[i]] = [U[i - 1]!, V[i - 1]!];
    [U[j], V[j]] = x;
    [U[j + 1], V[j + 1]] = z;
    n++;
  }
  if (fine < 3 || n > 7) return n;
  // Each long side is a little hollow somewhere.
  let k = 0;
  for (let i = 0; i < n; i++) {
    [keepU[k], keepV[k]] = [U[i]!, V[i]!];
    k++;
    const j = (i + 1) % n;
    const [dx, dy] = [U[j]! - U[i]!, V[j]! - V[i]!];
    const l = Math.hypot(dx, dy);
    if (l < 0.55) continue;
    const g = (a * 97 + i * 0.37 + b * 13) % 1;
    const t = 0.3 + 0.4 * g;
    const by = 0.004 + 0.02 * ((g * 7) % 1);
    [keepU[k], keepV[k]] = [U[i]! + dx * t - (dy / l) * by, V[i]! + dy * t + (dx / l) * by];
    k++;
  }
  for (let i = 0; i < k; i++) [U[i], V[i]] = [keepU[i]!, keepV[i]!];
  return k;
}

/** Breaks the outline along lines through its middle, and gives each piece to whoever lays it. */
function split(n: number, times: number, a: number, b: number, use: (n: number, a: number, b: number) => void): void {
  const su = Array.from(U.subarray(0, n));
  const sv = Array.from(V.subarray(0, n));
  let [mu, mv] = [0, 0];
  for (let i = 0; i < n; i++) {
    mu += su[i]! / n;
    mv += sv[i]! / n;
  }
  const t = a * 37 + b * 11;
  const [c, s] = [Math.cos(t), Math.sin(t)];
  const off = c * (mu + ((a * 7) % 1 - 0.5) * 0.3) + s * (mv + ((b * 7) % 1 - 0.5) * 0.3);
  for (const side of [1, -1]) {
    for (let i = 0; i < n; i++) [U[i], V[i]] = [su[i]!, sv[i]!];
    const k = trim(n, c * side, s * side, off * side - 0.011 - 0.02 * ((a * 3.1) % 1));
    if (k < 3) continue;
    const [g, f] = [(a * 5.3 + (side > 0 ? 0.17 : 0.61)) % 1, (b * 3.7 + (side > 0 ? 0.43 : 0.09)) % 1];
    if (times > 1) split(k, times - 1, g, f, use);
    else use(k, g, f);
  }
}
