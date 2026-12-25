import { BufferGeometry, Color, Float32BufferAttribute, SRGBColorSpace } from 'three';
import { tone } from './brush';

/**
 * Things in the round for the pixel world: the same pixels as on the walls, but as blocks one can walk around. They take
 * their light in the same steps, and from the same two sides, as everything painted (see `tone` in brush.ts).
 */

export interface Block {
  x: number;
  y: number;
  z: number;
  hue: string;
  /** Shines by itself. */
  lamp: boolean;
}

const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const;
/** How bright each side is before any lamp: from above the left shoulder, as on the walls. */
const DAY = [-0.12, 0.05, 0.26, -0.3, 0.02, -0.16] as const;
const STEPS = 8;
/** A block is known by one number: a street lamp has thousands of them, and words would take ten times as long. */
const HALF = 512;
const at = (x: number, y: number, z: number): number => ((x + HALF) << 20) | ((y + HALF) << 10) | (z + HALF);
const from = (key: number): [x: number, y: number, z: number] => [(key >> 20) - HALF, ((key >> 10) & 1023) - HALF, (key & 1023) - HALF];

export class Blocks {
  private readonly all = new Map<number, Block>();

  get size(): number {
    return this.all.size;
  }
  get low(): number {
    return Math.min(...[...this.all.values()].map((v) => v.y));
  }
  list(): Block[] {
    return [...this.all.values()];
  }
  has(x: number, y: number, z: number): boolean {
    return this.all.has(at(x, y, z));
  }
  set(x: number, y: number, z: number, hue: string, lamp = false): void {
    this.all.set(at(x, y, z), { x, y, z, hue, lamp });
  }
  /** A slice of something turned, `r` blocks around the middle. */
  disc(cx: number, y: number, cz: number, r: number, hue: string | ((x: number, z: number) => string)): void {
    const n = Math.ceil(r);
    for (let x = -n; x <= n; x++) for (let z = -n; z <= n; z++) if (x * x + z * z <= r * r + 0.3) this.set(cx + x, y, cz + z, typeof hue === 'string' ? hue : hue(x, z));
  }
  /** A square slice, `r` blocks to every side. */
  plate(cx: number, y: number, cz: number, r: number, hue: string): void {
    for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) this.set(cx + x, y, cz + z, hue);
  }

  /** The same thing with everything another one has. */
  with(more: Blocks): Blocks {
    const b = new Blocks();
    for (const v of [...this.all.values(), ...more.all.values()]) b.set(v.x, v.y, v.z, v.hue, v.lamp);
    return b;
  }

  /** The same thing with one more block on every side, for a dark line around it. */
  around(hue = '#0c0a1c'): Blocks {
    const b = new Blocks();
    for (const { x, y, z } of this.all.values()) {
      b.set(x, y, z, hue);
      for (const [u, v, w] of DIRS) b.set(x + u, y + v, z + w, hue);
    }
    return b;
  }

  /** Everything that hangs together with one block. */
  private grown(start: number): Set<number> {
    const seen = new Set([start]);
    const next = [start];
    while (next.length) {
      const [x, y, z] = from(next.pop()!);
      for (const [u, v, w] of DIRS) {
        const k = at(x + u, y + v, z + w);
        if (this.all.has(k) && !seen.has(k)) {
          seen.add(k);
          next.push(k);
        }
      }
    }
    return seen;
  }
  /** How many parts it falls into. */
  pieces(): number {
    const seen = new Set<number>();
    let n = 0;
    for (const start of this.all.keys()) if (!seen.has(start)) {
      n++;
      for (const k of this.grown(start)) seen.add(k);
    }
    return n;
  }
  /** Takes away whatever does not hang together with this block. */
  keep(x: number, y: number, z: number): void {
    const held = this.grown(at(x, y, z));
    for (const k of this.all.keys()) if (!held.has(k)) this.all.delete(k);
  }

  /** `s` is the side of a block. `light` is a lamp inside the thing, in blocks, and how far it reaches. */
  build(s: number, { shade = true, light }: { shade?: boolean; light?: { x: number; y: number; z: number; reach: number; hue: string } } = {}): BufferGeometry {
    const [pos, nor, col, own, index]: [number[], number[], number[], number[], number[]] = [[], [], [], [], []];
    const c = new Color();
    const warm = light && new Color(light.hue).convertLinearToSRGB();
    DIRS.forEach(([dx, dy, dz], d) => {
      const look = new Map<number, string>();
      for (const v of this.all.values()) {
        if (this.has(v.x + dx, v.y + dy, v.z + dz)) continue;
        if (!shade || v.lamp) {
          look.set(at(v.x, v.y, v.z), `${v.hue}|${v.lamp ? 1 : 0}`);
          continue;
        }
        // Corners and undersides are darker: what touches something is tied to it.
        let k = 0.5 + DAY[d]!;
        for (const [u, w, q] of DIRS) if (u * dx + w * dy + q * dz === 0 && this.has(v.x + dx + u, v.y + dy + w, v.z + dz + q)) k -= 0.07;
        let fire = 0;
        if (light) {
          const [lx, ly, lz] = [light.x - v.x, light.y - v.y, light.z - v.z];
          const far = Math.hypot(lx, ly, lz) || 1;
          fire = Math.max((lx * dx + ly * dy + lz * dz) / far, 0) * Math.max(1 - far / light.reach, 0) ** 1.4;
        }
        look.set(at(v.x, v.y, v.z), `${v.hue}|0|${Math.round(Math.min(Math.max(k, 0), 1) * STEPS)}|${Math.round(fire * 6)}`);
      }
      // Along the sides runs go up, on lids to the right.
      const [ru, rv] = dy ? [1, 0] : [0, 1];
      for (const [key, tones] of look) {
        const [x, y, z] = from(key);
        if (look.get(at(x - ru, y - rv, z)) === tones) continue;
        let n = 1;
        while (look.get(at(x + ru * n, y + rv * n, z)) === tones) n++;
        const [hue, lamp, k, fire] = tones.split('|') as [string, string, string?, string?];
        c.set(hue);
        if (k !== undefined) {
          c.convertLinearToSRGB();
          const lit = tone([c.r * 255, c.g * 255, c.b * 255], Number(k) / STEPS).map((v) => Math.min(v / 255, 1)) as [number, number, number];
          const f = Number(fire) / 6;
          if (warm) lit.forEach((v, i) => (lit[i] = v + ([warm.r, warm.g, warm.b][i]! * (0.25 + v) - v) * Math.min(f * 1.2, 0.85)));
          c.setRGB(...lit, SRGBColorSpace);
        }
        const base = pos.length / 3;
        // The four corners of the run, in the order that turns its face outwards.
        const [w, h, t] = [ru * (n - 1) + 1, rv * (n - 1) + 1, 1];
        const corners = {
          0: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]],
          1: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
          2: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]],
          3: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
          4: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
          5: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]],
        }[d as 0]!;
        for (const [u, v, q] of corners as [number, number, number][]) {
          pos.push((x + u * w - 0.5) * s, (y + v * h) * s, (z + q * t - 0.5) * s);
          nor.push(dx, dy, dz);
          col.push(c.r, c.g, c.b);
          own.push(Number(lamp));
        }
        index.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
    g.setAttribute('aHue', new Float32BufferAttribute(col, 3));
    g.setAttribute('aLamp', new Float32BufferAttribute(own, 1));
    g.setIndex(index);
    return g;
  }
}
