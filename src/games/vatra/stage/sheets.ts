import { BufferAttribute, BufferGeometry, CylinderGeometry, Matrix4 } from 'three';
import lancet from './lancet.json';
import { GOLD, IRON, Mason, range, TRIM, type Fine, type V } from './pieces';
import { CLOTH, PANEL, THICK, WINDOW } from './sheetPlan';

/** What the pictures of ./sheetPlan.ts are hung on: glass and its frame, cloth and its rod, carved slabs, doors. All of it looks to +z. */

/** A skin with a place on its picture for every corner: 0 to 1 inside of its field, upwards. */
class Skin {
  private readonly p: number[] = [];
  private readonly n: number[] = [];
  private readonly t: number[] = [];
  private readonly x: number[] = [];
  /** Rows of corners from below to above, from the left to the right. */
  rows(list: readonly (readonly { at: V; uv: readonly [number, number]; n?: V }[])[]): this {
    const from = this.p.length / 3;
    const w = list[0]!.length;
    for (const row of list) for (const q of row) {
      this.p.push(...q.at);
      this.n.push(...(q.n ?? [0, 0, 1]));
      this.t.push(...q.uv);
    }
    for (let r = 1; r < list.length; r++)
      for (let c = 1; c < w; c++) {
        const [a, b] = [from + (r - 1) * w + c - 1, from + r * w + c - 1];
        this.x.push(a, a + 1, b + 1, a, b + 1, b);
      }
    return this;
  }
  done(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array(this.t), 2));
    g.setIndex(this.x);
    return g;
  }
}

const half = lancet.half as unknown as readonly (readonly [number, number])[];
/** The glass, set into its frame, far enough from the wall that the edge of its uppermost stones stays behind it. Its foot is at y = 0, and so is that of the frame. */
export function glass(): BufferGeometry {
  const w = WINDOW.wide;
  return new Skin().rows(half.map(([x, y]) => [-x, x].map((q) => ({ at: [q * w, y * w, 0.17] as V, uv: [q + 0.5, y / lancet.high] as const })))).done();
}
/** The stone around it: a roll, a hollow and a hood that throws the rain off, all the way up to the point. */
export function lancetFrame(fine: Fine): BufferGeometry {
  const m = new Mason();
  const w = WINDOW.wide;
  const line = (fine > 1 ? half : half.filter((_, i) => i % 2 === 0 || i === half.length - 1)).map(([x, y]) => [x * w, y * w] as const);
  // How far out from the edge of the glass, and how far from the wall.
  const profile: readonly (readonly [number, number])[] = fine > 1 ? [[-0.035, 0.15], [-0.035, 0.21], [0.0, 0.245], [0.035, 0.23], [0.06, 0.27], [0.13, 0.33], [0.18, 0.33], [0.21, 0.28], [WINDOW.frame, -0.22]] : fine ? [[-0.035, 0.15], [0.0, 0.24], [0.13, 0.33], [0.2, 0.3], [WINDOW.frame, -0.22]] : [[-0.035, 0.15], [0.1, 0.32], [WINDOW.frame, -0.22]];
  // Out of the opening, at every corner of its edge. At the point it is straight up.
  const out = line.map((_, i) => {
    const [a, b] = [line[Math.max(0, i - 1)]!, line[Math.min(line.length - 1, i + 1)]!];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l] as const;
  });
  const last = line.length - 1;
  const at = (i: number, k: number, side: number): V => {
    const [d, z] = profile[k]!;
    const [x, y] = line[i]!;
    const [nx, ny] = out[i]!;
    // Both sides meet over the point.
    return i === last ? [0, y + d * 1.35, z] : [side * (x + nx * d), y + ny * d, z];
  };
  for (const side of [1, -1])
    for (let i = 0; i < last; i++)
      for (let k = 1; k < profile.length; k++) {
        const [a, b, c, d] = [at(i, k - 1, side), at(i, k, side), at(i + 1, k, side), at(i + 1, k - 1, side)];
        const [p, q] = [profile[k - 1]!, profile[k]!];
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        const n = (e: number): V => (e === last ? [0, -(q[1] - p[1]) / l, (q[0] - p[0]) / l] : [(-side * out[e]![0] * (q[1] - p[1])) / l, (-out[e]![1] * (q[1] - p[1])) / l, (q[0] - p[0]) / l]);
        if (side > 0) m.quad(a, b, c, d, TRIM, [n(i), n(i), n(i + 1), n(i + 1)]);
        else m.quad(b, a, d, c, TRIM, [n(i), n(i), n(i + 1), n(i + 1)]);
      }
  // A sill that slopes away from the glass, and what carries it.
  const s = w / 2 + WINDOW.frame + 0.05;
  m.quad([-s, -0.04, 0.4], [s, -0.04, 0.4], [s, 0.03, 0.1], [-s, 0.03, 0.1], TRIM);
  m.box(-s, -0.16, -0.22, s, -0.04, 0.4, TRIM, 'rlf');
  if (fine) m.box(-s + 0.09, -0.28, -0.22, s - 0.09, -0.16, 0.26, TRIM, 'rlfd');
  return m.done();
}

