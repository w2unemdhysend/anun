import type { Slices } from '../../rendering/slices';
import { AROUND, behind, beyondIn, climbAt, close, covered, under } from '../../world/beyond';
import { BiomeRegistry } from '../../world/biomes/registry';
import { hills } from '../../world/chance';
import { gridHeight } from '../../world/outline';
import { wallAt } from '../../world/ground';
import { CAP } from '../../world/reliefCraft';
import type { Mass } from './mass';
import { ease, zoneOf, type Yard } from './site';

/** The land outside: banks beside the ways, the tops of cliffs, the hill over a tunnel. */
export function* outside(y: Yard): Slices {
  const { p, masses, fine } = y;
  const b = yield* beyondIn(p);
  const { w, d, high, far, cell } = b;
  const step = fine < 2 ? 2 : 1;
  const ids = new Int32Array(w * d).fill(-1);
  const whose = new Array<unknown>(w * d);
  let m!: Mass;
  let over = false;
  let mossy = 0;
  /** The height beside a point. Beyond the last one, and where there is no land, it goes on as it is. */
  const beside = (n: number, there: boolean, h: number): number => {
    const o = there ? high[n]! : h;
    return o === o ? o : h;
  };
  /** Whether the piece that begins at a point would lie on the crest of the rock beside the way. */
  const bare = (q: number, by = step): boolean => {
    if (Math.min(far[q]!, far[q + by]!, far[q + by * w]!, far[q + by * w + by]!) >= 0.3) return false;
    return wallAt(p, (q % w) + by / 2 - AROUND, Math.floor(q / w) + by / 2 - AROUND) > -0.35;
  };
  /** Points on the way itself have no height out here. A bank goes down below the ground there; the hill over a tunnel ends, or it would hang before its mouth. */
  const within = (q: number): boolean => !over && high[q] !== high[q] && far[q]! <= 0.01 && cell[q]! >= 0;
  const none = (q: number, by = step): boolean => {
    let [some, lost] = [0, false];
    for (const e of [q, q + by, q + by * w, q + by * w + by]) if (high[e] === high[e]) some++; else lost ||= !within(e);
    return lost || !some;
  };
  const gone = (q: number): boolean => high[q] !== high[q] || high[q + step] !== high[q + step] || high[q + step * w] !== high[q + step * w] || high[q + step * w + step] !== high[q + step * w + step] || bare(q);
  /** Its first row goes down behind that crest, or one would look through between them. */
  const sunk = (e: number): boolean => !over && far[e]! < 2.4 * step && (close(p, b, e) || gone(e) || gone(e - step) || gone(e - step * w) || gone(e - step * w - step));
  /** How high the land is at a point that has a height. */
  const level = (e: number): number => {
    const h = high[e]!;
    if (!sunk(e)) return h;
    const way = gridHeight(p, cell[e]!, (e % w) - AROUND, Math.floor(e / w) - AROUND);
    return behind(h, way, close(p, b, e) ? climbAt(b, e, way, step) : 0);
  };
  const hill = (q: number): boolean => cell[q]! >= 0 && covered(p, cell[q]!);
  /** Whether a square belongs to the hill over a tunnel. One at its edge does too if the rock beside the way would leave it out: nothing else would close it. */
  const above = (q: number): boolean => hill(q) || (bare(q) && (hill(q + step) || hill(q + step * w) || hill(q + step * w + step)));
  /** How high its corner lies there. */
  const lies = (e: number): number => {
    if (!within(e)) return level(e);
    const way = gridHeight(p, cell[e]!, (e % w) - AROUND, Math.floor(e / w) - AROUND);
    return way - 0.5 - under(climbAt(b, e, way, step));
  };
  const corner = (e: number): number => {
    if (ids[e]! >= 0 && whose[e] === m) return ids[e]!;
    const i = e % w;
    const k = Math.floor(e / w);
    const a = i - AROUND;
    const o = k - AROUND;
    const lie = lies(e);
    const h = within(e) ? lie : high[e]!;
    const gx = (beside(e + 1, i < w - 1, h) - beside(e - 1, i > 0, h)) / 2;
    const gz = (beside(e + w, k < d - 1, h) - beside(e - w, k > 0, h)) / 2;
    const steep = Math.sqrt(gx * gx + gz * gz);
    const s = 1 / Math.sqrt(1 + steep * steep);
    // Steep ground is bare.
    m.built = 0;
    m.rock = Math.min(0.9, ease(0.8, 1.9, steep) + 0.6 * ease(0.62, 0.8, hills(a * 0.21, o * 0.21, 611)));
    m.moss = mossy * hills(a * 0.17, o * 0.17, 612);
    m.seed = m.wet = 0;
    m.tint = 0.46;
    whose[e] = m;
    return (ids[e] = m.v(a, lie, o, -gx * s, s, -gz * s, 0.62 + 0.38 * ease(0, 2.5, far[e]!)));
  };
  /** The mountain over a hall is seen from the open country only, and is made of what that is made of. */
  const zoneAt = (c: number): 0 | 1 => {
    const own = zoneOf(p, c);
    return p.from && !BiomeRegistry[own ? p.from : p.biome].open ? own ? 0 : 1 : own;
  };
  /**
   * The hill over a tunnel ends at a gate, at a street with roofs over it, or where the bank beside the way begins, which lies at another height.
   * There a wall goes down from it. Without that one would look in under it, over the gate or from a roof; it stays above the vault.
   */
  const hem = (e: number): number => {
    const way = cell[e]! < 0 ? -Infinity : hill(e) ? p.high[cell[e]!]! + 2 : gridHeight(p, cell[e]!, (e % w) - AROUND, Math.floor(e / w) - AROUND) + CAP;
    return Math.min(high[e]!, Math.max(high[e]! - 3, way));
  };
  /** Whether the hill goes on over a square. */
  const goes = (n: number): boolean => {
    const was = over;
    over = true;
    const yes = above(n) && !none(n);
    over = was;
    return yes;
  };
  /** The edge of the hill between two points. On its other side lies the square n, or at a corner the point `out`. */
  const between = (a: number, b: number, n: number, out = -1): void => {
    if (high[a] !== high[a] || high[b] !== high[b]) return;
    const was = over;
    over = true;
    const [a1, b1] = [level(a), level(b)];
    over = false;
    const ends = above(n) || none(n) || bare(n);
    const [a0, b0] = ends ? [hem(a), hem(b)] : [level(a), level(b)];
    over = was;
    if (a1 - a0 < 0.05 && b1 - b0 < 0.05) return;
    const [ax, az, bx, bz] = [(a % w) - AROUND, Math.floor(a / w) - AROUND, (b % w) - AROUND, Math.floor(b / w) - AROUND];
    const long = Math.hypot(bx - ax, bz - az);
    let [nx, nz] = [(bz - az) / long, (ax - bx) / long];
    const half = out < 0 ? step / 2 : 0;
    const to = out < 0 ? n : out;
    if (((to % w) - AROUND + half - ax) * nx + (Math.floor(to / w) - AROUND + half - az) * nz < 0) [nx, nz] = [-nx, -nz];
    m.built = m.seed = m.wet = 0;
    m.rock = 0.9;
    m.tint = 0.4;
    m.f(m.v(ax, a0, az, nx, 0, nz, 0.6), m.v(bx, b0, bz, nx, 0, nz, 0.6), m.v(bx, b1, bz, nx, 0, nz, 0.8), m.v(ax, a1, az, nx, 0, nz, 0.8));
  };
  /** The sides of the pieces beside the way: from where to where, and which piece it is. What comes a second time lies between two of them. */
  const sides = new Map<number, readonly [number, number, number, number]>();
  const lay = (q: number, by: number): void => {
    const ring = [q, q + by * w, q + by * w + by, q + by] as const;
    m.g(corner(ring[0]), corner(ring[1]), corner(ring[2]), corner(ring[3]));
    if (over) return;
    for (let n = 0; n < 4; n++) {
      const [a, b] = [ring[n]!, ring[(n + 1) & 3]!];
      if (Math.min(far[a]!, far[b]!) > 2.4 * step) continue;
      const key = Math.min(a, b) * 4 + (n & 1) + (by > 1 ? 2 : 0);
      if (!sides.delete(key)) sides.set(key, [a, b, q, by]);
    }
  };
  for (let k = 0; k + step < d; k += step) {
    for (let i = 0; i + step < w; i += step) {
      const q = k * w + i;
      const e = q + step * w;
      const f = e + step;
      const g = q + step;
      const c = cell[q]!;
      over = above(q);
      if (none(q)) {
        // At the corner of a mouth the hill ends across a square.
        const ends = over ? [q, e, f, g].filter((n) => high[n] === high[n]) : [];
        if (ends.length === 3) {
          m = masses.at(i + step / 2 - AROUND, k + step / 2 - AROUND, zoneAt(c), true);
          mossy = y.craft(zoneAt(c)).mossy;
          m.t(corner(ends[0]!), corner(ends[1]!), corner(ends[2]!));
          const four = [q, e, f, g];
          const lost = four.findIndex((n) => high[n] !== high[n]);
          between(four[(lost + 3) % 4]!, four[(lost + 1) % 4]!, q, four[lost]!);
        }
        continue;
      }
      const x = i + step / 2 - AROUND;
      const z = k + step / 2 - AROUND;
      // It begins behind the crest of the rock beside the way. Large pieces are cut smaller there, or they would leave holes.
      const small = !over && (bare(q) || within(q) || within(e) || within(f) || within(g));
      if (step < 2 && !over && bare(q)) continue;
      const zone = zoneAt(c);
      mossy = y.craft(zone).mossy;
      m = masses.at(x, z, zone, over);
      if (!small || step < 2) lay(q, step);
      else for (const c of [q, q + 1, q + w, q + w + 1]) if (!bare(c, 1) && !none(c, 1)) lay(c, 1);
      if (!over) continue;
      if (i >= step && !goes(q - step)) between(q, e, q - step);
      if (k >= step && !goes(q - step * w)) between(q, g, q - step * w);
      if (i + 2 * step < w && !goes(g)) between(g, f, g);
      if (k + 2 * step < d && !goes(e)) between(e, f, e);
    }
    if (k % 8 < step) yield;
  }
  yield;
  // Beside the way it ends behind the rock there. Where that is lower one would look in under it: rock goes on down from its edge.
  over = false;
  let many = 0;
  for (const [a, b, q, by] of sides.values()) {
    let low = Infinity;
    for (const e of [a, b]) for (let o = -2; o <= 2; o++) for (let i = -2; i <= 2; i++) {
      const n = e + i + o * w;
      if (n < 0 || n >= w * d || cell[n]! < 0 || far[n]! > 0.01) continue;
      const h = gridHeight(p, cell[n]!, (n % w) - AROUND, Math.floor(n / w) - AROUND);
      if (h < low) low = h;
    }
    const [ax, az, bx, bz] = [(a % w) - AROUND, Math.floor(a / w) - AROUND, (b % w) - AROUND, Math.floor(b / w) - AROUND];
    const [a1, b1] = [lies(a), lies(b)];
    // Even the lowest bank hides what is no higher than this.
    if (!Number.isFinite(low) || Math.max(a1, b1) - low < 0.6) continue;
    low -= 0.6;
    let [nx, nz] = [(bz - az) / by, (ax - bx) / by];
    if (((q % w) - AROUND + by / 2 - ax) * nx + (Math.floor(q / w) - AROUND + by / 2 - az) * nz > 0) [nx, nz] = [-nx, -nz];
    m = masses.at((ax + bx) / 2, (az + bz) / 2, zoneAt(cell[a]!));
    m.built = m.seed = m.wet = m.moss = 0;
    m.rock = 0.9;
    m.tint = 0.4;
    // Where one end lies as low as that, it ends in a point.
    const [a0, b0] = [Math.min(a1 - 0.05, low), Math.min(b1 - 0.05, low)];
    m.f(m.v(ax, a0, az, nx, 0, nz, 0.4), m.v(bx, b0, bz, nx, 0, nz, 0.4), m.v(bx, b1, bz, nx, 0, nz, 0.7), m.v(ax, a1, az, nx, 0, nz, 0.7));
    if (++many % 400 === 0) yield;
  }
}
