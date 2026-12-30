import { BufferAttribute, BufferGeometry, Matrix4, Vector3 } from 'three';

/**
 * The stone parts a place is put together from. All of them are as wide as a cell, stand on y = 0 and look to +z. Those that
 * reach a vault are modelled 9 metres high; the shader pulls everything above 3 metres to the height that is needed.
 */
const S = 2;
/** What a corner is made of, see STONE in ./glsl.ts. */
export const [ROUGH, TRIM, GOLD, CUT, GLOW, WOOD, DARK, IRON] = [0, 1, 2, 3, 4, 5, 6, 7];

export class Mason {
  private readonly p: number[] = [];
  private readonly n: number[] = [];
  private readonly m: number[] = [];
  private readonly x: number[] = [];
  private readonly k: number[] = [];
  /** Several shapes can share one geometry. Every stone says in iMore.w which of them it is, and the others shrink to nothing. */
  shape = -1;

  /** Four corners against the clock as seen from the front. */
  quad(a: V, b: V, c: V, d: V, mat = ROUGH, normals?: [V, V, V, V]): this {
    const n = normals ?? ((q) => [q, q, q, q] as [V, V, V, V])(normal(a, b, c));
    const i = this.p.length / 3;
    [a, b, c, d].forEach((v, k) => {
      this.p.push(...v);
      this.n.push(...n[k]!);
      this.m.push(mat);
    });
    this.x.push(i, i + 1, i + 2, i, i + 2, i + 3);
    return this;
  }
  tri(a: V, b: V, c: V, mat = ROUGH): this {
    const n = normal(a, b, c);
    const i = this.p.length / 3;
    for (const v of [a, b, c]) {
      this.p.push(...v);
      this.n.push(...n);
      this.m.push(mat);
    }
    this.x.push(i, i + 1, i + 2);
    return this;
  }
  /** `sides` says which faces are needed: right, left, up, down, front, back. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mat = ROUGH, sides = 'rludfb'): this {
    const h = (s: string) => sides.includes(s);
    if (h('r')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], mat);
    if (h('l')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], mat);
    if (h('u')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], mat);
    if (h('d')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], mat);
    if (h('f')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], mat);
    if (h('b')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], mat);
    return this;
  }
  /** A moulding: a line in y and z that is pulled along x. From below to above. */
  strip(line: readonly (readonly [number, number])[], x0: number, x1: number, mat = TRIM): this {
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1]!, line[i]!];
      this.quad([x0, a[0], a[1]], [x1, a[0], a[1]], [x1, b[0], b[1]], [x0, b[0], b[1]], mat);
    }
    return this;
  }
  /** Something round that stands: pairs of height and radius. `from` and `to` are angles, so that half of it can stay in the wall. */
  turned(cx: number, cz: number, line: readonly (readonly [number, number])[], sides: number, from = 0, to = Math.PI * 2, mat = TRIM): this {
    for (let k = 0; k < sides; k++) {
      const [a, b] = [from + ((to - from) * k) / sides, from + ((to - from) * (k + 1)) / sides];
      for (let i = 1; i < line.length; i++) {
        const [p, q] = [line[i - 1]!, line[i]!];
        const up = (p[1] - q[1]) / (Math.hypot(p[1] - q[1], q[0] - p[0]) || 1);
        const flat = Math.sqrt(1 - up * up);
        const v = (l: readonly [number, number], t: number): V => [cx + Math.cos(t) * l[1], l[0], cz + Math.sin(t) * l[1]];
        const n = (t: number): V => [Math.cos(t) * flat, up, Math.sin(t) * flat];
        this.quad(v(p, b), v(p, a), v(q, a), v(q, b), mat, [n(b), n(a), n(a), n(b)]);
      }
    }
    return this;
  }
  /** The face of a cut, seen from above. The shader lifts it to where the cut is. */
  disc(cx: number, cz: number, r: number, sides: number, turn = 0): this {
    for (let k = 0; k < sides; k++) {
      const [a, b] = [turn + (k / sides) * Math.PI * 2, turn + ((k + 1) / sides) * Math.PI * 2];
      this.tri([cx, 2, cz], [cx + Math.cos(b) * r, 2, cz + Math.sin(b) * r], [cx + Math.cos(a) * r, 2, cz + Math.sin(a) * r], CUT);
    }
    return this;
  }
  add(g: BufferGeometry, m: Matrix4): this {
    const c = g.clone().applyMatrix4(m);
    const i = this.p.length / 3;
    this.p.push(...(c.getAttribute('position').array as Float32Array));
    this.n.push(...(c.getAttribute('normal').array as Float32Array));
    this.m.push(...(c.getAttribute('aMat').array as Float32Array));
    this.x.push(...[...c.getIndex()!.array].map((q) => q + i));
    return this;
  }
  /** A round skin over rows of points, from below to above and against the clock seen from below. `sharp` keeps its edges. */
  hull(rows: readonly (readonly V[])[], mat = ROUGH, sharp = false): this {
    const n = rows[0]!.length;
    if (sharp) {
      for (let r = 1; r < rows.length; r++) for (let c = 0; c < n; c++) this.quad(rows[r - 1]![(c + 1) % n]!, rows[r - 1]![c]!, rows[r]![c]!, rows[r]![(c + 1) % n]!, mat);
      return this;
    }
    const i = this.p.length / 3;
    rows.forEach((row, r) =>
      row.forEach((v, c) => {
        const [l, q] = [row[(c + n - 1) % n]!, row[(c + 1) % n]!];
        const [d, u] = [rows[Math.max(0, r - 1)]![c]!, rows[Math.min(rows.length - 1, r + 1)]![c]!];
        A.set(u[0] - d[0], u[1] - d[1], u[2] - d[2]);
        B.set(q[0] - l[0], q[1] - l[1], q[2] - l[2]);
        A.cross(B);
        if (A.lengthSq() < 1e-12) A.set(0, r ? 1 : -1, 0);
        this.p.push(...v);
        this.n.push(...A.normalize().toArray());
        this.m.push(mat);
      }),
    );
    for (let r = 1; r < rows.length; r++)
      for (let c = 0; c < n; c++) {
        const [a, b, e, f] = [i + (r - 1) * n + ((c + 1) % n), i + (r - 1) * n + c, i + r * n + c, i + r * n + ((c + 1) % n)];
        this.x.push(a, b, e, a, e, f);
      }
    return this;
  }
  /** Something that stands on a base of `n` corners and gets thinner or thicker. Pairs of height and radius, and where its middle is. */
  prism(cx: number, cz: number, line: readonly (readonly [number, number])[], n: number, mat = ROUGH, o: { turn?: number; lean?: readonly [number, number]; flat?: number; top?: number } = {}): this {
    const ring = (y: number, r: number): V[] => Array.from({ length: n }, (_, i) => {
      const a = (o.turn ?? 0) + (i / n) * Math.PI * 2;
      return [cx + (o.lean?.[0] ?? 0) * y + Math.cos(a) * r, y, cz + (o.lean?.[1] ?? 0) * y + Math.sin(a) * r * (o.flat ?? 1)];
    });
    const rows = line.map(([y, r]) => ring(y, r));
    this.hull(rows, mat, true);
    const last = rows.at(-1)!;
    if (line.at(-1)![1] > 0.001) for (let i = 1; i < n - 1; i++) this.tri(last[0]!, last[i + 1]!, last[i]!, o.top ?? mat);
    return this;
  }
  /** Everything that is added next belongs to this shape. */
  as(shape: number): this {
    this.mark();
    this.shape = shape;
    return this;
  }
  private mark(): void {
    while (this.k.length < this.m.length) this.k.push(this.shape);
  }
  done(): BufferGeometry {
    this.mark();
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute('aMat', new BufferAttribute(new Float32Array(this.m), 1));
    if (this.shape >= 0) g.setAttribute('aShape', new BufferAttribute(new Float32Array(this.k), 1));
    g.setIndex(this.x);
    return g;
  }
}
export type V = [number, number, number];
const [A, B] = [new Vector3(), new Vector3()];
function normal(a: V, b: V, c: V): V {
  A.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  B.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
  return A.cross(B).normalize().toArray();
}

