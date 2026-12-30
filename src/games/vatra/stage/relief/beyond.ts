import type { Slices } from '../../rendering/slices';
import { AROUND, beyondIn, covered } from '../../world/beyond';
import { BiomeRegistry } from '../../world/biomes/registry';
import { hills } from '../../world/chance';
import { gridHeight } from '../../world/outline';
import { wallAt } from '../../world/ground';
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
  const sunk = (e: number): boolean => !over && far[e]! < 2.4 * step && (gone(e) || gone(e - step) || gone(e - step * w) || gone(e - step * w - step));
  const corner = (e: number): number => {
    if (ids[e]! >= 0 && whose[e] === m) return ids[e]!;
    const i = e % w;
    const k = Math.floor(e / w);
    const a = i - AROUND;
    const o = k - AROUND;
    const on = within(e);
    const h = on ? gridHeight(p, cell[e]!, a, o) - 0.5 : high[e]!;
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
    const y0 = !on && sunk(e) ? Math.min(h - 0.9, gridHeight(p, cell[e]!, a, o) + 0.1) : h;
    return (ids[e] = m.v(a, y0, o, -gx * s, s, -gz * s, 0.62 + 0.38 * ease(0, 2.5, far[e]!)));
  };
  for (let k = 0; k + step < d; k += step) {
    for (let i = 0; i + step < w; i += step) {
      const q = k * w + i;
      const e = q + step * w;
      const f = e + step;
      const g = q + step;
      const c = cell[q]!;
      over = c >= 0 && covered(p, c);
      if (none(q)) continue;
      const x = i + step / 2 - AROUND;
      const z = k + step / 2 - AROUND;
      // It begins behind the crest of the rock beside the way. Large pieces are cut smaller there, or they would leave holes.
      const small = !over && (bare(q) || within(q) || within(e) || within(f) || within(g));
      if (step < 2 && !over && bare(q)) continue;
      // The mountain over a hall is seen from the open country only, and is made of what that is made of.
      const own = zoneOf(p, c);
      const zone = p.from && !BiomeRegistry[own ? p.from : p.biome].open ? own ? 0 : 1 : own;
      mossy = y.craft(zone).mossy;
      m = masses.at(x, z, zone, over);
      if (!small || step < 2) m.q(corner(q), corner(e), corner(f), corner(g));
      else for (const c of [q, q + 1, q + w, q + w + 1]) if (!bare(c, 1) && !none(c, 1)) m.q(corner(c), corner(c + w), corner(c + w + 1), corner(c + 1));
    }
    if (k % 8 < step) yield;
  }
}