/** A cloth that hangs from y = 0 downwards. It has soft folds even when no air moves. */
export function cloth(fine: Fine): BufferGeometry {
  const [nx, ny] = ([[2, 3], [4, 8], [8, 16]] as const)[fine];
  const { wide, high, off } = CLOTH;
  // Two folds that begin at the nails and get wider on their way down.
  const deep = (u: number, v: number): number => off + (0.018 + 0.05 * v) * Math.sin(u * 8.6 + 0.9 + v * 0.7) + 0.02 * v * Math.sin(u * 3.1 + v * 4.2);
  const e = 0.01;
  return new Skin().rows(range(ny).map((q) => {
    const v = 1 - q;
    return range(nx).map((u) => {
      const [dx, dy] = [(deep(u + e, v) - deep(u - e, v)) / (2 * e * wide), -(deep(u, v + e) - deep(u, v - e)) / (2 * e * high)];
      const l = Math.hypot(dx, dy, 1);
      return { at: [(u - 0.5) * wide, -v * high, deep(u, v)] as V, uv: [u, 1 - v] as const, n: [-dx / l, -dy / l, 1 / l] as V };
    });
  })).done();
}
/** What it hangs from: a rod of iron on two hooks, with gold at both ends. */
export function rod(fine: Fine): BufferGeometry {
  const m = new Mason();
  const { wide, off } = CLOTH;
  const s = wide / 2 + 0.11;
  const round = (r: number, x0: number, x1: number, r2: number, mat: number): void => {
    const g = new CylinderGeometry(r2, r, x1 - x0, fine > 1 ? 10 : 6, 1, false).toNonIndexed();
    g.setIndex(range(g.getAttribute('position').count - 1).map((_, i) => i));
    g.setAttribute('aMat', new BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(mat), 1));
    m.add(g, new Matrix4().makeRotationZ(-Math.PI / 2).setPosition((x0 + x1) / 2, 0.02, off));
    g.dispose();
  };
  round(0.026, -s, s, 0.026, IRON);
  for (const [a, b, r, q] of [[s, s + 0.05, 0.05, 0.05], [s + 0.05, s + 0.15, 0.05, 0.004], [-s - 0.05, -s, 0.05, 0.05], [-s - 0.15, -s - 0.05, 0.004, 0.05]] as const) round(r, a, b, q, GOLD);
  if (fine) for (const x of [-s + 0.07, s - 0.07]) m.box(x - 0.022, -0.02, -0.25, x + 0.022, 0.03, off + 0.03, IRON, 'rludf').box(x - 0.05, -0.12, -0.25, x + 0.05, 0.1, 0.05, IRON, 'rludf');
  return m.done();
}

/** So much of the width of a carved slab is plain stone at its edge. */
const FRAME = 0.05;
/** A carved slab before a wall. The shader pushes its corners in and out as its picture says. */
export function carvedPanel(fine: Fine): BufferGeometry {
  const [nx, ny] = ([[1, 1], [10, 20], [22, 44]] as const)[fine];
  const { wide, high, off } = PANEL;
  const s = new Skin().rows(range(ny).map((v) => range(nx).map((u) => ({ at: [(u - 0.5) * wide, v * high, off] as V, uv: [u, v] as const }))));
  // Its sides reach into the wall.
  // They have the plain stone of the frame, folded to and fro as large as it is: only a hand's breadth of it is plain, and one hair of it over all of the side would be stripes.
  const deep = off + 0.25;
  const folds = Math.round(deep / (FRAME * wide));
  const fold = (k: number): number => 0.01 + (k % 2) * FRAME;
  for (const a of [-1, 1] as const) {
    const ks = Array.from({ length: folds + 1 }, (_, k) => (a < 0 ? folds - k : k));
    s.rows([0, 1].map((v) => ks.map((k) => ({ at: [(a * wide) / 2, v * high, off - (deep * k) / folds] as V, uv: [a < 0 ? fold(k) : 1 - fold(k), v] as const, n: [a, 0, 0] as V }))));
  }
  const over = Math.max(1, Math.round(deep / (FRAME * 0.5 * high)));
  s.rows(Array.from({ length: over + 1 }, (_, k) => [0, 1].map((u) => ({ at: [(u - 0.5) * wide, high, off - (deep * k) / over] as V, uv: [u, 1 - 0.008 - (k % 2) * FRAME * 0.5] as const, n: [0, 1, 0] as V }))));
  return s.done();
}

/** A door or a shutter of one metre each way: it stands on y = 0. */
export function leaf(): BufferGeometry {
  const t = THICK / 2;
  const s = new Skin().rows([0, 1].map((v) => [0, 1].map((u) => ({ at: [u - 0.5, v, t] as V, uv: [u, v] as const }))));
  s.rows([0, 1].map((v) => [1, 0].map((u) => ({ at: [u - 0.5, v, -t] as V, uv: [u, v] as const, n: [0, 0, -1] as V }))));
  for (const a of [-1, 1] as const) s.rows([0, 1].map((v) => (a > 0 ? [t, -t] : [-t, t]).map((z) => ({ at: [a / 2, v, z] as V, uv: [0.5 + a * (0.485 - t + z), v] as const, n: [a, 0, 0] as V }))));
  s.rows([t, -t].map((z) => [0, 1].map((u) => ({ at: [u - 0.5, 1, z] as V, uv: [u, 0.985 - t + z] as const, n: [0, 1, 0] as V }))));
  return s.done();
}
