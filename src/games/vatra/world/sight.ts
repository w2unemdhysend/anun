import { cellAt, wallAt } from './ground';
import { VOID, type Place } from './plan';
import { FINE, reliefOf } from './reliefCraft';

/** So many ways one looks around at once, and so many metres far. */
export const RAYS = 256;
export const FAR = 36;
/** Square metres. Rock no larger than that is a pillar: it stands on the ground of a room and hides none of it. */
const PILLAR = 44;
/** What stands on the edge of what is seen is in half light: from so far before it to so far behind it. The shader has the same numbers (stage/glsl-sight.ts). */
export const EDGE = { before: 0.5, behind: 0.7, wide: 0.45, ground: 0.3 } as const;

const WALL = 1;
const { PI, atan2, cos, floor, hypot, max, min, sin } = Math;
const WAYS = Array.from({ length: RAYS }, (_, i) => [cos((i / RAYS) * 2 * PI), sin((i / RAYS) * 2 * PI)] as const);

/**
 * How far the one the picture follows can see to every side until there is a wall. Seen from above everything behind that is dark:
 * nobody looks through a wall there, and nobody sees the ground on its other side.
 */
export class Sight {
  /** One over the metres to the first wall. Between two of them a straight wall stays straight that way. */
  readonly rays = new Float32Array(RAYS).fill(1 / FAR);
  x = 0;
  z = 0;
  private level: Int8Array | null = null;
  /** What is known of every square of rock: nothing yet, a wall, or a pillar. */
  private known = new Uint8Array(0);

  /** Looks around from a point. What a corner or a door has hidden comes to light within a moment. */
  look(p: Place, x: number, z: number, dt: number): void {
    const fresh = this.level !== p.level;
    if (fresh) {
      const r = reliefOf(p);
      this.level = p.level;
      this.known = new Uint8Array((r.w - 1) * (r.d - 1));
    }
    this.x = x;
    this.z = z;
    // Whoever stands in the rock has lost their way: what they saw last stays.
    if (cellAt(p, x, z) < 0) return;
    const slow = 1 - Math.exp(-dt * 7);
    for (let i = 0; i < RAYS; i++) {
      const [a, b] = WAYS[i]!;
      const now = this.reach(p, x, z, a, b);
      const was = 1 / this.rays[i]!;
      // A wall one walks along stays where it is. Only what opens or shuts takes its time.
      this.rays[i] = 1 / (fresh || Math.abs(now - was) < 1.5 ? now : was + (now - was) * slow);
    }
  }

  /** How much of the ground at a point is seen: 0 nothing, 1 all of it. `more`: so many metres behind the first wall still count. */
  at(x: number, z: number, more: number = EDGE.ground): number {
    const [dx, dz] = [x - this.x, z - this.z];
    const l = hypot(dx, dz);
    const a = (atan2(dz, dx) / (2 * PI)) * RAYS + RAYS;
    const wide = ((EDGE.wide / max(l, 1)) * RAYS) / (2 * PI);
    let sum = 0;
    for (const by of [-wide, 0, wide]) {
      const i = floor(a + by);
      const f = a + by - i;
      const far = 1 / (this.rays[i % RAYS]! * (1 - f) + this.rays[(i + 1) % RAYS]! * f);
      const t = max(0, min(1, (l - far - more + EDGE.before) / (EDGE.before + EDGE.behind)));
      sum += 1 - t * t * (3 - 2 * t);
    }
    return sum / 3;
  }

  private reach(p: Place, x: number, z: number, a: number, b: number): number {
    let open = 0;
    for (let t = 0.3; t < FAR; ) {
      const [u, v] = [x + a * t, z + b * t];
      if (cellAt(p, u, v) >= 0) {
        open = t;
        t += max(0.4, min(2, wallAt(p, u, v) * 0.95));
      } else if (this.wall(p, u, v)) {
        let [lo, hi] = [open, t];
        for (let n = 0; n < 4; n++) {
          const mid = (lo + hi) / 2;
          if (cellAt(p, x + a * mid, z + b * mid) < 0) hi = mid;
          else lo = mid;
        }
        return max(hi, 0.3);
      } else t += 0.5;
    }
    return FAR;
  }

  /** Whether the rock at a point is part of a wall. */
  private wall(p: Place, x: number, z: number): boolean {
    const r = reliefOf(p);
    const [w, d] = [r.w - 1, r.d - 1];
    const [i, k] = [floor(x / FINE), floor(z / FINE)];
    if (i < 0 || k < 0 || i >= w || k >= d) return true;
    let s = k * w + i;
    if (r.own[s]! >= 0) {
      // A gate that has fallen, or the edge of a stone whose middle is beside this square.
      if (p.kind[r.own[s]!] === VOID) return true;
      s = -1;
      for (let o = max(0, k - 1); o <= min(d - 1, k + 1) && s < 0; o++) for (let e = max(0, i - 1); e <= min(w - 1, i + 1); e++) if (r.own[o * w + e]! < 0) s = o * w + e;
      if (s < 0) return false;
    }
    return (this.known[s] || this.measure(r.own, w, d, s)) === WALL;
  }
  /** Goes through the rock from square to square until it is too large for a pillar. */
  private measure(own: Int32Array, w: number, d: number, from: number): number {
    const { known } = this;
    const most = PILLAR / (FINE * FINE);
    const all = [from];
    const met = new Set(all);
    let what = 2;
    for (let n = 0; n < all.length && what > WALL; n++) {
      const s = all[n]!;
      const [i, k] = [s % w, floor(s / w)];
      if (all.length > most || !i || !k || i === w - 1 || k === d - 1 || known[s] === WALL) what = WALL;
      else for (const e of [s - 1, s + 1, s - w, s + w]) if (own[e]! < 0 && !met.has(e)) {
        met.add(e);
        all.push(e);
      }
    }
    for (const s of all) known[s] = what;
    return what;
  }
}