/** A pointed arch over an opening of `half` metres to each side: x from -half to half gives the height over its springing. */
export const pointed = (x: number, half: number, sharp = 1.25): number => {
  const r = half * sharp;
  const u = Math.abs(x) + r - half;
  return Math.sqrt(Math.max(0, r * r - u * u));
};
export const range = (n: number): number[] => Array.from({ length: n + 1 }, (_, i) => i / n);

export type Fine = 0 | 1 | 2;
export type Piece = 'floor' | 'stair' | 'wall' | 'ledge' | 'arch' | 'vault' | 'pier' | 'curb' | 'panel';

export function floor(): BufferGeometry {
  return new Mason().quad([-S, 0, S], [S, 0, S], [S, 0, -S], [-S, 0, -S]).done();
}

/** Climbs 1.5 metres towards +x, in seven steps: STEPS in stage/glsl.ts counts on it. */
export function stair(): BufferGeometry {
  const m = new Mason();
  const steps = 7;
  for (let i = 0; i < steps; i++) {
    const [a, b] = [-S + (4 * i) / steps, -S + (4 * (i + 1)) / steps];
    const [lo, hi] = [(1.5 * i) / steps, (1.5 * (i + 1)) / steps];
    // Every step has a lip that catches the light.
    m.quad([a, lo, -S], [a, lo, S], [a, hi - 0.05, S], [a, hi - 0.05, -S], TRIM);
    m.quad([a, hi - 0.05, -S], [a, hi - 0.05, S], [a - 0.05, hi - 0.05, S], [a - 0.05, hi - 0.05, -S], TRIM);
    m.quad([a - 0.05, hi - 0.05, -S], [a - 0.05, hi - 0.05, S], [a - 0.03, hi, S], [a - 0.03, hi, -S], TRIM);
    m.quad([a - 0.03, hi, S], [b, hi, S], [b, hi, -S], [a - 0.03, hi, -S], TRIM);
    m.quad([a, -0.02, S], [b, -0.02, S], [b, hi, S], [a, hi, S]).quad([b, -0.02, -S], [a, -0.02, -S], [a, hi, -S], [b, hi, -S]);
  }
  return m.done();
}

