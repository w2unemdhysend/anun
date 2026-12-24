import { BufferGeometry, Float32BufferAttribute, IcosahedronGeometry, Vector3 } from 'three';

/** Shapes with some detail in them, for computers that draw them without noticing: what others see as cubes, cones and boxes. */

/** Toys in pixels, one for each colour of the game: a heart, a coin, a gem and a little visitor. Letters are colours, dots are air. */
const TOYS = [
  ['.rr.rr.', 'rwrrrrr', 'rrrrrrr', 'rrrrrrd', '.rrrrd.', '..rrd..', '...d...'],
  ['..yyy..', '.ywwyo.', 'ywyyyyo', 'ywyooyo', 'ywyyyyo', '.yyyyo.', '..ooo..'],
  ['.......', '..bbb..', '.bwbbn.', 'bwbbbbn', '.bbbbn.', '..bbn..', '...n...'],
  ['.g...g.', '..ggg..', '.ggggg.', 'gwkgkwg', 'ggggggg', 'g.ggg.g', '..g.g..'],
] as const;
const INK: Record<string, string> = { r: '#f0403c', d: '#a01c38', y: '#ffc832', o: '#d07c1c', b: '#3a8cff', n: '#1c4cc0', g: '#40d070', k: '#10202c', w: '#fff8e8' };
export const TOY_KINDS = TOYS.length;

const rgb = (hex: string): number[] => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
type V = readonly [number, number, number];

/** All toys in one geometry, each about one unit wide. `aToy` says which toy a corner belongs to, `color` its colour. */
export function toys(): BufferGeometry {
  const [pos, nor, col, kind]: [number[], number[], number[], number[]] = [[], [], [], []];
  TOYS.forEach((art, toy) => {
    const n = art.length;
    const s = 1 / n;
    const solid = (x: number, y: number): boolean => (art[y]?.[x] ?? '.') !== '.';
    const face = (a: V, b: V, c: V, d: V, normal: V, tone: readonly number[]): void => {
      for (const p of [a, b, c, a, c, d]) {
        pos.push(...p);
        nor.push(...normal);
        col.push(...tone);
        kind.push(toy);
      }
    };
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (!solid(x, y)) continue;
        const tone = rgb(INK[art[y]![x]!]!);
        const [l, r, t, b, z] = [x * s - 0.5, (x + 1) * s - 0.5, 0.5 - y * s, 0.5 - (y + 1) * s, 0.13];
        face([l, b, z], [r, b, z], [r, t, z], [l, t, z], [0, 0, 1], tone);
        face([r, b, -z], [l, b, -z], [l, t, -z], [r, t, -z], [0, 0, -1], tone);
        // Sides only where there is air: what nobody can see is not there.
        const side = tone.map((v) => v * 0.7);
        if (!solid(x - 1, y)) face([l, b, -z], [l, b, z], [l, t, z], [l, t, -z], [-1, 0, 0], side);
        if (!solid(x + 1, y)) face([r, b, z], [r, b, -z], [r, t, -z], [r, t, z], [1, 0, 0], side);
        if (!solid(x, y - 1)) face([l, t, z], [r, t, z], [r, t, -z], [l, t, -z], [0, 1, 0], side);
        if (!solid(x, y + 1)) face([l, b, -z], [r, b, -z], [r, b, z], [l, b, z], [0, -1, 0], side);
      }
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.setAttribute('aToy', new Float32BufferAttribute(kind, 1));
  return g;
}

const wave = (p: Vector3, k: number, o: number): number => Math.sin(p.x * k + o) * Math.sin(p.y * k * 1.13 + o * 2) * Math.sin(p.z * k * 0.91 + o * 3);

/** A stone from between the planets: lumpy, broken, with craters. `color` holds how much light reaches a place. */
export function rock(): BufferGeometry {
  const g = new IcosahedronGeometry(0.6, 5);
  const at = g.getAttribute('position');
  const holes = [[0.6, 0.5, 0.62, 0.34], [-0.72, 0.2, 0.66, 0.26], [0.1, -0.8, 0.58, 0.4], [-0.3, 0.85, -0.42, 0.3], [0.85, -0.3, -0.42, 0.28], [-0.55, -0.4, -0.73, 0.38]].map(([x, y, z, r]) => ({ c: new Vector3(x, y, z).normalize(), r: r! }));
  const shade: number[] = [];
  const p = new Vector3();
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i).normalize();
    let [out, lit] = [1 + wave(p, 2.3, 1) * 0.34 + wave(p, 5.1, 2) * 0.13 + wave(p, 11, 4) * 0.05, 1];
    for (const { c, r } of holes) {
      const d = p.distanceTo(c) / r;
      if (d < 1) {
        out -= 0.13 * (1 - d * d);
        lit = 0.5 + 0.5 * d * d;
      } else if (d < 1.3) out += 0.035 * (1 - Math.abs(d - 1.12) / 0.18);
    }
    p.multiplyScalar(0.6 * out);
    at.setXYZ(i, p.x * 1.18, p.y * 0.86, p.z);
    shade.push(lit, lit, lit);
  }
  g.setAttribute('color', new Float32BufferAttribute(shade, 3));
  g.computeVertexNormals();
  return g;
}

/** A crystal grown from the ground: six uneven faces, a waist, and a slanted tip. One unit high, about 0.34 wide. */
export function crystal(): BufferGeometry {
  const sides = 6;
  const ring = (y: number, r: number, slant: number, dx = 0): V[] => Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2;
    const own = r * (0.82 + 0.26 * Math.abs(Math.sin(i * 2.4 + 0.7)));
    return [Math.cos(a) * own + dx, y + Math.cos(a) * slant, Math.sin(a) * own] as const;
  });
  const rings = [ring(0, 0.26, 0), ring(0.3, 0.33, 0), ring(0.66, 0.31, 0.05), ring(0.85, 0.17, 0.045, 0.03)];
  const tip: V = [0.07, 1, 0.02];
  const pos: number[] = [];
  for (let k = 0; k + 1 < rings.length; k++) {
    for (let i = 0; i < sides; i++) {
      const [a, b, c, d] = [rings[k]![i]!, rings[k]![(i + 1) % sides]!, rings[k + 1]![(i + 1) % sides]!, rings[k + 1]![i]!];
      pos.push(...a, ...c, ...b, ...a, ...d, ...c);
    }
  }
  const last = rings.at(-1)!;
  for (let i = 0; i < sides; i++) pos.push(...last[i]!, ...tip, ...last[(i + 1) % sides]!);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  // Every face is flat and catches the light on its own.
  g.computeVertexNormals();
  g.setAttribute('uv', new Float32BufferAttribute(Array.from({ length: (pos.length / 3) * 2 }, (_, i) => (i % 2 ? pos[((i - 1) / 2) * 3 + 1]! : 0.5)), 2));
  return g;
}
