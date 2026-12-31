import { BiomeRegistry } from '../world/biomes/registry';
import type { BiomePlan } from '../world/biomes/types';
import { beyondAt } from '../world/beyond';
import { heightIn } from '../world/ground';
import { CELL, DX, DZ, PIT, RISE, VOID, type Place } from '../world/plan';
import { drain, type Slices } from '../rendering/slices';
import { LOOKS } from './looks';

/** What stands where nobody can walk: banks with trees on them, cliffs, houses, the open sea. A few cells deep, and it goes on a little beyond the edge of the map. */
export const PAD = 5;
export const NOTHING = 0;
export const GROVE = 1;
export const CLIFF = 2;
export const HOUSE = 3;
export const SEA = 4;

/** Lower than that a ceiling is a tunnel, even where the sky is open. */
const ROOFED = 12;
/** How many cells deep each of them is. */
const DEEP = [0, 4, 4, 3, 10] as const;

/** Always the same number for the same corner of a place. */
export const pick = (i: number, k: number, n: number): number => {
  const s = Math.sin(i * 127.1 + k * 311.7 + n * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
/** The same, but neighbours are alike. */
function hilly(i: number, k: number, n: number): number {
  const [a, b] = [Math.floor(i), Math.floor(k)];
  const s = (t: number): number => t * t * (3 - 2 * t);
  const [u, v] = [s(i - a), s(k - b)];
  return (pick(a, b, n) * (1 - u) + pick(a + 1, b, n) * u) * (1 - v) + (pick(a, b + 1, n) * (1 - u) + pick(a + 1, b + 1, n) * u) * v;
}

export const isOpen = (p: Place, i: number, k: number): boolean => i >= 0 && k >= 0 && i < p.w && k < p.d && p.kind[k * p.w + i] !== VOID;
/** Whether there is a ceiling over a cell. */
export const roofed = (p: Place, c: number): boolean => p.high[c]! - p.level[c]! * RISE < ROOFED;
/** The land of a cell. */
export const landOf = (p: Place, c: number): BiomePlan => BiomeRegistry[p.from && p.zone[c] === 1 ? p.from : p.biome];

export class Rims {
  /** In cells, with the ones beyond the map. */
  readonly w: number;
  readonly d: number;
  readonly style: Uint8Array;
  readonly zone: Uint8Array;
  /** How many steps from where one can walk, and the ground there. */
  readonly ring: Uint8Array;
  readonly base: Float32Array;
  /** The top of a cell: the roof of a house, the ground of a bank. */
  readonly top: Float32Array;
  /** Corners: how high they are, and how uneven the ground is there. */
  readonly tall: Float32Array;
  readonly rough: Float32Array;

  /** `later`: whoever builds beside the game calls `fill` and does it in slices. */
  constructor(
    readonly p: Place,
    later = false,
  ) {
    const [w, d] = [(this.w = p.w + 2 * PAD), (this.d = p.d + 2 * PAD)];
    const n = w * d;
    this.style = new Uint8Array(n);
    this.zone = new Uint8Array(n);
    this.ring = new Uint8Array(n);
    this.base = new Float32Array(n);
    this.top = new Float32Array(n);
    const corners = (w + 1) * (d + 1);
    this.tall = new Float32Array(corners);
    this.rough = new Float32Array(corners);
    if (!later) drain(this.fill());
  }
  *fill(): Slices {
    this.spread();
    yield;
    yield* this.raise();
  }

  /** From outside: cells of the map. */
  at(i: number, k: number): number {
    const [a, b] = [i + PAD, k + PAD];
    return a < 0 || b < 0 || a >= this.w || b >= this.d ? -1 : b * this.w + a;
  }
  corner(i: number, k: number): number {
    return (k + PAD) * (this.w + 1) + i + PAD;
  }
  /** The height of the ground beyond at a point, in metres. */
  ground(x: number, z: number): number {
    const real = beyondAt(this.p, x, z);
    if (real === real) return real;
    const [u, v] = [x / CELL, z / CELL];
    const [i, k] = [Math.floor(u), Math.floor(v)];
    const [s, t] = [u - i, v - k];
    const h = this.tall;
    const c = this.corner(i, k);
    return (h[c]! * (1 - s) + h[c + 1]! * s) * (1 - t) + (h[c + this.w + 1]! * (1 - s) + h[c + this.w + 2]! * s) * t;
  }

  /** Step by step away from the open cells. Every cell takes after the one it was reached from. */
  private spread(): void {
    const { p, w, d, style, zone, ring, base } = this;
    let edge: number[] = [];
    const seen = new Uint8Array(w * d);
    const score = (s: number): number => (s === NOTHING ? 0 : s === SEA ? 1 : 2);
    for (let k = -PAD; k < p.d + PAD; k++)
      for (let i = -PAD; i < p.w + PAD; i++) {
        if (isOpen(p, i, k)) {
          seen[this.at(i, k)] = 1;
          continue;
        }
        // Whoever it lies next to. A walk beside it matters more than a pit.
        let best = -1;
        let high = -Infinity;
        for (let b = -1; b <= 1; b++)
          for (let a = -1; a <= 1; a++) {
            if (!isOpen(p, i + a, k + b)) continue;
            const c = (k + b) * p.w + i + a;
            const land = landOf(p, c);
            const kind = land.rim === 'grove' ? GROVE : land.rim === 'cliff' ? CLIFF : land.rim === 'houses' ? HOUSE : NOTHING;
            const s = p.kind[c] === PIT && land.nature.shore && p.room[c]! < 0 ? SEA : kind;
            const q = score(s) * 10 + (a && b ? 0 : 1);
            const me = this.at(i, k);
            if (q > best) {
              best = q;
              style[me] = s;
              zone[me] = p.zone[c]!;
            }
            high = Math.max(high, p.level[c]! * RISE + (p.kind[c] !== PIT && p.kind[c] !== 1 ? RISE : 0));
          }
        if (best < 0) continue;
        const me = this.at(i, k);
        ring[me] = 1;
        base[me] = high;
        seen[me] = 1;
        edge.push(me);
      }
    for (let n = 2; edge.length; n++) {
      const next: number[] = [];
      for (const c of edge) {
        if (n > DEEP[style[c] as 0 | 1 | 2 | 3 | 4]) continue;
        const [i, k] = [c % w, Math.floor(c / w)];
        for (let b = -1; b <= 1; b++)
          for (let a = -1; a <= 1; a++) {
            const [e, f] = [i + a, k + b];
            const q = f * w + e;
            if (e < 0 || f < 0 || e >= w || f >= d || seen[q]) continue;
            seen[q] = 1;
            ring[q] = n;
            style[q] = style[c]!;
            zone[q] = zone[c]!;
            base[q] = base[c]!;
            next.push(q);
          }
      }
      edge = next;
    }
  }

  /** How high everything is. */
  private *raise(): Slices {
    const { p, w, style, ring, base, tall, rough } = this;
    for (let k = -PAD; k <= p.d + PAD; k++)
      for (let i = -PAD; i <= p.w + PAD; i++) {
        if (i === -PAD && (k & 3) === 3) yield;
        const c = this.corner(i, k);
        let [open, hill, far, sum, n, cliff, ceiling] = [-Infinity, false, 9, 0, 0, false, -Infinity];
        for (let b = -1; b <= 0; b++)
          for (let a = -1; a <= 0; a++) {
            if (isOpen(p, i + a, k + b)) {
              const q = (k + b) * p.w + i + a;
              const h = p.kind[q] === PIT ? p.level[q]! * RISE : heightIn(p, i + a, k + b, (i + (a ? -0.001 : 0.001)) * CELL, (k + (b ? -0.001 : 0.001)) * CELL);
              // Where rock has grown into the cell nothing says how high it is.
              open = Math.max(open, Number.isFinite(h) ? h : p.level[q]! * RISE);
              const land = landOf(p, q);
              if (land.open && roofed(p, q)) hill = true;
              if (!land.open) ceiling = Math.max(ceiling, p.high[q]!);
              continue;
            }
            const q = this.at(i + a, k + b);
            if (q < 0 || !ring[q]) continue;
            far = Math.min(far, ring[q]!);
            sum += base[q]!;
            n++;
            if (style[q] === CLIFF) cliff = true;
            if (sealed(p, this.zone[q]!)) ceiling = Math.max(ceiling, base[q]! + 11);
          }
        if (!n && open === -Infinity) continue;
        const mean = n ? sum / n : open;
        const wave = hilly(i * 0.42, k * 0.42, 3);
        if (open > -Infinity) {
          // Where a tunnel goes through there is a hill, and in a cave the rock goes on into the ceiling.
          tall[c] = hill ? open + 7.9 + wave : cliff ? (ceiling > -Infinity ? ceiling + 0.5 : open + 4.2 + wave * 3.4) : open + 0.02;
          rough[c] = hill || cliff ? 0.5 : 0;
        } else {
          tall[c] = cliff ? (ceiling > -Infinity ? ceiling + 0.8 : mean + 5 + far * 0.8 + wave * 3.6) : mean + 0.45 + far * 0.62 + wave * 1.1;
          rough[c] = 1;
        }
      }
    // Next to a hill the ground climbs up to it.
    const before = tall.slice();
    const row = w + 1;
    for (let c = row; c < tall.length - row; c++) {
      if (!rough[c]) continue;
      const near = Math.max(before[c - 1]!, before[c + 1]!, before[c - row]!, before[c + row]!);
      if (near > before[c]! + 4) tall[c] = Math.max(before[c]!, near - 2.6);
    }
    for (let k = -PAD; k < p.d + PAD; k++)
      for (let i = -PAD; i < p.w + PAD; i++) {
        const c = this.at(i, k);
        if (!ring[c]) continue;
        if (style[c] === HOUSE) {
          const [a, b] = [Math.floor((i + 100) / 2), Math.floor((k + 100) / 2)];
          const h = 5.5 + pick(a, b, 1) * 1.7 + (ring[c]! - 1) * (1.1 + pick(a, b, 2) * 1.6);
          this.top[c] = base[c]! + Math.round(h * 2) / 2 + (this.byTunnel(i, k) ? 2.2 : 0);
        } else if (style[c] === SEA) this.top[c] = base[c]!;
        else this.top[c] = this.ground((i + 0.5) * CELL, (k + 0.5) * CELL);
      }
  }
  private byTunnel(i: number, k: number): boolean {
    for (let dir = 0; dir < 4; dir++) {
      const [a, b] = [i + DX[dir]!, k + DZ[dir]!];
      if (isOpen(this.p, a, b) && roofed(this.p, b * this.p.w + a)) return true;
    }
    return false;
  }
}
/** Caves have no sky. */
const sealed = (p: Place, zone: number): boolean => !LOOKS[zone && p.from ? p.from : p.biome].heaven;