/** A bay of a wall: a plinth, two half shafts, and between them a blind arch that is a hand deep. */
export function wall(fine: Fine): BufferGeometry {
  const m = new Mason();
  const top = 10.6;
  if (!fine) {
    m.quad([-S, 0, 0], [S, 0, 0], [S, top, 0], [-S, top, 0]);
    for (const x of [-S, S]) m.box(x - 0.24, 0, 0, x + 0.24, 9, 0.24, TRIM, 'rlf');
    return m.done();
  }
  // The niche: 2.6 metres wide, from the plinth up to a point.
  const [half, foot, spring, deep] = [1.28, 1.05, 5.3, -0.34];
  const n = fine > 1 ? 7 : 4;
  const line = range(n * 2).map((t) => {
    const x = -half + 2 * half * t;
    return [x, spring + pointed(x, half)] as const;
  });
  m.quad([-S, 0, 0], [S, 0, 0], [S, foot, 0], [-S, foot, 0]);
  m.quad([-S, foot, 0], [-half, foot, 0], [-half, spring, 0], [-S, spring, 0]).quad([half, foot, 0], [S, foot, 0], [S, spring, 0], [half, spring, 0]);
  m.quad([-half, foot, 0], [half, foot, 0], [half, foot, deep], [-half, foot, deep], TRIM);
  m.quad([-half, foot, 0], [-half, foot, deep], [-half, spring, deep], [-half, spring, 0], TRIM).quad([half, foot, deep], [half, foot, 0], [half, spring, 0], [half, spring, deep], TRIM);
  m.quad([-half, foot, deep], [half, foot, deep], [half, spring, deep], [-half, spring, deep]);
  m.quad([-S, spring, 0], [-half, spring, 0], [-half, top, 0], [-S, top, 0]).quad([half, spring, 0], [S, spring, 0], [S, top, 0], [half, top, 0]);
  for (let i = 1; i < line.length; i++) {
    const [[x0, y0], [x1, y1]] = [line[i - 1]!, line[i]!];
    m.quad([x0, y0, 0], [x1, y1, 0], [x1, top, 0], [x0, top, 0]);
    m.quad([x0, spring, deep], [x1, spring, deep], [x1, y1, deep], [x0, y0, deep]);
    m.quad([x1, y1, 0], [x0, y0, 0], [x0, y0, deep], [x1, y1, deep], TRIM);
    if (fine < 2) continue;
    // A roll of stone follows the arch.
    const out = (x: number, y: number, by: number): [number, number] => {
      const l = Math.hypot(x, y - spring + 0.6) || 1;
      return [x + (x / l) * by, y + ((y - spring + 0.6) / l) * by];
    };
    const [[ax, ay], [bx, by]] = [out(x0, y0, 0.16), out(x1, y1, 0.16)];
    m.quad([x0, y0, 0], [x1, y1, 0], [x1, y1, 0.09], [x0, y0, 0.09], TRIM).quad([x0, y0, 0.09], [x1, y1, 0.09], [bx, by, 0.09], [ax, ay, 0.09], TRIM).quad([ax, ay, 0.09], [bx, by, 0.09], [bx, by, 0], [ax, ay, 0], TRIM);
  }
  if (fine > 1)
    for (const s of [1, -1] as const) {
      const [a, b] = [half * s, (half + 0.16) * s];
      const [l, r] = s > 0 ? [a, b] : [b, a];
      m.box(l, foot, 0, r, spring, 0.09, TRIM, 'rlf');
    }
  m.strip([[0, 0.24], [0.5, 0.24], [0.62, 0.14], [0.86, 0.14], [0.94, 0.02], [0.98, 0]], -S, S);
  m.strip([[0.94, 0.02], [0.98, 0.035], [1.02, 0.02]], -S, S, GOLD);
  const [r, sides] = [0.17, fine > 1 ? 6 : 4];
  for (const x of [-S, S]) {
    m.turned(x, 0.02, [[0, 0.36], [0.55, 0.36], [0.68, 0.27], [0.82, 0.29], [0.95, r + 0.02], [1.05, r], [6.4, r], [6.5, r + 0.05], [6.62, r + 0.02], [6.95, 0.34], [7.12, 0.36], [7.12, 0]], sides, 0, Math.PI);
    m.turned(x, 0.02, [[7.12, 0.2], [top, 0.2]], sides, 0, Math.PI);
  }
  return m.done();
}

/** A carved picture for the niche of a wall, see `wall`. It stands a finger in front of the back of the niche. */
export function panel(): BufferGeometry {
  const m = new Mason();
  const [half, z, h] = [1.28, -0.27, 2.56];
  m.quad([-half, 0, z], [half, 0, z], [half, h, z], [-half, h, z]);
  m.quad([-half, h, z], [half, h, z], [half, h + 0.03, z - 0.08], [-half, h + 0.03, z - 0.08], TRIM);
  return m.done();
}

/** One square metre on the ground, looking up. */
export function stain(): BufferGeometry {
  return new Mason().quad([-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 0, -0.5], [-0.5, 0, -0.5]).done();
}

/** The face of something that is 1.5 metres higher, with a coping on top of it. */
export function ledge(fine: Fine): BufferGeometry {
  const m = new Mason();
  m.quad([-S, 0, 0], [S, 0, 0], [S, 1.5, 0], [-S, 1.5, 0]);
  if (!fine) return m.done();
  m.strip([[1.16, 0], [1.22, 0.07], [1.3, 0.13], [1.5, 0.15], [1.515, 0.13]], -S, S);
  m.quad([-S, 1.515, 0.13], [S, 1.515, 0.13], [S, 1.503, -0.35], [-S, 1.503, -0.35], TRIM);
  return m.done();
}

/** One half of an arch 8 metres wide: it stands at the left and reaches its point at the right edge. The same from both sides, so turned round it is the other half. */
export function arch(fine: Fine): BufferGeometry {
  const m = new Mason();
  const [thick, jamb, spring, top] = [0.42, 0.5, 2.7, 10.6];
  const wide = 2 * S - jamb;
  const n = fine > 1 ? 9 : fine ? 6 : 3;
  // Its point lies at 2.7 + a little less than 3 metres.
  const y = (x: number): number => spring + (2.95 * pointed(S - x, wide, 1.3)) / pointed(0, wide, 1.3);
  const xs = range(n).map((t) => -S + jamb + wide * Math.sin((t * Math.PI) / 2) ** 1.6);
  for (const s of [1, -1]) {
    const face = (a: V, b: V, c: V, d: V, mat = ROUGH) => (s > 0 ? m.quad(a, b, c, d, mat) : m.quad(b, a, d, c, mat));
    const z = s * thick;
    face([-S, 0, z], [-S + jamb, 0, z], [-S + jamb, spring, z], [-S, spring, z]);
    face([-S, spring, z], [-S + jamb, spring, z], [-S + jamb, top, z], [-S, top, z]);
    for (let i = 1; i <= n; i++) {
      const [a, b] = [xs[i - 1]!, xs[i]!];
      face([a, y(a), z], [b, y(b), z], [b, top, z], [a, top, z]);
      if (fine) {
        // The voussoirs stand out a little.
        const lift = (x: number) => y(x) + 0.42;
        const q = z + s * 0.07;
        face([a, y(a), q], [b, y(b), q], [b, lift(b), q], [a, lift(a), q], TRIM);
        face([a, lift(a), q], [b, lift(b), q], [b, lift(b), z], [a, lift(a), z], TRIM);
      }
    }
    if (fine) m.turned(-S + jamb + 0.05, s * (thick - 0.02), [[0, 0.24], [0.42, 0.24], [0.55, 0.15], [spring - 0.4, 0.15], [spring - 0.3, 0.19], [spring - 0.02, 0.28], [spring + 0.1, 0.28], [spring + 0.1, 0]], 8);
    if (fine) m.disc(-S + jamb + 0.05, s * (thick - 0.02), 0.15, 8);
  }
  m.quad([-S, 2, thick], [-S + jamb, 2, thick], [-S + jamb, 2, -thick], [-S, 2, -thick], CUT);
  // Its side shows where the opening goes on next to it.
  m.quad([-S, 0, -thick], [-S, 0, thick], [-S, top, thick], [-S, top, -thick]);
  const t = thick + (fine ? 0.07 : 0);
  m.quad([-S + jamb, 0, thick], [-S + jamb, 0, -thick], [-S + jamb, spring, -thick], [-S + jamb, spring, thick], TRIM);
  for (let i = 1; i <= n; i++) {
    const [a, b] = [xs[i - 1]!, xs[i]!];
    m.quad([b, y(b), t], [a, y(a), t], [a, y(a), -t], [b, y(b), -t], TRIM);
  }
  return m.done();
}

/** A vault over one cell: two pointed barrels that meet, and the ribs along their seams. Its feet are at y = 0. */
export function vault(fine: Fine): BufferGeometry {
  const m = new Mason();
  const high = (x: number, z: number): number => Math.max(pointed(x, S, 1.12), pointed(z, S, 1.12)) * 0.78;
  if (!fine) return m.quad([-S, 1.2, -S], [S, 1.2, -S], [S, 1.2, S], [-S, 1.2, S]).done();
  const n = fine > 1 ? 10 : 6;
  const at = (i: number): number => -S + (4 * i) / n;
  for (let i = 0; i < n; i++)
    for (let k = 0; k < n; k++) {
      const [x0, x1, z0, z1] = [at(i), at(i + 1), at(k), at(k + 1)];
      const v = (x: number, z: number): V => [x, high(x, z), z];
      // Along the seam, not across it.
      if ((i + 0.5 - n / 2) * (k + 0.5 - n / 2) > 0) m.tri(v(x0, z0), v(x1, z0), v(x1, z1)).tri(v(x0, z0), v(x1, z1), v(x0, z1));
      else m.tri(v(x0, z0), v(x1, z0), v(x0, z1)).tri(v(x1, z0), v(x1, z1), v(x0, z1));
    }
  const rib = (from: V, to: V, w: number, drop: number) => {
    const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
    const l = Math.hypot(dx, dz) || 1;
    const [sx, sz] = [(-dz / l) * w, (dx / l) * w];
    const [a, b, c, d]: V[] = [[from[0] + sx, from[1], from[2] + sz], [to[0] + sx, to[1], to[2] + sz], [from[0], from[1] - drop, from[2]], [to[0], to[1] - drop, to[2]]];
    const [e, f]: V[] = [[from[0] - sx, from[1], from[2] - sz], [to[0] - sx, to[1], to[2] - sz]];
    m.quad(b!, a!, c!, d!, TRIM).quad(e!, f!, d!, c!, TRIM);
  };
  const run = range(n * 2);
  for (const s of [1, -1])
    for (let i = 1; i < run.length; i++) {
      const [a, b] = [-S + 4 * run[i - 1]!, -S + 4 * run[i]!];
      rib([a, high(a, a), a * s], [b, high(b, b), b * s], 0.11, 0.24);
      if (fine > 1) {
        rib([a, pointed(a, S, 1.12) * 0.78, s * S], [b, pointed(b, S, 1.12) * 0.78, s * S], 0.09, 0.2);
        rib([s * S, pointed(a, S, 1.12) * 0.78, a], [s * S, pointed(b, S, 1.12) * 0.78, b], 0.09, 0.2);
      }
    }
  m.turned(0, 0, [[high(0, 0) - 0.42, 0], [high(0, 0) - 0.4, 0.16], [high(0, 0) - 0.3, 0.24], [high(0, 0) - 0.1, 0.24]], 8);
  return m.done();
}

/** A pillar with four shafts around it. 9 metres, its foot fits a post of 0.92. */
export function pier(fine: Fine): BufferGeometry {
  const m = new Mason();
  const n = fine > 1 ? 12 : fine ? 8 : 6;
  m.turned(0, 0, [[0, 0.98], [0.34, 0.98], [0.42, 0.9], [0.62, 0.86], [0.74, 0.7], [0.84, 0.74], [0.94, 0.62], [1.02, 0.52], [7.6, 0.52], [7.72, 0.6], [7.82, 0.56], [8.3, 0.86], [8.46, 0.98], [8.7, 0.98], [8.7, 0.6], [9.3, 0.7]], n);
  m.disc(0, 0, 0.52, n);
  if (!fine) return m.done();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    m.turned(Math.cos(a) * 0.5, Math.sin(a) * 0.5, [[0.84, 0.24], [0.96, 0.19], [1.05, 0.155], [7.6, 0.155], [7.74, 0.2], [7.86, 0.16]], fine > 1 ? 7 : 5);
    m.disc(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.155, fine > 1 ? 7 : 5);
  }
  m.turned(0, 0, [[3.86, 0.6], [3.9, 0.7], [4.02, 0.7], [4.06, 0.6]], n, 0, Math.PI * 2, GOLD);
  return m.done();
}

/** What is left of a wall that stands between the eye and the hall, seen from behind. */
export function curb(): BufferGeometry {
  const m = new Mason();
  m.box(-S, -0.05, -0.62, S, 1.0, -0.02, ROUGH, 'rlb');
  m.quad([-S, 1.0, -0.02], [S, 1.0, -0.02], [S, 1.0, -0.62], [-S, 1.0, -0.62], TRIM);
  return m.done();
}

/** Closes what is left open above a low passage. One metre high, to be stretched. */
export function lintel(): BufferGeometry {
  return new Mason().box(-S, 0, -0.42, S, 1, 0.42, ROUGH, 'fbd').done();
}

/** The bars that shut a sanctum. */
export function bars(): BufferGeometry {
  const m = new Mason();
  for (let i = 0; i < 9; i++) {
    const x = -S + 0.22 + (i * (4 - 0.44)) / 8;
    m.turned(x, 0, [[0, 0], [0.22, 0.055], [0.22, 0.055], [5.7, 0.055]], 6);
  }
  for (const y of [0.9, 2.3, 3.7, 5.1]) m.box(-S, y, -0.045, S, y + 0.12, 0.045);
  return m.done();
}

/** Holds a torch. The flame is at its origin, the wall behind it at -z. */
export function sconce(): BufferGeometry {
  return new Mason()
    .turned(0, 0, [[-0.42, 0.03], [-0.16, 0.05], [-0.1, 0.13], [0.03, 0.16], [0.03, 0.12], [-0.04, 0.02]], 8, 0, Math.PI * 2, GOLD)
    .box(-0.025, -0.36, -0.2, 0.025, -0.3, 0, GOLD, 'rlud')
    .box(-0.07, -0.55, -0.2, 0.07, -0.1, -0.17, GOLD, 'rludf')
    .done();
}
